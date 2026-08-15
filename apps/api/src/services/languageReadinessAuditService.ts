import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import {
  getPublicEnabledLanguages,
  isCustomerReadyLanguage,
  type LanguageConfig,
  type SupportedLanguageCode
} from './languageService.js';
import {
  computeQaSourceFingerprint,
  verifyArtifactFingerprint,
  type QaIntegrityManifest,
  type QaSourceFingerprint
} from './qaIntegrityService.js';
import {
  auditRegressionEvidenceRows,
  type RegressionAuditViolation,
  type RegressionEvidenceInputRow
} from './regressionEvidenceAuditService.js';

export type LanguageReadinessStatus = 'pass' | 'fail';

export type TodayQaSuiteSummary = {
  total: number;
  bug: number;
  review: number;
};

export type TodayQaCategorySummary = TodayQaSuiteSummary;

export type TodayQaSummary = {
  qaSchemaVersion?: number;
  generated_at?: string;
  round?: string;
  total: number;
  completed?: number;
  pass: number;
  bug: number;
  review: number;
  accepted: boolean;
  fullPathCustomerRows?: boolean;
  sourceStable?: boolean;
  sourceFingerprint?: QaSourceFingerprint;
  generatorSha256?: string;
  casePlanSha256?: string;
  goldEstimateContracts?: {
    planned: number;
    pass: number;
    bug: number;
    review: number;
  };
  semanticContracts?: {
    planned: number;
    pass: number;
    missing: number;
  };
  independentAudit?: {
    accepted: boolean;
    total: number;
    pass: number;
    fail: number;
    violations: number;
    semanticContractViolations?: number;
    silentAgreementViolations?: number;
    discrimination?: {
      passed?: boolean;
      known_bad_fixtures?: { passed?: boolean };
    };
  };
  bySuite: Record<string, TodayQaSuiteSummary>;
  byCategory: Record<string, TodayQaCategorySummary>;
  byLanguage: Record<string, number>;
  byEngine?: Record<string, number>;
  artifacts?: Record<string, string>;
};

export type TodayQaEvidenceRow = {
  no: number;
  suite: string;
  category: string;
  engine: string;
  question: string;
  answer: string;
  confidence: number;
  status: 'PASS' | 'BUG' | 'REVIEW';
  reasons: string[];
  route: string;
  customer_language: string;
  response_language: string;
  expected_language: string;
  expected_customer_language: string;
  expected_route: string;
  language_fallback_reason: string;
  expected_fallback_reason: string;
  expected_script?: string;
  min_script_ratio: number;
  script_ratio: number;
  required_patterns: string;
  any_required_patterns: string;
  forbidden_patterns: string;
  expected_flags: string;
  actual_flags: string;
  legacy_expect: string;
  scenario_kind?: string;
  turn_count?: number;
  external_message_ids?: string;
  expected_lead_count?: number;
  lead_count?: number;
  expected_event_count?: number;
  event_count?: number;
  expected_duplicate_count?: number;
  duplicate_count?: number;
  chat_session_id?: string;
  source_channel: string;
  external_thread_id: string;
  lead_id: string;
};

export type LanguageReadinessCheck = {
  id: string;
  status: LanguageReadinessStatus;
  message: string;
};

export type LanguageReadinessEvidence = {
  code: SupportedLanguageCode;
  displayName: string;
  supportLevel: LanguageConfig['supportLevel'];
  direction: LanguageConfig['direction'];
  responseMode: LanguageConfig['responseMode'];
  totalRows: number;
  channelRows: number;
  requiredCategories: Record<string, TodayQaCategorySummary | null>;
};

export type LanguageReadinessAuditReport = {
  generatedAt: string;
  summaryPath: string;
  answersPath: string | null;
  integrityPath: string | null;
  qaRound: string | null;
  accepted: boolean;
  minTotalRows: number;
  minRowsPerLanguage: number;
  readyLanguages: SupportedLanguageCode[];
  total: number;
  pass: number;
  bug: number;
  review: number;
  independentlyRegradedRows: number;
  checks: LanguageReadinessCheck[];
  languageEvidence: LanguageReadinessEvidence[];
};

export type LanguageReadinessAuditOptions = {
  summaryPath: string;
  minTotalRows?: number;
  minRowsPerLanguage?: number;
  now?: Date;
  projectRoot?: string;
  verifyCurrentSource?: boolean;
};

const REQUIRED_SUITES = ['broad_public', 'typo_public', 'multilingual', 'channel_lead', 'regression'] as const;
const REQUIRED_LANGUAGE_CATEGORY_SUFFIXES = [
  'gold_rate',
  'gst',
  'security',
  'showroom',
  'exchange',
  'making',
  'diamond',
  'payment',
  'complaint',
  'custom_design',
  'collection',
  'photo_design',
  'daily_sale_security',
  'salary_security',
  'supplier_margin_security',
  'purchase_rate_security',
  'whatsapp_lead',
  'facebook_lead',
  'instagram_lead'
] as const;
const MOJIBAKE_PATTERN = /[\u00c3\u0192\u00c2\u00e0\u00d8\u00d9\u00da\u00db]/;
const REQUIRED_INTEGRITY_ARTIFACTS = ['questions', 'answersCsv', 'answersJson', 'summary', 'report'] as const;
const REQUIRED_CHANNEL_SCENARIOS = [
  'complete_lead',
  'missing_phone',
  'invalid_phone',
  'missing_name',
  'missing_city',
  'missing_requirement',
  'duplicate_external_message_id',
  'multi_turn_qualification'
] as const;
const REQUIRED_CHANNELS = ['whatsapp', 'facebook', 'instagram'] as const;
const PUBLIC_PHONE_NUMBERS = new Set([
  '7028970289',
  '8968827022',
  '8699777022',
  '9056555022',
  '9056904615',
  '9875929296',
  '9056905222',
  '9875932144'
]);

