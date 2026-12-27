const db=require("../config/database");
const audit=require("../utils/audit");
function sanitizeFolderName(value) {
  return value
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ");
}

function isValidFolderName(value) {
  return (
    value.length >= 1 &&
    value.length <= 80 &&
    !/[<>]/.test(value) &&
    !/[\u0000-\u001F\u007F]/.test(value)
  );
}
function list(req,res){const rows=db.prepare("SELECT FolderID,FolderName,CreatedAt FROM FOLDERS WHERE UserID=? ORDER BY FolderName").all(req.user.userId);res.json({folders:rows});}
function create(req,res,next){try{
 const rawName = req.body?.folderName;

if (typeof rawName !== "string") {
  return res.status(400).json({ message: "Invalid folder name." });
}

const name = sanitizeFolderName(rawName);

if (!isValidFolderName(name)) {
  return res.status(400).json({
    message: "Folder name must be 1-80 characters and cannot contain HTML brackets or control characters."
  });
}
 if(!name || name.length>80) return res.status(400).json({message:"Folder name must be 1-80 characters."});
 const r=db.prepare("INSERT INTO FOLDERS(UserID,FolderName) VALUES(?,?)").run(req.user.userId,name);
 audit(req,req.user.userId,"CREATE_FOLDER","FOLDER",r.lastInsertRowid,name);
 res.status(201).json({folderId:Number(r.lastInsertRowid),folderName:name});
}catch(e){if(String(e.message).includes("UNIQUE"))return res.status(409).json({message:"A folder with this name already exists."});next(e);}}
function rename(req,res,next){try{
const id = Number(req.params.id);
const rawName = req.body?.folderName;

if (!Number.isInteger(id) || id < 1 || typeof rawName !== "string") {
  return res.status(400).json({ message: "Invalid folder id or name." });
}

const name = sanitizeFolderName(rawName);

if (!isValidFolderName(name)) {
  return res.status(400).json({
    message: "Folder name must be 1-80 characters and cannot contain HTML brackets or control characters."
  });
} if(!Number.isInteger(id)||id<1||!name||name.length>80)return res.status(400).json({message:"Invalid folder id or name."});
 const r=db.prepare("UPDATE FOLDERS SET FolderName=? WHERE FolderID=? AND UserID=? AND FolderName<>'My Files'").run(name,id,req.user.userId);
 if(!r.changes)return res.status(404).json({message:"Folder not found or cannot be renamed."});
 audit(req,req.user.userId,"RENAME_FOLDER","FOLDER",id,name);res.json({message:"Folder renamed."});
}catch(e){if(String(e.message).includes("UNIQUE"))return res.status(409).json({message:"Folder name already exists."});next(e);}}
function remove(req,res,next){try{
 const id=Number(req.params.id);
 const folder=db.prepare("SELECT FolderName FROM FOLDERS WHERE FolderID=? AND UserID=?").get(id,req.user.userId);
 if(!folder||folder.FolderName==="My Files")return res.status(404).json({message:"Folder not found or cannot be deleted."});
 const count=db.prepare("SELECT COUNT(*) n FROM FILES WHERE FolderID=? AND UserID=?").get(id,req.user.userId).n;
 if(count)return res.status(409).json({message:"Move or delete the folder's files before deleting it."});
 db.prepare("DELETE FROM FOLDERS WHERE FolderID=? AND UserID=?").run(id,req.user.userId);
 audit(req,req.user.userId,"DELETE_FOLDER","FOLDER",id,folder.FolderName);res.json({message:"Folder deleted."});
}catch(e){next(e);}}
module.exports={list,create,rename,remove};
