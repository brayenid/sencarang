import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../config/db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Menjalankan file `schema.sql` ke database PostgreSQL yang dikonfigurasi di `DATABASE_URL`.
 * Aman dijalankan berulang kali karena seluruh objek memakai `IF NOT EXISTS`.
 */
async function runMigration() {
  const schemaPath = path.join(__dirname, "schema.sql");
  const sql = await fs.readFile(schemaPath, "utf-8");

  console.log("[MIGRATE] Menjalankan migrasi skema PostgreSQL + pgvector...");
  await pool.query(sql);
  console.log("[MIGRATE] Migrasi selesai dengan sukses.");
}

runMigration()
  .catch((err) => {
    console.error("[MIGRATE] Gagal menjalankan migrasi:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