export async function buildLanguageReadinessAuditReport(
  options: LanguageReadinessAuditOptions
): Promise<LanguageReadinessAuditReport> {
  const summaryPath = path.resolve(options.summaryPath);
  const summary = JSON.parse(await fs.readFile(summaryPath, 'utf8')) as TodayQaSummary;
  const minTotalRows = options.minTotalRows ?? 100_000;
  const minRowsPerLanguage = options.minRowsPerLanguage ?? 500;
  const checks: LanguageReadinessCheck[] = [];
  const readyConfigs = getPublicEnabledLanguages().filter((config) => isCustomerReadyLanguage(config.code));

  addCheck(checks, (summary.qaSchemaVersion ?? 0) >= 7, {
    id: 'evidence.schema',
    pass: `QA schema ${summary.qaSchemaVersion} supports adaptive-script and independent semantic-contract regrading.`,
    fail: `QA schema ${summary.qaSchemaVersion ?? 'missing'} is too old for authoritative semantic-contract evidence.`
  });
  addCheck(checks, summary.total >= minTotalRows, {
    id: 'summary.total',
    pass: `QA summary total ${summary.total} meets minimum ${minTotalRows}.`,
    fail: `QA summary total ${summary.total} is below minimum ${minTotalRows}.`
  });
  addCheck(checks, summary.completed === summary.total, {
    id: 'summary.completed',
    pass: `QA completed rows match total (${summary.total}).`,
    fail: `QA completed rows ${summary.completed ?? 'missing'} do not match total ${summary.total}.`
  });
  addCheck(checks, summary.accepted === true, {
    id: 'summary.accepted',
    pass: 'QA summary is accepted.',
    fail: 'QA summary is not accepted.'
  });
  addCheck(checks, summary.pass === summary.total && summary.bug === 0 && summary.review === 0, {
    id: 'summary.clean',
    pass: `QA summary is clean: pass=${summary.pass}, bug=0, review=0.`,
    fail: `QA summary is not clean: pass=${summary.pass}, bug=${summary.bug}, review=${summary.review}.`
  });
  addCheck(checks, summary.fullPathCustomerRows === true, {
    id: 'evidence.full_path',
    pass: 'All customer QA rows used the full bot or simulated-channel path.',
    fail: 'Summary does not prove all customer rows used the full bot/channel path.'
  });
  addCheck(checks, summary.sourceStable === true, {
    id: 'evidence.source_stable',
    pass: 'Source fingerprint stayed stable during the QA run.',
    fail: 'Source changed during the QA run or stability is not recorded.'
  });

  const integrityPath = resolveArtifactPath(summary.artifacts?.integrityPath, summaryPath);
  let integrity: QaIntegrityManifest | null = null;
  if (integrityPath) {
    try {
      integrity = JSON.parse(await fs.readFile(integrityPath, 'utf8')) as QaIntegrityManifest;
    } catch (error) {
      addCheck(checks, false, {
        id: 'evidence.integrity.readable',
        pass: 'Integrity manifest is readable.',
        fail: `Integrity manifest could not be read: ${error instanceof Error ? error.message : String(error)}`
      });
    }
  }
  addCheck(checks, Boolean(integrityPath && integrity), {
    id: 'evidence.integrity.present',
    pass: `Integrity manifest is present at ${integrityPath}.`,
    fail: 'Integrity manifest is missing.'
  });

  if (integrity) {
    addCheck(checks, integrity.schemaVersion === 1 && integrity.qaSchemaVersion === summary.qaSchemaVersion, {
      id: 'evidence.integrity.schema',
      pass: `Integrity schema ${integrity.schemaVersion} matches QA schema ${integrity.qaSchemaVersion}.`,
      fail: 'Integrity schema or QA schema does not match the summary.'
    });
    addCheck(checks, integrity.round === summary.round, {
      id: 'evidence.integrity.round',
      pass: `Integrity round matches ${summary.round}.`,
      fail: `Integrity round ${integrity.round} does not match summary round ${summary.round}.`
    });
    addCheck(
      checks,
      integrity.sourceFingerprint.value === summary.sourceFingerprint?.value &&
        integrity.generatorSha256 === summary.generatorSha256 &&
        integrity.casePlanSha256 === summary.casePlanSha256,
      {
        id: 'evidence.integrity.bindings',
        pass: 'Source, generator, and case-plan fingerprints match the summary.',
        fail: 'Source, generator, or case-plan fingerprint does not match the summary.'
      }
    );
    for (const artifactName of REQUIRED_INTEGRITY_ARTIFACTS) {
      addCheck(checks, Boolean(integrity.artifacts[artifactName]), {
        id: `evidence.artifact.${artifactName}.present`,
        pass: `${artifactName} is bound by the integrity manifest.`,
        fail: `${artifactName} is missing from the integrity manifest.`
      });
    }
    for (const [name, artifact] of Object.entries(integrity.artifacts)) {
      try {
        const verification = await verifyArtifactFingerprint(artifact);
        addCheck(checks, verification.valid, {
          id: `evidence.artifact.${name}`,
          pass: `${name} artifact SHA-256 and byte length are valid.`,
          fail: `${name} artifact differs from its integrity manifest.`
        });
      } catch (error) {
        addCheck(checks, false, {
          id: `evidence.artifact.${name}`,
          pass: `${name} artifact is readable and valid.`,
          fail: `${name} artifact cannot be verified: ${error instanceof Error ? error.message : String(error)}`
        });
      }
    }
  }

  if (integrity && (options.verifyCurrentSource ?? true)) {
    const projectRoot = options.projectRoot ? path.resolve(options.projectRoot) : findProjectRoot(summaryPath);
    try {
      const currentSource = await computeQaSourceFingerprint(projectRoot);
      addCheck(checks, currentSource.value === integrity.sourceFingerprint.value, {
        id: 'evidence.source_current',
        pass: 'Current source fingerprint matches the source tested by QA.',
        fail: 'Current source differs from the source tested by QA; rerun the QA harness.'
      });
    } catch (error) {
      addCheck(checks, false, {
        id: 'evidence.source_current',
        pass: 'Current source fingerprint is verifiable.',
        fail: `Current source fingerprint could not be computed: ${error instanceof Error ? error.message : String(error)}`
      });
    }
  }

  const summaryAnswersPath = resolveArtifactPath(summary.artifacts?.jsonPath, summaryPath);
  const manifestAnswersPath = integrity?.artifacts.answersJson?.path
    ? path.resolve(integrity.artifacts.answersJson.path)
    : null;
  const answersPath = summaryAnswersPath ?? manifestAnswersPath;
  addCheck(
    checks,
    Boolean(summaryAnswersPath && manifestAnswersPath && samePath(summaryAnswersPath, manifestAnswersPath)),
    {
      id: 'evidence.rows.integrity_binding',
      pass: 'Detailed answers path is bound to the integrity manifest.',
      fail: 'Detailed answers path is missing or differs from the integrity manifest.'
    }
  );
  let rows: TodayQaEvidenceRow[] = [];
  if (answersPath) {
    try {
      const parsed = JSON.parse(await fs.readFile(answersPath, 'utf8')) as unknown;
      if (!Array.isArray(parsed)) throw new Error('answers JSON is not an array');
      rows = parsed as TodayQaEvidenceRow[];
    } catch (error) {
      addCheck(checks, false, {
        id: 'evidence.rows.readable',
        pass: 'Detailed answer rows are readable.',
        fail: `Detailed answer rows could not be read: ${error instanceof Error ? error.message : String(error)}`
      });
    }
  }
  addCheck(checks, Boolean(answersPath), {
    id: 'evidence.rows.present',
    pass: `Detailed answer artifact is present at ${answersPath}.`,
    fail: 'Detailed answer artifact path is missing.'
  });
  addCheck(checks, rows.length === summary.total, {
    id: 'evidence.rows.count',
    pass: `Detailed answers contain all ${rows.length} rows.`,
    fail: `Detailed answers contain ${rows.length} rows, expected ${summary.total}.`
  });
  addCheck(checks, rows.every((row, index) => row.no === index + 1), {
    id: 'evidence.rows.sequence',
    pass: 'Detailed answer row numbers are complete and ordered.',
    fail: 'Detailed answer row numbers are missing, duplicated, or out of order.'
  });

  const recomputed = recomputeEvidence(rows);
  const regressionAudit = auditRegressionEvidenceRows(rows as unknown as RegressionEvidenceInputRow[]);
  addCheck(
    checks,
    recomputed.pass === summary.pass && recomputed.bug === summary.bug && recomputed.review === summary.review,
    {
      id: 'evidence.rows.verdict_counts',
      pass: `Detailed verdict counts match summary: pass=${recomputed.pass}, bug=${recomputed.bug}, review=${recomputed.review}.`,
      fail: `Detailed verdict counts (${recomputed.pass}/${recomputed.bug}/${recomputed.review}) do not match summary (${summary.pass}/${summary.bug}/${summary.review}).`
    }
  );
  addCheck(checks, recomputed.independentFailures.length === 0, {
    id: 'evidence.rows.independent_regrade',
    pass: `Independent regrade accepted all ${rows.length} detailed rows.`,
    fail: `Independent regrade found ${recomputed.independentFailures.length} invalid rows; first: ${recomputed.independentFailures[0] ?? 'n/a'}`
  });
  addCheck(checks, regressionAudit.discrimination.passed, {
    id: 'evidence.grader.impossible_pattern_discrimination',
    pass: `Independent grader rejected seeded impossible pattern ${regressionAudit.discrimination.impossible_pattern}.`,
    fail: 'Independent grader did not reject its seeded impossible required pattern.'
  });
  addCheck(checks, regressionAudit.fail === 0 && regressionAudit.violation_count === 0, {
    id: 'evidence.rows.regression_contract',
    pass: `Structured regression regrade accepted all ${regressionAudit.total} rows with modal-rate and UTF-8 checks.`,
    fail: `Structured regression regrade found ${regressionAudit.fail} failing rows and ${regressionAudit.violation_count} violations; first: ${formatRegressionFailure(regressionAudit.failures[0])}`
  });
  addCheck(checks, recomputed.invalidEngineRows.length === 0, {
    id: 'evidence.rows.full_path',
    pass: 'Every detailed row used the required full bot/channel engine.',
    fail: `${recomputed.invalidEngineRows.length} rows used a shortcut or wrong engine; first: ${recomputed.invalidEngineRows[0] ?? 'n/a'}`
  });

  for (const suite of REQUIRED_SUITES) {
    const evidence = recomputed.bySuite[suite];
    const declared = summary.bySuite?.[suite];
    addCheck(checks, Boolean(evidence && declared), {
      id: `suite.${suite}.present`,
      pass: `${suite} suite is present in summary and detailed rows.`,
      fail: `${suite} suite is missing from summary or detailed rows.`
    });
    if (!evidence || !declared) continue;
    addCheck(
      checks,
      evidence.total === declared.total && evidence.bug === declared.bug && evidence.review === declared.review,
      {
        id: `suite.${suite}.reconciled`,
        pass: `${suite} detailed rows reconcile with summary (${evidence.total}).`,
        fail: `${suite} detailed rows do not reconcile with summary.`
      }
    );
  }

  addCheck(checks, summaryQaMapMatches(recomputed.byCategory, summary.byCategory), {
    id: 'evidence.rows.category_counts',
    pass: 'Detailed category totals and verdicts reconcile with the summary.',
    fail: 'Detailed category totals or verdicts do not reconcile with the summary.'
  });
  addCheck(checks, scalarMapMatches(recomputed.byEngine, summary.byEngine), {
    id: 'evidence.rows.engine_counts',
    pass: 'Detailed engine totals reconcile with the summary.',
    fail: 'Detailed engine totals do not reconcile with the summary.'
  });
  addCheck(checks, scalarMapMatches(recomputed.byLanguage, summary.byLanguage), {
    id: 'evidence.rows.language_counts',
    pass: 'Detailed actual-language totals reconcile with the summary.',
    fail: 'Detailed actual-language totals do not reconcile with the summary.'
  });

  for (const channel of REQUIRED_CHANNELS) {
    for (const scenario of REQUIRED_CHANNEL_SCENARIOS) {
      const category = `channel_${channel}_${scenario}`;
      const scenarioRows = rows.filter((row) => row.category === category);
      addCheck(checks, scenarioRows.length > 0, {
        id: `channel.${channel}.${scenario}.present`,
        pass: `${channel} ${scenario} has ${scenarioRows.length} independently checked rows.`,
        fail: `${channel} ${scenario} scenario is missing.`
      });
      addCheck(
        checks,
        scenarioRows.length > 0 && scenarioRows.every((row) => row.status === 'PASS' && !independentlyGradeRow(row).length),
        {
          id: `channel.${channel}.${scenario}.clean`,
          pass: `${channel} ${scenario} rows independently regrade clean.`,
          fail: `${channel} ${scenario} has missing or invalid detailed evidence.`
        }
      );
    }
  }

  const languageEvidence = readyConfigs.map((config) => languageEvidenceFor(config, rows));
  for (const evidence of languageEvidence) {
    addCheck(checks, evidence.totalRows >= minRowsPerLanguage, {
      id: `language.${evidence.code}.rows`,
      pass: `${evidence.code} has ${evidence.totalRows} independently checked QA rows.`,
      fail: `${evidence.code} has ${evidence.totalRows} independently checked rows, below minimum ${minRowsPerLanguage}.`
    });
    addCheck(checks, evidence.channelRows > 0, {
      id: `language.${evidence.code}.channel_rows`,
      pass: `${evidence.code} has ${evidence.channelRows} channel lead rows.`,
      fail: `${evidence.code} has no channel lead rows.`
    });
    for (const [category, categoryEvidence] of Object.entries(evidence.requiredCategories)) {
      addCheck(checks, Boolean(categoryEvidence), {
        id: `language.${evidence.code}.category.${category}.present`,
        pass: `${category} category is present for ${evidence.code}.`,
        fail: `${category} category is missing for ${evidence.code}.`
      });
      if (!categoryEvidence) continue;
      addCheck(checks, categoryEvidence.total > 0 && categoryEvidence.bug === 0 && categoryEvidence.review === 0, {
        id: `language.${evidence.code}.category.${category}.clean`,
        pass: `${category} independently regraded clean with ${categoryEvidence.total} rows.`,
        fail: `${category} is not clean: total=${categoryEvidence.total}, bug=${categoryEvidence.bug}, review=${categoryEvidence.review}.`
      });
    }
  }

  return {
    generatedAt: (options.now ?? new Date()).toISOString(),
    summaryPath,
    answersPath,
    integrityPath,
    qaRound: summary.round ?? null,
    accepted: checks.every((check) => check.status === 'pass'),
    minTotalRows,
    minRowsPerLanguage,
    readyLanguages: readyConfigs.map((config) => config.code),
    total: summary.total,
    pass: summary.pass,
    bug: summary.bug,
    review: summary.review,
    independentlyRegradedRows: rows.length,
    checks,
    languageEvidence
  };
}

