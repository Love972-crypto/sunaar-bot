import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'csv-parse';
import { hashLearningText, normalizeLearningText, redactLearningText } from './learningPrivacyService.js';
import { resolveProjectPath } from '../utils/paths.js';

export interface TrustedLearningTextSample {
  id: string;
  text: string;
  textHash: string;
  label: string;
  stratum?: string;
}

export interface LearningDatasetStats {
  rowsRead: number;
  passRows: number;
  acceptedRows: number;
  routeAssertedRows: number;
  redactedRows: number;
  duplicateRows: number;
  conflictingRows: number;
  excludedRows: number;
  selectedRows: number;
  labels: Record<string, number>;
  strata: Record<string, Record<string, number>>;
}

export interface AcceptedQaSummary {
  qaSchemaVersion: number;
  round: string;
  total: number;
  completed: number;
  pass: number;
  bug: number;
  review: number;
  accepted: boolean;
  fatalError?: string | null;
  sourceStable: boolean;
  sourceFingerprint?: { value?: string };
  artifacts?: { csvPath?: string };
  artifactSha256?: { answersCsv?: string };
  semanticContracts?: {
    planned?: number;
    pass?: number;
    missing?: number;
  };
  independentAudit?: {
    accepted?: boolean;
    total?: number;
    fail?: number;
    violations?: number;
    semanticContractViolations?: number;
    silentAgreementViolations?: number;
    discrimination?: {
      passed?: boolean;
      known_bad_fixtures?: { passed?: boolean };
    };
  };
}

export interface LearningEvidenceRow {
  no?: string;
  category?: string;
  question?: string;
  status?: string;
  reasons?: string;
  route?: string;
  expected_route?: string;
  customer_language?: string;
  expected_language?: string;
  expected_customer_language?: string;
}

const excludedRoutes = new Set([
  'qa_harness_error',
  'rag_fallback',
  'low_confidence_fallback',
  'customer_kb_hybrid',
  'exact_customer_kb',
  'public_template_brain_unclassified'
]);

export async function loadTrustedLearningDataset(options: {
  summaryPath: string;
  maxPerLabel?: number;
  minPerLabel?: number;
  minimumTotal?: number;
}) {
  const summaryPath = resolveInputPath(options.summaryPath);
  const summary = JSON.parse(await fsp.readFile(summaryPath, 'utf8')) as AcceptedQaSummary;
  validateAcceptedQaSummary(summary, { minimumTotal: options.minimumTotal ?? 1 });
  const csvPath = resolveEvidenceCsvPath(summary.artifacts?.csvPath);
  const expectedDigest = summary.artifactSha256?.answersCsv?.toLowerCase();
  if (!expectedDigest || !/^[0-9a-f]{64}$/.test(expectedDigest)) {
    throw new Error('Accepted QA summary is missing a valid answers CSV SHA-256 digest.');
  }
  const actualDigest = await sha256File(csvPath);
  if (actualDigest !== expectedDigest) {
    throw new Error(`QA answers CSV digest mismatch: expected ${expectedDigest}, received ${actualDigest}.`);
  }

  const selector = createTrustedLearningSelector({
    maxPerLabel: options.maxPerLabel ?? 40,
    minPerLabel: options.minPerLabel ?? 10
  });
  const parser = fs.createReadStream(csvPath).pipe(
    parse({
      columns: true,
      bom: true,
      skip_empty_lines: true,
      relax_column_count: false
    })
  );
  for await (const row of parser) selector.add(row as LearningEvidenceRow);
  const selected = selector.finish();
  return {
    summary: {
      path: summaryPath,
      round: summary.round,
      schemaVersion: summary.qaSchemaVersion,
      sourceFingerprint: summary.sourceFingerprint?.value ?? null,
      csvPath,
      csvSha256: actualDigest
    },
    ...selected
  };
}

