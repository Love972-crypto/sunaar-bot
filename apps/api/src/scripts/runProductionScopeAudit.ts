import fs from 'node:fs/promises';
import path from 'node:path';
import {
  buildProductionScopeAuditReport,
  renderProductionScopeAuditMarkdown
} from '../services/productionScopeAuditService.js';
import type { LanguageReadinessAuditReport } from '../services/languageReadinessAuditService.js';
import type { ReleaseReadinessAuditReport } from '../services/releaseReadinessAuditService.js';
import { resolveProjectPath } from '../utils/paths.js';

type Args = {
  languageAudit: string;
  dryRunRelease: string;
  liveRelease: string;
  out: string;
  jsonOut: string;
  json: boolean;
};

const args = parseArgs(process.argv.slice(2));
const languageAuditPath = resolveInputPath(args.languageAudit);
const dryRunReleasePath = resolveInputPath(args.dryRunRelease);
const liveReleasePath = resolveInputPath(args.liveRelease);
const outPath = resolveInputPath(args.out);
const jsonOutPath = resolveInputPath(args.jsonOut);

const languageAudit = JSON.parse(await fs.readFile(languageAuditPath, 'utf8')) as LanguageReadinessAuditReport;
const dryRunRelease = JSON.parse(await fs.readFile(dryRunReleasePath, 'utf8')) as ReleaseReadinessAuditReport;
const liveRelease = JSON.parse(await fs.readFile(liveReleasePath, 'utf8')) as ReleaseReadinessAuditReport;

const report = buildProductionScopeAuditReport({
  languageAuditPath,
  dryRunReleasePath,
  liveReleasePath,
  languageAudit,
  dryRunRelease,
  liveRelease
});
const markdown = renderProductionScopeAuditMarkdown(report);

await fs.mkdir(path.dirname(outPath), { recursive: true });
await fs.mkdir(path.dirname(jsonOutPath), { recursive: true });
await fs.writeFile(outPath, markdown);
await fs.writeFile(jsonOutPath, `${JSON.stringify(report, null, 2)}\n`);

if (args.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(markdown);
}
console.log(`Production scope markdown written: ${outPath}`);
console.log(`Production scope JSON written: ${jsonOutPath}`);

if (!report.accepted) {
  process.exitCode = 1;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    languageAudit: 'output/day-20-language-readiness-audit.json',
    dryRunRelease: 'output/day-20-release-readiness-final-default-db-pass.json',
    liveRelease: 'output/day-21-release-readiness-live-blocked.json',
    out: 'output/production-scope-audit.md',
    jsonOut: 'output/production-scope-audit.json',
    json: false
  };

  for (const arg of argv) {
    if (arg === '--json') {
      args.json = true;
      continue;
    }
    if (arg.startsWith('--language-audit=')) {
      args.languageAudit = arg.slice('--language-audit='.length);
      continue;
    }
    if (arg.startsWith('--dry-run-release=')) {
      args.dryRunRelease = arg.slice('--dry-run-release='.length);
      continue;
    }
    if (arg.startsWith('--live-release=')) {
      args.liveRelease = arg.slice('--live-release='.length);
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
  }

  return args;
}

function resolveInputPath(value: string) {
  return path.isAbsolute(value) ? value : resolveProjectPath(value);
}
