import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { prepareCleanSqliteDatabase } from '../services/sqliteMaintenanceService.js';
import { resolveProjectPath } from '../utils/paths.js';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(moduleDir, '../../migrations');
const args = parseArgs(process.argv.slice(2));
const targetPath = path.isAbsolute(args.out) ? path.resolve(args.out) : resolveProjectPath(args.out);
const configuredDbPath = resolveProjectPath(config.SQLITE_DB_PATH);

if (targetPath === configuredDbPath) {
  throw new Error('Refusing to prepare a clean DB directly on SQLITE_DB_PATH. Use a side-by-side output path first.');
}

try {
  const result = await prepareCleanSqliteDatabase({
    targetPath,
    migrationsDir,
    overwrite: args.overwrite
  });
  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`Clean SQLite DB prepared: ${result.targetPath}`);
    console.log(`migrations_applied=${result.migrationsApplied.length} migration_count=${result.verification.migrationCount ?? 'n/a'}`);
    console.log(`quick_check=${result.verification.quickCheck} bytes=${result.verification.bytes} sha256=${result.verification.sha256}`);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (args.json) {
    console.error(JSON.stringify({ accepted: false, error: message, targetPath }, null, 2));
  } else {
    console.error(`Clean SQLite DB preparation failed: ${message}`);
  }
  process.exitCode = 1;
}

function parseArgs(argv: string[]) {
  let out = `output/backups/clean-sunaar-bot-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`;
  let overwrite = false;
  let json = false;
  for (const arg of argv) {
    if (arg === '--overwrite') {
      overwrite = true;
      continue;
    }
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (arg.startsWith('--out=')) {
      out = arg.slice('--out='.length);
      continue;
    }
  }
  return { out, overwrite, json };
}
