import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { query, sqlite } from '../db.js';

const migrationsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');

export async function runMigrations() {
  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  const appliedFiles: string[] = [];
  const files = (await fs.readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();
  for (const file of files) {
    const applied = await query('SELECT 1 FROM schema_migrations WHERE filename = $1', [file]);
    if (applied.rowCount) continue;
    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    console.log(`Applying ${file}`);
    try {
      sqlite.exec('BEGIN');
      sqlite.exec(sql);
      await query('INSERT INTO schema_migrations(filename) VALUES ($1)', [file]);
      sqlite.exec('COMMIT');
      appliedFiles.push(file);
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }
  return appliedFiles;
}
