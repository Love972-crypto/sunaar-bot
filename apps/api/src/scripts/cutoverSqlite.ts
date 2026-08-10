import path from 'node:path';
import { config } from '../config.js';
import { runSqliteCutover } from '../services/sqliteCutoverService.js';
import { resolveProjectPath } from '../utils/paths.js';

type Args = {
  source: string;
  target: string;
  backupDir: string;
  execute: boolean;
  confirmApiStopped: boolean;
  json: boolean;
};

if (config.DATABASE_PROVIDER !== 'sqlite') {
  throw new Error(`SQLite cutover only supports DATABASE_PROVIDER=sqlite; current value is ${config.DATABASE_PROVIDER}.`);
}

const args = parseArgs(process.argv.slice(2));
const report = await runSqliteCutover({
  sourcePath: resolveInputPath(args.source),
  targetPath: resolveInputPath(args.target),
  backupDir: resolveInputPath(args.backupDir),
  execute: args.execute,
  confirmApiStopped: args.confirmApiStopped
});

if (args.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`SQLite cutover ${report.status}: accepted=${report.accepted} execute=${report.execute}`);
  console.log(`source=${report.sourcePath}`);
  console.log(`target=${report.targetPath}`);
  console.log(`backup_dir=${report.backupDir}`);
  console.log(`source_quick_check=${report.sourceIntegrity.quickCheck ?? report.sourceIntegrity.error ?? 'n/a'}`);
  console.log(`target_before_ok=${report.targetBeforeIntegrity.ok}`);
  if (report.targetAfterIntegrity) console.log(`target_after_ok=${report.targetAfterIntegrity.ok}`);
  if (report.targetBackupBasePath) console.log(`target_backup_base=${report.targetBackupBasePath}`);
  for (const blocker of report.blockers) {
    console.log(`BLOCKER: ${blocker}`);
  }
}

if (!report.accepted) {
  process.exitCode = 1;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    source: '',
    target: config.SQLITE_DB_PATH,
    backupDir: 'output/backups/cutovers',
    execute: false,
    confirmApiStopped: false,
    json: false
  };

  for (const arg of argv) {
    if (arg.startsWith('--source=')) {
      args.source = arg.slice('--source='.length);
      continue;
    }
    if (arg.startsWith('--target=')) {
      args.target = arg.slice('--target='.length);
      continue;
    }
    if (arg.startsWith('--backup-dir=')) {
      args.backupDir = arg.slice('--backup-dir='.length);
      continue;
    }
    if (arg === '--execute') {
      args.execute = true;
      continue;
    }
    if (arg === '--confirm-api-stopped') {
      args.confirmApiStopped = true;
      continue;
    }
    if (arg === '--json') {
      args.json = true;
      continue;
    }
  }

  if (!args.source) {
    throw new Error('Missing required --source=<verified-clean-or-recovered.sqlite>');
  }
  return args;
}

function resolveInputPath(value: string) {
  return path.isAbsolute(value) ? value : resolveProjectPath(value);
}
