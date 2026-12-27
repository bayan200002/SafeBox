const db=require("../config/database");
const audit=require("../utils/audit");
function users(req,res){const users=db.prepare("SELECT UserID,FirstName,LastName,Email,Role,AccountStatus,CreatedAt FROM USERS ORDER BY CreatedAt DESC").all();res.json({users});}
function setStatus(req,res,next){try{
 const id=Number(req.params.id),status=req.body?.accountStatus;
 if(!Number.isInteger(id)||![0,1].includes(status))return res.status(400).json({message:"accountStatus must be 0 or 1."});
 if(id===req.user.userId&&status===0)return res.status(400).json({message:"You cannot deactivate your own account."});
 const r=db.prepare("UPDATE USERS SET AccountStatus=? WHERE UserID=?").run(status,id);
 if(!r.changes)return res.status(404).json({message:"User not found."});
 if(status===0)db.prepare("UPDATE SESSIONS SET IsActive=0 WHERE UserID=?").run(id);
 audit(req,req.user.userId,"CHANGE_USER_STATUS","USER",id,String(status));res.json({message:"Account status updated."});
}catch(e){next(e);}}
function logs(req,res){const limit=Math.min(Math.max(Number(req.query.limit)||100,1),500);
 const rows=db.prepare(`SELECT LogID,UserID,Action,EntityType,EntityID,IPAddress,Details,CreatedAt FROM AUDIT_LOGS ORDER BY CreatedAt DESC,LogID DESC LIMIT ?`).all(limit);res.json({logs:rows});}
module.exports={users,setStatus,logs};