export function validateAcceptedQaSummary(summary: AcceptedQaSummary, options: { minimumTotal?: number } = {}) {
  const failures: string[] = [];
  const minimumTotal = Math.max(1, Math.trunc(options.minimumTotal ?? 1));
  if (summary.qaSchemaVersion < 7) failures.push(`schema ${summary.qaSchemaVersion} is older than 7`);
  if (!summary.accepted) failures.push('accepted is not true');
  if (summary.total <= 0 || summary.completed !== summary.total) failures.push('run is incomplete');
  if (summary.total < minimumTotal) failures.push(`total ${summary.total} is below required ${minimumTotal}`);
  if (summary.pass !== summary.total) failures.push('pass does not equal total');
  if (summary.bug !== 0) failures.push(`bug is ${summary.bug}`);
  if (summary.review !== 0) failures.push(`review is ${summary.review}`);
  if (!summary.sourceStable) failures.push('source is not stable');
  if (summary.fatalError) failures.push(`fatal error: ${summary.fatalError}`);
  if (
    summary.semanticContracts?.planned !== summary.total ||
    summary.semanticContracts?.pass !== summary.total ||
    summary.semanticContracts?.missing !== 0
  ) {
    failures.push('independent semantic contracts do not cover every QA row');
  }
  if (
    summary.independentAudit?.accepted !== true ||
    summary.independentAudit?.total !== summary.total ||
    summary.independentAudit?.fail !== 0 ||
    summary.independentAudit?.violations !== 0 ||
    summary.independentAudit?.semanticContractViolations !== 0 ||
    summary.independentAudit?.silentAgreementViolations !== 0 ||
    summary.independentAudit?.discrimination?.passed !== true ||
    summary.independentAudit?.discrimination?.known_bad_fixtures?.passed !== true
  ) {
    failures.push('independent audit or known-bad discrimination is not clean');
  }
  if (failures.length) throw new Error(`QA evidence is not trusted for learning: ${failures.join('; ')}.`);
}

export function selectTrustedLearningRows(
  rows: LearningEvidenceRow[],
  options: { maxPerLabel: number; minPerLabel: number }
) {
  const selector = createTrustedLearningSelector(options);
  for (const row of rows) selector.add(row);
  return selector.finish();
}

