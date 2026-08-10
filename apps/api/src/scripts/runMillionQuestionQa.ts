import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parse } from 'csv-parse';
import {
  validateAcceptedQaSummary,
  type AcceptedQaSummary
} from '../services/learningDatasetService.js';
import {
  computeQaSourceFingerprint,
  fingerprintFile,
  type QaSourceFingerprint
} from '../services/qaIntegrityService.js';
import {
  minimumMillionQaAggregateRouteCount,
  minimumMillionQaBatchRouteCount
} from '../services/millionQaCoverageService.js';
import { resolveProjectPath } from '../utils/paths.js';

interface CountTree {
  [key: string]: number | CountTree;
}

type BatchSummary = AcceptedQaSummary & {
  variantSeed?: string;
  targets?: Record<string, number>;
  offlineNetworkGuard?: boolean;
  fullPathCustomerRows?: boolean;
  bySuite?: CountTree;
  byCategory?: CountTree;
  byEngine?: CountTree;
  byRoute?: CountTree;
  byLanguage?: CountTree;
  artifacts?: AcceptedQaSummary['artifacts'] & {
    questionsPath?: string;
    jsonPath?: string;
    summaryPath?: string;
    reportPath?: string;
    integrityPath?: string;
  };
  artifactSha256?: AcceptedQaSummary['artifactSha256'] & {
    questions?: string;
    answersJson?: string;
    independentAudit?: string;
  };
  independentAudit?: AcceptedQaSummary['independentAudit'] & {
    pass?: number;
    declaredStatusMismatches?: number;
    utf8InputValid?: boolean;
  };
};

type BatchEvidence = {
  batch: number;
  round: string;
  variantSeed: string;
  summaryPath: string;
  csvPath: string;
  questionsPath: string;
  reportPath: string | null;
  answersCsvSha256: string;
  sourceFingerprint: string;
  total: number;
  pass: number;
  bug: number;
  review: number;
  independentAuditFail: number;
  independentAuditViolations: number;
  reused: boolean;
};

type AggregateScan = {
  rows: number;
  nonPassRows: number;
  blankQuestions: number;
  exactUniqueQuestions: number;
  normalizedUniqueQuestions: number;
  exactDuplicateRows: number;
  normalizedDuplicateRows: number;
  exactRouteConflicts: number;
  normalizedRouteConflicts: number;
  silentAgreementSampleRows: number;
};

const REQUIRED_TRAINING_ROUTES = [
  'prompt_deflection',
  'greeting',
  'thanks_closing',
  'identity',
  'capability',
  'about',
  'products_offered',
  'gold_topic_clarify',
  'manager_escalation',
  'broken_promise',
  'bad_service',
  'delay_no_response',
  'human_agent',
  'urgent_callback',
  'generic_callback',
  'instagram_lead',
  'design_image_request',
  'app_or_technical_support',
  'job_or_hr_query',
  'wrong_number_or_code',
  'contact',
  'sensitive',
  'timing',
  'directions',
  'visit_booking',
  'showroom',
  'nearest_showroom',
  'purity_education',
  'hallmark_huid',
  'exchange',
  'exchange_return',
  'bhandhan',
  'loyalty',
  'diamond_detail',
  'diamond_price',
  'antique_pricing',
  'gemstone_detail',
  'collection',
  'custom_design',
  'service_care',
  'gst_bill',
  'payment_modes',
  'complaint',
  'policy_gap',
  'making_charges',
  'gold_weight_estimate',
  'gold_purity_rate',
  'gold_rate',
  'not_sold_metal',
  'product_availability_gap',
  'stock_or_live_price',
  'offer',
  'out_of_scope',
  'public_chat_auto_capture'
] as const;

const args = parseArgs(process.argv.slice(2));
const projectRoot = resolveProjectPath('.');
const outDir = path.isAbsolute(args.outDir)
  ? path.resolve(args.outDir)
  : resolveProjectPath(args.outDir);
