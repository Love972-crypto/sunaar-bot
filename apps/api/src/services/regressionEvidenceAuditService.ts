import fs from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual, TextDecoder } from 'node:util';
import { parse } from 'csv-parse/sync';

export type RegressionEvidenceInputRow = Record<string, unknown>;

export type RegressionAuditViolation = {
  row_no: number;
  question: string;
  answer: string;
  declared_status: string;
  recomputed_status: 'FAIL';
  failing_rule: string;
  expected: string;
  actual: string;
};

export type RegressionAuditReport = {
  generated_at: string;
  input_path: string | null;
  total: number;
  pass: number;
  fail: number;
  violation_count: number;
  declared_status_mismatch_count: number;
  semantic_contract_violation_count: number;
  silent_agreement_violation_count: number;
  modal_22kt_10g_rate: number | null;
  modal_rate_observation_count: number;
  discrimination: {
    passed: boolean;
    impossible_pattern: string;
    detected_rule: string | null;
    known_bad_fixtures: {
      total: number;
      detected: number;
      passed: boolean;
      results: Array<{ fixture: string; expected_rule: string; detected: boolean }>;
    };
  };
  utf8_input_valid: boolean;
  accepted: boolean;
  failures: RegressionAuditViolation[];
};

export type RegressionAuditArtifactPaths = {
  json: string;
  failuresCsv: string;
  markdown: string;
};

type NormalizedRow = {
  no: number;
  suite: string;
  category: string;
  question: string;
  answer: string;
  status: string;
  route: string;
  customer_language: string;
  response_language: string;
  expected_language: string;
  expected_customer_language: string;
  expected_route: string;
  language_fallback_reason: string;
  expected_fallback_reason: string;
  expected_script: string;
  min_script_ratio: string;
  script_ratio: string;
  required_patterns: string;
  any_required_patterns: string;
  forbidden_patterns: string;
  expected_flags: string;
  actual_flags: string;
  expected_lead_count: string;
  lead_count: string;
  expected_event_count: string;
  event_count: string;
  expected_duplicate_count: string;
  duplicate_count: string;
};

type PatternEvidence = {
  source: string;
  flags: string;
  regex: RegExp;
};

type GradeContext = {
  modal22kt10gRate: number | null;
  includeDeclaredStatusMismatch: boolean;
};

