const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const ALGORITHM = "aes-256-gcm";
const keyText = process.env.FILE_ENCRYPTION_KEY || "";
if (!/^[a-f0-9]{64}$/i.test(keyText)) {
  throw new Error("FILE_ENCRYPTION_KEY must be 64 hexadecimal characters in .env");
}
const key = Buffer.from(keyText, "hex");

function encryptBuffer(buffer) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  return { encrypted, iv: iv.toString("hex"), authTag: cipher.getAuthTag().toString("hex") };
}
function decryptBuffer(encrypted, iv, authTag) {
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(iv, "hex"));
  decipher.setAuthTag(Buffer.from(authTag, "hex"));
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}
function randomToken(bytes=32) { return crypto.randomBytes(bytes).toString("hex"); }
function hashToken(token) { return crypto.createHash("sha256").update(token).digest("hex"); }
function safeStoragePath(storedName) {
  const base = path.resolve(process.env.STORAGE_PATH || "./storage");
  const result = path.resolve(base, storedName);
  if (!result.startsWith(base + path.sep)) throw new Error("Invalid storage path");
  return result;
}
function writeEncrypted(storedName, buffer, meta) {
  fs.mkdirSync(path.dirname(safeStoragePath(storedName)), {recursive:true});
  fs.writeFileSync(safeStoragePath(storedName), meta.encrypted, {flag:"wx"});
}
function readDecrypted(file) {
  const encrypted = fs.readFileSync(safeStoragePath(file.StoredName));
  return decryptBuffer(encrypted, file.IV, file.AuthTag);
}
module.exports = {encryptBuffer,decryptBuffer,randomToken,hashToken,safeStoragePath,writeEncrypted,readDecrypted};