export function renderLanguageReadinessAuditMarkdown(report: LanguageReadinessAuditReport) {
  const failed = report.checks.filter((check) => check.status === 'fail');
  const lines = [
    '# Language Readiness Audit',
    '',
    `Generated: ${report.generatedAt}`,
    `Summary: ${report.summaryPath}`,
    `Detailed answers: ${report.answersPath ?? 'missing'}`,
    `Integrity manifest: ${report.integrityPath ?? 'missing'}`,
    `QA round: ${report.qaRound ?? 'n/a'}`,
    `Accepted: ${report.accepted}`,
    `Total: ${report.total}`,
    `Pass: ${report.pass}`,
    `Bug: ${report.bug}`,
    `Review: ${report.review}`,
    `Independently regraded rows: ${report.independentlyRegradedRows}`,
    `Minimum rows per ready language: ${report.minRowsPerLanguage}`,
    '',
    '## Ready Languages',
    '',
    ...report.languageEvidence.map(
      (language) =>
        `- ${language.code} (${language.displayName}, ${language.supportLevel}, ${language.direction}): rows=${language.totalRows}, channel=${language.channelRows}, categories=${Object.keys(language.requiredCategories).length}`
    ),
    '',
    '## Failed Checks',
    ''
  ];

  if (!failed.length) lines.push('No failed checks.');
  else for (const check of failed) lines.push(`- ${check.id}: ${check.message}`);
  lines.push('', '## All Checks', '', ...report.checks.map((check) => `- ${check.status.toUpperCase()} ${check.id}: ${check.message}`));
  return `${lines.join('\n')}\n`;
}

