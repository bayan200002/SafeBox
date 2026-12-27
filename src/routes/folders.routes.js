const r=require("express").Router();const c=require("../controllers/folders.controller");
r.get("/",c.list);r.post("/",c.create);r.patch("/:id",c.rename);r.delete("/:id",c.remove);
module.exports=r;