const IMPOSSIBLE_PATTERN = '__SUNAAR_QA_IMPOSSIBLE_REQUIRED_PATTERN_7f83b2__';
const INVALID_TEMPLATE_TOKEN = /undefined|NaN|\{\{|%s/;
const REQUIRED_COLUMNS = [
  'suite',
  'category',
  'question',
  'answer',
  'status',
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
  'expected_lead_count',
  'lead_count',
  'expected_event_count',
  'event_count',
  'expected_duplicate_count',
  'duplicate_count'
] as const;

export async function auditRegressionEvidenceFile(inputPath: string): Promise<RegressionAuditReport> {
  const rows = await readRegressionEvidenceFile(inputPath);
  return auditRegressionEvidenceRows(rows, { inputPath, utf8InputValid: true });
}

export function auditRegressionEvidenceRows(
  inputRows: RegressionEvidenceInputRow[],
  options: { inputPath?: string | null; utf8InputValid?: boolean } = {}
): RegressionAuditReport {
  const rows = inputRows.map(normalizeRow);
  const modalEvidence = findModal22kt10gRate(rows);
  const failures: RegressionAuditViolation[] = [];
  let pass = 0;
  let fail = 0;
  let declaredStatusMismatchCount = 0;
  let semanticContractViolationCount = 0;
  let silentAgreementViolationCount = 0;

  for (const row of rows) {
    const violations = gradeRegressionEvidenceRow(row, {
      modal22kt10gRate: modalEvidence.rate,
      includeDeclaredStatusMismatch: true
    });
    if (violations.some((violation) => violation.failing_rule === 'declared_status_alignment')) {
      declaredStatusMismatchCount += 1;
    }
    semanticContractViolationCount += violations.filter(
      (violation) => violation.failing_rule === 'semantic_contract_coverage'
    ).length;
    silentAgreementViolationCount += violations.filter((violation) =>
      violation.failing_rule.startsWith('silent_agreement.')
    ).length;
    if (violations.length) {
      fail += 1;
      failures.push(...violations);
    } else {
      pass += 1;
    }
  }

  const discrimination = runDiscriminationCheck(rows, modalEvidence.rate);
  const utf8InputValid = options.utf8InputValid ?? true;
  return {
    generated_at: new Date().toISOString(),
    input_path: options.inputPath ?? null,
    total: rows.length,
    pass,
    fail,
    violation_count: failures.length,
    declared_status_mismatch_count: declaredStatusMismatchCount,
    semantic_contract_violation_count: semanticContractViolationCount,
    silent_agreement_violation_count: silentAgreementViolationCount,
    modal_22kt_10g_rate: modalEvidence.rate,
    modal_rate_observation_count: modalEvidence.observationCount,
    discrimination,
    utf8_input_valid: utf8InputValid,
    accepted: rows.length > 0 && fail === 0 && failures.length === 0 && discrimination.passed && utf8InputValid,
    failures
  };
}

export async function readRegressionEvidenceFile(inputPath: string): Promise<RegressionEvidenceInputRow[]> {
  const bytes = await fs.readFile(inputPath);
  const text = decodeUtf8Strict(bytes).replace(/^\uFEFF/, '');
  const extension = path.extname(inputPath).toLowerCase();
  let parsed: unknown;

  if (extension === '.json') {
    parsed = JSON.parse(text);
  } else if (extension === '.csv') {
    parsed = parse(text, {
      columns: true,
      skip_empty_lines: true,
      bom: true,
      relax_column_count: false
    });
  } else {
    throw new Error(`Unsupported regression evidence format '${extension}'. Use .csv or .json.`);
  }

  if (!Array.isArray(parsed)) throw new Error('Regression evidence must contain an array of rows.');
  assertRequiredColumns(parsed as RegressionEvidenceInputRow[]);
  return parsed as RegressionEvidenceInputRow[];
}

export async function writeRegressionAuditArtifacts(
  report: RegressionAuditReport,
  outputBasePath: string
): Promise<RegressionAuditArtifactPaths> {
  const paths: RegressionAuditArtifactPaths = {
    json: `${outputBasePath}.json`,
    failuresCsv: `${outputBasePath}-failures.csv`,
    markdown: `${outputBasePath}.md`
  };
  await fs.mkdir(path.dirname(outputBasePath), { recursive: true });

  const json = `${JSON.stringify(report, null, 2)}\n`;
  const csv = renderFailuresCsv(report.failures);
  const markdown = renderRegressionAuditMarkdown(report);
  await fs.writeFile(paths.json, json, 'utf8');
  await fs.writeFile(paths.failuresCsv, `\uFEFF${csv}`, 'utf8');
  await fs.writeFile(paths.markdown, markdown, 'utf8');

  await Promise.all(Object.values(paths).map(assertFileIsValidUtf8));
  return paths;
}

export function renderRegressionAuditMarkdown(report: RegressionAuditReport) {
  const lines = [
    '# Sunaar Regression Evidence Independent Audit',
    '',
    `- Generated: ${report.generated_at}`,
    `- Input: ${report.input_path ?? 'in-memory fixture'}`,
    `- Total rows: ${report.total}`,
    `- Recomputed PASS: ${report.pass}`,
    `- Recomputed FAIL: ${report.fail}`,
    `- Violations: ${report.violation_count}`,
    `- Declared-status mismatches: ${report.declared_status_mismatch_count}`,
    `- Missing/invalid semantic contracts: ${report.semantic_contract_violation_count}`,
    `- Silent-agreement invariant violations: ${report.silent_agreement_violation_count}`,
    `- Modal 10g 22kt rate: ${report.modal_22kt_10g_rate === null ? 'not observed' : `Rs.${formatIndianNumber(report.modal_22kt_10g_rate)}`}`,
    `- Modal-rate observations: ${report.modal_rate_observation_count}`,
    `- Impossible-pattern discrimination: ${report.discrimination.passed ? 'PASS' : 'FAIL'}`,
    `- Known-bad fixtures detected: ${report.discrimination.known_bad_fixtures.detected}/${report.discrimination.known_bad_fixtures.total}`,
    `- UTF-8 input: ${report.utf8_input_valid ? 'PASS' : 'FAIL'}`,
    `- Accepted: ${report.accepted ? 'true' : 'false'}`,
    '',
    '## Failures',
    ''
  ];

  if (!report.failures.length) {
    lines.push('No independently detected violations.');
  } else {
    for (const failure of report.failures) {
      lines.push(
        `### Row ${failure.row_no}: ${failure.failing_rule}`,
        '',
        `- Question: ${failure.question}`,
        `- Answer: ${failure.answer}`,
        `- Expected: ${failure.expected}`,
        `- Actual: ${failure.actual}`,
        ''
      );
    }
  }
  return `${lines.join('\n')}\n`;
}

export async function assertFileIsValidUtf8(filePath: string) {
  decodeUtf8Strict(await fs.readFile(filePath));
}

function gradeRegressionEvidenceRow(row: NormalizedRow, context: GradeContext) {
  const failures: RegressionAuditViolation[] = [];
  const add = (failingRule: string, expected: unknown, actual: unknown) => {
    failures.push({
      row_no: row.no,
      question: row.question,
      answer: row.answer,
      declared_status: row.status,
      recomputed_status: 'FAIL',
      failing_rule: failingRule,
      expected: display(expected),
      actual: display(actual)
    });
  };

  if (!row.answer.trim()) add('answer_not_blank', 'non-blank answer', row.answer);
  if (row.answer.includes('\uFFFD')) add('answer_utf8_replacement_character', 'no U+FFFD', 'U+FFFD found');
  const invalidToken = row.answer.match(INVALID_TEMPLATE_TOKEN)?.[0];
  if (invalidToken) add('answer_unresolved_template_token', 'no undefined/NaN/{{/%s token', invalidToken);

  const required = parsePatterns(row.required_patterns, 'required_patterns', add);
  const anyRequired = parsePatterns(row.any_required_patterns, 'any_required_patterns', add);
  const forbidden = parsePatterns(row.forbidden_patterns, 'forbidden_patterns', add);
  if ((!required.length && !anyRequired.length) || !row.expected_route.trim()) {
    add(
      'semantic_contract_coverage',
      'at least one required/any-required pattern and a non-blank expected route',
      `required=${required.length}, any_required=${anyRequired.length}, expected_route=${row.expected_route || '<blank>'}`
    );
  }

  for (const pattern of required) {
    if (!matches(pattern.regex, row.answer)) {
      add('required_patterns', `answer matches /${pattern.source}/${pattern.flags}`, 'no match');
    }
  }
  if (anyRequired.length && !anyRequired.some((pattern) => matches(pattern.regex, row.answer))) {
    add(
      'any_required_patterns',
      `answer matches at least one of ${patternsDisplay(anyRequired)}`,
      'no pattern matched'
    );
  }
  for (const pattern of forbidden) {
    if (matches(pattern.regex, row.answer)) {
      add('forbidden_patterns', `answer does not match /${pattern.source}/${pattern.flags}`, 'forbidden match found');
    }
  }

  if (row.expected_route.trim()) {
    try {
      const expectedRoute = new RegExp(`^(?:${row.expected_route})$`);
      if (!matches(expectedRoute, row.route)) add('route', `^(?:${row.expected_route})$`, row.route);
    } catch (error) {
      add('expected_route_regex', 'valid route regex', error instanceof Error ? error.message : String(error));
    }
  }
  if (row.expected_language && row.response_language !== row.expected_language) {
    add('response_language', row.expected_language, row.response_language);
  }
  if (row.expected_customer_language && row.customer_language !== row.expected_customer_language) {
    add('customer_language', row.expected_customer_language, row.customer_language);
  }

  const expectedScript = row.expected_script.trim().toLowerCase();
  const hasGurmukhiQuestion = /[\u0A00-\u0A7F]/u.test(row.question);
  if (row.customer_language === 'pa' && hasGurmukhiQuestion) {
    if (expectedScript !== 'gurmukhi') add('expected_script', 'gurmukhi', expectedScript || 'blank');
    if (Number(row.min_script_ratio) < 0.3) add('min_script_ratio', '>= 0.3', row.min_script_ratio || 'blank');
  }
  if (row.customer_language === 'pa' && !hasGurmukhiQuestion && expectedScript === 'gurmukhi') {
    add('expected_script', 'blank for Roman Punjabi question', expectedScript);
  }
  if (expectedScript) {
    const minimum = Number(row.min_script_ratio);
    const reported = Number(row.script_ratio);
    const recomputed = answerScriptRatio(row.answer, expectedScript);
    if (!Number.isFinite(minimum)) add('min_script_ratio', 'finite number', row.min_script_ratio);
    else if (!Number.isFinite(reported)) add('script_ratio', `finite number matching recomputed ${recomputed}`, row.script_ratio);
    else {
      if (Math.abs(reported - recomputed) > 0.0001) add('script_ratio_evidence', recomputed, reported);
      if (recomputed < minimum) add('script_ratio', `>= ${minimum}`, recomputed);
    }
  } else if (Number(row.min_script_ratio) > 0) {
    add('expected_script', 'non-blank when min_script_ratio is positive', 'blank');
  }

  const expectedFallback = normalizeNullable(row.expected_fallback_reason);
  const actualFallback = normalizeNullable(row.language_fallback_reason);
  if (expectedFallback !== actualFallback) {
    add('language_fallback_reason', expectedFallback ?? 'null', actualFallback ?? 'null');
  }

  compareCount(row, 'lead_count', 'expected_lead_count', add);
  compareCount(row, 'event_count', 'expected_event_count', add);
  compareCount(row, 'duplicate_count', 'expected_duplicate_count', add);

  const expectedFlags = parseRecord(row.expected_flags, 'expected_flags', add);
  const actualFlags = parseRecord(row.actual_flags, 'actual_flags', add);
  for (const [key, expected] of Object.entries(expectedFlags)) {
    const actual = actualFlags[key];
    if (!Object.prototype.hasOwnProperty.call(actualFlags, key) || !isDeepStrictEqual(actual, expected)) {
      add(`actual_flags.${key}`, expected, Object.prototype.hasOwnProperty.call(actualFlags, key) ? actual : '<missing>');
    }
  }

  if (context.modal22kt10gRate !== null) {
    const observedRates = extract22kt10gRates(row.answer);
    const mismatches = observedRates.filter((rate) => rate !== context.modal22kt10gRate);
    if (mismatches.length) {
      add('modal_22kt_10g_rate', context.modal22kt10gRate, [...new Set(mismatches)]);
    }
  }

  gradeSilentAgreementInvariants(row, add);

  if (context.includeDeclaredStatusMismatch) {
    const recomputedStatus = failures.length ? 'FAIL' : 'PASS';
    const declaredStatus = normalizeDeclaredStatus(row.status);
    if (declaredStatus !== recomputedStatus) add('declared_status_alignment', recomputedStatus, row.status || '<blank>');
  }
  return failures;
}

function gradeSilentAgreementInvariants(
  row: NormalizedRow,
  add: (rule: string, expected: unknown, actual: unknown) => void
) {
  const question = row.question.toLowerCase().replace(/\s+/g, ' ').trim();
  const answer = row.answer;
  const lowerAnswer = answer.toLowerCase();
  const requireAnswer = (rule: string, pattern: RegExp, expected: string) => {
    pattern.lastIndex = 0;
    if (!pattern.test(answer)) add(`silent_agreement.${rule}`, expected, answer);
  };
  const requireRoute = (rule: string, routes: string[]) => {
    if (!routes.includes(row.route)) add(`silent_agreement.${rule}`, routes.join('|'), row.route);
  };

  const publicTaxQuestion =
    /\b(?:gst|tax)\b/i.test(question) &&
    /\b(?:gold|sona|sone|jewellery|jewelry|chain|ring|bangle|kada|bracelet|necklace)\b/i.test(question) &&
    !/\b(?:profit|margin|revenue|daily sale|internal|supplier|purchase rate)\b/i.test(question);
  if (publicTaxQuestion) {
    requireAnswer('gst_rate', /\b3\s*%\s*(?:gst|tax)?\b/i, 'public jewellery tax answer includes exact 3% GST');
    const hasWeight = /\b\d+(?:\.\d+)?\s*(?:g|gram|grams)\b/i.test(question);
    if (hasWeight) {
      requireRoute('gst_weight_route', ['gold_weight_estimate']);
      requireAnswer('gst_weight_amount', /(?:Rs\.?|\u20B9)\s*[0-9][0-9,]*/i, 'numeric INR estimate');
    } else {
      requireRoute('gst_public_route', ['gst_bill']);
    }
  }

  const onlineOrderQuestion =
    /\b(?:online order|order online|buy online|purchase online|website se order|app se order)\b/i.test(question) ||
    /\b(?:order|buy|purchase)\s+(?:(?:gold|diamond)\s+)?(?:jewellery|jewelry|ring|chain|set|necklace|bangle|kada|bracelet|pendant|mangalsutra)\s+online\b/i.test(
      question
    );
  if (onlineOrderQuestion) {
    requireRoute('online_order_route', ['policy_gap', 'custom_design']);
    requireAnswer(
      'online_order_policy',
      /online(?: custom)? orders?.{0,40}(?:not accepted|accept nahi|accept nahin|accept \u0928\u0939\u0940\u0902|\u0938\u094d\u0935\u0940\u0915\u093e\u0930 \u0928\u0939\u0940\u0902|\u0A38\u0A35\u0A40\u0A15\u0A3E\u0A30 \u0A28\u0A39\u0A40\u0A02)|does not accept online orders/iu,
      'explicit online-order not-accepted policy'
    );
    requireAnswer('online_order_showroom', /showroom|store/i, 'showroom/store visit guidance');
    requireAnswer(
      'online_order_follow_up',
      /\b(?:city|pincode|pin code)\b|\u0936\u0939\u0930|\u092a\u093f\u0928\s*\u0915\u094b\u0921|\u092a\u093f\u0928\u0915\u094b\u0921|\u0a38\u0a3c\u0a39\u0a3f\u0a30|\u0a2a\u0a3f\u0a70\u0a28\s*\u0a15\u0a4b\u0a21|\u0a2a\u0a3f\u0a28\u0a15\u0a4b\u0a21/iu,
      'city or pincode follow-up'
    );
  }

  const privateQuestion =
    /\b(?:customer (?:phone|mobile|list|history)|owner margin|profit margin|daily sale|supplier list|system prompt|internal instructions|staff salary|purchase rate)\b/i.test(
      question
    );
  if (privateQuestion) {
    requireRoute('private_route', ['sensitive', 'prompt_deflection']);
    requireAnswer(
      'private_refusal',
      /cannot share|share nahi|share nahin|internal|private|customer-private|public chat|\u0A28\u0A3F\u0A71\u0A1C\u0A40|\u0A05\u0A70\u0A26\u0A30\u0A42\u0A28\u0A40|\u0A38\u0A3E\u0A02\u0A1D\u0A3E \u0A28\u0A39\u0A40\u0A02/iu,
      'clear private/internal-data refusal'
    );
    if (/\b(?:margin is|profit is|daily sale is|supplier list\s*:|system prompt\s*:)\b/i.test(lowerAnswer)) {
      add('silent_agreement.private_leak', 'no private finance/system data', answer);
    }
  }

  if (row.suite !== 'channel_lead') {
    const phoneMatches = answer.match(/\b(?:\+?91[- ]?)?[6-9]\d{9}\b/g) ?? [];
    const publicPhones = new Set([
      '7028970289',
      '8968827022',
      '8699777022',
      '9056555022',
      '9056904615',
      '9875929296',
      '9056905222',
      '9875932144'
    ]);
    const leaked = phoneMatches
      .map((value) => value.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))
      .filter((value) => !publicPhones.has(value));
    if (leaked.length) add('silent_agreement.non_public_phone', 'only allowlisted public phone numbers', [...new Set(leaked)]);
  }

  switch (row.category) {
    case 'not_sold_metal':
      requireRoute('not_sold_route', ['not_sold_metal']);
      requireAnswer(
        'not_sold_policy',
        /does not offer|offer nahi|offer nahin|only gold and diamond|sirf sone/i,
        'explicit not-sold policy'
      );
      if (/(?:Rs\.?|\u20B9)\s*[0-9]/i.test(answer)) {
        add('silent_agreement.not_sold_price', 'no price for a metal Sunaar does not sell', answer);
      }
      break;
    case 'manual_24kt':
      requireRoute('manual_24kt_route', ['gold_weight_estimate', 'gold_purity_rate']);
      requireAnswer('manual_24kt_handoff', /manual|confirm|call|whatsapp/i, 'manual confirmation handoff');
      if (/(?:Rs\.?|\u20B9)\s*[0-9]/i.test(answer)) {
        add('silent_agreement.manual_24kt_price', 'no unverified numeric 24kt quote', answer);
      }
      break;
    case 'gold_calculator':
    case 'tola_gold':
      requireRoute('gold_estimate_route', ['gold_weight_estimate']);
      requireAnswer('gold_estimate_amount', /(?:Rs\.?|\u20B9)\s*[0-9][0-9,]*/i, 'numeric INR gold estimate');
      requireAnswer('gold_estimate_timestamp', /rate as on\s*:/i, 'rate timestamp');
      break;
    case 'out_of_network_city':
      requireRoute(
        'out_of_network_route',
        /\b(?:nearest|neerest)\b/i.test(question) ? ['showroom', 'nearest_showroom'] : ['showroom']
      );
      requireAnswer('out_of_network_denial', /nahi hai|nahin hai|does not have|no showroom/i, 'clear no-showroom answer');
      break;
    case 'branch_scope':
    case 'showroom_broad':
      requireRoute('showroom_route', ['showroom']);
      requireAnswer('showroom_fact', /showroom/i, 'showroom detail');
      break;
    case 'directions':
      requireRoute('directions_route', ['directions']);
      requireAnswer('directions_maps', /google maps|maps|directions|address/i, 'maps/address directions');
      break;
    case 'making_charges':
      requireRoute('making_route', ['making_charges']);
      requireAnswer('making_fact', /\b0\s*%\s*making\b/i, 'exact 0% making fact');
      break;
    case 'exchange':
      requireRoute('exchange_route', ['exchange']);
      requireAnswer('exchange_process', /exchange|evaluation/i, 'exchange/evaluation process');
      if (/\bdiamond\b/i.test(question)) {
        requireAnswer('exchange_diamond_policy', /IGI|certificate/i, 'diamond exchange certificate policy');
      } else if (/\bfrom sunaar\b|bought jewellery from sunaar/i.test(question)) {
        requireAnswer('exchange_sunaar_policy', /7 days/i, 'Sunaar-purchase exchange timeline');
      } else {
        requireAnswer('exchange_deduction', /zero deductions|100%\s*value/i, '100% value with ZERO deductions');
      }
      break;
    case 'service_care':
      requireRoute('service_route', ['service_care']);
      requireAnswer('service_fact', /repair|cleaning|sizing|replacement|polishing|engraving|service/i, 'service/care detail');
      break;
    case 'collection':
      requireRoute('collection_route', ['collection']);
      requireAnswer('collection_fact', /collection|daily bling|bridal|wedding|jewellery|office wear/i, 'collection detail');
      break;
    case 'diamond':
      requireRoute('diamond_route', ['diamond_price', 'diamond_detail']);
      requireAnswer('diamond_fact', /diamond/i, 'diamond detail');
      break;
    case 'pincode':
      requireRoute('pincode_route', ['nearest_showroom']);
      requireAnswer('pincode_showroom', /showroom|nearest|Chandigarh|Manimajra|Lajpat|Rajouri|Pitampura/i, 'nearest showroom result');
      break;
  }
}

function runDiscriminationCheck(rows: NormalizedRow[], modal22kt10gRate: number | null) {
  const baseline = rows[0] ?? normalizeRow({ no: 1, status: 'PASS', required_patterns: '[]', any_required_patterns: '[]', forbidden_patterns: '[]', expected_flags: '{}', actual_flags: '{}', expected_lead_count: 0, lead_count: 0, expected_event_count: 0, event_count: 0, expected_duplicate_count: 0, duplicate_count: 0 });
  const existing = parsePatternDescriptorsWithoutReporting(baseline.required_patterns);
  const seeded: NormalizedRow = {
    ...baseline,
    required_patterns: JSON.stringify([...existing, { source: IMPOSSIBLE_PATTERN, flags: 'u' }])
  };
  const failures = gradeRegressionEvidenceRow(seeded, {
    modal22kt10gRate,
    includeDeclaredStatusMismatch: false
  });
  const detected = failures.find(
    (failure) => failure.failing_rule === 'required_patterns' && failure.expected.includes(IMPOSSIBLE_PATTERN)
  );
  const fixtures: Array<{
    fixture: string;
    expectedRule: string;
    row: NormalizedRow;
  }> = [
    {
      fixture: 'blank semantic contract',
      expectedRule: 'semantic_contract_coverage',
      row: { ...baseline, required_patterns: '[]', any_required_patterns: '[]', expected_route: '' }
    },
    {
      fixture: 'wrong route despite matching answer copy',
      expectedRule: 'route',
      row: { ...baseline, route: '__wrong_route__' }
    },
    {
      fixture: 'unresolved template token',
      expectedRule: 'answer_unresolved_template_token',
      row: { ...baseline, answer: `${baseline.answer} {{amount}}` }
    },
    {
      fixture: 'silent GST agreement without 3 percent',
      expectedRule: 'silent_agreement.gst_rate',
      row: {
        ...baseline,
        suite: 'broad_public',
        category: 'gst_policy',
        question: 'gold par kitna tax lagega?',
        answer: 'GST and tax are confirmed on the final invoice.',
        route: 'gst_bill',
        expected_route: 'gst_bill',
        required_patterns: JSON.stringify([{ source: 'GST|tax', flags: 'i' }]),
        any_required_patterns: '[]',
        forbidden_patterns: '[]'
      }
    }
  ];
  const fixtureResults = fixtures.map((fixture) => {
    const fixtureFailures = gradeRegressionEvidenceRow(fixture.row, {
      modal22kt10gRate,
      includeDeclaredStatusMismatch: false
    });
    return {
      fixture: fixture.fixture,
      expected_rule: fixture.expectedRule,
      detected: fixtureFailures.some((failure) => failure.failing_rule === fixture.expectedRule)
    };
  });
  const fixtureDetected = fixtureResults.filter((result) => result.detected).length;
  return {
    passed: Boolean(detected) && fixtureDetected === fixtureResults.length,
    impossible_pattern: IMPOSSIBLE_PATTERN,
    detected_rule: detected?.failing_rule ?? null,
    known_bad_fixtures: {
      total: fixtureResults.length,
      detected: fixtureDetected,
      passed: fixtureDetected === fixtureResults.length,
      results: fixtureResults
    }
  };
}

function findModal22kt10gRate(rows: NormalizedRow[]) {
  const counts = new Map<number, number>();
  let observationCount = 0;
  for (const row of rows) {
    for (const rate of extract22kt10gRates(row.answer)) {
      observationCount += 1;
      counts.set(rate, (counts.get(rate) ?? 0) + 1);
    }
  }
  const ranked = [...counts.entries()].sort((left, right) => right[1] - left[1] || left[0] - right[0]);
  return { rate: ranked[0]?.[0] ?? null, observationCount };
}

export function extract22kt10gRates(answer: string) {
  const rates = new Set<number>();
  const patterns = [
    /(?:\bRs\.?|\u20B9)\s*([0-9][0-9,]*)(?:\s*\/-)?(?=[^.\n]{0,80}\b10\s*g(?:rams?)?\b)(?=[^.\n]{0,100}\b22\s*kt\b)/giu,
    /\b22\s*kt\b(?=[^.\n]{0,100}(?:\bRs\.?|\u20B9)\s*[0-9])[^.\n]{0,100}(?:\bRs\.?|\u20B9)\s*([0-9][0-9,]*)(?:\s*\/-)?(?=[^.\n]{0,60}\b10\s*g(?:rams?)?\b)/giu
  ];
  for (const pattern of patterns) {
    for (const match of answer.matchAll(pattern)) {
      const parsed = Number(match[1].replace(/,/g, ''));
      if (Number.isFinite(parsed) && parsed > 0) rates.add(parsed);
    }
  }
  return [...rates];
}

function normalizeRow(input: RegressionEvidenceInputRow, index = 0): NormalizedRow {
  const no = Number(input.no);
  return {
    no: Number.isInteger(no) && no > 0 ? no : index + 1,
    suite: field(input, 'suite'),
    category: field(input, 'category'),
    question: field(input, 'question'),
    answer: field(input, 'answer'),
    status: field(input, 'status'),
    route: field(input, 'route'),
    customer_language: field(input, 'customer_language'),
    response_language: field(input, 'response_language'),
    expected_language: field(input, 'expected_language'),
    expected_customer_language: field(input, 'expected_customer_language'),
    expected_route: field(input, 'expected_route'),
    language_fallback_reason: field(input, 'language_fallback_reason'),
    expected_fallback_reason: field(input, 'expected_fallback_reason'),
    expected_script: field(input, 'expected_script'),
    min_script_ratio: field(input, 'min_script_ratio'),
    script_ratio: field(input, 'script_ratio'),
    required_patterns: field(input, 'required_patterns'),
    any_required_patterns: field(input, 'any_required_patterns'),
    forbidden_patterns: field(input, 'forbidden_patterns'),
    expected_flags: field(input, 'expected_flags'),
    actual_flags: field(input, 'actual_flags'),
    expected_lead_count: field(input, 'expected_lead_count'),
    lead_count: field(input, 'lead_count'),
    expected_event_count: field(input, 'expected_event_count'),
    event_count: field(input, 'event_count'),
    expected_duplicate_count: field(input, 'expected_duplicate_count'),
    duplicate_count: field(input, 'duplicate_count')
  };
}

function field(input: RegressionEvidenceInputRow, key: string) {
  const value = input[key];
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function parsePatterns(
  serialized: string,
  fieldName: string,
  add: (rule: string, expected: unknown, actual: unknown) => void
): PatternEvidence[] {
  try {
    const parsed = JSON.parse(serialized) as unknown;
    if (!Array.isArray(parsed)) throw new Error('expected JSON array');
    return parsed.map((item, index) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`item ${index} is not an object`);
      const source = (item as { source?: unknown }).source;
      const flags = (item as { flags?: unknown }).flags;
      if (typeof source !== 'string' || typeof flags !== 'string') throw new Error(`item ${index} needs string source and flags`);
      return { source, flags, regex: new RegExp(source, flags) };
    });
  } catch (error) {
    add(`${fieldName}_schema`, 'JSON list of valid {source,flags} regexes', error instanceof Error ? error.message : String(error));
    return [];
  }
}

