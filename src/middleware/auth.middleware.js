const { hashToken, safeStoragePath } = require("../utils/security");
const db = require("../config/database");
const { SESSION_COOKIE } = require("../controllers/auth.controller");

function requireAuth(req,res,next) {
  try {
    const token=req.cookies && req.cookies[SESSION_COOKIE];
    if(!token) return res.status(401).json({message:"Authentication required."});
    const session=db.prepare(`SELECT S.SessionID,S.UserID,S.ExpiresAt,U.FirstName,U.LastName,U.Email,U.Role,U.AccountStatus
      FROM SESSIONS S JOIN USERS U ON U.UserID=S.UserID
      WHERE S.TokenHash=? AND S.IsActive=1`).get(hashToken(token));
    if(!session || session.AccountStatus!==1 || new Date(session.ExpiresAt)<=new Date()) {
      if(session) db.prepare("UPDATE SESSIONS SET IsActive=0 WHERE SessionID=?").run(session.SessionID);
      return res.status(401).json({message:"Session is invalid or expired."});
    }
    req.session={SessionID:session.SessionID};
    req.user={userId:session.UserID,firstName:session.FirstName,lastName:session.LastName,email:session.Email,role:session.Role};
    next();
  } catch(e){next(e);}
}
function requireAdmin(req,res,next) {
  if(req.user?.role!=="Admin") return res.status(403).json({message:"Administrator access required."});
  next();
}
module.exports={requireAuth,requireAdmin};
