import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runSqliteCutover } from '../services/sqliteCutoverService.js';

type SqliteModule = typeof import('node:sqlite');

const require = createRequire(import.meta.url);

describe('sqlite cutover service', () => {
  it('plans a cutover without mutating the target database', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-sqlite-cutover-plan-test-'));
    const sourcePath = path.join(dir, 'source.sqlite');
    const targetPath = path.join(dir, 'target.sqlite');
    await createMarkerDb(sourcePath, 'source');
    await createMarkerDb(targetPath, 'target');

    const report = await runSqliteCutover({
      sourcePath,
      targetPath,
      backupDir: path.join(dir, 'backups'),
      now: new Date('2026-07-15T00:00:00.000Z')
    });

    expect(report).toMatchObject({ accepted: true, status: 'planned', execute: false });
    expect(readMarker(targetPath)).toBe('target');
  });

  it('requires explicit API-stopped confirmation before executing', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-sqlite-cutover-confirm-test-'));
    const sourcePath = path.join(dir, 'source.sqlite');
    const targetPath = path.join(dir, 'target.sqlite');
    await createMarkerDb(sourcePath, 'source');
    await createMarkerDb(targetPath, 'target');

    const report = await runSqliteCutover({
      sourcePath,
      targetPath,
      backupDir: path.join(dir, 'backups'),
      execute: true
    });

    expect(report.accepted).toBe(false);
    expect(report.status).toBe('blocked');
    expect(report.blockers.join('\n')).toMatch(/confirm-api-stopped/);
    expect(readMarker(targetPath)).toBe('target');
  });

  it('executes a verified cutover and preserves the previous target as backup', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-sqlite-cutover-execute-test-'));
    const sourcePath = path.join(dir, 'source.sqlite');
    const targetPath = path.join(dir, 'target.sqlite');
    await createMarkerDb(sourcePath, 'source');
    await createMarkerDb(targetPath, 'target');

    const report = await runSqliteCutover({
      sourcePath,
      targetPath,
      backupDir: path.join(dir, 'backups'),
      execute: true,
      confirmApiStopped: true,
      now: new Date('2026-07-15T00:00:00.000Z')
    });

    expect(report).toMatchObject({ accepted: true, status: 'completed' });
    expect(report.targetAfterIntegrity?.ok).toBe(true);
    expect(report.copiedBackupPaths).toContain(report.targetBackupBasePath);
    expect(readMarker(targetPath)).toBe('source');
    expect(readMarker(report.targetBackupBasePath!)).toBe('target');
  });

  it('blocks cutover when the source database is not healthy', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-sqlite-cutover-bad-source-test-'));
    const sourcePath = path.join(dir, 'source.sqlite');
    const targetPath = path.join(dir, 'target.sqlite');
    await fs.writeFile(sourcePath, 'not sqlite', 'utf8');
    await createMarkerDb(targetPath, 'target');

    const report = await runSqliteCutover({
      sourcePath,
      targetPath,
      backupDir: path.join(dir, 'backups'),
      execute: true,
      confirmApiStopped: true
    });

    expect(report.accepted).toBe(false);
    expect(report.status).toBe('blocked');
    expect(report.blockers.join('\n')).toMatch(/Source SQLite integrity is not ok/);
    expect(readMarker(targetPath)).toBe('target');
  });
});

async function createMarkerDb(filePath: string, value: string) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const { DatabaseSync } = require('node:sqlite') as SqliteModule;
  const db = new DatabaseSync(filePath);
  try {
    db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE schema_migrations(filename TEXT PRIMARY KEY);
      INSERT INTO schema_migrations(filename) VALUES ('001_init.sql');
      CREATE TABLE marker(value TEXT NOT NULL);
      INSERT INTO marker(value) VALUES ('${value}');
    `);
  } finally {
    db.close();
  }
}

function readMarker(filePath: string) {
  const { DatabaseSync } = require('node:sqlite') as SqliteModule;
  const db = new DatabaseSync(filePath);
  try {
    return String((db.prepare('SELECT value FROM marker').get() as Record<string, unknown>).value);
  } finally {
    db.close();
  }
}
