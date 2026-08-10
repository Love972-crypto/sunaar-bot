import path from 'node:path';
import {
  auditRegressionEvidenceFile,
  writeRegressionAuditArtifacts
} from '../services/regressionEvidenceAuditService.js';
import { resolveProjectPath } from '../utils/paths.js';

type Args = {
  input: string;
  outBase: string;
};

const args = parseArgs(process.argv.slice(2));
const inputPath = resolvePath(args.input);
const outputBasePath = resolvePath(args.outBase);
const report = await auditRegressionEvidenceFile(inputPath);
const artifacts = await writeRegressionAuditArtifacts(report, outputBasePath);

console.log(
  JSON.stringify(
    {
      input: inputPath,
      total: report.total,
      pass: report.pass,
      fail: report.fail,
      violations: report.violation_count,
      declaredStatusMismatches: report.declared_status_mismatch_count,
      modal22kt10gRate: report.modal_22kt_10g_rate,
      modalRateObservations: report.modal_rate_observation_count,
      discrimination: report.discrimination,
      utf8InputValid: report.utf8_input_valid,
      accepted: report.accepted,
      artifacts
    },
    null,
    2
  )
);

if (!report.accepted) process.exitCode = 1;

function parseArgs(argv: string[]): Args {
  const input = valueFor(argv, '--input=');
  if (!input) throw new Error('Missing required --input=<answers.csv|answers.json>.');
  const outBase = valueFor(argv, '--out-base=') ?? defaultOutputBase(input);
  return { input, outBase };
}

function valueFor(argv: string[], prefix: string) {
  return argv.find((argument) => argument.startsWith(prefix))?.slice(prefix.length);
}

function defaultOutputBase(input: string) {
  const fileName = path.basename(input, path.extname(input));
  return path.join('output', 'regression-audits', `${fileName}-independent-audit`);
}

function resolvePath(value: string) {
  return path.isAbsolute(value) ? value : resolveProjectPath(value);
}
