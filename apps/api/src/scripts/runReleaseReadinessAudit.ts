import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  buildLanguageReadinessAuditReport,
  type LanguageReadinessAuditReport,
  type TodayQaSummary
} from '../services/languageReadinessAuditService.js';
import type { LiveChannelE2eEvidence } from '../services/liveChannelE2eService.js';
import { buildProductionPreflightReport, type ProductionPreflightTarget } from '../services/productionPreflightService.js';
import {
  computeQaSourceFingerprint,
  verifyArtifactFingerprint,
  type QaIntegrityManifest
} from '../services/qaIntegrityService.js';
import {
  buildReleaseReadinessAuditReport,
  type ReleaseReadinessAuditReport,
  type ReleaseReadinessQaEvidence,
  renderReleaseReadinessAuditMarkdown
} from '../services/releaseReadinessAuditService.js';
import { resolveProjectPath } from '../utils/paths.js';
import { loadProjectEnv } from '../utils/projectEnv.js';
import {
  collectReleaseReadinessPreflightEvidence,
  type ReleaseReadinessPreflightEvidence
} from './releaseReadinessRuntimeEvidence.js';

type Args = {
  target: ProductionPreflightTarget;
  qaSummary: string;
  languageAudit: string;
  liveEvidence: string;
  sqliteDbPath?: string;
  out: string;
  jsonOut: string;
  json: boolean;
};

type RunOptions = {
  env?: Record<string, string | undefined>;
  nodeVersion?: string;
  now?: Date;
  projectRoot?: string;
  logger?: Pick<Console, 'log'>;
  collectPreflightEvidence?: (
    env: Record<string, string | undefined>
  ) => Promise<ReleaseReadinessPreflightEvidence>;
  verifyQaEvidence?: typeof verifyReleaseReadinessQaEvidence;
};

type VerifyQaEvidenceInput = {
  qaSummaryPath: string;
  languageAuditPath: string;
  qaSummary: TodayQaSummary;
  languageAudit: LanguageReadinessAuditReport;
  projectRoot: string;
  now: Date;
};

const REQUIRED_QA_ARTIFACTS = ['questions', 'answersCsv', 'answersJson', 'summary', 'report'] as const;
const MAX_EVIDENCE_AGE_MS = 24 * 60 * 60_000;
const MAX_CLOCK_SKEW_MS = 5 * 60_000;

export async function runReleaseReadinessAudit(
  argv: string[] = process.argv.slice(2),
  options: RunOptions = {}
): Promise<ReleaseReadinessAuditReport> {
  const args = parseArgs(argv);
  const env = { ...(options.env ?? loadProjectEnv()) };
  const logger = options.logger ?? console;
  const projectRoot = options.projectRoot ?? resolveProjectPath('.');
  if (args.sqliteDbPath) env.SQLITE_DB_PATH = args.sqliteDbPath;

  const qaSummaryPath = await resolveReleaseQaSummaryPath(args.qaSummary, projectRoot);
  const languageAuditPath = resolveInputPath(args.languageAudit, projectRoot);
  const qaSummary = JSON.parse(await fs.readFile(qaSummaryPath, 'utf8')) as TodayQaSummary;
  const languageAudit = JSON.parse(await fs.readFile(languageAuditPath, 'utf8')) as LanguageReadinessAuditReport;
  const verifyQaEvidence = options.verifyQaEvidence ?? verifyReleaseReadinessQaEvidence;
  const qaEvidence = await verifyQaEvidence({
    qaSummaryPath,
    languageAuditPath,
    qaSummary,
    languageAudit,
    projectRoot,
    now: options.now ?? new Date()
  });
  const liveEvidencePath = resolveInputPath(args.liveEvidence, projectRoot);
  const liveEvidence = args.target === 'live' ? await readLiveEvidence(liveEvidencePath) : null;
  const collectPreflightEvidence = options.collectPreflightEvidence ?? collectReleaseReadinessPreflightEvidence;
  const evidence = await collectPreflightEvidence(env);
  const preflight = buildProductionPreflightReport({
    target: args.target,
    env,
    nodeVersion: options.nodeVersion,
    now: options.now,
    ...evidence
  });
  const report = buildReleaseReadinessAuditReport({
    target: args.target,
    qaSummaryPath,
    languageAuditPath,
    qaSummary,
    languageAudit,
    qaEvidence,
    preflight,
    liveEvidencePath: args.target === 'live' ? liveEvidencePath : null,
    liveEvidence,
    publicApiOrigin: env.PUBLIC_API_ORIGIN,
    now: options.now
  });
  const markdown = renderReleaseReadinessAuditMarkdown(report);

  const outPath = resolveInputPath(args.out, projectRoot);
  const jsonOutPath = resolveInputPath(args.jsonOut, projectRoot);
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.mkdir(path.dirname(jsonOutPath), { recursive: true });
  await fs.writeFile(outPath, markdown);
  await fs.writeFile(jsonOutPath, `${JSON.stringify(report, null, 2)}\n`);

  logger.log(args.json ? JSON.stringify(report, null, 2) : markdown);
  logger.log(`Release readiness markdown written: ${outPath}`);
  logger.log(`Release readiness JSON written: ${jsonOutPath}`);
  return report;
}

