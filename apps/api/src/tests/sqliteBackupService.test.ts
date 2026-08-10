import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createSqliteBackup, verifySqliteBackup } from '../services/sqliteBackupService.js';

type SqliteModule = typeof import('node:sqlite');

const require = createRequire(import.meta.url);

async function createSourceDb() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-sqlite-backup-test-'));
  const sourcePath = path.join(dir, 'source.sqlite');
  const { DatabaseSync } = require('node:sqlite') as SqliteModule;
  const db = new DatabaseSync(sourcePath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE schema_migrations(filename TEXT PRIMARY KEY);
    INSERT INTO schema_migrations(filename) VALUES ('001_init.sql');
    CREATE TABLE leads(id TEXT PRIMARY KEY, customer_name TEXT);
    INSERT INTO leads(id, customer_name) VALUES ('lead-1', 'Aman');
  `);
  db.close();
  return { dir, sourcePath };
}

describe('sqlite backup service', () => {
  it('creates a verified SQLite backup and manifest', async () => {
    const { dir, sourcePath } = await createSourceDb();
    const backupPath = path.join(dir, 'backup.sqlite');

    const result = await createSqliteBackup({ sourcePath, backupPath });

    expect(result.quickCheck).toBe('ok');
    expect(result.sourceQuickCheck).toBe('ok');
    expect(result.migrationCount).toBe(1);
    expect(result.bytes).toBeGreaterThan(0);
    expect(result.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(result.manifestPath).toBe(`${backupPath}.manifest.json`);
    await expect(fs.stat(result.manifestPath!)).resolves.toBeTruthy();

    const { DatabaseSync } = require('node:sqlite') as SqliteModule;
    const backupDb = new DatabaseSync(backupPath);
    try {
      expect((backupDb.prepare('SELECT customer_name FROM leads WHERE id = ?').get('lead-1') as any).customer_name).toBe('Aman');
    } finally {
      backupDb.close();
    }
  });

  it('refuses to overwrite an existing backup unless explicitly allowed', async () => {
    const { dir, sourcePath } = await createSourceDb();
    const backupPath = path.join(dir, 'backup.sqlite');
    await createSqliteBackup({ sourcePath, backupPath });

    await expect(createSqliteBackup({ sourcePath, backupPath })).rejects.toThrow(/already exists/);
    await expect(createSqliteBackup({ sourcePath, backupPath, overwrite: true })).resolves.toMatchObject({ quickCheck: 'ok' });
  });

  it('verifies an existing backup file', async () => {
    const { dir, sourcePath } = await createSourceDb();
    const backupPath = path.join(dir, 'backup.sqlite');
    await createSqliteBackup({ sourcePath, backupPath, writeManifest: false });

    await expect(verifySqliteBackup(backupPath)).resolves.toMatchObject({
      backupPath,
      quickCheck: 'ok',
      migrationCount: 1
    });
  });

  it('refuses to back up a source that fails SQLite integrity checks', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-sqlite-backup-bad-source-'));
    const sourcePath = path.join(dir, 'not-a-db.sqlite');
    const backupPath = path.join(dir, 'backup.sqlite');
    await fs.writeFile(sourcePath, 'not sqlite', 'utf8');

    await expect(createSqliteBackup({ sourcePath, backupPath })).rejects.toThrow();
    await expect(fs.stat(backupPath)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
