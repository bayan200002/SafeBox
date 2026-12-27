const db = require("../config/database");
function audit(req, userId, action, entityType, entityId, details="") {
  db.prepare(`INSERT INTO AUDIT_LOGS (UserID,Action,EntityType,EntityID,IPAddress,Details)
              VALUES (?,?,?,?,?,?)`)
    .run(userId || null, action, entityType || null, entityId || null,
         req.ip || null, String(details).slice(0,1000));
}
module.exports = audit;
