const r=require("express").Router();const c=require("../controllers/shares.controller");
r.post("/",c.create);r.get("/",c.list);r.delete("/:id",c.revoke);
module.exports=r;
