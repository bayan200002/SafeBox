const Database = require('better-sqlite3');

const db = new Database('./database/data.db');

const tables = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
    AND name NOT LIKE 'sqlite_%'
`).all();

console.log(tables);

db.close();