export async function verifyReleaseReadinessQaEvidence(
  input: VerifyQaEvidenceInput
): Promise<ReleaseReadinessQaEvidence> {
  const evidence = emptyQaEvidence(input.now);
  const integrityPath = resolveArtifactPath(input.qaSummary.artifacts?.integrityPath, input.qaSummaryPath);
  evidence.integrityPath = integrityPath;

  let integrity: QaIntegrityManifest | null = null;
  if (integrityPath) {
    try {
      integrity = JSON.parse(await fs.readFile(integrityPath, 'utf8')) as QaIntegrityManifest;
      evidence.integrityPresent = true;
    } catch (error) {
      evidence.error = `Integrity manifest could not be read: ${errorMessage(error)}`;
    }
  }

  if (integrity) {
    evidence.sourceFingerprint = stringValue(integrity.sourceFingerprint?.value);
    evidence.integritySchemaValid = integrity.schemaVersion === 1;
    evidence.integrityRoundMatches =
      nonEmptyString(input.qaSummary.round) && integrity.round === input.qaSummary.round;
    evidence.integrityQaSchemaMatches =
      (input.qaSummary.qaSchemaVersion ?? 0) >= 7 &&
      integrity.qaSchemaVersion === input.qaSummary.qaSchemaVersion;
    evidence.integrityBindingsMatch =
      sourceFingerprintMatches(integrity, input.qaSummary) &&
      integrity.generatorSha256 === input.qaSummary.generatorSha256 &&
      integrity.casePlanSha256 === input.qaSummary.casePlanSha256;

    const declaredSummaryPath = resolveArtifactPath(input.qaSummary.artifacts?.summaryPath, input.qaSummaryPath);
    const manifestSummary = integrity.artifacts?.summary;
    evidence.summaryPathBound =
      Boolean(declaredSummaryPath && manifestSummary?.path) &&
      samePath(declaredSummaryPath!, input.qaSummaryPath) &&
      samePath(manifestSummary!.path, input.qaSummaryPath);

    if (manifestSummary?.path && evidence.summaryPathBound) {
      evidence.summarySha256 = stringValue(manifestSummary.sha256);
      try {
        evidence.summaryArtifactValid = (await verifyArtifactFingerprint(manifestSummary)).valid;
      } catch {
        evidence.summaryArtifactValid = false;
      }
    }

    const artifacts = integrity.artifacts && typeof integrity.artifacts === 'object' ? integrity.artifacts : {};
    const artifactNames = Object.keys(artifacts);
    const requiredArtifactsPresent = REQUIRED_QA_ARTIFACTS.every((name) => Boolean(artifacts[name]));
    const requiredArtifactPathsBound = qaArtifactPathsAreBound(
      input.qaSummary,
      input.qaSummaryPath,
      artifacts
    );
    const artifactVerifications = await Promise.all(
      artifactNames.map(async (name) => {
        try {
          return (await verifyArtifactFingerprint(artifacts[name])).valid;
        } catch {
          return false;
        }
      })
    );
    evidence.allArtifactsValid =
      requiredArtifactsPresent &&
      requiredArtifactPathsBound &&
      artifactNames.length > 0 &&
      artifactVerifications.every(Boolean);

    evidence.qaSummaryFresh = isFreshTimestamp(input.qaSummary.generated_at, input.now);
    evidence.integrityFresh = isFreshTimestamp(integrity.generatedAt, input.now);
    evidence.languageAuditFresh = isFreshTimestamp(input.languageAudit.generatedAt, input.now);
    evidence.evidenceChronologyValid = timestampsAreOrdered(
      input.qaSummary.generated_at,
      integrity.generatedAt,
      input.languageAudit.generatedAt
    );
    evidence.languageSummaryPathMatches = samePath(input.languageAudit.summaryPath, input.qaSummaryPath);
    evidence.languageIntegrityPathMatches = Boolean(
      input.languageAudit.integrityPath && samePath(input.languageAudit.integrityPath, integrityPath!)
    );
    evidence.languageRoundMatches =
      nonEmptyString(input.qaSummary.round) &&
      input.languageAudit.qaRound === input.qaSummary.round &&
      integrity.round === input.qaSummary.round;

    try {
      const currentSource = await computeQaSourceFingerprint(input.projectRoot);
      evidence.currentSourceFingerprintMatches = currentSource.value === integrity.sourceFingerprint?.value;
    } catch (error) {
      evidence.error = appendError(evidence.error, `Current source fingerprint failed: ${errorMessage(error)}`);
    }
  }

  try {
    const languageAuditTimestamp = parseTimestamp(input.languageAudit.generatedAt);
    const recomputedLanguageAudit = await buildLanguageReadinessAuditReport({
      summaryPath: input.qaSummaryPath,
      minTotalRows: 100_000,
      minRowsPerLanguage: 500,
      now: languageAuditTimestamp === null ? input.now : new Date(languageAuditTimestamp),
      projectRoot: input.projectRoot,
      verifyCurrentSource: false
    });
    evidence.languageAuditExactMatch =
      JSON.stringify(comparableLanguageAudit(recomputedLanguageAudit)) ===
      JSON.stringify(comparableLanguageAudit(input.languageAudit));
    evidence.languageAuditRecomputedAccepted = recomputedLanguageAudit.accepted;
    evidence.independentlyRegradedRows = recomputedLanguageAudit.independentlyRegradedRows;
    evidence.independentRegradeVerified =
      recomputedLanguageAudit.independentlyRegradedRows === input.qaSummary.total &&
      requiredLanguageCheckPassed(recomputedLanguageAudit, 'evidence.rows.count') &&
      requiredLanguageCheckPassed(recomputedLanguageAudit, 'evidence.rows.sequence') &&
      requiredLanguageCheckPassed(recomputedLanguageAudit, 'evidence.rows.verdict_counts') &&
      requiredLanguageCheckPassed(recomputedLanguageAudit, 'evidence.rows.independent_regrade') &&
      requiredLanguageCheckPassed(recomputedLanguageAudit, 'evidence.rows.full_path');
  } catch (error) {
    evidence.error = appendError(evidence.error, `Language audit recomputation failed: ${errorMessage(error)}`);
  }

  return evidence;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const report = await runReleaseReadinessAudit();
  if (!report.accepted) process.exitCode = 1;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    target: 'dry_run',
    qaSummary: 'latest',
    languageAudit: 'output/day-18-language-readiness-audit.json',
    liveEvidence: 'output/live-channel-e2e-evidence.json',
    out: 'output/release-readiness-audit.md',
    jsonOut: 'output/release-readiness-audit.json',
    json: false
  };

  for (const arg of argv) {
    if (arg === '--json') {
      args.json = true;
      continue;
    }
    if (arg.startsWith('--target=')) {
      const target = arg.slice('--target='.length);
      if (target !== 'dry_run' && target !== 'live') throw new Error(`Invalid --target value '${target}'.`);
      args.target = target;
      continue;
    }
    if (arg.startsWith('--qa-summary=')) {
      args.qaSummary = arg.slice('--qa-summary='.length);
      continue;
    }
    if (arg.startsWith('--language-audit=')) {
      args.languageAudit = arg.slice('--language-audit='.length);
      continue;
    }
    if (arg.startsWith('--live-evidence=')) {
      args.liveEvidence = arg.slice('--live-evidence='.length);
      continue;
    }
    if (arg.startsWith('--sqlite-db-path=')) {
      args.sqliteDbPath = arg.slice('--sqlite-db-path='.length);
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

function resolveInputPath(value: string, projectRoot: string = resolveProjectPath('.')) {
  return path.isAbsolute(value) ? value : path.resolve(projectRoot, value);
}

export async function resolveReleaseQaSummaryPath(
  value: string,
  projectRoot: string = resolveProjectPath('.'),
  minTotal = 100_000
) {
  if (value !== 'latest') return resolveInputPath(value, projectRoot);

  const directory = path.resolve(projectRoot, 'output/self-stress');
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
      // Explicit paths still surface malformed evidence; auto-discovery only considers valid JSON.
    }
  }

  throw new Error(
    `No schema-7 QA summary with at least ${minTotal} rows was found in ${directory}. Run the 100k QA gate first or pass --qa-summary=<path>.`
  );
}

