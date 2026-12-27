const r=require("express").Router();const c=require("../controllers/files.controller");
r.get("/",c.list);r.post("/upload",c.upload.single("file"),c.uploadFile);
r.get("/:id/download",c.download);r.patch("/:id/move",c.move);r.delete("/:id",c.remove);
module.exports=r;
