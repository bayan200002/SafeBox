const r=require("express").Router();const c=require("../controllers/admin.controller");
r.get("/users",c.users);r.patch("/users/:id/status",c.setStatus);r.get("/audit-logs",c.logs);
module.exports=r;