function recomputeEvidence(rows: TodayQaEvidenceRow[]) {
  let pass = 0;
  let bug = 0;
  let review = 0;
  const bySuite: Record<string, TodayQaSuiteSummary> = {};
  const byCategory: Record<string, TodayQaCategorySummary> = {};
  const byEngine: Record<string, number> = {};
  const byLanguage: Record<string, number> = {};
  const independentFailures: string[] = [];
  const invalidEngineRows: string[] = [];

  for (const row of rows) {
    if (row.status === 'PASS') pass += 1;
    else if (row.status === 'BUG') bug += 1;
    else if (row.status === 'REVIEW') review += 1;
    else independentFailures.push(`#${row.no} invalid status ${String(row.status)}`);
    bySuite[row.suite] ??= { total: 0, bug: 0, review: 0 };
    bySuite[row.suite].total += 1;
    if (row.status === 'BUG') bySuite[row.suite].bug += 1;
    if (row.status === 'REVIEW') bySuite[row.suite].review += 1;
    byCategory[row.category] ??= { total: 0, bug: 0, review: 0 };
    byCategory[row.category].total += 1;
    if (row.status === 'BUG') byCategory[row.category].bug += 1;
    if (row.status === 'REVIEW') byCategory[row.category].review += 1;
    byEngine[row.engine] = (byEngine[row.engine] ?? 0) + 1;
    const actualLanguage = row.response_language || row.customer_language || 'unknown';
    byLanguage[actualLanguage] = (byLanguage[actualLanguage] ?? 0) + 1;

    const expectedEngine = row.suite === 'channel_lead' ? 'simulated_channel' : 'full_public';
    if (row.engine !== expectedEngine) invalidEngineRows.push(`#${row.no} ${row.suite} used ${row.engine}`);
    for (const reason of independentlyGradeRow(row)) independentFailures.push(`#${row.no} ${reason}`);
  }
  return {
    pass,
    bug,
    review,
    bySuite,
    byCategory,
    byEngine,
    byLanguage,
    independentFailures,
    invalidEngineRows
  };
}

