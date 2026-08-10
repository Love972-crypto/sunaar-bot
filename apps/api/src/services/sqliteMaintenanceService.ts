import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { verifySqliteBackup, type SqliteBackupVerification } from './sqliteBackupService.js';

type SqliteModule = typeof import('node:sqlite');

const require = createRequire(import.meta.url);

export type SqliteIntegrityObject = {
  type: string;
  name: string;
  table: string;
  rootpage: number;
};

export type SqliteIntegrityReport = {
  filePath: string;
  exists: boolean;
  ok: boolean;
  quickCheck: string | null;
  schemaObjectCount: number | null;
  migrationCount: number | null;
  rootPages: number[];
  rootObjects: SqliteIntegrityObject[];
  error: string | null;
};

export type CleanSqlitePrepareResult = {
  targetPath: string;
  migrationsDir: string;
  migrationsApplied: string[];
  verification: SqliteBackupVerification;
};

export async function inspectSqliteIntegrity(filePathInput: string): Promise<SqliteIntegrityReport> {
  const filePath = path.resolve(filePathInput);
  const exists = await fileExists(filePath);
  if (!exists) {
    return {
      filePath,
      exists: false,
      ok: false,
      quickCheck: null,
      schemaObjectCount: null,
      migrationCount: null,
      rootPages: [],
      rootObjects: [],
      error: 'SQLite file does not exist.'
    };
  }

  const { DatabaseSync } = loadSqlite();
  let db: InstanceType<SqliteModule['DatabaseSync']> | null = null;
  try {
    db = new DatabaseSync(filePath);
    const quickCheck = String((db.prepare('PRAGMA quick_check').get() as Record<string, unknown>)?.quick_check ?? '');
    const schemaObjectCount = Number(
      (db.prepare('SELECT count(*) AS count FROM sqlite_schema').get() as Record<string, unknown>)?.count ?? 0
    );
    const migrationCount = readMigrationCount(db);
    const rootPages = quickCheck.toLowerCase() === 'ok' ? [] : extractRootPagesFromQuickCheck(quickCheck);
    return {
      filePath,
      exists: true,
      ok: quickCheck.toLowerCase() === 'ok',
      quickCheck,
      schemaObjectCount,
      migrationCount,
      rootPages,
      rootObjects: rootPages.length ? readRootObjects(db, rootPages) : [],
      error: null
    };
  } catch (error) {
    return {
      filePath,
      exists: true,
      ok: false,
      quickCheck: null,
      schemaObjectCount: null,
      migrationCount: null,
      rootPages: [],
      rootObjects: [],
      error: error instanceof Error ? error.message : String(error)
    };
  } finally {
    db?.close();
  }
}

export async function prepareCleanSqliteDatabase(input: {
  targetPath: string;
  migrationsDir: string;
  overwrite?: boolean;
}): Promise<CleanSqlitePrepareResult> {
  const targetPath = path.resolve(input.targetPath);
  const migrationsDir = path.resolve(input.migrationsDir);
  const overwrite = input.overwrite ?? false;

  await prepareTargetPath(targetPath, overwrite);
  const { DatabaseSync } = loadSqlite();
  let db: InstanceType<SqliteModule['DatabaseSync']> | null = null;
  const migrationsApplied: string[] = [];

  try {
    db = new DatabaseSync(targetPath);
    db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `);

    const files = (await fs.readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();
    for (const file of files) {
      const alreadyApplied = db.prepare('SELECT 1 AS present FROM schema_migrations WHERE filename = ?').get(file);
      if (alreadyApplied) continue;
      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      try {
        db.exec('BEGIN');
        db.exec(sql);
        db.prepare('INSERT INTO schema_migrations(filename) VALUES (?)').run(file);
        db.exec('COMMIT');
        migrationsApplied.push(file);
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  } catch (error) {
    db?.close();
    db = null;
    await removeSqliteFiles(targetPath);
    throw error;
  } finally {
    db?.close();
  }

  return {
    targetPath,
    migrationsDir,
    migrationsApplied,
    verification: await verifySqliteBackup(targetPath)
  };
}

export function extractRootPagesFromQuickCheck(quickCheck: string) {
  return Array.from(new Set(Array.from(quickCheck.matchAll(/\bTree\s+(\d+)\s+page\b/g)).map((match) => Number(match[1])))).sort(
    (a, b) => a - b
  );
}

function readMigrationCount(db: InstanceType<SqliteModule['DatabaseSync']>) {
  const hasMigrations = Boolean(
    (db.prepare("SELECT 1 AS present FROM sqlite_schema WHERE type = 'table' AND name = 'schema_migrations'").get() as
      | Record<string, unknown>
      | undefined)?.present
  );
  if (!hasMigrations) return null;
  return Number((db.prepare('SELECT count(*) AS count FROM schema_migrations').get() as Record<string, unknown>)?.count ?? 0);
}

function readRootObjects(db: InstanceType<SqliteModule['DatabaseSync']>, rootPages: number[]): SqliteIntegrityObject[] {
  if (!rootPages.length) return [];
  const placeholders = rootPages.map(() => '?').join(',');
  return db
    .prepare(`SELECT type, name, tbl_name AS tableName, rootpage FROM sqlite_schema WHERE rootpage IN (${placeholders}) ORDER BY rootpage`)
    .all(...rootPages)
    .map((row) => {
      const record = row as Record<string, unknown>;
      return {
        type: String(record.type),
        name: String(record.name),
        table: String(record.tableName),
        rootpage: Number(record.rootpage)
      };
    });
}

async function prepareTargetPath(targetPath: string, overwrite: boolean) {
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  if (!(await fileExists(targetPath))) return;
  if (!overwrite) throw new Error(`Target SQLite file already exists: ${targetPath}`);
  await removeSqliteFiles(targetPath);
}

async function removeSqliteFiles(targetPath: string) {
  await Promise.all([
    fs.unlink(targetPath).catch(ignoreMissing),
    fs.unlink(`${targetPath}-wal`).catch(ignoreMissing),
    fs.unlink(`${targetPath}-shm`).catch(ignoreMissing)
  ]);
}

async function fileExists(filePath: string) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

function ignoreMissing(error: unknown) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

function loadSqlite() {
  return require('node:sqlite') as SqliteModule;
}