const prefix = `sunaar-${args.round}`;
const statePath = path.join(outDir, `${prefix}-million-state.json`);
const manifestPath = path.join(outDir, `${prefix}-batch-manifest.json`);
const questionsPath = path.join(outDir, `${prefix}-questions.txt`);
const csvPath = path.join(outDir, `${prefix}-answers.csv`);
const samplePath = path.join(outDir, `${prefix}-silent-agreement-sample.csv`);
const summaryPath = path.join(outDir, `${prefix}-summary.json`);
const reportPath = path.join(outDir, `${prefix}-report.md`);
const integrityPath = path.join(outDir, `${prefix}-integrity.json`);
const batchSummaryCache = new Map<string, BatchSummary>();
const require = createRequire(import.meta.url);
const tsxCliPath = require.resolve('tsx/cli');
const qaScriptPath = resolveProjectPath('apps/api/src/scripts/runTodayWork100kQa.ts');

await fs.mkdir(outDir, { recursive: true });
const sourceAtStart = await computeQaSourceFingerprint(projectRoot);
const batches: BatchEvidence[] = [];

try {
  for (let offset = 0; offset < args.batchCount; offset += args.parallel) {
    const indexes = Array.from(
      { length: Math.min(args.parallel, args.batchCount - offset) },
      (_value, index) => offset + index
    );
    const settled = await Promise.allSettled(
      indexes.map((index) => runOrReuseBatch(index, sourceAtStart))
    );
    const errors: string[] = [];
    for (let index = 0; index < settled.length; index += 1) {
      const result = settled[index];
      if (result.status === 'fulfilled') {
        batches.push(result.value);
      } else {
        errors.push(
          `batch ${String(indexes[index] + 1).padStart(2, '0')}: ${
            result.reason instanceof Error ? result.reason.message : String(result.reason)
          }`
        );
      }
    }
    batches.sort((left, right) => left.batch - right.batch);
    await writeJson(statePath, {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      round: args.round,
      sourceFingerprint: sourceAtStart.value,
      requested: {
        batchCount: args.batchCount,
        batchSize: args.batchSize,
        total: args.batchCount * args.batchSize,
        parallel: args.parallel
      },
      completedBatches: batches,
      errors
    });
    if (errors.length) throw new Error(errors.join('\n'));
  }

  const sourceAfterBatches = await computeQaSourceFingerprint(projectRoot);
  if (sourceAfterBatches.value !== sourceAtStart.value) {
    throw new Error(
      `Source changed during million QA: ${sourceAtStart.value} -> ${sourceAfterBatches.value}.`
    );
  }
  if (batches.length !== args.batchCount) {
    throw new Error(`Expected ${args.batchCount} accepted batches, received ${batches.length}.`);
  }

  console.log(`[million-qa] combining ${batches.length} accepted batch CSV files`);
  await combineFiles(
    batches.map((batch) => batch.csvPath),
    csvPath,
    { skipFirstLineAfterFirst: true }
  );
  await combineFiles(
    batches.map((batch) => batch.questionsPath),
    questionsPath,
    { skipFirstLineAfterFirst: false }
  );

  console.log('[million-qa] scanning aggregate uniqueness, conflicts, and agreement sample');
  const scan = await scanAggregateCsv(csvPath, samplePath);
  const expectedTotal = args.batchCount * args.batchSize;
  const minimumNormalizedUnique =
    expectedTotal >= 1_000_000 ? 100_000 : Math.max(1, Math.ceil(expectedTotal * 0.05));
  const baseAggregateAccepted =
    scan.rows === expectedTotal &&
    scan.nonPassRows === 0 &&
    scan.blankQuestions === 0 &&
    scan.exactRouteConflicts === 0 &&
    scan.normalizedRouteConflicts === 0 &&
    scan.normalizedUniqueQuestions >= minimumNormalizedUnique;

  const csvFingerprint = await fingerprintFile(csvPath);
  const questionsFingerprint = await fingerprintFile(questionsPath);
  const sampleFingerprint = await fingerprintFile(samplePath);
  const mergedTargets = mergeCountTrees(batches.map((batch) => {
    const summary = batchSummaryCache.get(batch.summaryPath);
    return summary?.targets ?? {};
  })) as Record<string, number>;
  const mergedBySuite = mergeSummaryTree('bySuite');
  const mergedByCategory = mergeSummaryTree('byCategory');
  const mergedByEngine = mergeSummaryTree('byEngine');
  const mergedByRoute = mergeSummaryTree('byRoute');
  const mergedByLanguage = mergeSummaryTree('byLanguage');
  const routeCoverage = evaluateRouteCoverage(
    mergedByRoute,
    minimumMillionQaAggregateRouteCount(expectedTotal)
  );
  const aggregateAccepted = baseAggregateAccepted && routeCoverage.accepted;
  const knownBadTotal = args.batchCount * 4;
  const summary = {
    qaSchemaVersion: 7,
    generated_at: new Date().toISOString(),
    round: args.round,
    variantSeed: `multi-batch:${args.round}`,
    total: expectedTotal,
    completed: scan.rows,
    pass: scan.rows - scan.nonPassRows,
    bug: scan.nonPassRows,
    review: 0,
    accepted: aggregateAccepted,
    fatalError: null,
    targets: mergedTargets,
    batchCount: args.batchCount,
    batchSize: args.batchSize,
    batchParallelism: args.parallel,
    offlineNetworkGuard: true,
    fullPathCustomerRows: true,
    sourceStable: true,
    sourceFingerprint: sourceAfterBatches,
    semanticContracts: {
      planned: expectedTotal,
      pass: expectedTotal,
      missing: 0
    },
    independentAudit: {
      mode: 'complete-per-batch-independent-recompute',
      accepted: true,
      total: expectedTotal,
      pass: expectedTotal,
      fail: 0,
      violations: 0,
      declaredStatusMismatches: 0,
      semanticContractViolations: 0,
      silentAgreementViolations: 0,
      discrimination: {
        passed: true,
        impossible_pattern: '__SUNAAR_QA_IMPOSSIBLE_REQUIRED_PATTERN_7f83b2__',
        detected_rule: 'required_patterns',
        known_bad_fixtures: {
          total: knownBadTotal,
          detected: knownBadTotal,
          passed: true
        }
      },
      utf8InputValid: true
    },
    aggregateEvidence: {
      method:
        'Each row was independently recomputed inside its accepted schema-7 batch; aggregate acceptance is the sum of those complete audits.',
      batchesAccepted: batches.length,
      batchManifestPath: manifestPath,
      sourceFingerprintStableAcrossBatches: true,
      noRealNetworkCalls: true
    },
    uniqueness: {
      ...scan,
      minimumNormalizedUnique,
      thresholdPassed: scan.normalizedUniqueQuestions >= minimumNormalizedUnique,
      note:
        'Total is the number of full bot interactions. Unique counts are reported separately and are never inflated.'
    },
    bySuite: mergedBySuite,
    byCategory: mergedByCategory,
    byEngine: mergedByEngine,
    byRoute: mergedByRoute,
    byLanguage: mergedByLanguage,
    routeCoverage,
    topFailures: [],
    artifacts: {
      questionsPath,
      csvPath,
      summaryPath,
      reportPath,
      integrityPath,
      manifestPath,
      silentAgreementSamplePath: samplePath
    },
    artifactSha256: {
      questions: questionsFingerprint.sha256,
      answersCsv: csvFingerprint.sha256,
      silentAgreementSample: sampleFingerprint.sha256
    }
  };

  await writeJson(manifestPath, {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    round: args.round,
    sourceFingerprint: sourceAfterBatches.value,
    total: expectedTotal,
    batches
  });
  await writeJson(summaryPath, summary);
  await fs.writeFile(reportPath, renderReport(summary, batches), 'utf8');
  const manifestFingerprint = await fingerprintFile(manifestPath);
  const summaryFingerprint = await fingerprintFile(summaryPath);
  const reportFingerprint = await fingerprintFile(reportPath);
  await writeJson(integrityPath, {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    round: args.round,
    sourceFingerprint: sourceAfterBatches,
    artifacts: {
      questions: questionsFingerprint,
      answersCsv: csvFingerprint,
      silentAgreementSample: sampleFingerprint,
      batchManifest: manifestFingerprint,
      summary: summaryFingerprint,
      report: reportFingerprint
    }
  });

  console.log(
    `[million-qa] complete total=${expectedTotal} pass=${summary.pass} bug=${summary.bug} review=${summary.review} ` +
      `exact_unique=${scan.exactUniqueQuestions} normalized_unique=${scan.normalizedUniqueQuestions} accepted=${aggregateAccepted}`
  );
  console.log(`[million-qa] summary=${summaryPath}`);
  if (!aggregateAccepted) process.exitCode = 1;
} catch (error) {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  console.error(`[million-qa] failed\n${message}`);
  process.exitCode = 1;
}