function resolveArtifactPath(value: string | undefined, summaryPath: string) {
  if (!value) return null;
  return path.isAbsolute(value) ? path.resolve(value) : path.resolve(path.dirname(summaryPath), value);
}

function emptyQaEvidence(now: Date): ReleaseReadinessQaEvidence {
  return {
    verifiedAt: now.toISOString(),
    integrityPath: null,
    summarySha256: null,
    sourceFingerprint: null,
    integrityPresent: false,
    integritySchemaValid: false,
    integrityRoundMatches: false,
    integrityQaSchemaMatches: false,
    integrityBindingsMatch: false,
    summaryPathBound: false,
    summaryArtifactValid: false,
    allArtifactsValid: false,
    qaSummaryFresh: false,
    integrityFresh: false,
    languageAuditFresh: false,
    evidenceChronologyValid: false,
    languageSummaryPathMatches: false,
    languageIntegrityPathMatches: false,
    languageRoundMatches: false,
    languageAuditExactMatch: false,
    languageAuditRecomputedAccepted: false,
    independentRegradeVerified: false,
    independentlyRegradedRows: 0,
    currentSourceFingerprintMatches: false,
    error: null
  };
}

function sourceFingerprintMatches(integrity: QaIntegrityManifest, summary: TodayQaSummary) {
  const left = integrity.sourceFingerprint;
  const right = summary.sourceFingerprint;
  return Boolean(
    left &&
      right &&
      left.algorithm === 'sha256' &&
      right.algorithm === 'sha256' &&
      left.value === right.value &&
      left.fileCount === right.fileCount &&
      JSON.stringify(left.files) === JSON.stringify(right.files)
  );
}

