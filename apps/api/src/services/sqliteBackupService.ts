import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

type SqliteModule = typeof import('node:sqlite');

const require = createRequire(import.meta.url);

export type SqliteBackupOptions = {
  sourcePath: string;
  backupPath: string;
  overwrite?: boolean;
  writeManifest?: boolean;
};

export type SqliteBackupVerification = {
  backupPath: string;
  quickCheck: string;
  schemaObjectCount: number;
  migrationCount: number | null;
  bytes: number;
  sha256: string;
};

export type SqliteBackupResult = SqliteBackupVerification & {
  sourcePath: string;
  sourceQuickCheck: string;
  createdAt: string;
  manifestPath: string | null;
};

export async function createSqliteBackup(options: SqliteBackupOptions): Promise<SqliteBackupResult> {
  const sourcePath = path.resolve(options.sourcePath);
  const backupPath = path.resolve(options.backupPath);
  const overwrite = options.overwrite ?? false;

  if (sourcePath === backupPath) {
    throw new Error('Backup path must be different from source SQLite path.');
  }
  await assertFileExists(sourcePath, 'Source SQLite database does not exist.');
  await prepareBackupPath(backupPath, overwrite);

  const { DatabaseSync } = loadSqlite();
  let sourceQuickCheck = '';
  const sourceDb = new DatabaseSync(sourcePath);
  try {
    sourceQuickCheck = readQuickCheck(sourceDb);
    if (sourceQuickCheck.toLowerCase() !== 'ok') {
      throw new Error(`Source SQLite quick_check failed: ${sourceQuickCheck}`);
    }
    sourceDb.exec('PRAGMA wal_checkpoint(PASSIVE);');
    sourceDb.exec(`VACUUM INTO '${escapeSqliteString(backupPath)}';`);
  } catch (error) {
    await fsp.unlink(backupPath).catch(() => {});
    throw error;
  } finally {
    sourceDb.close();
  }

  const verification = await verifySqliteBackup(backupPath);
  if (verification.quickCheck.toLowerCase() !== 'ok') {
    throw new Error(`Backup quick_check failed: ${verification.quickCheck}`);
  }

  let manifestPath: string | null = null;
  const createdAt = new Date().toISOString();
  if (options.writeManifest ?? true) {
    manifestPath = `${backupPath}.manifest.json`;
    await fsp.writeFile(
      manifestPath,
      `${JSON.stringify({ createdAt, sourcePath, ...verification }, null, 2)}\n`,
      'utf8'
    );
  }

  return {
    sourcePath,
    sourceQuickCheck,
    createdAt,
    manifestPath,
    ...verification
  };
}

export async function verifySqliteBackup(backupPathInput: string): Promise<SqliteBackupVerification> {
  const backupPath = path.resolve(backupPathInput);
  await assertFileExists(backupPath, 'SQLite backup file does not exist.');

  const { DatabaseSync } = loadSqlite();
  const db = new DatabaseSync(backupPath);
  try {
    const quickCheck = readQuickCheck(db);
    const schemaObjectCount = Number(
      (db.prepare('SELECT count(*) AS count FROM sqlite_schema').get() as Record<string, unknown>)?.count ?? 0
    );
    const hasMigrations = Boolean(
      (db.prepare("SELECT 1 AS present FROM sqlite_schema WHERE type = 'table' AND name = 'schema_migrations'").get() as
        | Record<string, unknown>
        | undefined)?.present
    );
    const migrationCount = hasMigrations
      ? Number((db.prepare('SELECT count(*) AS count FROM schema_migrations').get() as Record<string, unknown>)?.count ?? 0)
      : null;
    const stat = await fsp.stat(backupPath);
    return {
      backupPath,
      quickCheck,
      schemaObjectCount,
      migrationCount,
      bytes: stat.size,
      sha256: await sha256File(backupPath)
    };
  } finally {
    db.close();
  }
}

async function prepareBackupPath(backupPath: string, overwrite: boolean) {
  await fsp.mkdir(path.dirname(backupPath), { recursive: true });
  try {
    await fsp.stat(backupPath);
    if (!overwrite) {
      throw new Error(`Backup file already exists: ${backupPath}`);
    }
    await fsp.unlink(backupPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

async function assertFileExists(filePath: string, message: string) {
  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) throw new Error(message);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(message);
    throw error;
  }
}

function escapeSqliteString(value: string) {
  return value.replaceAll("'", "''");
}

function loadSqlite() {
  return require('node:sqlite') as SqliteModule;
}

function readQuickCheck(db: InstanceType<SqliteModule['DatabaseSync']>) {
  return String((db.prepare('PRAGMA quick_check').get() as Record<string, unknown>)?.quick_check ?? '');
}

async function sha256File(filePath: string) {
  const hash = crypto.createHash('sha256');
  await new Promise<void>((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', resolve);
  });
  return hash.digest('hex');
}