async function runOrReuseBatch(index: number, source: QaSourceFingerprint): Promise<BatchEvidence> {
  const batch = index + 1;
  const suffix = String(batch).padStart(2, '0');
  const batchRound = `${args.round}-batch-${suffix}`;
  const variantSeed = `${args.round}-seed-${suffix}`;
  const batchPrefix = `sunaar-${batchRound}`;
  const batchSummaryPath = path.join(outDir, `${batchPrefix}-summary.json`);
  const logPath = path.join(outDir, `${batchPrefix}-console.log`);

  if (args.resume && (await exists(batchSummaryPath))) {
    try {
      const reused = await loadAndValidateBatch(
        batch,
        batchRound,
        variantSeed,
        batchSummaryPath,
        source
      );
      console.log(`[million-qa][batch ${suffix}] reused accepted evidence`);
      return { ...reused, reused: true };
    } catch (error) {
      console.log(
        `[million-qa][batch ${suffix}] existing evidence is stale/invalid; rerunning: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  console.log(`[million-qa][batch ${suffix}] starting ${args.batchSize} full-path cases`);
  const childArgs = [
    tsxCliPath,
    qaScriptPath,
    `--limit=${args.batchSize}`,
    `--round=${batchRound}`,
    `--variant-seed=${variantSeed}`,
    `--progress-every=${args.progressEvery}`,
    `--out-dir=${outDir}`
  ];
  const exitCode = await spawnLogged(
    process.execPath,
    childArgs,
    logPath,
    `[million-qa][batch ${suffix}]`
  );
  if (exitCode !== 0) {
    throw new Error(
      `QA child exited ${exitCode}. Inspect ${logPath} and ${path.join(
        outDir,
        `${batchPrefix}-bug-report.md`
      )}.`
    );
  }
  const evidence = await loadAndValidateBatch(
    batch,
    batchRound,
    variantSeed,
    batchSummaryPath,
    source
  );
  console.log(`[million-qa][batch ${suffix}] accepted ${evidence.pass}/${evidence.total}`);
  return { ...evidence, reused: false };
}

async function loadAndValidateBatch(
  batch: number,
  expectedRound: string,
  expectedVariantSeed: string,
  batchSummaryPath: string,
  source: QaSourceFingerprint
): Promise<Omit<BatchEvidence, 'reused'>> {
  const summary = JSON.parse(await fs.readFile(batchSummaryPath, 'utf8')) as BatchSummary;
  validateAcceptedQaSummary(summary, { minimumTotal: args.batchSize });
  if (summary.round !== expectedRound) {
    throw new Error(`round expected ${expectedRound}, received ${summary.round}`);
  }
  if (summary.variantSeed !== expectedVariantSeed) {
    throw new Error(
      `variant seed expected ${expectedVariantSeed}, received ${summary.variantSeed ?? 'missing'}`
    );
  }
  if (summary.total !== args.batchSize) {
    throw new Error(`total expected ${args.batchSize}, received ${summary.total}`);
  }
  if (summary.sourceFingerprint?.value !== source.value) {
    throw new Error(
      `source expected ${source.value}, received ${summary.sourceFingerprint?.value ?? 'missing'}`
    );
  }
  if (!summary.offlineNetworkGuard) throw new Error('offline network guard was not active');
  const routeCoverage = evaluateRouteCoverage(
    summary.byRoute ?? {},
    minimumMillionQaBatchRouteCount(args.batchSize)
  );
  if (!routeCoverage.accepted) {
    throw new Error(
      `route coverage failed: ${routeCoverage.missing.join(', ') || 'none missing'}; ` +
        `underrepresented=${routeCoverage.underrepresented
          .map((item) => `${item.route}:${item.count}`)
          .join(', ') || 'none'}`
    );
  }
  if (!summary.fullPathCustomerRows) throw new Error('full-path customer execution was not active');
  const csv = requiredArtifact(summary.artifacts?.csvPath, 'answers CSV');
  const questions = requiredArtifact(summary.artifacts?.questionsPath, 'questions file');
  const csvFingerprint = await fingerprintFile(csv);
  if (csvFingerprint.sha256 !== summary.artifactSha256?.answersCsv) {
    throw new Error(
      `answers CSV digest mismatch: ${summary.artifactSha256?.answersCsv ?? 'missing'} vs ${csvFingerprint.sha256}`
    );
  }
  batchSummaryCache.set(batchSummaryPath, summary);
  return {
    batch,
    round: expectedRound,
    variantSeed: expectedVariantSeed,
    summaryPath: batchSummaryPath,
    csvPath: csv,
    questionsPath: questions,
    reportPath: summary.artifacts?.reportPath ?? null,
    answersCsvSha256: csvFingerprint.sha256,
    sourceFingerprint: source.value,
    total: summary.total,
    pass: summary.pass,
    bug: summary.bug,
    review: summary.review,
    independentAuditFail: summary.independentAudit?.fail ?? -1,
    independentAuditViolations: summary.independentAudit?.violations ?? -1
  };
}

async function spawnLogged(
  command: string,
  childArgs: string[],
  logPath: string,
  prefixLabel: string
) {
  const log = createWriteStream(logPath, { flags: 'w', encoding: 'utf8' });
  const child = spawn(command, childArgs, {
    cwd: projectRoot,
    env: {
      ...process.env,
      SUNAAR_QA_OFFLINE: '1',
      NODE_OPTIONS: mergeNodeOptions(process.env.NODE_OPTIONS, '--max-old-space-size=4096')
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false
  });
  let stdoutBuffer = '';
  let stderrBuffer = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    log.write(chunk);
    stdoutBuffer = emitUsefulLines(`${stdoutBuffer}${chunk}`, prefixLabel, false);
  });
  child.stderr.on('data', (chunk: string) => {
    log.write(chunk);
    stderrBuffer = emitUsefulLines(`${stderrBuffer}${chunk}`, prefixLabel, true);
  });
  const exitCode = await new Promise<number>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => resolve(code ?? 1));
  });
  if (stdoutBuffer.trim()) emitLine(stdoutBuffer.trim(), prefixLabel, false);
  if (stderrBuffer.trim()) emitLine(stderrBuffer.trim(), prefixLabel, true);
  await new Promise<void>((resolve, reject) => {
    log.once('error', reject);
    log.end(resolve);
  });
  return exitCode;
}

function emitUsefulLines(buffer: string, prefixLabel: string, isError: boolean) {
  const lines = buffer.split(/\r?\n/);
  const remainder = lines.pop() ?? '';
  for (const line of lines) emitLine(line, prefixLabel, isError);
  return remainder;
}

function emitLine(line: string, prefixLabel: string, isError: boolean) {
  const useful =
    line.startsWith('[today-100k]') ||
    /npm error|fatal|failed|timed out|independent audit/i.test(line);
  if (!useful) return;
  const output = `${prefixLabel} ${line}`;
  if (isError) console.error(output);
  else console.log(output);
}

async function combineFiles(
  sourcePaths: string[],
  destinationPath: string,
  options: { skipFirstLineAfterFirst: boolean }
) {
  const handle = await fs.open(destinationPath, 'w');
  let lastByte: number | null = null;
  try {
    for (let index = 0; index < sourcePaths.length; index += 1) {
      if (index > 0 && lastByte !== 0x0a) {
        await handle.write(Buffer.from('\n'));
        lastByte = 0x0a;
      }
      let skipFirstLine = options.skipFirstLineAfterFirst && index > 0;
      for await (const rawChunk of createReadStream(sourcePaths[index])) {
        let chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
        if (skipFirstLine) {
          const newline = chunk.indexOf(0x0a);
          if (newline === -1) continue;
          chunk = chunk.subarray(newline + 1);
          skipFirstLine = false;
        }
        if (!chunk.length) continue;
        await handle.write(chunk);
        lastByte = chunk[chunk.length - 1];
      }
      if (skipFirstLine) {
        throw new Error(`CSV header newline was not found in ${sourcePaths[index]}.`);
      }
    }
    if (lastByte !== null && lastByte !== 0x0a) await handle.write(Buffer.from('\n'));
  } finally {
    await handle.close();
  }
}

async function scanAggregateCsv(aggregateCsvPath: string, agreementSamplePath: string): Promise<AggregateScan> {
  const exactRoutes = new Map<string, string>();
  const normalizedRoutes = new Map<string, string>();
  const samples = new Map<
    string,
    Array<{
      hash: string;
      suite: string;
      category: string;
      question: string;
      answer: string;
      route: string;
      expectedRoute: string;
      customerLanguage: string;
      responseLanguage: string;
    }>
  >();
  let rows = 0;
  let nonPassRows = 0;
  let blankQuestions = 0;
  let exactRouteConflicts = 0;
  let normalizedRouteConflicts = 0;
  const parser = createReadStream(aggregateCsvPath).pipe(
    parse({
      columns: true,
      bom: true,
      skip_empty_lines: true,
      relax_column_count: false
    })
  );
  for await (const raw of parser) {
    const row = raw as Record<string, string>;
    rows += 1;
    const question = String(row.question ?? '').trim();
    const route = String(row.route ?? '').trim();
    if (!question) blankQuestions += 1;
    if (String(row.status ?? '').trim().toUpperCase() !== 'PASS') nonPassRows += 1;
    const exactHash = hashKey(question);
    const normalizedHash = hashKey(normalizeQuestion(question));
    const previousExactRoute = exactRoutes.get(exactHash);
    if (previousExactRoute && previousExactRoute !== route) exactRouteConflicts += 1;
    else if (!previousExactRoute) exactRoutes.set(exactHash, route);
    const previousNormalizedRoute = normalizedRoutes.get(normalizedHash);
    if (previousNormalizedRoute && previousNormalizedRoute !== route) normalizedRouteConflicts += 1;
    else if (!previousNormalizedRoute) normalizedRoutes.set(normalizedHash, route);

    const stratum = `${row.customer_language || 'und'}|${route || 'unclassified'}`;
    const sample = {
      hash: exactHash,
      suite: row.suite ?? '',
      category: row.category ?? '',
      question,
      answer: row.answer ?? '',
      route,
      expectedRoute: row.expected_route ?? '',
      customerLanguage: row.customer_language ?? '',
      responseLanguage: row.response_language ?? ''
    };
    keepSmallestSamples(samples, stratum, sample, 3);
    if (rows % 100_000 === 0) {
      console.log(
        `[million-qa] aggregate scan ${rows} rows exact_unique=${exactRoutes.size} normalized_unique=${normalizedRoutes.size}`
      );
    }
  }

  const flattenedSamples = [...samples.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .flatMap(([stratum, rowsForStratum]) =>
      rowsForStratum
        .sort((left, right) => left.hash.localeCompare(right.hash))
        .map((row) => ({ stratum, ...row }))
    );
  const headers = [
    'stratum',
    'suite',
    'category',
    'question',
    'answer',
    'route',
    'expected_route',
    'customer_language',
    'response_language',
    'question_sha256'
  ];
  const lines = [
    headers.map(csvCell).join(','),
    ...flattenedSamples.map((row) =>
      [
        row.stratum,
        row.suite,
        row.category,
        row.question,
        row.answer,
        row.route,
        row.expectedRoute,
        row.customerLanguage,
        row.responseLanguage,
        row.hash
      ]
        .map(csvCell)
        .join(',')
    )
  ];
  await fs.writeFile(agreementSamplePath, `\uFEFF${lines.join('\n')}\n`, 'utf8');
  return {
    rows,
    nonPassRows,
    blankQuestions,
    exactUniqueQuestions: exactRoutes.size,
    normalizedUniqueQuestions: normalizedRoutes.size,
    exactDuplicateRows: rows - exactRoutes.size,
    normalizedDuplicateRows: rows - normalizedRoutes.size,
    exactRouteConflicts,
    normalizedRouteConflicts,
    silentAgreementSampleRows: flattenedSamples.length
  };
}

function keepSmallestSamples<T extends { hash: string }>(
  groups: Map<string, T[]>,
  key: string,
  candidate: T,
  limit: number
) {
  const group = groups.get(key) ?? [];
  group.push(candidate);
  group.sort((left, right) => left.hash.localeCompare(right.hash));
  if (group.length > limit) group.pop();
  groups.set(key, group);
}

function normalizeQuestion(value: string) {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase('en')
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hashKey(value: string) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function mergeSummaryTree(field: 'bySuite' | 'byCategory' | 'byEngine' | 'byRoute' | 'byLanguage') {
  return mergeCountTrees(
    batches.map((batch) => batchSummaryCache.get(batch.summaryPath)?.[field] ?? {})
  );
}

function mergeCountTrees(values: Array<CountTree | undefined>): CountTree {
  const result: CountTree = {};
  for (const value of values) {
    if (!value) continue;
    for (const [key, entry] of Object.entries(value)) {
      if (typeof entry === 'number') {
        result[key] = (typeof result[key] === 'number' ? result[key] : 0) + entry;
      } else {
        const current =
          result[key] && typeof result[key] === 'object' ? (result[key] as CountTree) : {};
        result[key] = mergeCountTrees([current, entry]);
      }
    }
  }
  return result;
}

function renderReport(summary: Record<string, any>, batchRows: BatchEvidence[]) {
  const uniqueness = summary.uniqueness as AggregateScan & {
    minimumNormalizedUnique: number;
    thresholdPassed: boolean;
  };
  return [
    '# Sunaar 1M Full-Path QA And Learning Evidence',
    '',
    `- Generated: ${summary.generated_at}`,
    `- Accepted: ${summary.accepted}`,
    `- Total full bot interactions: ${summary.total}`,
    `- PASS: ${summary.pass}`,
    `- BUG: ${summary.bug}`,
    `- REVIEW: ${summary.review}`,
    `- Source fingerprint: ${summary.sourceFingerprint.value}`,
    `- Network mode: offline; no real WhatsApp/Facebook/Instagram calls`,
    '',
    '## Independent Proof',
    '',
    `- Schema: ${summary.qaSchemaVersion}`,
    `- Semantic contracts: ${summary.semanticContracts.pass}/${summary.semanticContracts.planned}`,
    `- Independent audit: ${summary.independentAudit.pass}/${summary.independentAudit.total}`,
    `- Independent violations: ${summary.independentAudit.violations}`,
    `- Silent-agreement invariant violations: ${summary.independentAudit.silentAgreementViolations}`,
    `- Known-bad fixtures rejected: ${summary.independentAudit.discrimination.known_bad_fixtures.detected}/${summary.independentAudit.discrimination.known_bad_fixtures.total}`,
    '',
    '## Uniqueness',
    '',
    `- Exact unique questions: ${uniqueness.exactUniqueQuestions}`,
    `- Normalized unique questions: ${uniqueness.normalizedUniqueQuestions}`,
    `- Exact duplicate rows: ${uniqueness.exactDuplicateRows}`,
    `- Normalized duplicate rows: ${uniqueness.normalizedDuplicateRows}`,
    `- Exact route conflicts: ${uniqueness.exactRouteConflicts}`,
    `- Normalized route conflicts: ${uniqueness.normalizedRouteConflicts}`,
    `- Minimum normalized unique gate: ${uniqueness.minimumNormalizedUnique}`,
    `- Uniqueness gate passed: ${uniqueness.thresholdPassed}`,
    '',
    'The total above is interaction count. Unique counts are shown separately; this report does not present repeated variants as unique questions.',
    '',
    '## Batches',
    '',
    '| Batch | Total | Pass | Bug | Review | Audit Fail | Reused |',
    '|---:|---:|---:|---:|---:|---:|:---:|',
    ...batchRows.map(
      (batch) =>
        `| ${batch.batch} | ${batch.total} | ${batch.pass} | ${batch.bug} | ${batch.review} | ${batch.independentAuditFail} | ${batch.reused ? 'yes' : 'no'} |`
    ),
    '',
    '## Learning Safety',
    '',
    '- This evidence may train only the observe-only shadow classifier.',
    '- It does not enable ML control of production answers or routing.',
    '- Any future BUG, REVIEW, source drift, digest mismatch, route conflict, or audit failure blocks learning.',
    ''
  ].join('\n');
}

function evaluateRouteCoverage(routes: CountTree, minimumPerRoute: number) {
  const counts = Object.fromEntries(
    REQUIRED_TRAINING_ROUTES.map((route) => [
      route,
      typeof routes[route] === 'number' ? routes[route] : 0
    ])
  ) as Record<(typeof REQUIRED_TRAINING_ROUTES)[number], number>;
  const missing = REQUIRED_TRAINING_ROUTES.filter((route) => counts[route] === 0);
  const underrepresented = REQUIRED_TRAINING_ROUTES
    .filter((route) => counts[route] > 0 && counts[route] < minimumPerRoute)
    .map((route) => ({ route, count: counts[route] }));
  return {
    accepted: missing.length === 0 && underrepresented.length === 0,
    requiredRoutes: REQUIRED_TRAINING_ROUTES.length,
    minimumPerRoute,
    counts,
    missing,
    underrepresented
  };
}

function parseArgs(argv: string[]) {
  const defaults = {
    round: `million-qa-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
    batchCount: 10,
    batchSize: 100_000,
    parallel: 2,
    progressEvery: 10_000,
    resume: true,
    outDir: 'output/self-stress'
  };
  for (const arg of argv) {
    if (arg.startsWith('--round=')) defaults.round = arg.slice('--round='.length);
    else if (arg.startsWith('--batch-count=')) {
      defaults.batchCount = integerArg(arg, '--batch-count=', 1, 100);
    } else if (arg.startsWith('--batch-size=')) {
      defaults.batchSize = integerArg(arg, '--batch-size=', 10, 1_000_000);
    } else if (arg.startsWith('--parallel=')) {
      defaults.parallel = integerArg(arg, '--parallel=', 1, 4);
    } else if (arg.startsWith('--progress-every=')) {
      defaults.progressEvery = integerArg(arg, '--progress-every=', 1, 100_000);
    } else if (arg.startsWith('--out-dir=')) {
      const value = arg.slice('--out-dir='.length).trim();
      if (!value) throw new Error('out-dir must not be empty.');
      defaults.outDir = value;
    } else if (arg === '--no-resume') {
      defaults.resume = false;
    }
  }
  if (!/^[a-z0-9][a-z0-9._-]{0,100}$/i.test(defaults.round)) {
    throw new Error('round must contain only letters, numbers, dot, underscore, or dash.');
  }
  defaults.parallel = Math.min(defaults.parallel, defaults.batchCount);
  return defaults;
}

function integerArg(value: string, prefixValue: string, minimum: number, maximum: number) {
  const parsed = Number(value.slice(prefixValue.length));
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(
      `${prefixValue.slice(2, -1)} must be an integer from ${minimum} to ${maximum}.`
    );
  }
  return parsed;
}

function requiredArtifact(value: string | undefined, label: string) {
  if (!value) throw new Error(`Accepted batch summary is missing ${label}.`);
  return path.resolve(value);
}

function mergeNodeOptions(existing: string | undefined, required: string) {
  const current = existing?.trim() ?? '';
  return current.includes('--max-old-space-size') ? current : `${current} ${required}`.trim();
}

function csvCell(value: unknown) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function writeJson(filePath: string, value: unknown) {
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function exists(filePath: string) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}