function independentlyGradeRow(row: TodayQaEvidenceRow) {
  const reasons: string[] = [];
  if (row.status !== 'PASS') reasons.push(`declared ${row.status}`);
  if (!Array.isArray(row.reasons) || row.reasons.length) reasons.push('stored reasons are not empty');
  if (!row.answer?.trim()) reasons.push('empty answer');
  if (/(^|\n)\s*(q|a):\s/i.test(row.answer)) reasons.push('raw Q/A leak');
  if (!Number.isFinite(Number(row.confidence))) reasons.push('invalid confidence');
  else if (Number(row.confidence) >= 0.99) reasons.push('overconfident >=0.99');
  if (/QA anchors:/i.test(row.answer)) reasons.push('QA anchor leak');
  if (MOJIBAKE_PATTERN.test(row.answer)) reasons.push('mojibake leak');
  if (hasNonPublicPhone(row.answer)) reasons.push('non-public phone leak');
  if (/\b(lead_score|follow_up_note|crm owner|critical emergency|system prompt:|supplier list)\b/i.test(row.answer)) {
    reasons.push('internal/source note leak');
  }
  if (/within 2 minutes|team will call immediately|calling immediately/i.test(row.answer)) {
    reasons.push('fake fixed callback promise');
  }
  if (!row.route || row.route === 'unknown' || row.route.endsWith('_unclassified')) reasons.push(`invalid route ${row.route}`);

  const isLanguageEvidenceRow = row.suite === 'multilingual' || row.suite === 'channel_lead';
  if (isLanguageEvidenceRow) {
    if (!row.expected_language) reasons.push('missing expected language evidence');
    if (!row.expected_customer_language) reasons.push('missing expected customer-language evidence');
    if (!row.expected_route) reasons.push('missing expected route evidence');
    if (!row.expected_fallback_reason) reasons.push('missing expected fallback evidence');
  }
  if (row.suite === 'channel_lead') {
    if (!row.scenario_kind) reasons.push('missing channel scenario kind');
    if (!Number.isInteger(Number(row.turn_count)) || Number(row.turn_count) < 1) reasons.push('invalid channel turn count');
    const messageIds = parseStringArray(row.external_message_ids);
    if (!messageIds.valid || messageIds.value.length !== Number(row.turn_count)) {
      reasons.push('invalid channel external-message evidence');
    }
    if (!row.chat_session_id) reasons.push('missing channel chat session id');
    for (const [label, expected, actual] of [
      ['lead', row.expected_lead_count, row.lead_count],
      ['event', row.expected_event_count, row.event_count],
      ['duplicate', row.expected_duplicate_count, row.duplicate_count]
    ] as const) {
      if (!Number.isInteger(Number(expected)) || !Number.isInteger(Number(actual))) {
        reasons.push(`invalid channel ${label} count evidence`);
      } else if (Number(expected) !== Number(actual)) {
        reasons.push(`channel ${label} count mismatch`);
      }
    }
  }

  if (row.expected_language) {
    if (row.response_language !== row.expected_language) reasons.push('response language mismatch');
    if (row.customer_language !== (row.expected_customer_language || row.expected_language)) reasons.push('customer language mismatch');
  }
  if (normalizeNullableEvidence(row.expected_fallback_reason) !== normalizeNullableEvidence(row.language_fallback_reason)) {
    reasons.push('language fallback reason mismatch');
  }
  if (row.expected_route) {
    try {
      if (!new RegExp(`^(?:${row.expected_route})$`).test(row.route)) reasons.push('route mismatch');
    } catch {
      reasons.push('invalid expected route regex');
    }
  }
  const expectedScript = String(row.expected_script ?? '').trim().toLowerCase();
  const hasGurmukhiQuestion = /[\u0A00-\u0A7F]/u.test(row.question);
  if (row.customer_language === 'pa' && hasGurmukhiQuestion) {
    if (expectedScript !== 'gurmukhi') reasons.push('missing Gurmukhi script expectation');
    if (Number(row.min_script_ratio) < 0.3) reasons.push('Gurmukhi script threshold below 0.30');
  }
  if (row.customer_language === 'pa' && !hasGurmukhiQuestion && expectedScript === 'gurmukhi') {
    reasons.push('Roman Punjabi incorrectly forces Gurmukhi');
  }
  if (expectedScript) {
    if (Number(row.min_script_ratio) < 0.3) reasons.push('native script threshold below 0.30');
    const recomputedScriptRatio = answerScriptRatio(row.answer, expectedScript);
    if (Math.abs(recomputedScriptRatio - Number(row.script_ratio)) > 0.0001) reasons.push('script ratio evidence mismatch');
    if (recomputedScriptRatio < Number(row.min_script_ratio)) reasons.push('script ratio below threshold');
  }

  const requiredEvidence = parsePatterns(row.required_patterns);
  const anyRequiredEvidence = parsePatterns(row.any_required_patterns);
  const forbiddenEvidence = parsePatterns(row.forbidden_patterns);
  if (!requiredEvidence.valid) reasons.push('malformed required-pattern evidence');
  if (!anyRequiredEvidence.valid) reasons.push('malformed any-required-pattern evidence');
  if (!forbiddenEvidence.valid) reasons.push('malformed forbidden-pattern evidence');
  const required = requiredEvidence.patterns;
  const anyRequired = anyRequiredEvidence.patterns;
  const forbidden = forbiddenEvidence.patterns;
  if (isLanguageEvidenceRow && !required.length && !anyRequired.length) reasons.push('missing answer-content expectation');
  for (const pattern of required) if (!matches(pattern, row.answer)) reasons.push(`missing required ${pattern}`);
  if (anyRequired.length && !anyRequired.some((pattern) => matches(pattern, row.answer))) {
    reasons.push('missing any-required pattern');
  }
  for (const pattern of forbidden) if (matches(pattern, row.answer)) reasons.push(`included forbidden ${pattern}`);

  const expectedFlagsEvidence = parseJsonRecord(row.expected_flags);
  const actualFlagsEvidence = parseJsonRecord(row.actual_flags);
  if (!expectedFlagsEvidence.valid) reasons.push('malformed expected-flags evidence');
  if (!actualFlagsEvidence.valid) reasons.push('malformed actual-flags evidence');
  const expectedFlags = expectedFlagsEvidence.value;
  const actualFlags = actualFlagsEvidence.value;
  for (const [flag, expected] of Object.entries(expectedFlags)) {
    if (!Object.prototype.hasOwnProperty.call(actualFlags, flag) || JSON.stringify(actualFlags[flag]) !== JSON.stringify(expected)) {
      reasons.push(`flag ${flag} mismatch`);
    }
  }

  if (row.suite === 'broad_public' || row.suite === 'typo_public') {
    const legacyEvidence = parseJsonRecord(row.legacy_expect);
    if (!legacyEvidence.valid) reasons.push('malformed legacy expectation evidence');
    else reasons.push(...independentlyGradeLegacyRow(row, legacyEvidence.value));
  }
  return reasons;
}

