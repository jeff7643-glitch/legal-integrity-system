import { Pool } from "pg";
import fs from "node:fs";
import path from "node:path";

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000
});

export async function migrate() {
  const candidates = [
    path.join(__dirname, "migrations"),
    path.join(__dirname, "..", "src", "migrations"),
    path.join(process.cwd(), "server", "src", "migrations")
  ];
  const dir = candidates.find((candidate) => fs.existsSync(candidate));
  if (!dir) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  const applied = await pool.query("SELECT name FROM schema_migrations");
  const names = new Set(applied.rows.map((row) => row.name));
  const files = fs.readdirSync(dir).filter((file) => file.endsWith(".sql")).sort();
  for (const file of files) {
    if (names.has(file)) continue;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(fs.readFileSync(path.join(dir, file), "utf8"));
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
