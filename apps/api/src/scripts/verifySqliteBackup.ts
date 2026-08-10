import path from 'node:path';
import { verifySqliteBackup } from '../services/sqliteBackupService.js';
import { resolveProjectPath } from '../utils/paths.js';

const args = parseArgs(process.argv.slice(2));
const backupPath = path.isAbsolute(args.file) ? args.file : resolveProjectPath(args.file);
try {
  const result = await verifySqliteBackup(backupPath);

  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`SQLite backup verified: ${result.backupPath}`);
    console.log(
      `quick_check=${result.quickCheck} schema_objects=${result.schemaObjectCount} migrations=${result.migrationCount ?? 'n/a'}`
    );
    console.log(`bytes=${result.bytes} sha256=${result.sha256}`);
  }

  if (result.quickCheck.toLowerCase() !== 'ok') {
    process.exitCode = 1;
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (args.json) {
    console.error(JSON.stringify({ accepted: false, error: message, backupPath }, null, 2));
  } else {
    console.error(`SQLite backup verification failed: ${message}`);
  }
  process.exitCode = 1;
}

function parseArgs(argv: string[]) {
  let file = '';
  let json = false;
  for (const arg of argv) {
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (arg.startsWith('--file=')) {
      file = arg.slice('--file='.length);
      continue;
    }
  }
  if (!file) throw new Error('Missing required --file=<backup.sqlite>');
  return { file, json };
}
