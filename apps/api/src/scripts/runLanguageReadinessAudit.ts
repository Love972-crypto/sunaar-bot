import fs from 'node:fs/promises';
import path from 'node:path';
import {
  buildLanguageReadinessAuditReport,
  renderLanguageReadinessAuditMarkdown
} from '../services/languageReadinessAuditService.js';
import { resolveProjectPath } from '../utils/paths.js';

type Args = {
  summary: string;
  out: string;
  jsonOut: string;
  minLanguageRows: number;
  minTotal: number;
  json: boolean;
};

const args = parseArgs(process.argv.slice(2));
const summaryPath = await resolveSummaryPath(args.summary, args.minTotal);
const outPath = resolveInputPath(args.out);
const jsonOutPath = resolveInputPath(args.jsonOut);

const report = await buildLanguageReadinessAuditReport({
  summaryPath,
  minRowsPerLanguage: args.minLanguageRows,
  minTotalRows: args.minTotal
});
const markdown = renderLanguageReadinessAuditMarkdown(report);

await fs.mkdir(path.dirname(outPath), { recursive: true });
await fs.mkdir(path.dirname(jsonOutPath), { recursive: true });
await fs.writeFile(outPath, markdown, 'utf8');
await fs.writeFile(jsonOutPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

if (args.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(markdown);
}
console.log(`Language readiness markdown written: ${outPath}`);
console.log(`Language readiness JSON written: ${jsonOutPath}`);

if (!report.accepted) {
  process.exitCode = 1;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    summary: 'latest',
    out: 'output/day-18-language-readiness-audit.md',
    jsonOut: 'output/day-18-language-readiness-audit.json',
    minLanguageRows: 500,
    minTotal: 100_000,
    json: false
  };

  for (const arg of argv) {
    if (arg === '--json') {
      args.json = true;
      continue;
    }
    if (arg.startsWith('--summary=')) {
      args.summary = arg.slice('--summary='.length);
      continue;
    }
    if (arg.startsWith('--out=')) {
      args.out = arg.slice('--out='.length);
      continue;
    }
    if (arg.startsWith('--json-out=')) {
      args.jsonOut = arg.slice('--json-out='.length);
      continue;
    }
    if (arg.startsWith('--min-language-rows=')) {
      args.minLanguageRows = parsePositiveInt(arg.slice('--min-language-rows='.length), 'min-language-rows');
      continue;
    }
    if (arg.startsWith('--min-total=')) {
      args.minTotal = parsePositiveInt(arg.slice('--min-total='.length), 'min-total');
      continue;
    }
  }

  return args;
}

function parsePositiveInt(value: string, name: string) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`Invalid --${name} value '${value}'.`);
  return parsed;
}

function resolveInputPath(value: string) {
  return path.isAbsolute(value) ? value : resolveProjectPath(value);
}

async function resolveSummaryPath(value: string, minTotal: number) {
  if (value !== 'latest') return resolveInputPath(value);

  const directory = resolveProjectPath('output/self-stress');
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const candidates = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('-summary.json'))
      .map(async (entry) => {
        const filePath = path.join(directory, entry.name);
        const stat = await fs.stat(filePath);
        return { filePath, mtimeMs: stat.mtimeMs };
      })
  );

  candidates.sort((left, right) => right.mtimeMs - left.mtimeMs);
  for (const candidate of candidates) {
    try {
      const summary = JSON.parse(await fs.readFile(candidate.filePath, 'utf8')) as {
        qaSchemaVersion?: number;
        total?: number;
      };
      if ((summary.qaSchemaVersion ?? 0) >= 7 && (summary.total ?? 0) >= minTotal) {
        return candidate.filePath;
      }
    } catch {
      // A malformed summary is not eligible evidence; the explicit path mode still reports it directly.
    }
  }

  throw new Error(
    `No schema-7 QA summary with at least ${minTotal} rows was found in ${directory}. Run the 100k QA gate first or pass --summary=<path>.`
  );
}
