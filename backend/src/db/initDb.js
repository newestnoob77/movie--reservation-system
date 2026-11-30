import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../../config/db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function initDb() {
  const schemaPath = path.join(__dirname, "schema.sql");
  const sql = await fs.readFile(schemaPath, "utf8");
  await pool.query(sql);
  console.log("Database schema initialized successfully.");
}

initDb()
  .catch((err) => {
    console.error("Failed to initialize database schema:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
