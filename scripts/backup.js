// Saves a copy of your data to your own computer: npm run backup
// Needs DATABASE_URL in .env (your Neon connection string). Free: it only reads your database.
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

// Tables worth keeping. Temporary ones (seen_messages, auth_failures) are skipped.
const TABLES = ["orders", "contacts", "handoffs", "messages", "notifications", "conversation_reads", "history", "message_status", "sessions"];

// CSV that opens cleanly in Excel: quotes escaped, and cells that start with = + - @ are neutralised.
function csvCell(v) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function toCsv(rows) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  return [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\r\n") + "\r\n";
}

async function run(outRoot = path.join(__dirname, "..", "backups")) {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set in .env");
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSL === "disable" ? false : { rejectUnauthorized: false },
    max: 1,
    connectionTimeoutMillis: 30000,
  });
  try {
    const exists = new Set((await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'")).rows.map((r) => r.table_name));
    const data = {};
    for (const t of TABLES) {
      if (!exists.has(t)) continue;
      data[t] = (await pool.query(`SELECT * FROM ${t}`)).rows; // table names come from the fixed list above
    }
    const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16);
    const dir = path.join(outRoot, stamp);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "backup.json"), JSON.stringify({ takenAt: new Date().toISOString(), tables: data }, null, 1));
    if (data.orders) fs.writeFileSync(path.join(dir, "orders.csv"), toCsv(data.orders));
    const counts = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length]));
    return { dir, counts };
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  run()
    .then((r) => {
      console.log("Backup saved in:", r.dir);
      console.log("Rows:", r.counts);
      console.log("Keep this folder private: it contains customer phone numbers and messages.");
    })
    .catch((e) => { console.error("BACKUP FAILED:", e.message); process.exitCode = 1; });
}
module.exports = { run, toCsv, csvCell };