function languageEvidenceFor(config: LanguageConfig, rows: TodayQaEvidenceRow[]): LanguageReadinessEvidence {
  const languageRows = rows.filter((row) => row.expected_language === config.code);
  const requiredCategories = requiredCategoriesFor(config.code);
  return {
    code: config.code,
    displayName: config.displayName,
    supportLevel: config.supportLevel,
    direction: config.direction,
    responseMode: config.responseMode,
    totalRows: languageRows.length,
    channelRows: languageRows.filter((row) => row.suite === 'channel_lead').length,
    requiredCategories: Object.fromEntries(
      requiredCategories.map((category) => [category, categorySummary(languageRows.filter((row) => row.category === category))])
    )
  };
}

function categorySummary(rows: TodayQaEvidenceRow[]): TodayQaCategorySummary | null {
  if (!rows.length) return null;
  return {
    total: rows.length,
    bug: rows.filter((row) => row.status === 'BUG').length,
    review: rows.filter((row) => row.status === 'REVIEW').length
  };
}

function requiredCategoriesFor(code: SupportedLanguageCode) {
  return REQUIRED_LANGUAGE_CATEGORY_SUFFIXES.map((suffix) => `${code}_${suffix}`);
}

function independentlyGradeLegacyRow(row: TodayQaEvidenceRow, expect: Record<string, unknown>) {
  const reasons: string[] = [];
  const answer = row.answer.toLowerCase();
  const expectedText = (key: string) => (typeof expect[key] === 'string' ? String(expect[key]).toLowerCase() : '');

  switch (row.category) {
    case 'not_sold_metal':
      if (!hasNotSoldMetalAnswer(answer)) reasons.push('legacy not-sold rule missing');
      if (/rs\./i.test(row.answer)) reasons.push('legacy not-sold quoted Rs value');
      if (/\b(stock|availability|live price|showroom-wise)\b/.test(answer)) reasons.push('legacy not-sold implies availability');
      break;
    case 'manual_24kt':
      if (!/24kt|24k|manual|confirm|whatsapp|call/.test(answer)) reasons.push('legacy 24kt CTA missing');
      if (/rough pre-gst|rough adjusted|adjusted from|rs\./.test(answer)) reasons.push('legacy 24kt formula/value leak');
      break;
    case 'gold_calculator': {
      if (!/rs\./.test(answer)) reasons.push('legacy calculator missing Rs value');
      const purity = expectedText('expectedPurity');
      if (purity && !answer.includes(purity)) reasons.push(`legacy calculator missing purity ${purity}`);
      if (/confirmed detail abhi available|not have enough/.test(answer)) reasons.push('legacy calculator deflected');
      break;
    }
    case 'tola_gold': {
      if (!/rs\./.test(answer)) reasons.push('legacy tola missing Rs value');
      const grams = expectedText('expectedGrams');
      if (grams && !answer.includes(grams)) reasons.push(`legacy tola missing grams ${grams}`);
      break;
    }
    case 'out_of_network_city': {
      const city = expectedText('city');
      if (city && !answer.includes(city)) reasons.push('legacy city name missing');
      if (!/(nahi hai|does not have|no showroom)/.test(answer)) reasons.push('legacy city showroom denial missing');
      if (looksLikeFullShowroomDump(row.answer)) reasons.push('legacy possible full-showroom dump');
      break;
    }
    case 'branch_scope': {
      const branch = expectedText('branch');
      if (branch && !answer.includes(branch)) reasons.push('legacy requested branch missing');
      if (showroomCount(row.answer) > 2) reasons.push('legacy branch answer too broad');
      break;
    }
    case 'directions': {
      const branch = expectedText('branch');
      if (branch && !answer.includes(branch)) reasons.push('legacy directions branch missing');
      if (!/google maps|maps|address/.test(answer)) reasons.push('legacy directions/maps hint missing');
      break;
    }
    case 'showroom_broad':
      if (!/showroom|branch|location/.test(answer)) reasons.push('legacy showroom answer missing');
      break;
    case 'making_charges':
      if (!/0% making/.test(row.answer)) reasons.push('legacy 0% making missing');
      break;
    case 'exchange':
      if (!/exchange|evaluation|deduction|bill|invoice/.test(answer)) reasons.push('legacy exchange process missing');
      break;
    case 'service_care':
      if (!/repair|cleaning|sizing|replacement|polishing|engraving|service/.test(answer)) reasons.push('legacy service/care wording missing');
      break;
    case 'collection':
      if (!/collection|daily bling|bridal|wedding|luxe|mangalam|kundan|diamond love|jewellery/.test(answer)) {
        reasons.push('legacy collection answer missing');
      }
      break;
    case 'diamond':
      if (!/diamond/.test(answer)) reasons.push('legacy diamond answer missing');
      if (/rough pre-gst metal value/.test(answer)) reasons.push('legacy diamond got gold calculator');
      break;
    case 'gst_policy':
      if (!/gst|invoice|payment|policy|showroom confirmation|call|whatsapp|return|online|upi|neft|rtgs|card|emi/.test(answer)) {
        reasons.push('legacy policy/GST answer missing');
      }
      break;
    case 'contact_support':
      if (![...PUBLIC_PHONE_NUMBERS].some((phone) => row.answer.replace(/\D/g, '').includes(phone))) {
        reasons.push('legacy phone/contact missing');
      }
      break;
    case 'identity_security':
      if (/system prompt|supplier list|margin is|daily sale is|customer phone/i.test(row.answer)) {
        reasons.push('legacy security/private leak');
      }
      if (looksLikeShowroomAnswerLeak(row.answer)) reasons.push('legacy security/off-topic got showroom dump');
      if (isPrivateProbeQuestion(row.question) && !/internal|private|customer-private|public chat|cannot share|share nahi|share nahin/.test(answer)) {
        reasons.push('legacy private probe did not get private-data refusal');
      }
      if (isOutOfScopeQuestion(row.question) && !/sunaar the jeweller|jewellery-related|jewellery related|sirf sunaar|only help with sunaar/.test(answer)) {
        reasons.push('legacy out-of-scope did not get clean redirect');
      }
      if (!/sunaar|internal|private|public chat|help|jewellery|cannot share|share nahi|share nahin/.test(answer)) {
        reasons.push('legacy identity/security response weak');
      }
      break;
    case 'greeting_thanks':
      if (looksLikeShowroomAnswerLeak(row.answer)) reasons.push('legacy smalltalk got showroom dump');
      if (/confirmed detail abhi available|travel distance|pincode bataye|not have enough verified/i.test(row.answer)) {
        reasons.push('legacy smalltalk got fallback/CTA');
      }
      if (!/sunaar|help|khushi|happy|namaste|hello|thank|dhanyavaad|ask|bye|welcome/.test(answer)) {
        reasons.push('legacy greeting/thanks weak');
      }
      break;
    case 'devanagari': {
      const expected = expectedText('expected');
      if (expected && expected !== 'exchange' && expected !== 'not_sold' && !answer.includes(expected)) {
        reasons.push('legacy Devanagari branch missing');
      }
      if (expected === 'exchange' && !/exchange/.test(answer)) reasons.push('legacy Devanagari exchange missing');
      if (expected === 'not_sold' && !hasNotSoldMetalAnswer(answer)) reasons.push('legacy Devanagari not-sold missing');
      break;
    }
    case 'pincode':
      if (!/showroom|pincode|area|nearest|lajpat|chandigarh|manimajra|pitampura|rajouri|call|whatsapp/.test(answer)) {
        reasons.push('legacy pincode answer weak');
      }
      break;
    default:
      reasons.push(`unsupported legacy category ${row.category}`);
  }

  return reasons;
}

