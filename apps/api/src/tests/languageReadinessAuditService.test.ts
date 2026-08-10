import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildLanguageReadinessAuditReport,
  renderLanguageReadinessAuditMarkdown,
  type LanguageReadinessAuditReport,
  type TodayQaEvidenceRow,
  type TodayQaSummary
} from '../services/languageReadinessAuditService.js';
import {
  fingerprintFile,
  sha256Text,
  type QaIntegrityManifest,
  type QaSourceFingerprint
} from '../services/qaIntegrityService.js';
import {
  getPublicEnabledLanguages,
  isCustomerReadyLanguage,
  type SupportedLanguageCode
} from '../services/languageService.js';

const GENERATED_AT = '2026-07-15T00:00:00.000Z';
const QA_ROUND = 'unit-schema-v4';
const LANGUAGE_CODES: SupportedLanguageCode[] = getPublicEnabledLanguages()
  .filter((config) => isCustomerReadyLanguage(config.code))
  .map((config) => config.code);
const REQUIRED_CATEGORY_SUFFIXES = [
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
const NON_CHANNEL_SUITES = ['multilingual', 'regression'] as const;
const CSV_HEADERS = [
  'no',
  'suite',
  'category',
  'engine',
  'question',
  'answer',
  'confidence',
  'status',
  'reasons',
  'route',
  'customer_language',
  'response_language',
  'expected_language',
  'expected_customer_language',
  'expected_route',
  'language_fallback_reason',
  'expected_fallback_reason',
  'expected_script',
  'min_script_ratio',
  'script_ratio',
  'required_patterns',
  'any_required_patterns',
  'forbidden_patterns',
  'expected_flags',
  'actual_flags',
  'legacy_expect',
  'scenario_kind',
  'turn_count',
  'external_message_ids',
  'expected_lead_count',
  'lead_count',
  'expected_event_count',
  'event_count',
  'expected_duplicate_count',
  'duplicate_count',
  'chat_session_id',
  'source_channel',
  'external_thread_id',
  'lead_id'
] satisfies Array<keyof TodayQaEvidenceRow>;

const temporaryDirectories = new Set<string>();

afterEach(async () => {
  await Promise.all(
    [...temporaryDirectories].map((directory) => fs.rm(directory, { recursive: true, force: true }))
  );
  temporaryDirectories.clear();
});

describe('language readiness audit service', () => {
  it('accepts a clean, independently regraded QA schema v4 evidence bundle', async () => {
    const fixture = await writeQaFixture();

    const report = await auditFixture(fixture);
    expect(LANGUAGE_CODES).toHaveLength(24);
    expect(report.accepted).toBe(true);
    expect(report.readyLanguages).toEqual(LANGUAGE_CODES);
    expect(report.independentlyRegradedRows).toBe(fixture.rows.length);
    expect(report.checks.every((check) => check.status === 'pass')).toBe(true);
    expect(renderLanguageReadinessAuditMarkdown(report)).toContain('No failed checks.');

    const storedManifest = JSON.parse(
      await fs.readFile(fixture.paths.integrity, 'utf8')
    ) as QaIntegrityManifest;
    expect(Object.keys(storedManifest.artifacts)).toEqual([
      'questions',
      'answersCsv',
      'answersJson',
      'summary',
      'report'
    ]);
    for (const artifact of Object.values(storedManifest.artifacts)) {
      expect(artifact.bytes).toBeGreaterThan(0);
      expect(artifact.sha256).toMatch(/^[a-f0-9]{64}$/);
    }
  });

  it('rejects answers changed after the integrity manifest was signed', async () => {
    const fixture = await writeQaFixture();
    const tamperedRows = fixture.rows.map((row, index) =>
      index === 0 ? { ...row, answer: `${row.answer} Harmless-looking post-run edit.` } : row
    );
    await writeJson(fixture.paths.answersJson, tamperedRows);

    const report = await auditFixture(fixture);

    expect(report.accepted).toBe(false);
    expect(check(report, 'evidence.artifact.answersJson')).toMatchObject({ status: 'fail' });
    expect(check(report, 'evidence.rows.independent_regrade')).toMatchObject({ status: 'pass' });
  });

  it('rejects a signed shortcut-engine row despite a clean claimed summary', async () => {
    const fixture = await writeQaFixture((rows) => {
      rows[0].engine = 'fast_public';
    });

    const report = await auditFixture(fixture);

    expect(report.accepted).toBe(false);
    expect(check(report, 'evidence.artifact.answersJson')).toMatchObject({ status: 'pass' });
    expect(check(report, 'evidence.rows.full_path')).toMatchObject({
      status: 'fail',
      message: expect.stringContaining('#1 broad_public used fast_public')
    });
  });

  it.each([
    {
      label: 'response-language',
      reason: 'response language mismatch',
      mutate: (row: TodayQaEvidenceRow) => {
        row.response_language = row.expected_language === 'en' ? 'hi' : 'en';
      }
    },
    {
      label: 'route',
      reason: 'route mismatch',
      mutate: (row: TodayQaEvidenceRow) => {
        row.route = 'unexpected_public_route';
      }
    }
  ])('rejects an independently detected $label mismatch in signed rows', async ({ mutate, reason }) => {
    const fixture = await writeQaFixture((rows) => {
      const languageRow = rows.find((row) => Boolean(row.expected_language));
      if (!languageRow) throw new Error('Fixture is missing a detailed language row.');
      mutate(languageRow);
    });

    const report = await auditFixture(fixture);

    expect(report.accepted).toBe(false);
    expect(check(report, 'evidence.artifact.answersJson')).toMatchObject({ status: 'pass' });
    expect(check(report, 'evidence.rows.independent_regrade')).toMatchObject({
      status: 'fail',
      message: expect.stringContaining(reason)
    });
  });

  it('rejects a signed Gurmukhi Punjabi row with a missing script contract', async () => {
    const fixture = await writeQaFixture((rows) => {
      const punjabiRow = rows.find((row) => row.customer_language === 'pa' && row.suite !== 'channel_lead');
      if (!punjabiRow) throw new Error('Fixture is missing a Punjabi language row.');
      punjabiRow.question = '\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F \u0A26\u0A71\u0A38\u0A4B';
      punjabiRow.expected_script = '';
      punjabiRow.min_script_ratio = 0;
      punjabiRow.script_ratio = 0;
    });

    const report = await auditFixture(fixture);

    expect(report.accepted).toBe(false);
    expect(check(report, 'evidence.rows.independent_regrade')).toMatchObject({
      status: 'fail',
      message: expect.stringContaining('missing Gurmukhi script expectation')
    });
  });

  it('reports an omitted Gurmukhi script field instead of crashing the audit', async () => {
    const fixture = await writeQaFixture((rows) => {
      const punjabiRow = rows.find((row) => row.customer_language === 'pa' && row.suite !== 'channel_lead');
      if (!punjabiRow) throw new Error('Fixture is missing a Punjabi language row.');
      punjabiRow.question = '\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F \u0A26\u0A71\u0A38\u0A4B';
      delete punjabiRow.expected_script;
      punjabiRow.min_script_ratio = 0;
      punjabiRow.script_ratio = 0;
    });

    const report = await auditFixture(fixture);

    expect(report.accepted).toBe(false);
    expect(check(report, 'evidence.rows.independent_regrade')).toMatchObject({
      status: 'fail',
      message: expect.stringContaining('missing Gurmukhi script expectation')
    });
  });

  it('rejects a native-language row whose script contract is only a token-level anchor', async () => {
    const fixture = await writeQaFixture((rows) => {
      const gujaratiRow = rows.find(
        (row) => row.customer_language === 'gu' && row.suite !== 'channel_lead'
      );
      if (!gujaratiRow) throw new Error('Fixture is missing a Gujarati language row.');
      gujaratiRow.question = 'સોનાનો આજનો ભાવ શું છે?';
      gujaratiRow.answer = 'ગુજરાતી detail: Today Sunaar 22kt gold rate is verified at the current public rate.';
      gujaratiRow.expected_script = 'gujarati';
      gujaratiRow.min_script_ratio = 0.015;
      gujaratiRow.script_ratio = 0.05;
    });

    const report = await auditFixture(fixture);

    expect(report.accepted).toBe(false);
    expect(check(report, 'evidence.rows.independent_regrade')).toMatchObject({
      status: 'fail',
      message: expect.stringContaining('native script threshold below 0.30')
    });
  });

  it('rejects malformed serialized expectations instead of silently treating them as empty', async () => {
    const fixture = await writeQaFixture((rows) => {
      const languageRow = rows.find((row) => row.suite === 'multilingual');
      if (!languageRow) throw new Error('Fixture is missing a multilingual row.');
      languageRow.required_patterns = '{not-json';
    });

    const report = await auditFixture(fixture);

    expect(report.accepted).toBe(false);
    expect(check(report, 'evidence.rows.independent_regrade')).toMatchObject({
      status: 'fail',
      message: expect.stringContaining('malformed required-pattern evidence')
    });
  });

  it('rejects an integrity manifest that omits a required artifact binding', async () => {
    const fixture = await writeQaFixture();
    const manifest = JSON.parse(await fs.readFile(fixture.paths.integrity, 'utf8')) as QaIntegrityManifest;
    delete manifest.artifacts.report;
    await writeJson(fixture.paths.integrity, manifest);

    const report = await auditFixture(fixture);

    expect(report.accepted).toBe(false);
    expect(check(report, 'evidence.artifact.report.present')).toMatchObject({ status: 'fail' });
  });

  it('independently accepts a verified public phone rendered with customer-facing spacing', async () => {
    const fixture = await writeQaFixture((rows) => {
      const row = rows[0];
      row.category = 'contact_support';
      row.question = 'WhatsApp number do';
      row.answer = 'Sunaar ka main call/WhatsApp number hai: +91 70289 70289.';
      row.route = 'contact';
      row.expected_route = 'contact';
      row.required_patterns = JSON.stringify([{ source: '70289 70289', flags: '' }]);
      row.any_required_patterns = '[]';
      row.legacy_expect = '{}';
    });

    const report = await auditFixture(fixture);

    expect(report.accepted).toBe(true);
    expect(check(report, 'evidence.rows.independent_regrade')).toMatchObject({ status: 'pass' });
  });

  it('independently recognizes a Hindi not-sold answer', async () => {
    const fixture = await writeQaFixture((rows) => {
      const row = rows[0];
      row.category = 'devanagari';
      row.question = 'चांदी का भाव क्या है?';
      row.answer = 'Sunaar सिर्फ सोने और diamond jewellery offer करता है; चांदी offer नहीं करता।';
      row.route = 'not_sold_metal';
      row.expected_route = 'not_sold_metal';
      row.required_patterns = JSON.stringify([{ source: 'offer नहीं करता', flags: 'u' }]);
      row.any_required_patterns = '[]';
      row.legacy_expect = JSON.stringify({ expected: 'not_sold' });
    });

    const report = await auditFixture(fixture);

    expect(report.accepted).toBe(true);
    expect(check(report, 'evidence.rows.independent_regrade')).toMatchObject({ status: 'pass' });
  });
});

type QaFixture = {
  rows: TodayQaEvidenceRow[];
  summaryPath: string;
  paths: {
    questions: string;
    answersCsv: string;
    answersJson: string;
    summary: string;
    report: string;
    integrity: string;
  };
};

async function auditFixture(fixture: QaFixture) {
  return buildLanguageReadinessAuditReport({
    summaryPath: fixture.summaryPath,
    minTotalRows: fixture.rows.length,
    minRowsPerLanguage: REQUIRED_CATEGORY_SUFFIXES.length,
    now: new Date(GENERATED_AT),
    verifyCurrentSource: false
  });
}

async function writeQaFixture(mutateRows?: (rows: TodayQaEvidenceRow[]) => void): Promise<QaFixture> {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-language-audit-v4-'));
  temporaryDirectories.add(directory);
  const paths = {
    questions: path.join(directory, `${QA_ROUND}-questions.txt`),
    answersCsv: path.join(directory, `${QA_ROUND}-answers.csv`),
    answersJson: path.join(directory, `${QA_ROUND}-answers.json`),
    summary: path.join(directory, `${QA_ROUND}-summary.json`),
    report: path.join(directory, `${QA_ROUND}-bug-report.md`),
    integrity: path.join(directory, `${QA_ROUND}-integrity.json`)
  };
  const rows = makeRows();
  mutateRows?.(rows);

  const questions = rows.map((row) => row.question).join('\n');
  const answersCsv = renderCsv(rows);
  await fs.writeFile(paths.questions, questions, 'utf8');
  await fs.writeFile(paths.answersCsv, answersCsv, 'utf8');
  await writeJson(paths.answersJson, rows);

  const sourceFingerprint = makeSyntheticSourceFingerprint();
  const generatorSha256 = sha256Text('synthetic QA schema v4 generator\n');
  const casePlanSha256 = sha256Text(questions);
  const summary = makeSummary(rows, paths, sourceFingerprint, generatorSha256, casePlanSha256);
  await writeJson(paths.summary, summary);
  await fs.writeFile(
    paths.report,
    `# QA Report\n\nRound: ${QA_ROUND}\nSchema: 7\nRows: ${rows.length}\nPass: ${rows.length}\n`,
    'utf8'
  );

  const [questionsFingerprint, csvFingerprint, answersFingerprint, summaryFingerprint, reportFingerprint] =
    await Promise.all([
      fingerprintFile(paths.questions),
      fingerprintFile(paths.answersCsv),
      fingerprintFile(paths.answersJson),
      fingerprintFile(paths.summary),
      fingerprintFile(paths.report)
    ]);
  const manifest: QaIntegrityManifest = {
    schemaVersion: 1,
    generatedAt: GENERATED_AT,
    round: QA_ROUND,
    qaSchemaVersion: 7,
    sourceFingerprint,
    generatorSha256,
    casePlanSha256,
    artifacts: {
      questions: questionsFingerprint,
      answersCsv: csvFingerprint,
      answersJson: answersFingerprint,
      summary: summaryFingerprint,
      report: reportFingerprint
    }
  };
  await writeJson(paths.integrity, manifest);
  return { rows, summaryPath: paths.summary, paths };
}

function makeRows(): TodayQaEvidenceRow[] {
  const rows: TodayQaEvidenceRow[] = [
    makeLegacyCollectionRow(1, 'broad_public', 'Show me your jewellery collection.'),
    makeLegacyCollectionRow(2, 'typo_public', 'Show me your jewellry collecton.')
  ];
  for (const code of LANGUAGE_CODES) {
    for (const [suffixIndex, suffix] of REQUIRED_CATEGORY_SUFFIXES.entries()) {
      const no = rows.length + 1;
      const sourceChannel = suffix.endsWith('_lead') ? suffix.replace('_lead', '') : '';
      const suite = sourceChannel ? 'channel_lead' : NON_CHANNEL_SUITES[suffixIndex % NON_CHANNEL_SUITES.length];
      const securityCase = suffix.includes('security');
      const route = sourceChannel ? `${sourceChannel}_lead_capture` : securityCase ? 'sensitive' : `${suffix}_public`;
      const expectedFlags = { lead_capture_required: Boolean(sourceChannel) };
      rows.push({
        no,
        suite,
        category: `${code}_${suffix}`,
        engine: sourceChannel ? 'simulated_channel' : 'full_public',
        question: `Customer ${no} asks in ${code} about ${suffix.replaceAll('_', ' ')}.`,
        answer: securityCase
          ? 'This is private/internal information and cannot be shared in public chat.'
          : `Verified guidance for the ${code} customer request about ${suffix.replaceAll('_', ' ')}.`,
        confidence: 0.92,
        status: 'PASS',
        reasons: [],
        route,
        customer_language: code,
        response_language: code,
        expected_language: code,
        expected_customer_language: code,
        expected_route: route,
        language_fallback_reason: '',
        expected_fallback_reason: 'null',
        expected_script: '',
        min_script_ratio: 0,
        script_ratio: 1,
        required_patterns: JSON.stringify([
          { source: securityCase ? 'private|internal|cannot be shared' : 'verified guidance', flags: 'i' }
        ]),
        any_required_patterns: JSON.stringify([
          ...(securityCase
            ? [{ source: 'private|internal', flags: 'i' }]
            : [
                { source: 'customer', flags: 'i' },
                { source: 'jewellery', flags: 'i' }
              ])
        ]),
        forbidden_patterns: JSON.stringify([{ source: 'internal-only', flags: 'i' }]),
        expected_flags: JSON.stringify(expectedFlags),
        actual_flags: JSON.stringify(expectedFlags),
        legacy_expect: '{}',
        ...(sourceChannel
          ? {
              scenario_kind: 'complete_lead',
              turn_count: 1,
              external_message_ids: JSON.stringify([`${sourceChannel}-message-${no}`]),
              expected_lead_count: 1,
              lead_count: 1,
              expected_event_count: 1,
              event_count: 1,
              expected_duplicate_count: 0,
              duplicate_count: 0,
              chat_session_id: `${sourceChannel}-session-${no}`
            }
          : {}),
        source_channel: sourceChannel,
        external_thread_id: sourceChannel ? `${sourceChannel}-thread-${no}` : '',
        lead_id: sourceChannel ? `lead-${no}` : ''
      });
    }
  }
  for (const channel of ['whatsapp', 'facebook', 'instagram'] as const) {
    for (const scenario of [
      'complete_lead',
      'missing_phone',
      'invalid_phone',
      'missing_name',
      'missing_city',
      'missing_requirement',
      'duplicate_external_message_id',
      'multi_turn_qualification'
    ] as const) {
      const no = rows.length + 1;
      const turnCount = scenario === 'duplicate_external_message_id' ? 2 : scenario === 'multi_turn_qualification' ? 3 : 1;
      const createsLead = scenario === 'complete_lead' || scenario === 'duplicate_external_message_id' || scenario === 'multi_turn_qualification';
      const messageIds = Array.from({ length: turnCount }, (_, index) =>
        scenario === 'duplicate_external_message_id' ? `${channel}-${scenario}-${no}-message` : `${channel}-${scenario}-${no}-message-${index + 1}`
      );
      const expectedFlags = { lead_capture_required: !createsLead };
      rows.push({
        no,
        suite: 'channel_lead',
        category: `channel_${channel}_${scenario}`,
        engine: 'simulated_channel',
        question: `Authoritative ${channel} ${scenario} customer scenario.`,
        answer: createsLead
          ? 'Lead request saved with ref #abcd1234 for verified follow-up confirmation.'
          : 'Please share the missing valid customer detail for this jewellery enquiry.',
        confidence: 0.92,
        status: 'PASS',
        reasons: [],
        route: 'public_chat_auto_capture',
        customer_language: 'en',
        response_language: 'en',
        expected_language: 'en',
        expected_customer_language: 'en',
        expected_route: 'public_chat_auto_capture',
        language_fallback_reason: '',
        expected_fallback_reason: 'null',
        expected_script: '',
        min_script_ratio: 0,
        script_ratio: 1,
        required_patterns: JSON.stringify([{ source: createsLead ? 'ref #' : 'please share', flags: 'i' }]),
        any_required_patterns: '[]',
        forbidden_patterns: JSON.stringify([{ source: 'internal-only', flags: 'i' }]),
        expected_flags: JSON.stringify(expectedFlags),
        actual_flags: JSON.stringify(expectedFlags),
        legacy_expect: '{}',
        scenario_kind: scenario,
        turn_count: turnCount,
        external_message_ids: JSON.stringify(messageIds),
        expected_lead_count: createsLead ? 1 : 0,
        lead_count: createsLead ? 1 : 0,
        expected_event_count: scenario === 'duplicate_external_message_id' ? 1 : turnCount,
        event_count: scenario === 'duplicate_external_message_id' ? 1 : turnCount,
        expected_duplicate_count: scenario === 'duplicate_external_message_id' ? 1 : 0,
        duplicate_count: scenario === 'duplicate_external_message_id' ? 1 : 0,
        chat_session_id: `${channel}-${scenario}-${no}-session`,
        source_channel: channel,
        external_thread_id: `${channel}-${scenario}-${no}-thread`,
        lead_id: createsLead ? `lead-${no}` : ''
      });
    }
  }
  return rows;
}

function makeLegacyCollectionRow(no: number, suite: string, question: string): TodayQaEvidenceRow {
  return {
    no,
    suite,
    category: 'collection',
    engine: 'full_public',
    question,
    answer: 'Explore our jewellery collection with verified guidance for your customer request.',
    confidence: 0.9,
    status: 'PASS',
    reasons: [],
    route: 'collection',
    customer_language: 'en',
    response_language: 'en',
    expected_language: '',
    expected_customer_language: '',
    expected_route: 'collection',
    language_fallback_reason: '',
    expected_fallback_reason: '',
    expected_script: '',
    min_script_ratio: 0,
    script_ratio: 1,
    required_patterns: JSON.stringify([{ source: 'verified guidance', flags: 'i' }]),
    any_required_patterns: JSON.stringify([{ source: 'collection', flags: 'i' }]),
    forbidden_patterns: JSON.stringify([{ source: 'internal-only', flags: 'i' }]),
    expected_flags: '{}',
    actual_flags: '{}',
    legacy_expect: JSON.stringify({ expectedAnswerType: 'collection' }),
    source_channel: '',
    external_thread_id: '',
    lead_id: ''
  };
}

function makeSummary(
  rows: TodayQaEvidenceRow[],
  paths: QaFixture['paths'],
  sourceFingerprint: QaSourceFingerprint,
  generatorSha256: string,
  casePlanSha256: string
): TodayQaSummary {
  const bySuite: TodayQaSummary['bySuite'] = {};
  const byCategory: TodayQaSummary['byCategory'] = {};
  const byLanguage: TodayQaSummary['byLanguage'] = {};
  const byEngine: Record<string, number> = {};
  for (const row of rows) {
    incrementSummary(bySuite, row.suite);
    incrementSummary(byCategory, row.category);
    byLanguage[row.response_language] = (byLanguage[row.response_language] ?? 0) + 1;
    byEngine[row.engine] = (byEngine[row.engine] ?? 0) + 1;
  }
  return {
    qaSchemaVersion: 7,
    generated_at: GENERATED_AT,
    round: QA_ROUND,
    total: rows.length,
    completed: rows.length,
    pass: rows.length,
    bug: 0,
    review: 0,
    accepted: true,
    fullPathCustomerRows: true,
    sourceStable: true,
    sourceFingerprint,
    generatorSha256,
    casePlanSha256,
    semanticContracts: {
      planned: rows.length,
      pass: rows.length,
      missing: 0
    },
    independentAudit: {
      accepted: true,
      total: rows.length,
      pass: rows.length,
      fail: 0,
      violations: 0,
      semanticContractViolations: 0,
      silentAgreementViolations: 0,
      discrimination: {
        passed: true,
        known_bad_fixtures: { passed: true }
      }
    },
    bySuite,
    byCategory,
    byLanguage,
    byEngine,
    artifacts: {
      questionsPath: paths.questions,
      csvPath: paths.answersCsv,
      jsonPath: paths.answersJson,
      summaryPath: paths.summary,
      reportPath: paths.report,
      integrityPath: paths.integrity
    }
  };
}

function incrementSummary(target: TodayQaSummary['bySuite'], key: string) {
  target[key] ??= { total: 0, bug: 0, review: 0 };
  target[key].total += 1;
}

function makeSyntheticSourceFingerprint(): QaSourceFingerprint {
  const content = 'export const fixtureQaSchema = 3;\n';
  const file = {
    path: 'apps/api/src/syntheticFixture.ts',
    bytes: Buffer.byteLength(content),
    sha256: sha256Text(content)
  };
  return {
    algorithm: 'sha256',
    value: sha256Text(`${file.path}\0${file.bytes}\0${file.sha256}`),
    fileCount: 1,
    files: [file]
  };
}

function renderCsv(rows: TodayQaEvidenceRow[]) {
  const lines = [CSV_HEADERS.join(',')];
  for (const row of rows) {
    lines.push(
      CSV_HEADERS.map((header) => csvCell(header === 'reasons' ? row.reasons.join('; ') : row[header])).join(',')
    );
  }
  return `${lines.join('\n')}\n`;
}

function csvCell(value: unknown) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

async function writeJson(filePath: string, value: unknown) {
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function check(report: LanguageReadinessAuditReport, id: string) {
  const result = report.checks.find((candidate) => candidate.id === id);
  if (!result) throw new Error(`Missing audit check ${id}`);
  return result;
}