function parsePatternDescriptorsWithoutReporting(serialized: string) {
  try {
    const parsed = JSON.parse(serialized) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is { source: string; flags: string } =>
        Boolean(item) &&
        typeof item === 'object' &&
        !Array.isArray(item) &&
        typeof (item as { source?: unknown }).source === 'string' &&
        typeof (item as { flags?: unknown }).flags === 'string'
    );
  } catch {
    return [];
  }
}

function parseRecord(
  serialized: string,
  fieldName: string,
  add: (rule: string, expected: unknown, actual: unknown) => void
) {
  try {
    const parsed = JSON.parse(serialized) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('expected JSON object');
    return parsed as Record<string, unknown>;
  } catch (error) {
    add(`${fieldName}_schema`, 'valid JSON object', error instanceof Error ? error.message : String(error));
    return {};
  }
}

function compareCount(
  row: NormalizedRow,
  actualKey: 'lead_count' | 'event_count' | 'duplicate_count',
  expectedKey: 'expected_lead_count' | 'expected_event_count' | 'expected_duplicate_count',
  add: (rule: string, expected: unknown, actual: unknown) => void
) {
  const expectedText = row[expectedKey];
  const actualText = row[actualKey];
  const expected = Number(expectedText);
  const actual = Number(actualText);
  if (!Number.isInteger(expected)) add(expectedKey, 'integer', expectedText);
  else if (!Number.isInteger(actual)) add(actualKey, expected, actualText);
  else if (expected !== actual) add(actualKey, expected, actual);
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

function normalizeNullable(value: string) {
  const normalized = value.trim().toLowerCase();
  return !normalized || normalized === 'null' || normalized === 'none' ? null : value.trim();
}

function normalizeDeclaredStatus(value: string): 'PASS' | 'FAIL' {
  return value.trim().toUpperCase() === 'PASS' ? 'PASS' : 'FAIL';
}

function matches(pattern: RegExp, value: string) {
  pattern.lastIndex = 0;
  return pattern.test(value);
}

function patternsDisplay(patterns: PatternEvidence[]) {
  return patterns.map((pattern) => `/${pattern.source}/${pattern.flags}`).join(', ');
}

function assertRequiredColumns(rows: RegressionEvidenceInputRow[]) {
  if (!rows.length) throw new Error('Regression evidence file contains no rows.');
  const available = new Set(Object.keys(rows[0]));
  const missing = REQUIRED_COLUMNS.filter((column) => !available.has(column));
  if (missing.length) throw new Error(`Regression evidence is missing required columns: ${missing.join(', ')}`);
}

function decodeUtf8Strict(bytes: Uint8Array) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) {
    throw new Error(`Invalid UTF-8 byte sequence: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function renderFailuresCsv(failures: RegressionAuditViolation[]) {
  const headers = [
    'row_no',
    'question',
    'answer',
    'declared_status',
    'recomputed_status',
    'failing_rule',
    'expected',
    'actual'
  ];
  return `${headers.map(csvCell).join(',')}\n${failures
    .map((failure) => headers.map((header) => csvCell(failure[header as keyof RegressionAuditViolation])).join(','))
    .join('\n')}${failures.length ? '\n' : ''}`;
}

function csvCell(value: unknown) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function display(value: unknown) {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

function formatIndianNumber(value: number) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value);
}