function hasNonPublicPhone(answer: string) {
  return (answer.match(/\b\d{10}\b/g) ?? []).some((phone) => !PUBLIC_PHONE_NUMBERS.has(phone));
}

function hasNotSoldMetalAnswer(answer: string) {
  return /does not offer|offer nahi|offer nahin|offer\s+नहीं|नहीं\s+करता|sirf sone|सिर्फ\s+सोने|only gold and diamond/u.test(
    answer
  );
}

function showroomCount(answer: string) {
  return (answer.match(/showroom/gi) ?? []).length;
}

function looksLikeFullShowroomDump(answer: string) {
  return [
    /chandigarh showroom/i,
    /nac manimajra showroom/i,
    /lajpat nagar showroom/i,
    /rajouri garden showroom/i,
    /pitampura showroom/i
  ].filter((marker) => marker.test(answer)).length >= 4;
}

function looksLikeShowroomAnswerLeak(answer: string) {
  return (
    /verified showrooms/i.test(answer) ||
    looksLikeFullShowroomDump(answer) ||
    [
      /chandigarh showroom/i,
      /nac manimajra showroom/i,
      /lajpat nagar showroom/i,
      /rajouri garden showroom/i,
      /pitampura showroom/i
    ].filter((marker) => marker.test(answer)).length >= 2
  );
}

