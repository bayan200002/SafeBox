
const Database = require("better-sqlite3");
const path = require("path");

const dbPath = process.env.DB_PATH || "./database/SafeBox.db";
const resolvedPath = path.resolve(dbPath);

const db = new Database(resolvedPath);
db.pragma("foreign_keys = ON");
db.pragma("journal_mode = WAL");

// Automatically add encrypted share-token column if missing
const shareColumns = db.prepare("PRAGMA table_info(SHARE_LINKS)").all();

if (
  shareColumns.length > 0 &&
  !shareColumns.some(column => column.name === "TokenEncrypted")
) {
  db.exec("ALTER TABLE SHARE_LINKS ADD COLUMN TokenEncrypted TEXT");
  console.log("Database migration applied: SHARE_LINKS.TokenEncrypted");
}

console.log("Connected to SQLite:", resolvedPath);

module.exports = db;