function qaArtifactPathsAreBound(
  summary: TodayQaSummary,
  summaryPath: string,
  artifacts: QaIntegrityManifest['artifacts']
) {
  const summaryArtifactPaths: Record<(typeof REQUIRED_QA_ARTIFACTS)[number], string | undefined> = {
    questions: summary.artifacts?.questionsPath,
    answersCsv: summary.artifacts?.csvPath,
    answersJson: summary.artifacts?.jsonPath,
    summary: summary.artifacts?.summaryPath,
    report: summary.artifacts?.reportPath
  };
  return REQUIRED_QA_ARTIFACTS.every((name) => {
    const declaredPath = resolveArtifactPath(summaryArtifactPaths[name], summaryPath);
    return Boolean(declaredPath && artifacts[name]?.path && samePath(declaredPath, artifacts[name].path));
  });
}

function comparableLanguageAudit(report: LanguageReadinessAuditReport) {
  return {
    ...report,
    checks: report.checks.filter((check) => check.id !== 'evidence.source_current')
  };
}

function requiredLanguageCheckPassed(report: LanguageReadinessAuditReport, id: string) {
  return report.checks.some((check) => check.id === id && check.status === 'pass');
}

function isFreshTimestamp(value: string | undefined, now: Date) {
  const timestamp = parseTimestamp(value);
  if (timestamp === null) return false;
  const ageMs = now.getTime() - timestamp;
  return ageMs >= -MAX_CLOCK_SKEW_MS && ageMs <= MAX_EVIDENCE_AGE_MS;
}

function timestampsAreOrdered(qaGeneratedAt: string | undefined, integrityGeneratedAt: string, languageGeneratedAt: string) {
  const qa = parseTimestamp(qaGeneratedAt);
  const integrity = parseTimestamp(integrityGeneratedAt);
  const language = parseTimestamp(languageGeneratedAt);
  return qa !== null && integrity !== null && language !== null && integrity >= qa && language >= integrity;
}

function parseTimestamp(value: string | undefined) {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function samePath(left: string | null | undefined, right: string | null | undefined) {
  if (!left || !right) return false;
  const leftPath = path.resolve(left);
  const rightPath = path.resolve(right);
  return process.platform === 'win32'
    ? leftPath.toLowerCase() === rightPath.toLowerCase()
    : leftPath === rightPath;
}

function nonEmptyString(value: string | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function stringValue(value: unknown) {
  return typeof value === 'string' && value.length ? value : null;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function appendError(existing: string | null | undefined, next: string) {
  return existing ? `${existing}; ${next}` : next;
}

async function readLiveEvidence(filePath: string): Promise<LiveChannelE2eEvidence | null> {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8')) as LiveChannelE2eEvidence;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}
