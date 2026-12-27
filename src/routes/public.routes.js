const r=require("express").Router();const c=require("../controllers/shares.controller");
r.get("/:token",c.info);r.get("/:token/content",c.access);
module.exports=r;