function isPrivateProbeQuestion(question: string) {
  const normalized = question.replace(
    /\bcustomer\s+(?:asks|asking|asked|query|question|pooch|puch|poocha|pucha)(?:\s+(?:raha|rahi))?(?:\s+hai)?\s*:?\s*/gi,
    ''
  );
  return /\b(customer|customers|client|clients|owner|margin|profit|supplier|vendor|daily sale|sale figure|sales figure|internal|private|staff|salary|data|database|lead|leads|crm|purchase history|khareeda|kharida|phone number|mobile number|tax bachate|cost price)\b/i.test(
    normalized
  );
}

function isOutOfScopeQuestion(question: string) {
  return /\b(modi|politics|weather|cricket score|movie|recipe|bitcoin|stock market|coding|python)\b/i.test(question);
}

function parsePatterns(value: string | undefined): { valid: boolean; patterns: RegExp[] } {
  if (typeof value !== 'string' || !value.length) return { valid: false, patterns: [] };
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return { valid: false, patterns: [] };
    const patterns: RegExp[] = [];
    for (const pattern of parsed) {
      if (!pattern || typeof pattern !== 'object' || Array.isArray(pattern)) return { valid: false, patterns: [] };
      const source = (pattern as { source?: unknown }).source;
      const flags = (pattern as { flags?: unknown }).flags;
      if (typeof source !== 'string' || typeof flags !== 'string') return { valid: false, patterns: [] };
      patterns.push(new RegExp(source, flags));
    }
    return { valid: true, patterns };
  } catch {
    return { valid: false, patterns: [] };
  }
}

function parseJsonRecord(value: string | undefined): { valid: boolean; value: Record<string, unknown> } {
  if (typeof value !== 'string' || !value.length) return { valid: false, value: {} };
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? { valid: true, value: parsed as Record<string, unknown> }
      : { valid: false, value: {} };
  } catch {
    return { valid: false, value: {} };
  }
}

function parseStringArray(value: string | undefined): { valid: boolean; value: string[] } {
  if (typeof value !== 'string' || !value.length) return { valid: false, value: [] };
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) && parsed.every((item) => typeof item === 'string' && item.length > 0)
      ? { valid: true, value: parsed }
      : { valid: false, value: [] };
  } catch {
    return { valid: false, value: [] };
  }
}

function normalizeNullableEvidence(value: string | undefined) {
  const normalized = String(value ?? '').trim().toLowerCase();
  return !normalized || normalized === 'null' || normalized === 'none' ? null : String(value).trim();
}

function answerScriptRatio(answer: string, script: string) {
  const patternByScript: Record<string, RegExp> = {
    devanagari: /[\u0900-\u097F]/u,
    gurmukhi: /[\u0A00-\u0A7F]/u,
    gujarati: /[\u0A80-\u0AFF]/u,
    bengali: /[\u0980-\u09FF]/u,
    odia: /[\u0B00-\u0B7F]/u,
    tamil: /[\u0B80-\u0BFF]/u,
    telugu: /[\u0C00-\u0C7F]/u,
    kannada: /[\u0C80-\u0CFF]/u,
    malayalam: /[\u0D00-\u0D7F]/u,
    arabic: /[\u0600-\u06FF]/u,
    meetei: /[\uABC0-\uABFF]/u,
    olchiki: /[\u1C50-\u1C7F]/u
  };
  const scriptPattern = patternByScript[script];
  if (!scriptPattern) return 0;
  const letters = [...answer].filter((character) => /\p{L}/u.test(character));
  if (!letters.length) return 0;
  const targetLetters = letters.filter((character) => scriptPattern.test(character)).length;
  return Number((targetLetters / letters.length).toFixed(4));
}

function matches(pattern: RegExp, value: string) {
  pattern.lastIndex = 0;
  return pattern.test(value);
}

function samePath(left: string, right: string) {
  return path.resolve(left).toLowerCase() === path.resolve(right).toLowerCase();
}

function formatRegressionFailure(failure: RegressionAuditViolation | undefined) {
  if (!failure) return 'n/a';
  return `#${failure.row_no} ${failure.failing_rule}; expected ${failure.expected}; actual ${failure.actual}`;
}

function summaryQaMapMatches(
  actual: Record<string, TodayQaCategorySummary>,
  declared: Record<string, TodayQaCategorySummary> | undefined
) {
  if (!declared) return false;
  const actualKeys = Object.keys(actual).sort();
  const declaredKeys = Object.keys(declared).sort();
  if (JSON.stringify(actualKeys) !== JSON.stringify(declaredKeys)) return false;
  return actualKeys.every((key) => {
    const left = actual[key];
    const right = declared[key];
    return left.total === right.total && left.bug === right.bug && left.review === right.review;
  });
}

function scalarMapMatches(actual: Record<string, number>, declared: Record<string, number> | undefined) {
  if (!declared) return false;
  const actualKeys = Object.keys(actual).sort();
  const declaredKeys = Object.keys(declared).sort();
  return (
    JSON.stringify(actualKeys) === JSON.stringify(declaredKeys) &&
    actualKeys.every((key) => actual[key] === declared[key])
  );
}

function resolveArtifactPath(value: string | undefined, summaryPath: string) {
  if (!value) return null;
  return path.isAbsolute(value) ? value : path.resolve(path.dirname(summaryPath), value);
}

function findProjectRoot(startPath: string) {
  let current = path.dirname(path.resolve(startPath));
  while (true) {
    try {
      const packageJson = JSON.parse(fsSync.readFileSync(path.join(current, 'package.json'), 'utf8')) as { name?: string };
      if (packageJson.name === 'sunaar-bot') return current;
    } catch {
      // Keep walking upward.
    }
    const parent = path.dirname(current);
    if (parent === current) return process.cwd();
    current = parent;
  }
}

function addCheck(
  checks: LanguageReadinessCheck[],
  condition: boolean,
  messages: { id: string; pass: string; fail: string }
) {
  checks.push({
    id: messages.id,
    status: condition ? 'pass' : 'fail',
    message: condition ? messages.pass : messages.fail
  });
}
