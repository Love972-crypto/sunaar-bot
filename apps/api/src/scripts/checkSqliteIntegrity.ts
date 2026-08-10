import path from 'node:path';
import { config } from '../config.js';
import { inspectSqliteIntegrity } from '../services/sqliteMaintenanceService.js';
import { resolveProjectPath } from '../utils/paths.js';

const args = parseArgs(process.argv.slice(2));
const filePath = path.isAbsolute(args.file) ? args.file : resolveProjectPath(args.file);
const report = await inspectSqliteIntegrity(filePath);

if (args.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`SQLite integrity: ${report.ok ? 'ok' : 'failed'}`);
  console.log(`file=${report.filePath}`);
  console.log(`exists=${report.exists}`);
  console.log(`quick_check=${report.quickCheck ?? 'n/a'}`);
  console.log(`schema_objects=${report.schemaObjectCount ?? 'n/a'} migrations=${report.migrationCount ?? 'n/a'}`);
  if (report.rootObjects.length) {
    console.log('root_objects=');
    for (const item of report.rootObjects) {
      console.log(`- rootpage=${item.rootpage} type=${item.type} name=${item.name} table=${item.table}`);
    }
  }
  if (report.error) console.log(`error=${report.error}`);
}

if (!report.ok) {
  process.exitCode = 1;
}

function parseArgs(argv: string[]) {
  let file = config.SQLITE_DB_PATH;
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
  return { file, json };
}
