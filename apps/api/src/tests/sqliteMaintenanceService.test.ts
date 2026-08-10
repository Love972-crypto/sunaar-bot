import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  extractRootPagesFromQuickCheck,
  inspectSqliteIntegrity,
  prepareCleanSqliteDatabase
} from '../services/sqliteMaintenanceService.js';
import { resolveProjectPath } from '../utils/paths.js';

type SqliteModule = typeof import('node:sqlite');

const require = createRequire(import.meta.url);

describe('sqlite maintenance service', () => {
  it('prepares a clean SQLite database from migrations and verifies it', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-clean-sqlite-test-'));
    const migrationsDir = path.join(dir, 'migrations');
    const targetPath = path.join(dir, 'clean.sqlite');
    await fs.mkdir(migrationsDir);
    await fs.writeFile(path.join(migrationsDir, '001_init.sql'), 'CREATE TABLE items(id TEXT PRIMARY KEY, name TEXT);');
    await fs.writeFile(path.join(migrationsDir, '002_seed.sql'), "INSERT INTO items(id, name) VALUES ('1', 'chain');");

    const result = await prepareCleanSqliteDatabase({ targetPath, migrationsDir });

    expect(result.migrationsApplied).toEqual(['001_init.sql', '002_seed.sql']);
    expect(result.verification.quickCheck).toBe('ok');
    expect(result.verification.migrationCount).toBe(2);

    const { DatabaseSync } = require('node:sqlite') as SqliteModule;
    const db = new DatabaseSync(targetPath);
    try {
      expect((db.prepare('SELECT name FROM items WHERE id = ?').get('1') as any).name).toBe('chain');
    } finally {
      db.close();
    }
  });

  it('refuses to overwrite a clean target unless explicitly allowed', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-clean-sqlite-overwrite-test-'));
    const migrationsDir = path.join(dir, 'migrations');
    const targetPath = path.join(dir, 'clean.sqlite');
    await fs.mkdir(migrationsDir);
    await fs.writeFile(path.join(migrationsDir, '001_init.sql'), 'CREATE TABLE items(id TEXT PRIMARY KEY);');
    await prepareCleanSqliteDatabase({ targetPath, migrationsDir });

    await expect(prepareCleanSqliteDatabase({ targetPath, migrationsDir })).rejects.toThrow(/already exists/);
    await expect(prepareCleanSqliteDatabase({ targetPath, migrationsDir, overwrite: true })).resolves.toMatchObject({
      verification: { quickCheck: 'ok', migrationCount: 1 }
    });
  });

  it('ships query-plan indexes for growing chat history and lead deduplication', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-runtime-index-test-'));
    const targetPath = path.join(dir, 'indexed.sqlite');
    const result = await prepareCleanSqliteDatabase({
      targetPath,
      migrationsDir: resolveProjectPath('apps/api/migrations')
    });

    expect(result.migrationsApplied).toContain('009_chat_runtime_indexes.sql');

    const { DatabaseSync } = require('node:sqlite') as SqliteModule;
    const db = new DatabaseSync(targetPath);
    try {
      const chatPlan = db
        .prepare(
          `EXPLAIN QUERY PLAN
           SELECT role, content
           FROM chat_messages
           WHERE session_id = ?
           ORDER BY created_at DESC
           LIMIT 16`
        )
        .all('qa-session') as Array<{ detail: string }>;
      const leadPlan = db
        .prepare(
          `EXPLAIN QUERY PLAN
           SELECT id
           FROM leads
           WHERE phone = ?
             AND COALESCE(source_channel, CASE WHEN source_page = 'public_chat_instagram_style' THEN 'instagram' ELSE 'public_chat' END) = ?
             AND COALESCE(normalized_intent, '') = ?
           ORDER BY created_at DESC
           LIMIT 1`
        )
        .all('9876543210', 'public_chat', 'callback') as Array<{ detail: string }>;

      expect(chatPlan.map((row) => row.detail).join('\n')).toContain('idx_chat_messages_session_created');
      expect(leadPlan.map((row) => row.detail).join('\n')).toContain('idx_leads_public_dedupe');
    } finally {
      db.close();
    }
  });

  it('reports integrity for healthy and invalid SQLite files', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-sqlite-integrity-test-'));
    const healthyPath = path.join(dir, 'healthy.sqlite');
    const invalidPath = path.join(dir, 'invalid.sqlite');

    const { DatabaseSync } = require('node:sqlite') as SqliteModule;
    const db = new DatabaseSync(healthyPath);
    db.exec("CREATE TABLE schema_migrations(filename TEXT PRIMARY KEY); INSERT INTO schema_migrations(filename) VALUES ('001.sql');");
    db.close();
    await fs.writeFile(invalidPath, 'not sqlite', 'utf8');

    await expect(inspectSqliteIntegrity(healthyPath)).resolves.toMatchObject({
      exists: true,
      ok: true,
      quickCheck: 'ok',
      migrationCount: 1
    });
    await expect(inspectSqliteIntegrity(invalidPath)).resolves.toMatchObject({
      exists: true,
      ok: false
    });
  });

  it('extracts root pages from quick_check output', () => {
    expect(
      extractRootPagesFromQuickCheck(`
        *** in database main ***
        Tree 25 page 12375 cell 89: Offset 96 out of range
        Tree 25 page 12375 cell 74: Offset 35191 out of range
        Tree 31 page 2 cell 1: invalid page number
      `)
    ).toEqual([25, 31]);
  });
});
