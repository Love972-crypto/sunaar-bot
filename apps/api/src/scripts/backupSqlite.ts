import path from 'node:path';
import { config } from '../config.js';
import { createSqliteBackup } from '../services/sqliteBackupService.js';
import { resolveProjectPath } from '../utils/paths.js';

type Args = {
  source?: string;
  out: string;
  overwrite: boolean;
  json: boolean;
  noManifest: boolean;
};

if (config.DATABASE_PROVIDER !== 'sqlite') {
  throw new Error(`SQLite backup only supports DATABASE_PROVIDER=sqlite; current value is ${config.DATABASE_PROVIDER}.`);
}

const args = parseArgs(process.argv.slice(2));
const sourceInput = args.source ?? config.SQLITE_DB_PATH;
const sourcePath = path.isAbsolute(sourceInput) ? sourceInput : resolveProjectPath(sourceInput);
const backupPath = path.isAbsolute(args.out) ? args.out : resolveProjectPath(args.out);

try {
  const result = await createSqliteBackup({
    sourcePath,
    backupPath,
    overwrite: args.overwrite,
    writeManifest: !args.noManifest
  });

  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`SQLite backup created: ${result.backupPath}`);
    console.log(`quick_check=${result.quickCheck} bytes=${result.bytes} sha256=${result.sha256}`);
    if (result.manifestPath) console.log(`manifest=${result.manifestPath}`);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (args.json) {
    console.error(JSON.stringify({ accepted: false, error: message, sourcePath, backupPath }, null, 2));
  } else {
    console.error(`SQLite backup failed: ${message}`);
  }
  process.exitCode = 1;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    out: `output/backups/sunaar-bot-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`,
    overwrite: false,
    json: false,
    noManifest: false
  };
  for (const arg of argv) {
    if (arg.startsWith('--source=')) {
      args.source = arg.slice('--source='.length);
      continue;
    }
    if (arg === '--overwrite') {
      args.overwrite = true;
      continue;
    }
    if (arg === '--json') {
      args.json = true;
      continue;
    }
    if (arg === '--no-manifest') {
      args.noManifest = true;
      continue;
    }
    if (arg.startsWith('--out=')) {
      args.out = arg.slice('--out='.length);
      continue;
    }
  }
  return args;
}