function createTrustedLearningSelector(options: { maxPerLabel: number; minPerLabel: number }) {
  if (options.minPerLabel < 10) throw new Error('Learning labels require at least 10 rows for three-way evaluation.');
  if (options.maxPerLabel < options.minPerLabel) throw new Error('maxPerLabel must be greater than or equal to minPerLabel.');

  const stats: LearningDatasetStats = {
    rowsRead: 0,
    passRows: 0,
    acceptedRows: 0,
    routeAssertedRows: 0,
    redactedRows: 0,
    duplicateRows: 0,
    conflictingRows: 0,
    excludedRows: 0,
    selectedRows: 0,
    labels: {},
    strata: {}
  };
  const byText = new Map<string, TrustedLearningTextSample>();
  const conflicted = new Set<string>();

  function add(row: LearningEvidenceRow) {
    stats.rowsRead += 1;
    if (row.status !== 'PASS') {
      stats.excludedRows += 1;
      return;
    }
    stats.passRows += 1;
    const route = row.route?.trim() ?? '';
    const question = row.question?.trim() ?? '';
    if (!question || question.length > 2000 || !/^[a-z][a-z0-9_]{1,79}$/.test(route) || excludedRoutes.has(route)) {
      stats.excludedRows += 1;
      return;
    }
    const expectedRoute = row.expected_route?.trim();
    if (expectedRoute) {
      let matches = false;
      try {
        matches = new RegExp(`^(?:${expectedRoute})$`).test(route);
      } catch {
        stats.excludedRows += 1;
        return;
      }
      if (!matches) {
        stats.excludedRows += 1;
        return;
      }
      stats.routeAssertedRows += 1;
    }

    const redacted = redactLearningText(question);
    if (!redacted.text) {
      stats.excludedRows += 1;
      return;
    }
    if (redacted.redactions.length) stats.redactedRows += 1;
    const normalized = normalizeLearningText(redacted.text);
    const textHash = hashLearningText(normalized);
    if (conflicted.has(textHash)) {
      stats.conflictingRows += 1;
      return;
    }
    const previous = byText.get(textHash);
    if (previous) {
      if (previous.label !== route) {
        byText.delete(textHash);
        conflicted.add(textHash);
        stats.conflictingRows += 1;
      } else {
        stats.duplicateRows += 1;
      }
      return;
    }
    byText.set(textHash, {
      id: `qa-${textHash.slice(0, 24)}`,
      text: redacted.text,
      textHash,
      label: route,
      stratum: learningTextStratum(
        redacted.text,
        row.expected_language ?? row.expected_customer_language ?? row.customer_language,
        row.category
      )
    });
    stats.acceptedRows += 1;
  }

  function finish() {
    const grouped = new Map<string, TrustedLearningTextSample[]>();
    for (const sample of byText.values()) {
      const group = grouped.get(sample.label) ?? [];
      group.push(sample);
      grouped.set(sample.label, group);
    }
    const samples: TrustedLearningTextSample[] = [];
    for (const [label, group] of [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (group.length < options.minPerLabel) continue;
      const selected = selectStratifiedSamples(group, options.maxPerLabel);
      stats.labels[label] = selected.length;
      stats.strata[label] = countStrata(selected);
      samples.push(...selected);
    }
    stats.selectedRows = samples.length;
    if (Object.keys(stats.labels).length < 2) {
      throw new Error('Trusted QA evidence did not contain at least two sufficiently represented routes.');
    }
    return { samples, stats };
  }

  return { add, finish };
}

async function sha256File(filePath: string) {
  const hash = crypto.createHash('sha256');
  await new Promise<void>((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.once('error', reject);
    stream.once('end', resolve);
  });
  return hash.digest('hex');
}

function resolveInputPath(value: string) {
  return path.isAbsolute(value) ? path.resolve(value) : resolveProjectPath(value);
}

function resolveEvidenceCsvPath(value: string | undefined) {
  if (!value) throw new Error('Accepted QA summary is missing artifacts.csvPath.');
  const resolved = resolveInputPath(value);
  const allowedRoot = resolveProjectPath('output/self-stress');
  if (resolved !== allowedRoot && !resolved.startsWith(`${allowedRoot}${path.sep}`)) {
    throw new Error(`QA answers CSV must stay under ${allowedRoot}.`);
  }
  return resolved;
}

function stableSelectionKey(sample: TrustedLearningTextSample) {
  return crypto.createHash('sha256').update(`sunaar-learning-selection-v1|${sample.label}|${sample.textHash}`).digest('hex');
}

export function learningTextStratum(text: string, language?: string | null, category?: string | null) {
  const normalizedLanguage = language?.trim().toLowerCase();
  const safeLanguage = normalizedLanguage && /^[a-z]{2,12}(?:-[a-z0-9]{2,12})?$/.test(normalizedLanguage)
    ? normalizedLanguage
    : 'und';
  const normalizedCategory = category?.trim().toLowerCase();
  const safeCategory = normalizedCategory && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(normalizedCategory)
    ? normalizedCategory
    : 'uncategorized';
  return `${safeLanguage}:${learningScript(text)}:${safeCategory}`;
}

function selectStratifiedSamples(group: TrustedLearningTextSample[], maximum: number) {
  const queues = new Map<string, TrustedLearningTextSample[]>();
  for (const sample of group) {
    const stratum = sample.stratum ?? learningTextStratum(sample.text);
    const queue = queues.get(stratum) ?? [];
    queue.push(sample);
    queues.set(stratum, queue);
  }
  const orderedQueues = [...queues.entries()]
    .map(([stratum, samples]) => ({
      stratum,
      samples: samples.slice().sort((left, right) => stableSelectionKey(left).localeCompare(stableSelectionKey(right)))
    }))
    .sort((left, right) => stableStratumKey(group[0].label, left.stratum).localeCompare(stableStratumKey(group[0].label, right.stratum)));
  const selected: TrustedLearningTextSample[] = [];
  for (let depth = 0; selected.length < maximum; depth += 1) {
    let added = false;
    for (const queue of orderedQueues) {
      const sample = queue.samples[depth];
      if (!sample) continue;
      selected.push(sample);
      added = true;
      if (selected.length === maximum) break;
    }
    if (!added) break;
  }
  return selected;
}

function countStrata(samples: TrustedLearningTextSample[]) {
  const counts: Record<string, number> = {};
  for (const sample of samples) {
    const stratum = sample.stratum ?? learningTextStratum(sample.text);
    counts[stratum] = (counts[stratum] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([left], [right]) => left.localeCompare(right)));
}

function stableStratumKey(label: string, stratum: string) {
  return crypto.createHash('sha256').update(`sunaar-learning-stratum-v1|${label}|${stratum}`).digest('hex');
}

function learningScript(text: string) {
  if (/[\u0A00-\u0A7F]/u.test(text)) return 'gurmukhi';
  if (/[\u0900-\u097F]/u.test(text)) return 'devanagari';
  if (/[\u0980-\u09FF]/u.test(text)) return 'bengali';
  if (/[\u0A80-\u0AFF]/u.test(text)) return 'gujarati';
  if (/[\u0B00-\u0B7F]/u.test(text)) return 'odia';
  if (/[\u0B80-\u0BFF]/u.test(text)) return 'tamil';
  if (/[\u0C00-\u0C7F]/u.test(text)) return 'telugu';
  if (/[\u0C80-\u0CFF]/u.test(text)) return 'kannada';
  if (/[\u0D00-\u0D7F]/u.test(text)) return 'malayalam';
  if (/[\u0600-\u06FF\u0750-\u077F]/u.test(text)) return 'arabic';
  if (/[\uABC0-\uABFF]/u.test(text)) return 'meetei';
  if (/[\u1C50-\u1C7F]/u.test(text)) return 'ol_chiki';
  return 'latin';
}
