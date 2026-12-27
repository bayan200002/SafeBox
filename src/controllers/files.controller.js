const fs=require("fs");
const path=require("path");
const crypto=require("crypto");
const multer=require("multer");
const db=require("../config/database");
const {encryptBuffer,writeEncrypted,readDecrypted,safeStoragePath}=require("../utils/security");
const audit=require("../utils/audit");

const allowed={
 pdf:{mime:"application/pdf",sig:b=>b.subarray(0,5).toString()==="%PDF-"},
 jpg:{mime:"image/jpeg",sig:b=>b[0]===0xff&&b[1]===0xd8&&b[2]===0xff},
 png:{mime:"image/png",sig:b=>b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))},
 docx:{mime:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",sig:b=>b[0]===0x50&&b[1]===0x4b},
 xlsx:{mime:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",sig:b=>b[0]===0x50&&b[1]===0x4b}
};
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:10*1024*1024,files:1}});
function extOf(name){return path.extname(name).slice(1).toLowerCase();}
function sanitizeFileName(value) {
  return path.basename(
    value.replace(/\\/g, "/")
  )
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .replace(/\s+/g, " ");
}

function isValidFileName(value) {
  return (
    typeof value === "string" &&
    value.length >= 1 &&
    value.length <= 180 &&
    value !== "." &&
    value !== ".."
  );
}
function list(req,res){
 const rows=db.prepare(`SELECT F.FileID,F.OriginalName,F.FileType,F.FileSize,F.FolderID,F.CreatedAt,FO.FolderName
 FROM FILES F LEFT JOIN FOLDERS FO ON FO.FolderID=F.FolderID
 WHERE F.UserID=? ORDER BY F.CreatedAt DESC`).all(req.user.userId);
 res.json({files:rows});
}
function uploadFile(req,res,next){try{
 if(!req.file)return res.status(400).json({message:"Choose a file to upload."});
 const original = sanitizeFileName(req.file.originalname);

if (!isValidFileName(original)) {
  return res.status(400).json({
    message: "Invalid file name. File name must be 1-180 characters."
  });
}

const ext = extOf(original);
const rule = allowed[ext];
 if(!rule||!rule.sig(req.file.buffer))return res.status(415).json({message:"File type is not allowed or file signature is invalid."});
 const folderId=req.body.folderId?Number(req.body.folderId):null;
 if(folderId && !db.prepare("SELECT 1 FROM FOLDERS WHERE FolderID=? AND UserID=?").get(folderId,req.user.userId))
   return res.status(400).json({message:"Invalid folder."});
 const encrypted=encryptBuffer(req.file.buffer);
 const storedName=crypto.randomUUID()+".enc";
 writeEncrypted(storedName,req.file.buffer,encrypted);
 try{
  const r=db.prepare(`INSERT INTO FILES(UserID,FolderID,OriginalName,StoredName,FileType,FileSize,StoragePath,EncryptionAlgorithm,IV,AuthTag)
   VALUES(?,?,?,?,?,?,?,'AES-256-GCM',?,?)`).run(req.user.userId,folderId,original,storedName,ext,req.file.size,storedName,encrypted.iv,encrypted.authTag);
  audit(req,req.user.userId,"UPLOAD_FILE","FILE",r.lastInsertRowid,original);
  res.status(201).json({message:"File uploaded and encrypted.",fileId:Number(r.lastInsertRowid),fileName:original,fileType:ext,fileSize:req.file.size});
 }catch(e){fs.rmSync(safeStoragePath(storedName),{force:true});throw e;}
}catch(e){next(e);}}
function ownedFile(id,userId){return db.prepare("SELECT * FROM FILES WHERE FileID=? AND UserID=?").get(id,userId);}
function download(req,res,next){try{
 const f=ownedFile(Number(req.params.id),req.user.userId);if(!f)return res.status(404).json({message:"File not found."});
 const data=readDecrypted(f);audit(req,req.user.userId,"DOWNLOAD_FILE","FILE",f.FileID,f.OriginalName);
 res.setHeader("Content-Type",allowed[f.FileType].mime);
 res.setHeader("Content-Disposition",`attachment; filename*=UTF-8''${encodeURIComponent(f.OriginalName)}`);
 res.setHeader("X-Content-Type-Options","nosniff");res.send(data);
}catch(e){next(e);}}
function remove(req,res,next){try{
 const f=ownedFile(Number(req.params.id),req.user.userId);if(!f)return res.status(404).json({message:"File not found."});
 db.prepare("DELETE FROM FILES WHERE FileID=? AND UserID=?").run(f.FileID,req.user.userId);
 fs.rmSync(safeStoragePath(f.StoredName),{force:true});
 audit(req,req.user.userId,"DELETE_FILE","FILE",f.FileID,f.OriginalName);
 res.json({message:"File deleted."});
}catch(e){next(e);}}
function move(req,res,next){try{
 const fileId=Number(req.params.id), folderId=req.body.folderId===null?null:Number(req.body.folderId);
 const f=ownedFile(fileId,req.user.userId);if(!f)return res.status(404).json({message:"File not found."});
 if(folderId!==null&&!db.prepare("SELECT 1 FROM FOLDERS WHERE FolderID=? AND UserID=?").get(folderId,req.user.userId))return res.status(400).json({message:"Invalid folder."});
 db.prepare("UPDATE FILES SET FolderID=? WHERE FileID=? AND UserID=?").run(folderId,fileId,req.user.userId);
 audit(req,req.user.userId,"MOVE_FILE","FILE",fileId,String(folderId));res.json({message:"File moved."});
}catch(e){next(e);}}
module.exports={upload,uploadFile,list,download,remove,move,ownedFile};
