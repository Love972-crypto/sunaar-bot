import fs from 'node:fs/promises';
import path from 'node:path';
import { inspectSqliteIntegrity, type SqliteIntegrityReport } from './sqliteMaintenanceService.js';

export type SqliteCutoverStatus = 'planned' | 'completed' | 'blocked' | 'rolled_back';

export type SqliteCutoverReport = {
  generatedAt: string;
  accepted: boolean;
  execute: boolean;
  status: SqliteCutoverStatus;
  sourcePath: string;
  targetPath: string;
  backupDir: string;
  sourceIntegrity: SqliteIntegrityReport;
  targetBeforeIntegrity: SqliteIntegrityReport;
  targetAfterIntegrity: SqliteIntegrityReport | null;
  rollbackIntegrity: SqliteIntegrityReport | null;
  targetBackupBasePath: string | null;
  copiedBackupPaths: string[];
  copiedSourcePaths: string[];
  blockers: string[];
};

export type SqliteCutoverOptions = {
  sourcePath: string;
  targetPath: string;
  backupDir: string;
  execute?: boolean;
  confirmApiStopped?: boolean;
  now?: Date;
};

export async function runSqliteCutover(options: SqliteCutoverOptions): Promise<SqliteCutoverReport> {
  const execute = options.execute ?? false;
  const sourcePath = path.resolve(options.sourcePath);
  const targetPath = path.resolve(options.targetPath);
  const backupDir = path.resolve(options.backupDir);
  const generatedAt = (options.now ?? new Date()).toISOString();

  const sourceIntegrity = await inspectSqliteIntegrity(sourcePath);
  const targetBeforeIntegrity = await inspectSqliteIntegrity(targetPath);
  const blockers = buildCutoverBlockers({
    sourcePath,
    targetPath,
    execute,
    confirmApiStopped: options.confirmApiStopped ?? false,
    sourceIntegrity
  });

  const baseReport = {
    generatedAt,
    execute,
    sourcePath,
    targetPath,
    backupDir,
    sourceIntegrity,
    targetBeforeIntegrity,
    targetAfterIntegrity: null,
    rollbackIntegrity: null,
    targetBackupBasePath: null,
    copiedBackupPaths: [],
    copiedSourcePaths: [],
    blockers
  };

  if (blockers.length > 0) {
    return { ...baseReport, accepted: false, status: 'blocked' };
  }

  if (!execute) {
    return { ...baseReport, accepted: true, status: 'planned' };
  }

  await fs.mkdir(backupDir, { recursive: true });
  const targetBackupBasePath = targetBeforeIntegrity.exists
    ? path.join(backupDir, `${path.basename(targetPath)}.before-cutover-${safeTimestamp(generatedAt)}`)
    : null;
  const copiedBackupPaths = targetBackupBasePath ? await copySqliteFamily(targetPath, targetBackupBasePath, true) : [];

  await removeSqliteFamily(targetPath);
  const copiedSourcePaths = await copySqliteFamily(sourcePath, targetPath, true);
  const targetAfterIntegrity = await inspectSqliteIntegrity(targetPath);

  if (targetAfterIntegrity.ok) {
    return {
      ...baseReport,
      accepted: true,
      status: 'completed',
      targetAfterIntegrity,
      targetBackupBasePath,
      copiedBackupPaths,
      copiedSourcePaths
    };
  }

  await removeSqliteFamily(targetPath);
  let rollbackIntegrity: SqliteIntegrityReport | null = null;
  if (targetBackupBasePath) {
    await copySqliteFamily(targetBackupBasePath, targetPath, true);
    rollbackIntegrity = await inspectSqliteIntegrity(targetPath);
  }

  return {
    ...baseReport,
    accepted: false,
    status: 'rolled_back',
    targetAfterIntegrity,
    rollbackIntegrity,
    targetBackupBasePath,
    copiedBackupPaths,
    copiedSourcePaths,
    blockers: [
      `Cutover target failed SQLite integrity after copy: ${targetAfterIntegrity.error ?? targetAfterIntegrity.quickCheck ?? 'unknown error'}`,
      rollbackIntegrity
        ? `Rollback attempted from ${targetBackupBasePath}; rollback integrity ok=${rollbackIntegrity.ok}.`
        : 'No previous target database existed, so rollback was not available.'
    ]
  };
}

function buildCutoverBlockers(input: {
  sourcePath: string;
  targetPath: string;
  execute: boolean;
  confirmApiStopped: boolean;
  sourceIntegrity: SqliteIntegrityReport;
}) {
  const blockers: string[] = [];
  if (input.sourcePath === input.targetPath) {
    blockers.push('Source and target SQLite paths are the same; refusing self-cutover.');
  }
  if (!input.sourceIntegrity.exists) {
    blockers.push(`Source SQLite file does not exist: ${input.sourcePath}`);
  } else if (!input.sourceIntegrity.ok) {
    blockers.push(
      `Source SQLite integrity is not ok: ${input.sourceIntegrity.error ?? input.sourceIntegrity.quickCheck ?? 'unknown error'}`
    );
  }
  if (input.execute && !input.confirmApiStopped) {
    blockers.push('Execution requires --confirm-api-stopped so the live SQLite file is not replaced while the API is running.');
  }
  return blockers;
}

async function copySqliteFamily(sourceBasePath: string, targetBasePath: string, requireMain: boolean) {
  await fs.mkdir(path.dirname(targetBasePath), { recursive: true });
  const copied: string[] = [];
  const pairs = [
    [sourceBasePath, targetBasePath],
    [`${sourceBasePath}-wal`, `${targetBasePath}-wal`],
    [`${sourceBasePath}-shm`, `${targetBasePath}-shm`]
  ];

  for (const [source, target] of pairs) {
    if (!(await fileExists(source))) {
      if (requireMain && source === sourceBasePath) throw new Error(`SQLite file does not exist: ${source}`);
      continue;
    }
    await fs.copyFile(source, target);
    copied.push(target);
  }
  return copied;
}

async function removeSqliteFamily(basePath: string) {
  await Promise.all([
    fs.unlink(basePath).catch(ignoreMissing),
    fs.unlink(`${basePath}-wal`).catch(ignoreMissing),
    fs.unlink(`${basePath}-shm`).catch(ignoreMissing)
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

function safeTimestamp(value: string) {
  return value.replace(/[:.]/g, '-');
}
