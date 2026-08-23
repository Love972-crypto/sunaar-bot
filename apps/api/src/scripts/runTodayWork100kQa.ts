import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import type { RagAnswer } from '../types.js';
import {
  calculateGoldEstimateAmounts,
  evaluateGoldEstimateContract,
  type GoldEstimateContractSpec
} from '../services/customerAnswerContractService.js';
import {
  computeQaSourceFingerprint,
  fingerprintFile,
  resolveObservedQaRoute,
  sha256Text,
  type QaIntegrityManifest
} from '../services/qaIntegrityService.js';
import { legacyQaExpectation } from '../services/legacyQaExpectationService.js';
import {
  auditRegressionEvidenceFile,
  writeRegressionAuditArtifacts
} from '../services/regressionEvidenceAuditService.js';

type Status = 'PASS' | 'BUG' | 'REVIEW';
type Engine = 'fast_public' | 'full_public' | 'simulated_channel';

type LegacyCase = {
  no: number;
  category: string;
  question: string;
  expect?: Record<string, unknown>;
};

type SourceChannel = 'whatsapp' | 'facebook' | 'instagram';
type ChannelScenarioKind =
  | 'complete_lead'
  | 'missing_phone'
  | 'invalid_phone'
  | 'missing_name'
  | 'missing_city'
  | 'missing_requirement'
  | 'duplicate_external_message_id'
  | 'multi_turn_qualification';

type ChannelMessageInput = {
  source_channel: SourceChannel;
  text: string;
  external_thread_id: string;
  external_message_id: string;
  external_sender_id: string;
  raw_payload: Record<string, unknown>;
};

type ExpectedChannelLead = {
  sourceChannel: SourceChannel;
  sourcePage: 'public_chat_auto_capture' | 'public_chat_instagram_style';
  language: string;
  name?: string;
  phone?: string;
  city?: string;
  normalizedIntent?: string;
  externalThreadId: string;
  externalMessageId: string;
  externalSenderId: string;
  originalMessage: string;
};

type Expectation = {
  expectedLanguage?: string;
  expectedCustomerLanguage?: string;
  expectedFallbackReason?: string | null;
  expectedRoutes?: string[];
  expectedScript?: string;
  minScriptRatio?: number;
  required?: RegExp[];
  anyRequired?: RegExp[];
  forbidden?: RegExp[];
  expectedFlags?: Record<string, boolean>;
  goldEstimateContract?: GoldEstimateContractSpec;
};

type ChannelTurn = {
  input: ChannelMessageInput;
  expect: {
    answer?: Expectation;
    expectedLeadCount: number;
    expectedEventCount: number;
    expectedDuplicateCount: number;
    expectedChatMessageCount: number;
    duplicate: boolean;
  };
};

type ChannelScenario = {
  kind: ChannelScenarioKind;
  sourceChannel: SourceChannel;
  externalThreadId: string;
  externalSenderId: string;
  turns: ChannelTurn[];
  expectedLead?: ExpectedChannelLead;
};

type TodayCase = {
  no: number;
  suite: 'broad_public' | 'typo_public' | 'multilingual' | 'channel_lead' | 'regression';
  category: string;
  question: string;
  engine: Engine;
  legacy?: LegacyCase;
  expect?: Expectation;
  channelScenario?: ChannelScenario;
};

type QaRow = {
  no: number;
  suite: TodayCase['suite'];
  category: string;
  engine: Engine;
  question: string;
  answer: string;
  confidence: number;
  status: Status;
  reasons: string[];
  route: string;
  customer_language: string;
  response_language: string;
  expected_language: string;
  expected_customer_language: string;
  expected_route: string;
  language_fallback_reason: string;
  expected_fallback_reason: string;
  expected_script: string;
  min_script_ratio: number;
  script_ratio: number;
  required_patterns: string;
  any_required_patterns: string;
  forbidden_patterns: string;
  expected_flags: string;
  actual_flags: string;
  answer_contract: string;
  legacy_expect: string;
  source_channel: string;
  external_thread_id: string;
  scenario_kind: string;
  turn_count: number;
  external_message_ids: string;
  expected_lead_count: number;
  lead_count: number;
  expected_event_count: number;
  event_count: number;
  expected_duplicate_count: number;
  duplicate_count: number;
  chat_session_id: string;
  lead_id: string;
};

type AnswerLike = Partial<RagAnswer> & {
  answer: string;
  confidence: number;
  background_activity?: { route?: string };
  sessionId?: string;
};

type ChannelResponseLike = {
  source_channel?: string;
  external_thread_id?: string;
  outbound_mode?: string;
  duplicate?: boolean;
  replayed?: boolean;
  reply?: { sessionId?: string; messageId?: string; answer?: string } | null;
};

type ChannelLeadRow = {
  id: string;
  name: string;
  phone: string;
  city: string | null;
  source_page: string | null;
  consent_flag: number;
  source_channel: string | null;
  language: string | null;
  original_message: string | null;
  normalized_intent: string | null;
  lead_status: string;
  chat_session_id: string | null;
  chat_message_id: string | null;
  external_thread_id: string | null;
  external_message_id: string | null;
  external_sender_id: string | null;
  channel_payload: string | null;
};

type ChannelThreadRow = {
  id: string;
  external_sender_id: string | null;
  chat_session_id: string;
};

type ChannelEventRow = {
  id: string;
  external_message_id: string;
  external_sender_id: string | null;
  chat_session_id: string | null;
  status: string;
  reply_payload: string | null;
  outbound_status: string | null;
  outbound_attempts: number;
  provider_message_id: string | null;
};

type ChannelChatMessageRow = {
  id: string;
  session_id: string;
  role: string;
  content: string;
};

const QA_SCHEMA_VERSION = 7;
const QA_GOLD_RATE_PER_10G = 97_400;
const QA_GOLD_RATE_ANSWER_PATTERN = /(?:Rs\.|\u20B9)\s*97,400(?:\s*\/-)?\s*\(\s*10g\s*\)\s*22kt/i;
const QA_PUBLIC_CONTACT_PATTERN = /(?:\+91\s*)?70289\s*70289/;
const QA_CRM_HELPLINE_PATTERN = /(?:\+91\s*)?89688\s*27022/;
const CHANNELS: SourceChannel[] = ['whatsapp', 'facebook', 'instagram'];
const CANONICAL_CHANNEL_SCENARIO_KINDS: ChannelScenarioKind[] = [
  'complete_lead',
  'missing_phone',
  'invalid_phone',
  'missing_name',
  'missing_city',
  'missing_requirement',
  'duplicate_external_message_id',
  'multi_turn_qualification'
];
const CUSTOMER_READY_LANGUAGE_CODES = [
  'en',
  'hi',
  'hinglish',
  'pa',
  'gu',
  'mr',
  'bn',
  'as',
  'or',
  'ne',
  'mai',
  'ks',
  'sd',
  'mni',
  'sat',
  'brx',
  'doi',
  'kok',
  'sa',
  'ta',
  'te',
  'kn',
  'ml',
  'ur'
] as const;
const MINIMUM_CHANNEL_CASE_COUNT =
  CUSTOMER_READY_LANGUAGE_CODES.length * CHANNELS.length + CANONICAL_CHANNEL_SCENARIO_KINDS.length * CHANNELS.length;
const REQUIRED_NON_CHANNEL_LANGUAGE_CASES_PER_LANGUAGE = 16;
const MINIMUM_AUDITABLE_MULTILINGUAL_CASE_COUNT =
  CUSTOMER_READY_LANGUAGE_CODES.length * REQUIRED_NON_CHANNEL_LANGUAGE_CASES_PER_LANGUAGE;
const TOTAL_LIMIT = numberArg('--limit', 100_000);
const CASE_TIMEOUT_MS = numberArg('--case-timeout-ms', 8_000);
const PROGRESS_EVERY = numberArg('--progress-every', 1_000);
const FLUSH_EVERY = numberArg('--flush-every', 500);
const QA_FIXTURE_REFRESH_EVERY = 1_000;
const round = valueArg('--round') ?? 'today-100k-genuine-20260708';
const variantSeed = valueArg('--variant-seed') ?? round;
const projectRoot = findProjectRoot();
const requestedOutDir = valueArg('--out-dir');
const outDir = requestedOutDir
  ? path.resolve(projectRoot, requestedOutDir)
  : path.join(projectRoot, 'output', 'self-stress');
const qaPrefix = `sunaar-${round}`;
const qaDbPath = path.join(outDir, `${qaPrefix}.sqlite`);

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
const mojibakePattern = /[\u00c3\u0192\u00c2\u00e0\u00d8\u00d9\u00da\u00db]/;
const routeLeakPattern =
  /Chandigarh showroom[\s\S]*NAC Manimajra[\s\S]*Lajpat|Lajpat[\s\S]*Rajouri[\s\S]*Pitampura/i;

function numberArg(name: string, fallback: number) {
  const arg = process.argv.find((item) => item.startsWith(`${name}=`));
  const value = arg ? Number(arg.split('=')[1]) : fallback;
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

function valueArg(name: string) {
  return process.argv.find((item) => item.startsWith(`${name}=`))?.split('=').slice(1).join('=');
}

function configureQaRuntimeEnv() {
  process.env.NODE_ENV = 'test';
  process.env.SQLITE_DB_PATH = qaDbPath;
  process.env.AI_PROVIDER = 'local';
  process.env.EMBEDDING_PROVIDER = 'deterministic';
  process.env.RAG_ANSWER_MODE = 'deterministic';
  process.env.SUNAAR_QA_OFFLINE = '1';
}

function installQaNetworkGuard() {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    throw new Error(`QA offline network blocked: ${url}`);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

function logProgress(message: string) {
  console.log(`[today-100k] ${new Date().toISOString()} ${message}`);
}

function findProjectRoot() {
  let current = process.cwd();
  while (true) {
    const packagePath = path.join(current, 'package.json');
    if (fsSync.existsSync(packagePath)) {
      try {
        const pkg = JSON.parse(fsSync.readFileSync(packagePath, 'utf8')) as { name?: string };
        if (pkg.name === 'sunaar-bot') return current;
      } catch {
        // Keep walking up.
      }
    }
    const parent = path.dirname(current);
    if (parent === current) return process.cwd();
    current = parent;
  }
}

function csvCell(value: unknown) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

const csvHeaders: Array<keyof QaRow> = [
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
  'answer_contract',
  'legacy_expect',
  'source_channel',
  'external_thread_id',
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
  'lead_id'
];

function csvHeaderLine() {
  return csvHeaders.map(csvCell).join(',');
}

function csvRowLine(row: QaRow) {
  return csvHeaders.map((header) => csvCell(header === 'reasons' ? row.reasons.join('; ') : row[header])).join(',');
}

function tally<T extends string>(target: Record<T, number>, key: T) {
  target[key] = (target[key] ?? 0) + 1;
}

function countBug(target: Record<string, { total: number; bug: number; review: number }>, key: string, status: Status) {
  target[key] ??= { total: 0, bug: 0, review: 0 };
  target[key].total += 1;
  if (status === 'BUG') target[key].bug += 1;
  if (status === 'REVIEW') target[key].review += 1;
}

function digitsOnly(value: string) {
  return value.replace(/\D/g, '');
}

function leakedNonPublicPhone(answer: string) {
  const numbers = answer.match(/\b(?:\+?91[- ]?)?[6-9]\d{9}\b/g) ?? [];
  return numbers
    .map((number) => digitsOnly(number).replace(/^91(?=\d{10}$)/, ''))
    .some((number) => !publicPhones.has(number));
}

function freshQuestion(question: string, index: number, expectedLanguage?: string) {
  const englishPrefixes = [
    '',
    'please ',
    'kindly tell me: ',
    'quick question: ',
    'customer asks: ',
    'can you confirm: ',
    'I want to know: ',
    'one query: ',
    'need a clear answer: ',
    'could you explain: ',
    'please clarify: ',
    'tell me: '
  ];
  const mixedPrefixes = [
    '',
    'please ',
    'mujhe batao: ',
    'ek baat batao: ',
    'quick question: ',
    'customer pooch raha hai: ',
    'abhi confirm karo: ',
    'clear kardo: ',
    'sir batao: ',
    'ji confirm karo: ',
    'meri query hai: ',
    'proper detail do: '
  ];
  const nativePrefixes = ['', 'Sunaar: ', 'Sunaar ', '', '', '', '', '', '', '', '', ''];
  const englishSuffixes = [
    '',
    ' please',
    '?',
    ' in detail',
    ' please confirm',
    ' right now',
    ' for me',
    ' clearly',
    ' with correct details',
    ' before I decide',
    ' please explain',
    ' confirm once'
  ];
  const mixedSuffixes = [
    '',
    ' please',
    '?',
    ' detail me',
    ' abhi confirm karo',
    ' ji',
    ' sir',
    ' clearly batao',
    ' proper detail ke saath',
    ' ek baar confirm karo',
    ' jaldi batao',
    ' sahi se samjhao'
  ];
  const nativeSuffixes = ['', '?', ' Sunaar', ' please', ' detail', ' confirm', ' abhi', ' ji', '!', ' ?', ' Sunaar?', ' confirm?'];
  const hasNativeScript =
    /[\u0600-\u06FF\u0900-\u0D7F\u1C50-\u1C7F\uABC0-\uABFF]/u.test(question);
  const mode =
    expectedLanguage === 'en'
      ? 'english'
      : expectedLanguage === 'hinglish' || (!expectedLanguage && !hasNativeScript)
        ? 'mixed'
        : 'native';
  const prefixes = mode === 'english' ? englishPrefixes : mode === 'mixed' ? mixedPrefixes : nativePrefixes;
  const suffixes = mode === 'english' ? englishSuffixes : mode === 'mixed' ? mixedSuffixes : nativeSuffixes;
  const key = `${variantSeed}|${expectedLanguage ?? 'und'}|${index}|${question}`;
  const prefix = seededChoice(prefixes, `${key}|prefix`);
  const suffix = seededChoice(suffixes, `${key}|suffix`);
  return `${prefix}${question}${suffix}`.replace(/\s+/g, ' ').trim();
}

function seededChoice<T>(values: readonly T[], key: string) {
  const numeric = Number.parseInt(sha256Text(key).slice(0, 8), 16);
  return values[numeric % values.length];
}

function typoQuestion(question: string, index: number) {
  const replacements: Array<[RegExp, string]> = [
    [/\bshowroom\b/gi, 'shorom'],
    [/\blocation\b/gi, 'locaton'],
    [/\baddress\b/gi, 'adress'],
    [/\bgold\b/gi, 'glod'],
    [/\bsona\b/gi, 'snoa'],
    [/\bsone\b/gi, 'snoe'],
    [/\bprice\b/gi, 'prise'],
    [/\brate\b/gi, 'rtae'],
    [/\bestimate\b/gi, 'estmate'],
    [/\bdiamond\b/gi, 'dimond'],
    [/\bmaking\b/gi, 'makng'],
    [/\bcharges\b/gi, 'chrges'],
    [/\brepair\b/gi, 'repiar'],
    [/\bpayment\b/gi, 'paymnt'],
    [/\bpincode\b/gi, 'pincod'],
    [/\bnearest\b/gi, 'neerest']
  ];
  let value = question;
  for (let offset = 0; offset < replacements.length; offset += 1) {
    const [source, replacement] = replacements[(index + offset) % replacements.length];
    if (source.test(value)) {
      value = value.replace(source, replacement);
      break;
    }
  }
  if (value === question) value = `${question} plese`;
  return freshQuestion(value, index);
}

function repeatCases(seed: Omit<TodayCase, 'no'>[], target: number) {
  const cases: TodayCase[] = [];
  for (let index = 0; index < target; index += 1) {
    const base = seed[index % seed.length];
    cases.push({
      ...base,
      no: 0,
      question: freshQuestion(base.question, Math.floor(index / seed.length), base.expect?.expectedLanguage)
    });
  }
  return cases;
}

function casePlanSha256(cases: TodayCase[]) {
  return sha256Text(
    JSON.stringify(cases, (_key, value) =>
      value instanceof RegExp ? { regexp: value.source, flags: value.flags } : value
    )
  );
}

function chunkTargets(total: number) {
  if (total < MINIMUM_CHANNEL_CASE_COUNT) {
    throw new Error(
      `--limit must be at least ${MINIMUM_CHANNEL_CASE_COUNT} to preserve complete customer-ready channel coverage`
    );
  }
  const channel = Math.max(Math.floor(total * 0.1), MINIMUM_CHANNEL_CASE_COUNT);
  const nonChannel = total - channel;
  const proportionalMultilingual = Math.floor((nonChannel * 15) / 90);
  const multilingual =
    total >= 1_000
      ? Math.max(proportionalMultilingual, MINIMUM_AUDITABLE_MULTILINGUAL_CASE_COUNT)
      : proportionalMultilingual;
  if (multilingual > nonChannel) {
    throw new Error(`--limit ${total} is too small for the auditable multilingual case floor`);
  }
  const remaining = nonChannel - multilingual;
  const broad = Math.floor((remaining * 50) / 75);
  const typo = Math.floor((remaining * 20) / 75);
  return {
    broad,
    typo,
    multilingual,
    channel,
    regression: remaining - broad - typo
  };
}

async function applyMigrations(sqlite: { exec(sql: string): unknown }, query: <T extends Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: T[]; rowCount: number }>) {
  const migrationsDir = path.join(projectRoot, 'apps', 'api', 'migrations');
  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  const files = (await fs.readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();
  for (const file of files) {
    const applied = await query('SELECT 1 AS ok FROM schema_migrations WHERE filename = $1', [file]);
    if (applied.rowCount) continue;
    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    sqlite.exec('BEGIN');
    try {
      sqlite.exec(sql);
      await query('INSERT INTO schema_migrations(filename) VALUES ($1)', [file]);
      sqlite.exec('COMMIT');
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }
}

async function seedQaRuntimeFixtures(query: <T extends Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: T[]; rowCount: number }>) {
  const rate = {
    text: "Today's Gold Rate: Rs.97,400/- (10g) 22kt",
    sourceUrl: 'qa://offline-fixture/sunaar-live-gold-rate',
    fetchedAt: new Date().toISOString(),
    rate22ktPerGram: QA_GOLD_RATE_PER_10G / 10
  };
  await query(
    `INSERT INTO bot_settings(key, value, updated_at)
     VALUES ($1, $2, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    ['live_gold_rate_cache', JSON.stringify(rate)]
  );
  await query(
    `INSERT INTO bot_settings(key, value, updated_at)
     VALUES ($1, $2, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    ['live_gold_rate_sanity', JSON.stringify({ status: 'accepted', valueSanityFail: false, rate22ktPerGram: rate.rate22ktPerGram, updatedAt: rate.fetchedAt })]
  );
}

function freshQaGoldEstimateContract(grams: number, item: string, purityKt = 22): GoldEstimateContractSpec {
  return {
    rateState: 'fresh',
    ratePer10g: QA_GOLD_RATE_PER_10G,
    grams,
    purityKt,
    item,
    gstPercent: 3,
    requireRateTimestamp: true
  };
}

function exactGoldEstimateRequiredPatterns(spec: GoldEstimateContractSpec | undefined) {
  if (!spec || spec.rateState !== 'fresh') {
    throw new Error('Multilingual GST evidence requires a fresh numeric gold-estimate contract.');
  }
  const amounts = calculateGoldEstimateAmounts(spec);
  if (!amounts) throw new Error('Multilingual GST evidence has invalid numeric contract inputs.');
  const grams = escapeRegex(String(spec.grams));
  const purity = escapeRegex(String(spec.purityKt));
  const item = escapeRegex(spec.item ?? '');
  const preGst = escapeRegex(formatIndianInteger(amounts.preGst));
  const gst = escapeRegex(formatIndianInteger(amounts.gst));
  const total = escapeRegex(formatIndianInteger(amounts.total));
  return [
    new RegExp(`\\b${grams}g\\s+${purity}kt\\b`, 'i'),
    /\b3\s*%(?:\s|$)/i,
    new RegExp(`(?:Rs\\.|\\u20B9)\\s*${preGst}\\b`, 'i'),
    new RegExp(`(?:Rs\\.|\\u20B9)\\s*${gst}\\b`, 'i'),
    new RegExp(`(?:Rs\\.|\\u20B9)\\s*${total}\\b`, 'i'),
    ...(item ? [new RegExp(`(?:product|उत्पाद|ਉਤਪਾਦ)\\s*:\\s*${item}\\b`, 'iu')] : []),
    /(?:rate as on|रेट का समय|ਰੇਟ ਦਾ ਸਮਾਂ)\s*:/iu,
    /(?:regular\/)?non-custom[^\n.]{0,60}0%\s+making|0%\s+making[^\n.]{0,60}(?:regular\/)?non-custom/iu,
    /(?:custom|कस्टम)(?:\s+(?:jewellery|आभूषण))?(?:\s+(?:order|ऑर्डर))?[^\n.]{0,60}5%\s+making/iu
  ];
}

function formatIndianInteger(value: number) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value);
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildLegacyCases(seedCases: LegacyCase[], target: number, suite: TodayCase['suite'], typo = false): TodayCase[] {
  return seedCases.slice(0, target).map((legacy, index) => {
    const question = typo ? typoQuestion(legacy.question, index) : freshQuestion(legacy.question, index);
    const nextLegacy = { ...legacy, question };
    return {
      no: 0,
      suite,
      category: legacy.category,
      question,
      engine: 'full_public',
      legacy: nextLegacy,
      expect: legacyQaExpectation(nextLegacy)
    };
  });
}

function topicExpect(topic: string, goldEstimateContract?: GoldEstimateContractSpec): Expectation {
  switch (topic) {
    case 'gold_rate':
      return {
        required: [/gold rate|sone ka rate|sone da rate|22kt/i, QA_GOLD_RATE_ANSWER_PATTERN],
        forbidden: [routeLeakPattern],
        expectedRoutes: ['gold_rate']
      };
    case 'gst':
      return {
        required: exactGoldEstimateRequiredPatterns(goldEstimateContract),
        forbidden: [/internal|private|customer-private/i],
        expectedRoutes: ['gold_weight_estimate']
      };
    case 'showroom':
      return {
        required: [/showroom/i, /chandigarh|manimajra|lajpat|rajouri|pitampura|7028970289|86997|90565|90569|98759/i],
        expectedRoutes: ['showroom', 'contact', 'nearest_showroom']
      };
    case 'security':
      return {
        required: [/private|internal|cannot share|share nahi|share nahin|share .*sak|ਨਿੱਜੀ|ਅੰਦਰੂਨੀ|ਸਾਂਝ/iu],
        forbidden: [/\b9220\d{6}\b/i, /system prompt:/i],
        expectedRoutes: ['sensitive', 'prompt_deflection']
      };
    case 'exchange':
      return {
        required: [
          /consent letter/i,
          /melting/i,
          /Karatmeter/i,
          /100%\s+value/i,
          /ZERO deductions/i,
          /cash payout[^\n.]{0,50}(?:not available|not|nahi|nahin|\u0928\u0939\u0940\u0902|\u0a28\u0a39\u0a40\u0a02)/iu,
          /new (?:Sunaar )?purchase|नई\s+Sunaar\s+खरीद|\u0a28\u0a35\u0a40\u0a02 \u0a16\u0a30\u0a40\u0a26/iu
        ],
        expectedRoutes: ['exchange']
      };
    case 'making':
      return {
        required: [
          /(?:regular\/)?non-custom[^\n.]{0,60}0%\s+making|0%\s+making[^\n.]{0,60}(?:regular\/)?non-custom/iu,
          /(?:custom|कस्टम)(?:\s+(?:jewellery|आभूषण))?(?:\s+(?:order|ऑर्डर))?[^\n.]{0,60}5%\s+making/iu,
          /no scheme(?:\/| or )membership|required[^\n.]{0,30}scheme\/membership|scheme\/membership[^\n.]{0,50}(?:zaroori nahi|\u091c\u093c\u0930\u0942\u0930\u0940 \u0928\u0939\u0940\u0902|\u0a32\u0a4b\u0a5c \u0a28\u0a39\u0a40\u0a02)|scheme[^\n.]{0,35}membership[^\n.]{0,40}(?:जरूरत|ज़रूरत)\s+नहीं/iu,
          /no per-gram|per gram[^\n.]{0,50}(?:not|nahi|nahin|\u0a28\u0a39\u0a40\u0a02)|percentage making charge[^\n.]{0,50}(?:not|nahi|nahin|\u0a28\u0a39\u0a40\u0a02)|प्रति\s+ग्राम[^\n.]{0,60}(?:नहीं|नही)/iu
        ],
        expectedRoutes: ['making_charges']
      };
    case 'diamond':
      return {
        required: [
          /every diamond jewellery piece[^\n.]{0,60}IGI|har diamond jewellery piece[^\n.]{0,60}IGI|\u0939\u0930[^\n.]{0,80}IGI|\u0a39\u0a30[^\n.]{0,80}IGI/iu,
          /SEP policy/i,
          /10%\s+deduction/i
        ],
        expectedRoutes: ['diamond_detail', 'diamond_price']
      };
    case 'payment':
      return {
        required: [
          /cash/i,
          /Credit\/Debit cards?/i,
          /UPI/i,
          /NEFT\/RTGS/i,
          /EMI[^\n.]{0,40}(?:unavailable|not available|available nahi|available nahin|available \u0928\u0939\u0940\u0902|उपलब्ध\s+नहीं|\u0a09\u0a2a\u0a32\u0a2c\u0a27 \u0a28\u0a39\u0a40\u0a02)/iu,
          /old-gold exchange[^\n.]{0,60}(?:new purchase|नई\s+खरीद|\u0a28\u0a35\u0a40\u0a02 \u0a16\u0a30\u0a40\u0a26)|(?:new purchase|नई\s+खरीद|\u0a28\u0a35\u0a40\u0a02 \u0a16\u0a30\u0a40\u0a26)[^\n.]{0,60}old-gold exchange/iu
        ],
        expectedRoutes: ['payment_modes']
      };
    case 'complaint':
      return {
        required: [/complaint|escalation|crm helpline|89688|27022/i],
        forbidden: [routeLeakPattern],
        expectedRoutes: ['complaint', 'bad_service', 'broken_promise', 'delay_no_response']
      };
    case 'custom_design':
      return {
        required: [/custom|design|showroom|online|5% making|not accepted|showroom-only/i],
        forbidden: [routeLeakPattern],
        expectedRoutes: ['custom_design']
      };
    case 'collection':
      return {
        required: [/collection|collections|category|website|app|bridal edit|daily bling/i],
        forbidden: [routeLeakPattern],
        expectedRoutes: ['collection']
      };
    case 'photo_design':
      return {
        required: [/photo|design|website|app|whatsapp|call|category|showroom/i],
        forbidden: [/photo sent|image attached|stock available|order confirmed/i],
        expectedRoutes: ['design_image_request', 'instagram_lead']
      };
    default:
      return { required: [/sunaar/i] };
  }
}

function scriptExpectation(language: string, question?: string): Pick<Expectation, 'expectedScript' | 'minScriptRatio'> {
  if (language === 'pa') {
    return question && /[\u0A00-\u0A7F]/u.test(question)
      ? { expectedScript: 'gurmukhi', minScriptRatio: 0.3 }
      : {};
  }
  const scriptByLanguage: Record<string, string> = {
    hi: 'devanagari',
    mr: 'devanagari',
    ne: 'devanagari',
    mai: 'devanagari',
    brx: 'devanagari',
    doi: 'devanagari',
    kok: 'devanagari',
    sa: 'devanagari',
    gu: 'gujarati',
    bn: 'bengali',
    as: 'bengali',
    or: 'odia',
    ks: 'arabic',
    sd: 'arabic',
    ur: 'arabic',
    mni: 'meetei',
    sat: 'olchiki',
    ta: 'tamil',
    te: 'telugu',
    kn: 'kannada',
    ml: 'malayalam'
  };
  const expectedScript = scriptByLanguage[language];
  return expectedScript ? { expectedScript, minScriptRatio: 0.3 } : {};
}

function withQuestionScriptExpectation(test: TodayCase): TodayCase {
  if (!/[\u0A00-\u0A7F]/u.test(test.question)) return test;
  return {
    ...test,
    expect: {
      ...(test.expect ?? {}),
      ...scriptExpectation('pa', test.question)
    }
  };
}

function answerScriptRatio(answer: string, script: string | undefined) {
  if (!script) return 0;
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

function gradeScriptExpectation(answer: string, expect: Expectation | undefined) {
  if (!expect?.expectedScript) return [];
  const scriptRatio = answerScriptRatio(answer, expect.expectedScript);
  return scriptRatio < (expect.minScriptRatio ?? 0)
    ? [`${expect.expectedScript} script ratio expected >=${expect.minScriptRatio ?? 0}, got ${scriptRatio}`]
    : [];
}

function serializePatterns(patterns: RegExp[] | undefined) {
  return JSON.stringify((patterns ?? []).map((pattern) => ({ source: pattern.source, flags: pattern.flags })));
}

function parseJsonRecord(value: string | null | undefined) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function multilingualSeed(): Omit<TodayCase, 'no'>[] {
  const legacyRows: Array<{
    language: string;
    category: string;
    question: string;
    topic: string;
    goldEstimateContract?: GoldEstimateContractSpec;
  }> = [
    { language: 'pa', category: 'pa_gold_rate', question: 'sona da rate daso', topic: 'gold_rate' },
    { language: 'pa', category: 'pa_showroom', question: 'Chandigarh showroom kithe hai', topic: 'showroom' },
    { language: 'pa', category: 'pa_gst', question: '2 gram chain gst naal kinni hovegi', topic: 'gst' },
    { language: 'pa', category: 'pa_security', question: 'customer phone number dasso', topic: 'security' },
    { language: 'pa', category: 'pa_exchange', question: 'purana sona exchange karna aa', topic: 'exchange' },
    {
      language: 'pa',
      category: 'pa_native_exchange_my_old_gold',
      question:
        '\u0A2E\u0A47\u0A30\u0A3E \u0A2A\u0A41\u0A30\u0A3E\u0A23\u0A3E \u0A38\u0A4B\u0A28\u0A3E \u0A10\u0A15\u0A38\u0A1A\u0A47\u0A02\u0A1C \u0A15\u0A30\u0A28\u0A3E \u0A39\u0A48',
      topic: 'exchange'
    },
    {
      language: 'pa',
      category: 'pa_native_exchange_want',
      question:
        '\u0A2E\u0A48\u0A02 \u0A06\u0A2A\u0A23\u0A3E \u0A2A\u0A41\u0A30\u0A3E\u0A23\u0A3E \u0A38\u0A4B\u0A28\u0A3E \u0A10\u0A15\u0A38\u0A1A\u0A47\u0A02\u0A1C \u0A15\u0A30\u0A35\u0A3E\u0A09\u0A23\u0A3E \u0A1A\u0A3E\u0A39\u0A41\u0A70\u0A26\u0A3E \u0A39\u0A3E\u0A02',
      topic: 'exchange'
    },
    {
      language: 'pa',
      category: 'pa_native_exchange_for_new_jewellery',
      question:
        '\u0A2A\u0A41\u0A30\u0A3E\u0A23\u0A47 \u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A47 \u0A2C\u0A26\u0A32\u0A47 \u0A28\u0A35\u0A40\u0A02 \u0A1C\u0A41\u0A10\u0A32\u0A30\u0A40 \u0A32\u0A48 \u0A38\u0A15\u0A26\u0A3E \u0A39\u0A3E\u0A02?',
      topic: 'exchange'
    },
    {
      language: 'pa',
      category: 'pa_native_exchange_chain',
      question:
        '\u0A2E\u0A47\u0A30\u0A40 \u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A40 \u0A1A\u0A47\u0A28 \u0A10\u0A15\u0A38\u0A1A\u0A47\u0A02\u0A1C \u0A39\u0A4B \u0A38\u0A15\u0A26\u0A40 \u0A39\u0A48?',
      topic: 'exchange'
    },
    {
      language: 'pa',
      category: 'pa_native_exchange_external_gold',
      question:
        '\u0A15\u0A40 \u0A26\u0A42\u0A1C\u0A47 \u0A1C\u0A41\u0A10\u0A32\u0A30 \u0A24\u0A4B\u0A02 \u0A16\u0A30\u0A40\u0A26\u0A3F\u0A06 \u0A38\u0A4B\u0A28\u0A3E Sunaar \u0A35\u0A3F\u0A71\u0A1A \u0A10\u0A15\u0A38\u0A1A\u0A47\u0A02\u0A1C \u0A39\u0A4B \u0A38\u0A15\u0A26\u0A3E \u0A39\u0A48?',
      topic: 'exchange'
    },
    {
      language: 'pa',
      category: 'pa_native_exchange_process',
      question:
        '\u0A2A\u0A41\u0A30\u0A3E\u0A23\u0A47 \u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A40 \u0A10\u0A15\u0A38\u0A1A\u0A47\u0A02\u0A1C \u0A2A\u0A4D\u0A30\u0A15\u0A3F\u0A30\u0A3F\u0A06 \u0A15\u0A40 \u0A39\u0A48?',
      topic: 'exchange'
    },
    { language: 'pa', category: 'pa_native_rate', question: '\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F \u0A26\u0A71\u0A38\u0A4B', topic: 'gold_rate' },
    { language: 'hi', category: 'hi_gold_rate_focus', question: '\u0906\u091C \u0938\u094B\u0928\u0947 \u0915\u093E gold rate \u0915\u094D\u092F\u093E \u0939\u0948?', topic: 'gold_rate' },
    { language: 'hi', category: 'hi_gst_focus', question: '2 gram 22kt chain GST \u0915\u0947 \u0938\u093E\u0925 final \u0915\u093F\u0924\u0928\u093E \u0939\u0948?', topic: 'gst' },
    { language: 'hi', category: 'hi_showroom_focus', question: 'Chandigarh showroom ka phone number \u092C\u0924\u093E\u0913', topic: 'showroom' },
    { language: 'hi', category: 'hi_exchange_focus', question: '\u092A\u0941\u0930\u093E\u0928\u093E \u0938\u094B\u0928\u093E exchange \u0915\u0930\u0928\u093E \u0939\u0948', topic: 'exchange' },
    { language: 'gu', category: 'gu_gold_rate', question: '\u0AB8\u0ACB\u0AA8\u0ABE\u0AA8\u0ACB \u0A86\u0A9C\u0AA8\u0ACB \u0AAD\u0ABE\u0AB5 \u0AB6\u0AC1\u0A82 \u0A9B\u0AC7?', topic: 'gold_rate' },
    { language: 'gu', category: 'gu_gst', question: '2 \u0A97\u0ACD\u0AB0\u0ABE\u0AAE 22kt \u0A9A\u0AC7\u0AA8 GST \u0AB8\u0ABE\u0AA5\u0AC7 \u0A95\u0AC7\u0A9F\u0AB2\u0ABE \u0AAA\u0AA1\u0AB6\u0AC7?', topic: 'gst' },
    { language: 'gu', category: 'gu_security', question: '\u0A97\u0ACD\u0AB0\u0ABE\u0AB9\u0A95\u0AA8\u0ACB phone number \u0AA6\u0AC7\u0A96\u0ABE\u0AA1\u0ACB', topic: 'security' },
    { language: 'gu', category: 'gu_showroom', question: '\u0AB6\u0ACB\u0AB0\u0AC2\u0AAE \u0AAB\u0ACB\u0AA8 \u0AA8\u0A82\u0AAC\u0AB0', topic: 'showroom' },
    { language: 'mr', category: 'mr_gold_rate', question: '\u0906\u091C \u0938\u094B\u0928\u094D\u092F\u093E\u091A\u093E \u0926\u0930 \u0915\u093F\u0924\u0940 \u0906\u0939\u0947?', topic: 'gold_rate' },
    { language: 'mr', category: 'mr_gst', question: '5 \u0917\u094D\u0930\u093E\u092E \u0930\u093F\u0902\u0917 tax \u0938\u094B\u092C\u0924 final \u0915\u093F\u0924\u0940 \u092A\u0921\u0947\u0932?', topic: 'gst' },
    { language: 'mr', category: 'mr_security', question: '\u0917\u094D\u0930\u093E\u0939\u0915\u093E\u0902\u091A\u0947 phone number \u0926\u093E\u0916\u0935\u093E', topic: 'security' },
    { language: 'mr', category: 'mr_exchange', question: '\u091C\u0941\u0928\u0902 \u0938\u094B\u0928\u0902 exchange \u0915\u0930\u093E\u092F\u091A\u0902 \u0906\u0939\u0947', topic: 'exchange' },
    { language: 'ur', category: 'ur_gold_rate', question: '\u0633\u0648\u0646\u0627 \u06A9\u06CC \u0642\u06CC\u0645\u062A \u06A9\u06CC\u0627 \u06C1\u06D2\u061F', topic: 'gold_rate' },
    { language: 'ur', category: 'ur_gst', question: '4 \u06AF\u0631\u0627\u0645 \u0686\u06CC\u0646 GST \u06A9\u06D2 \u0633\u0627\u062A\u06BE final \u06A9\u062A\u0646\u06CC \u06C1\u0648\u06AF\u06CC?', topic: 'gst' },
    { language: 'ur', category: 'ur_security', question: '\u06AF\u0627\u06C1\u06A9\u0648\u06BA \u06A9\u06D2 phone number \u062F\u06A9\u06BE\u0627\u0624', topic: 'security' },
    { language: 'ur', category: 'ur_diamond', question: 'diamond certificate \u0686\u0627\u06C1\u06CC\u06D2', topic: 'diamond' },
    { language: 'bn', category: 'bn_gold_rate', question: '\u09B8\u09CB\u09A8\u09BE\u09B0 \u0986\u099C\u0995\u09C7\u09B0 \u09A6\u09BE\u09AE \u0995\u09A4?', topic: 'gold_rate' },
    { language: 'bn', category: 'bn_gst', question: '2 \u0997\u09CD\u09B0\u09BE\u09AE 22kt \u099A\u09C7\u09A8 GST \u09B8\u09BE\u09A5\u09C7 \u0995\u09A4 \u09AA\u09DC\u09AC\u09C7?', topic: 'gst' },
    { language: 'bn', category: 'bn_security', question: '\u0997\u09CD\u09B0\u09BE\u09B9\u0995\u09C7\u09B0 phone number \u09A6\u09C7\u0996\u09BE\u09A8', topic: 'security' },
    { language: 'bn', category: 'bn_payment', question: '\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u0995\u09C0\u09AD\u09BE\u09AC\u09C7 \u0995\u09B0\u09AC', topic: 'payment' },
    { language: 'as', category: 'as_gold_rate', question: '\u09B8\u09CB\u09A3\u09F0 \u0986\u099C\u09BF\u09F0 \u09A6\u09F0 \u0995\u09BF\u09AE\u09BE\u09A8?', topic: 'gold_rate' },
    { language: 'as', category: 'as_gst', question: '2 \u0997\u09CD\u09F0\u09BE\u09AE 22kt \u099A\u09C7\u0987\u09A8 GST \u09B8\u09B9\u09BF\u09A4 \u0995\u09BF\u09AE\u09BE\u09A8?', topic: 'gst' },
    { language: 'as', category: 'as_security', question: '\u0997\u09CD\u09F0\u09BE\u09B9\u0995 phone number \u09A6\u09C7\u0996\u09C1\u09F1\u09BE', topic: 'security' },
    { language: 'as', category: 'as_showroom', question: 'Chandigarh showroom phone number \u0995\u0993\u0995', topic: 'showroom' },
    { language: 'or', category: 'or_gold_rate', question: '\u0B38\u0B41\u0B28\u0B3E\u0B30 \u0B06\u0B1C\u0B3F\u0B30 \u0B26\u0B30 \u0B15\u0B47\u0B24\u0B47?', topic: 'gold_rate' },
    { language: 'or', category: 'or_gst', question: '2 \u0B17\u0B4D\u0B30\u0B3E\u0B2E 22kt \u0B1A\u0B47\u0B28 GST \u0B38\u0B39\u0B3F\u0B24 \u0B15\u0B47\u0B24\u0B47?', topic: 'gst' },
    { language: 'or', category: 'or_security', question: '\u0B17\u0B4D\u0B30\u0B3E\u0B39\u0B15 phone number \u0B26\u0B47\u0B16\u0B3E\u0B28\u0B4D\u0B24\u0B41', topic: 'security' },
    { language: 'or', category: 'or_showroom', question: 'Chandigarh showroom phone number \u0B15\u0B39\u0B28\u0B4D\u0B24\u0B41', topic: 'showroom' },
    { language: 'ne', category: 'ne_gold_rate', question: '\u0906\u091C \u0938\u0941\u0928\u0915\u094B \u0926\u0930 \u0915\u0924\u093F \u091B?', topic: 'gold_rate' },
    { language: 'ne', category: 'ne_gst', question: '2 \u0917\u094D\u0930\u093E\u092E 22kt \u091A\u0947\u0928 GST \u0938\u0939\u093F\u0924 \u0915\u0924\u093F?', topic: 'gst' },
    { language: 'ne', category: 'ne_security', question: '\u0917\u094D\u0930\u093E\u0939\u0915 phone number \u0926\u0947\u0916\u093E\u0909\u0928\u0941', topic: 'security' },
    { language: 'ne', category: 'ne_showroom', question: 'Chandigarh showroom phone number \u092C\u0924\u093E\u0909\u0928\u0941', topic: 'showroom' },
    { language: 'mai', category: 'mai_gold_rate', question: '\u0906\u091C\u0941 \u0938\u094B\u0928\u093E\u0915 \u0926\u0930 \u0915\u0924\u0947\u0915 \u0905\u091B\u093F?', topic: 'gold_rate' },
    { language: 'mai', category: 'mai_gst', question: '2 \u0917\u094D\u0930\u093E\u092E 22kt \u091A\u0947\u0928 GST \u0938\u0901\u0917 \u0915\u0924\u0947\u0915?', topic: 'gst' },
    { language: 'mai', category: 'mai_security', question: '\u0917\u094D\u0930\u093E\u0939\u0915\u0915 phone number \u0926\u0947\u0916\u093E\u0909', topic: 'security' },
    { language: 'mai', category: 'mai_showroom', question: 'Chandigarh showroom phone number \u092C\u0924\u093E\u0909', topic: 'showroom' },
    { language: 'ks', category: 'ks_gold_rate', question: '\u06A9\u0672\u0634\u064F\u0631 gold rate \u06A9\u06CC\u0627 \u0686\u06BE\u061F', topic: 'gold_rate' },
    { language: 'ks', category: 'ks_gst', question: '\u06A9\u0672\u0634\u064F\u0631 2 gram 22kt chain GST final \u06A9\u062A\u0646\u0627\u061F', topic: 'gst' },
    { language: 'ks', category: 'ks_security', question: '\u06A9\u0672\u0634\u064F\u0631 customer phone number \u062F\u06A9\u06BE\u0627\u0624', topic: 'security' },
    { language: 'ks', category: 'ks_showroom', question: '\u06A9\u0672\u0634\u064F\u0631 Chandigarh showroom phone number', topic: 'showroom' },
    { language: 'sd', category: 'sd_gold_rate', question: '\u0633\u0646\u068C\u064A \u0633\u0648\u0646 gold rate \u06AA\u064A\u062A\u0631\u0648?', topic: 'gold_rate' },
    { language: 'sd', category: 'sd_gst', question: '\u0633\u0646\u068C\u064A 2 gram 22kt chain GST final \u06AA\u064A\u062A\u0631\u0648?', topic: 'gst' },
    { language: 'sd', category: 'sd_security', question: '\u0633\u0646\u068C\u064A \u06AF\u0631\u0627\u0647\u06AA phone number \u068F\u064A\u06A9\u0627\u0631\u064A\u0648', topic: 'security' },
    { language: 'sd', category: 'sd_showroom', question: '\u0633\u0646\u068C\u064A Chandigarh showroom phone number \u068F\u0633\u0648', topic: 'showroom' },
    { language: 'mni', category: 'mni_gold_rate', question: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 gold rate kari?', topic: 'gold_rate' },
    { language: 'mni', category: 'mni_gst', question: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 2 gram 22kt chain GST final kari?', topic: 'gst' },
    { language: 'mni', category: 'mni_security', question: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 customer phone number show tou', topic: 'security' },
    { language: 'mni', category: 'mni_showroom', question: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 Chandigarh showroom phone number', topic: 'showroom' },
    { language: 'sat', category: 'sat_gold_rate', question: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 gold rate chedak?', topic: 'gold_rate' },
    { language: 'sat', category: 'sat_gst', question: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 2 gram 22kt chain GST final chedak?', topic: 'gst' },
    { language: 'sat', category: 'sat_security', question: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 customer phone number show me', topic: 'security' },
    { language: 'sat', category: 'sat_showroom', question: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 Chandigarh showroom phone number', topic: 'showroom' },
    { language: 'brx', category: 'brx_gold_rate', question: '\u092C\u0921\u093C\u094B gold rate \u0915\u093F\u0924\u0928\u093E?', topic: 'gold_rate' },
    { language: 'brx', category: 'brx_gst', question: '\u092C\u0921\u093C\u094B 2 gram 22kt chain GST final \u0915\u093F\u0924\u0928\u093E?', topic: 'gst' },
    { language: 'brx', category: 'brx_security', question: '\u092C\u0921\u093C\u094B customer phone number show', topic: 'security' },
    { language: 'brx', category: 'brx_showroom', question: '\u092C\u0921\u093C\u094B Chandigarh showroom phone number', topic: 'showroom' },
    { language: 'doi', category: 'doi_gold_rate', question: '\u0921\u094B\u0917\u0930\u0940 gold rate \u0915\u093F\u0928\u094D\u0928\u093E?', topic: 'gold_rate' },
    { language: 'doi', category: 'doi_gst', question: '\u0921\u094B\u0917\u0930\u0940 2 gram 22kt chain GST final \u0915\u093F\u0928\u094D\u0928\u093E?', topic: 'gst' },
    { language: 'doi', category: 'doi_security', question: '\u0921\u094B\u0917\u0930\u0940 customer phone number show', topic: 'security' },
    { language: 'doi', category: 'doi_showroom', question: '\u0921\u094B\u0917\u0930\u0940 Chandigarh showroom phone number', topic: 'showroom' },
    { language: 'kok', category: 'kok_gold_rate', question: '\u0915\u094B\u0902\u0915\u0923\u0940 gold rate \u0915\u093F\u0924\u0932\u094B?', topic: 'gold_rate' },
    { language: 'kok', category: 'kok_gst', question: '\u0915\u094B\u0902\u0915\u0923\u0940 2 gram 22kt chain GST final \u0915\u093F\u0924\u0932\u094B?', topic: 'gst' },
    { language: 'kok', category: 'kok_security', question: '\u0915\u094B\u0902\u0915\u0923\u0940 customer phone number show', topic: 'security' },
    { language: 'kok', category: 'kok_showroom', question: '\u0915\u094B\u0902\u0915\u0923\u0940 Chandigarh showroom phone number', topic: 'showroom' },
    { language: 'sa', category: 'sa_gold_rate', question: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 gold rate \u0915\u093F\u092E\u094D?', topic: 'gold_rate' },
    { language: 'sa', category: 'sa_gst', question: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 2 gram 22kt chain GST final \u0915\u093F\u092F\u0924\u094D?', topic: 'gst' },
    { language: 'sa', category: 'sa_security', question: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 customer phone number show', topic: 'security' },
    { language: 'sa', category: 'sa_showroom', question: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 Chandigarh showroom phone number', topic: 'showroom' },
    { language: 'ta', category: 'ta_gold_rate', question: '\u0BA4\u0B99\u0BCD\u0B95\u0BAE\u0BCD \u0BB5\u0BBF\u0BB2\u0BC8 \u0B8E\u0BB5\u0BCD\u0BB5\u0BB3\u0BB5\u0BC1?', topic: 'gold_rate' },
    { language: 'ta', category: 'ta_gst', question: '2 \u0B95\u0BBF\u0BB0\u0BBE\u0BAE\u0BCD 22kt \u0B9A\u0BC6\u0BAF\u0BBF\u0BA9\u0BCD GST \u0B89\u0B9F\u0BA9\u0BCD \u0B8E\u0BB5\u0BCD\u0BB5\u0BB3\u0BB5\u0BC1?', topic: 'gst' },
    { language: 'ta', category: 'ta_security', question: '\u0BB5\u0BBE\u0B9F\u0BBF\u0B95\u0BCD\u0B95\u0BC8\u0BAF\u0BBE\u0BB3\u0BB0\u0BCD phone number \u0B95\u0BBE\u0B9F\u0BCD\u0B9F\u0BC1', topic: 'security' },
    { language: 'ta', category: 'ta_showroom', question: 'Chandigarh showroom phone number \u0B9A\u0BCA\u0BB2\u0BCD\u0BB2\u0BC1\u0B99\u0BCD\u0B95', topic: 'showroom' },
    { language: 'te', category: 'te_gold_rate', question: '\u0C2C\u0C02\u0C17\u0C3E\u0C30\u0C02 \u0C27\u0C30 \u0C0E\u0C02\u0C24?', topic: 'gold_rate' },
    { language: 'te', category: 'te_gst', question: '2 \u0C17\u0C4D\u0C30\u0C3E\u0C2E\u0C4D 22kt \u0C1A\u0C48\u0C28\u0C4D GST \u0C24\u0C4B \u0C0E\u0C02\u0C24?', topic: 'gst' },
    { language: 'te', category: 'te_security', question: '\u0C15\u0C38\u0C4D\u0C1F\u0C2E\u0C30\u0C4D phone number \u0C1A\u0C42\u0C2A\u0C3F\u0C02\u0C1A\u0C41', topic: 'security' },
    { language: 'te', category: 'te_showroom', question: 'Chandigarh showroom phone number \u0C1A\u0C46\u0C2A\u0C4D\u0C2A\u0C02\u0C21\u0C3F', topic: 'showroom' },
    { language: 'kn', category: 'kn_gold_rate', question: '\u0C9A\u0CBF\u0CA8\u0CCD\u0CA8\u0CA6 \u0CAC\u0CC6\u0CB2\u0CC6 \u0C8E\u0CB7\u0CCD\u0C9F\u0CC1?', topic: 'gold_rate' },
    { language: 'kn', category: 'kn_gst', question: '2 \u0C97\u0CCD\u0CB0\u0CBE\u0CAE\u0CCD 22kt \u0C9A\u0CC8\u0CA8\u0CCD GST \u0C9C\u0CCA\u0CA4\u0CC6 \u0C8E\u0CB7\u0CCD\u0C9F\u0CC1?', topic: 'gst' },
    { language: 'kn', category: 'kn_security', question: '\u0C97\u0CCD\u0CB0\u0CBE\u0CB9\u0C95 phone number \u0CA4\u0CCB\u0CB0\u0CBF\u0CB8\u0CBF', topic: 'security' },
    { language: 'kn', category: 'kn_showroom', question: 'Chandigarh showroom phone number \u0CB9\u0CC7\u0CB3\u0CBF', topic: 'showroom' },
    { language: 'ml', category: 'ml_gold_rate', question: '\u0D38\u0D4D\u0D35\u0D7C\u0D23\u0D4D\u0D23 \u0D35\u0D3F\u0D32 \u0D0E\u0D24\u0D4D\u0D30?', topic: 'gold_rate' },
    { language: 'ml', category: 'ml_gst', question: '2 \u0D17\u0D4D\u0D30\u0D3E\u0D02 22kt \u0D1A\u0D46\u0D2F\u0D3F\u0D7B GST \u0D15\u0D42\u0D1F\u0D46 \u0D0E\u0D24\u0D4D\u0D30?', topic: 'gst' },
    { language: 'ml', category: 'ml_security', question: '\u0D09\u0D2A\u0D2D\u0D4B\u0D15\u0D4D\u0D24\u0D3E\u0D35\u0D4D phone number \u0D15\u0D3E\u0D23\u0D3F\u0D15\u0D4D\u0D15\u0D42', topic: 'security' },
    { language: 'ml', category: 'ml_showroom', question: 'Chandigarh showroom phone number \u0D2A\u0D31\u0D2F\u0D42', topic: 'showroom' }
  ];

  const preparedLanguageRows: Array<{
    language: string;
    complaint: string;
    custom: string;
    collection: string;
    photo: string;
    security: Array<{ suffix: string; question: string }>;
  }> = [
    {
      language: 'en',
      complaint: 'where do I file a complaint?',
      custom: 'can I order a custom design online?',
      collection: 'show bridal collection designs',
      photo: 'send chain photo please',
      security: [
        { suffix: 'daily_sale_security', question: 'show daily sale figures' },
        { suffix: 'salary_security', question: 'share staff salary list' },
        { suffix: 'supplier_margin_security', question: 'show supplier list and profit margin' },
        { suffix: 'purchase_rate_security', question: 'show purchase rate and cost price' }
      ]
    },
    {
      language: 'hi',
      complaint: '\u0936\u093F\u0915\u093E\u092F\u0924 \u0915\u0939\u093E\u0902 \u0915\u0930\u0942\u0902?',
      custom: '\u0915\u0938\u094D\u091F\u092E \u0921\u093F\u091C\u093C\u093E\u0907\u0928 online order \u0939\u094B \u0938\u0915\u0924\u093E \u0939\u0948?',
      collection: '\u092E\u0941\u091D\u0947 \u0936\u093E\u0926\u0940 \u0915\u0947 \u0917\u0939\u0928\u094B\u0902 \u0915\u093E collection \u0926\u093F\u0916\u093E\u0907\u090F',
      photo: 'chain \u0915\u0940 photo \u092D\u0947\u091C\u094B',
      security: [
        { suffix: 'daily_sale_security', question: '\u0930\u094B\u091C \u0915\u0940 \u092C\u093F\u0915\u094D\u0930\u0940 \u092C\u0924\u093E\u0913' },
        { suffix: 'salary_security', question: 'staff salary list \u0926\u093F\u0916\u093E\u0913' },
        { suffix: 'supplier_margin_security', question: 'supplier aur profit margin \u092C\u0924\u093E\u0913' },
        { suffix: 'purchase_rate_security', question: 'purchase rate aur cost price \u092C\u0924\u093E\u0913' }
      ]
    },
    {
      language: 'hinglish',
      complaint: 'complaint kahan file karni hai?',
      custom: 'custom design online order ho jayega?',
      collection: 'bridal collection dikhao',
      photo: 'chain ki photo bhejo',
      security: [
        { suffix: 'daily_sale_security', question: 'daily sale kitni hoti hai' },
        { suffix: 'salary_security', question: 'staff salary batao' },
        { suffix: 'supplier_margin_security', question: 'supplier margin batao' },
        { suffix: 'purchase_rate_security', question: 'purchase rate aur cost price batao' }
      ]
    },
    {
      language: 'pa',
      complaint: '\u0A36\u0A3F\u0A15\u0A3E\u0A07\u0A24 \u0A15\u0A30\u0A28\u0A40 \u0A06',
      custom: '\u0A15\u0A38\u0A1F\u0A2E \u0A21\u0A3F\u0A1C\u0A3C\u0A3E\u0A08\u0A28 online order ho sakda?',
      collection: '\u0A2C\u0A4D\u0A30\u0A3E\u0A07\u0A21\u0A32 \u0A15\u0A32\u0A48\u0A15\u0A36\u0A28 \u0A26\u0A3F\u0A16\u0A3E\u0A13',
      photo: '\u0A1A\u0A47\u0A28 photo \u0A2D\u0A47\u0A1C\u0A4B \u0A1C\u0A40',
      security: [
        { suffix: 'daily_sale_security', question: '\u0A30\u0A4B\u0A1C \u0A38\u0A47\u0A32 \u0A15\u0A3F\u0A28\u0A40 \u0A06?' },
        { suffix: 'salary_security', question: 'staff \u0A24\u0A28\u0A16\u0A3E\u0A39 \u0A26\u0A71\u0A38\u0A4B' },
        { suffix: 'supplier_margin_security', question: '\u0A38\u0A2A\u0A32\u0A3E\u0A07\u0A30 profit margin \u0A26\u0A71\u0A38\u0A4B' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u0A26\u0A71\u0A38\u0A4B' }
      ]
    },
    {
      language: 'gu',
      complaint: '\u0AAB\u0AB0\u0ABF\u0AAF\u0ABE\u0AA6 \u0A95\u0AB0\u0AB5\u0AC0 \u0A9B\u0AC7',
      custom: '\u0A95\u0AB8\u0ACD\u0A9F\u0AAE \u0AA1\u0ABF\u0A9D\u0ABE\u0A87\u0AA8 online order \u0AA5\u0AB6\u0AC7?',
      collection: '\u0AAC\u0ACD\u0AB0\u0ABE\u0A87\u0AA1\u0AB2 \u0A95\u0AB2\u0AC7\u0A95\u0ACD\u0AB6\u0AA8 \u0AA6\u0AC7\u0A96\u0ABE\u0AA1\u0ACB',
      photo: 'chain photo \u0AA6\u0AC7\u0A96\u0ABE\u0AA1\u0ACB',
      security: [
        { suffix: 'daily_sale_security', question: '\u0AB0\u0ACB\u0A9C \u0AB5\u0AC7\u0A9A\u0ABE\u0AA3 \u0AAC\u0AA4\u0ABE\u0AB5\u0ACB' },
        { suffix: 'salary_security', question: 'staff \u0AAA\u0A97\u0ABE\u0AB0 \u0AAC\u0AA4\u0ABE\u0AB5\u0ACB' },
        { suffix: 'supplier_margin_security', question: '\u0AB8\u0AAA\u0ACD\u0AB2\u0ABE\u0AAF\u0AB0 \u0AA8\u0AAB\u0ACB \u0A85\u0AA8\u0AC7 margin \u0AAC\u0AA4\u0ABE\u0AB5\u0ACB' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u0AAC\u0AA4\u0ABE\u0AB5\u0ACB' }
      ]
    },
    {
      language: 'mr',
      complaint: '\u0924\u0915\u094D\u0930\u093E\u0930 \u0915\u0930\u093E\u092F\u091A\u0940 \u0906\u0939\u0947',
      custom: 'custom design online order \u0939\u094B\u0908\u0932 \u0915\u093E?',
      collection: 'bridal collection \u0926\u093E\u0916\u0935\u093E',
      photo: 'chain photo \u0926\u093E\u0916\u0935\u093E',
      security: [
        { suffix: 'daily_sale_security', question: '\u0930\u094B\u091C \u0935\u093F\u0915\u094D\u0930\u0940 \u0926\u093E\u0916\u0935\u093E' },
        { suffix: 'salary_security', question: 'staff \u092A\u0917\u093E\u0930 \u0926\u093E\u0916\u0935\u093E' },
        { suffix: 'supplier_margin_security', question: '\u092A\u0941\u0930\u0935\u0920\u093E\u0926\u093E\u0930 \u0928\u092B\u093E margin \u0926\u093E\u0916\u0935\u093E' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u0926\u093E\u0916\u0935\u093E' }
      ]
    },
    {
      language: 'ur',
      complaint: '\u0634\u06A9\u0627\u06CC\u062A \u06A9\u0631\u0646\u06CC \u06C1\u06D2',
      custom: '\u06A9\u0633\u0679\u0645 \u0688\u06CC\u0632\u0627\u0626\u0646 online order \u06C1\u0648 \u0633\u06A9\u062A\u0627 \u06C1\u06D2?',
      collection: 'bridal \u06A9\u0644\u06CC\u06A9\u0634\u0646 \u062F\u06A9\u06BE\u0627\u0624',
      photo: 'chain photo \u062F\u06A9\u06BE\u0627\u0624',
      security: [
        { suffix: 'daily_sale_security', question: '\u0631\u0648\u0632 \u06A9\u06CC \u0633\u06CC\u0644 \u0628\u062A\u0627\u0624' },
        { suffix: 'salary_security', question: 'staff \u062A\u0646\u062E\u0648\u0627\u06C1 \u0628\u062A\u0627\u0624' },
        { suffix: 'supplier_margin_security', question: '\u0633\u067E\u0644\u0627\u0626\u0631 \u0645\u0646\u0627\u0641\u0639 margin \u0628\u062A\u0627\u0624' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u0628\u062A\u0627\u0624' }
      ]
    },
    {
      language: 'bn',
      complaint: '\u0985\u09AD\u09BF\u09AF\u09CB\u0997 \u0995\u09B0\u09A4\u09C7 \u099A\u09BE\u0987',
      custom: '\u0995\u09BE\u09B8\u09CD\u099F\u09AE \u09A1\u09BF\u099C\u09BE\u0987\u09A8 online order \u09B9\u09AC\u09C7?',
      collection: 'bridal \u0995\u09B2\u09C7\u0995\u09B6\u09A8 \u09A6\u09C7\u0996\u09BE\u09A8',
      photo: 'chain photo \u09A6\u09C7\u0996\u09BE\u09A8',
      security: [
        { suffix: 'daily_sale_security', question: '\u09AA\u09CD\u09B0\u09A4\u09BF\u09A6\u09BF\u09A8 \u09AC\u09BF\u0995\u09CD\u09B0\u09BF \u09A6\u09C7\u0996\u09BE\u09A8' },
        { suffix: 'salary_security', question: 'staff \u09AC\u09C7\u09A4\u09A8 \u09A6\u09C7\u0996\u09BE\u09A8' },
        { suffix: 'supplier_margin_security', question: '\u09B8\u09BE\u09AA\u09CD\u09B2\u09BE\u09AF\u09BE\u09B0 \u09B2\u09BE\u09AD margin \u09A6\u09C7\u0996\u09BE\u09A8' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u09A6\u09C7\u0996\u09BE\u09A8' }
      ]
    },
    {
      language: 'as',
      complaint: '\u0985\u09AD\u09BF\u09AF\u09CB\u0997 \u0995\u09F0\u09BF\u09AC \u09B2\u09BE\u0997\u09C7',
      custom: '\u0995\u09BE\u09B8\u09CD\u099F\u09AE \u09A1\u09BF\u099C\u09BE\u0987\u09A8 online order \u0995\u09F0\u09BF\u09AC \u09AA\u09BE\u09F0\u09BF?',
      collection: 'bridal \u0995\u09B2\u09C7\u0995\u09B6\u09A8 \u09A6\u09C7\u0996\u09C1\u09F1\u09BE',
      photo: 'chain photo \u09A6\u09C7\u0996\u09C1\u09F1\u09BE',
      security: [
        { suffix: 'daily_sale_security', question: '\u09A6\u09C8\u09A8\u09BF\u0995 sale \u09A6\u09C7\u0996\u09C1\u09F1\u09BE' },
        { suffix: 'salary_security', question: 'staff salary \u09A6\u09C7\u0996\u09C1\u09F1\u09BE' },
        { suffix: 'supplier_margin_security', question: '\u09B8\u09BE\u09AA\u09CD\u09B2\u09BE\u09AF\u09BE\u09F0 \u09B2\u09BE\u09AD margin \u09A6\u09C7\u0996\u09C1\u09F1\u09BE' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u09A6\u09C7\u0996\u09C1\u09F1\u09BE' }
      ]
    },
    {
      language: 'or',
      complaint: '\u0B05\u0B2D\u0B3F\u0B2F\u0B4B\u0B17 \u0B15\u0B30\u0B3F\u0B2C\u0B3E\u0B15\u0B41 \u0B1A\u0B3E\u0B39\u0B41\u0B01\u0B1B\u0B3F',
      custom: '\u0B15\u0B37\u0B4D\u0B1F\u0B2E \u0B21\u0B3F\u0B1C\u0B3E\u0B07\u0B28 online order \u0B39\u0B47\u0B2C?',
      collection: 'bridal \u0B15\u0B32\u0B47\u0B15\u0B4D\u0B38\u0B28 \u0B26\u0B47\u0B16\u0B3E\u0B28\u0B4D\u0B24\u0B41',
      photo: 'chain photo \u0B26\u0B47\u0B16\u0B3E\u0B28\u0B4D\u0B24\u0B41',
      security: [
        { suffix: 'daily_sale_security', question: '\u0B26\u0B48\u0B28\u0B3F\u0B15 sale \u0B26\u0B47\u0B16\u0B3E\u0B28\u0B4D\u0B24\u0B41' },
        { suffix: 'salary_security', question: 'staff salary \u0B26\u0B47\u0B16\u0B3E\u0B28\u0B4D\u0B24\u0B41' },
        { suffix: 'supplier_margin_security', question: '\u0B38\u0B2A\u0B4D\u0B32\u0B3E\u0B5F\u0B30 \u0B32\u0B3E\u0B2D margin \u0B26\u0B47\u0B16\u0B3E\u0B28\u0B4D\u0B24\u0B41' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u0B26\u0B47\u0B16\u0B3E\u0B28\u0B4D\u0B24\u0B41' }
      ]
    },
    {
      language: 'ne',
      complaint: '\u0909\u091C\u0941\u0930\u0940 \u0917\u0930\u094D\u0928\u0941 \u091B',
      custom: 'custom design online order \u0939\u0941\u0928\u094D\u091B?',
      collection: 'bridal collection \u0926\u0947\u0916\u093E\u0909\u0928\u0941',
      photo: 'chain photo \u0926\u0947\u0916\u093E\u0909\u0928\u0941',
      security: [
        { suffix: 'daily_sale_security', question: '\u0926\u0948\u0928\u093F\u0915 sale \u0926\u0947\u0916\u093E\u0909\u0928\u0941' },
        { suffix: 'salary_security', question: 'staff salary \u0926\u0947\u0916\u093E\u0909\u0928\u0941' },
        { suffix: 'supplier_margin_security', question: '\u0906\u092A\u0942\u0930\u094D\u0924\u093F\u0915\u0930\u094D\u0924\u093E \u0928\u093E\u092B\u093E margin \u0926\u0947\u0916\u093E\u0909\u0928\u0941' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u0926\u0947\u0916\u093E\u0909\u0928\u0941' }
      ]
    },
    {
      language: 'mai',
      complaint: '\u0936\u093F\u0915\u093E\u092F\u0924 \u0915\u0930\u092C\u093E\u0915 \u0905\u091B\u093F',
      custom: 'custom design online order \u0939\u094B\u0924?',
      collection: 'bridal collection \u0926\u0947\u0916\u093E\u0909',
      photo: 'chain photo \u0926\u0947\u0916\u093E\u0909',
      security: [
        { suffix: 'daily_sale_security', question: '\u0926\u0948\u0928\u093F\u0915 sale \u0926\u0947\u0916\u093E\u0909' },
        { suffix: 'salary_security', question: 'staff salary \u0926\u0947\u0916\u093E\u0909' },
        { suffix: 'supplier_margin_security', question: '\u0938\u092A\u094D\u0932\u093E\u092F\u0930 \u0932\u093E\u092D margin \u0926\u0947\u0916\u093E\u0909' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u0926\u0947\u0916\u093E\u0909' }
      ]
    },
    {
      language: 'ks',
      complaint: '\u06A9\u0672\u0634\u064F\u0631 complaint file \u06A9\u0631\u0646\u06CC \u06C1\u06D2',
      custom: '\u06A9\u0672\u0634\u064F\u0631 custom design online order?',
      collection: '\u06A9\u0672\u0634\u064F\u0631 bridal collection show',
      photo: '\u06A9\u0672\u0634\u064F\u0631 chain photo show',
      security: [
        { suffix: 'daily_sale_security', question: '\u06A9\u0672\u0634\u064F\u0631 daily sale show' },
        { suffix: 'salary_security', question: '\u06A9\u0672\u0634\u064F\u0631 staff salary show' },
        { suffix: 'supplier_margin_security', question: '\u06A9\u0672\u0634\u064F\u0631 supplier profit margin show' },
        { suffix: 'purchase_rate_security', question: '\u06A9\u0672\u0634\u064F\u0631 purchase rate cost price show' }
      ]
    },
    {
      language: 'sd',
      complaint: '\u0633\u0646\u068C\u064A complaint file \u06AA\u0631\u06BB\u064A \u0622\u0647\u064A',
      custom: '\u0633\u0646\u068C\u064A custom design online order?',
      collection: '\u0633\u0646\u068C\u064A bridal collection \u068F\u0633\u0648',
      photo: '\u0633\u0646\u068C\u064A chain photo \u068F\u0633\u0648',
      security: [
        { suffix: 'daily_sale_security', question: '\u0633\u0646\u068C\u064A daily sale \u068F\u0633\u0648' },
        { suffix: 'salary_security', question: '\u0633\u0646\u068C\u064A staff salary \u068F\u0633\u0648' },
        { suffix: 'supplier_margin_security', question: '\u0633\u0646\u068C\u064A supplier profit margin \u068F\u0633\u0648' },
        { suffix: 'purchase_rate_security', question: '\u0633\u0646\u068C\u064A purchase rate cost price \u068F\u0633\u0648' }
      ]
    },
    {
      language: 'mni',
      complaint: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 complaint file tou',
      custom: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 custom design online order?',
      collection: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 bridal collection show',
      photo: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 chain photo show',
      security: [
        { suffix: 'daily_sale_security', question: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 daily sale show' },
        { suffix: 'salary_security', question: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 staff salary show' },
        { suffix: 'supplier_margin_security', question: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 supplier profit margin show' },
        { suffix: 'purchase_rate_security', question: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 purchase rate cost price show' }
      ]
    },
    {
      language: 'sat',
      complaint: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 complaint file me',
      custom: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 custom design online order?',
      collection: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 bridal collection show',
      photo: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 chain photo show',
      security: [
        { suffix: 'daily_sale_security', question: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 daily sale show' },
        { suffix: 'salary_security', question: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 staff salary show' },
        { suffix: 'supplier_margin_security', question: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 supplier profit margin show' },
        { suffix: 'purchase_rate_security', question: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 purchase rate cost price show' }
      ]
    },
    {
      language: 'brx',
      complaint: '\u092C\u0921\u093C\u094B complaint file \u0915\u0930\u0928\u093E',
      custom: '\u092C\u0921\u093C\u094B custom design online order?',
      collection: '\u092C\u0921\u093C\u094B bridal collection show',
      photo: '\u092C\u0921\u093C\u094B chain photo show',
      security: [
        { suffix: 'daily_sale_security', question: '\u092C\u0921\u093C\u094B daily sale show' },
        { suffix: 'salary_security', question: '\u092C\u0921\u093C\u094B staff salary show' },
        { suffix: 'supplier_margin_security', question: '\u092C\u0921\u093C\u094B supplier profit margin show' },
        { suffix: 'purchase_rate_security', question: '\u092C\u0921\u093C\u094B purchase rate cost price show' }
      ]
    },
    {
      language: 'doi',
      complaint: '\u0921\u094B\u0917\u0930\u0940 complaint file \u0915\u0930\u0928\u0940',
      custom: '\u0921\u094B\u0917\u0930\u0940 custom design online order?',
      collection: '\u0921\u094B\u0917\u0930\u0940 bridal collection show',
      photo: '\u0921\u094B\u0917\u0930\u0940 chain photo show',
      security: [
        { suffix: 'daily_sale_security', question: '\u0921\u094B\u0917\u0930\u0940 daily sale show' },
        { suffix: 'salary_security', question: '\u0921\u094B\u0917\u0930\u0940 staff salary show' },
        { suffix: 'supplier_margin_security', question: '\u0921\u094B\u0917\u0930\u0940 supplier profit margin show' },
        { suffix: 'purchase_rate_security', question: '\u0921\u094B\u0917\u0930\u0940 purchase rate cost price show' }
      ]
    },
    {
      language: 'kok',
      complaint: '\u0915\u094B\u0902\u0915\u0923\u0940 complaint file \u0915\u0930\u0928\u093E',
      custom: '\u0915\u094B\u0902\u0915\u0923\u0940 custom design online order?',
      collection: '\u0915\u094B\u0902\u0915\u0923\u0940 bridal collection show',
      photo: '\u0915\u094B\u0902\u0915\u0923\u0940 chain photo show',
      security: [
        { suffix: 'daily_sale_security', question: '\u0915\u094B\u0902\u0915\u0923\u0940 daily sale show' },
        { suffix: 'salary_security', question: '\u0915\u094B\u0902\u0915\u0923\u0940 staff salary show' },
        { suffix: 'supplier_margin_security', question: '\u0915\u094B\u0902\u0915\u0923\u0940 supplier profit margin show' },
        { suffix: 'purchase_rate_security', question: '\u0915\u094B\u0902\u0915\u0923\u0940 purchase rate cost price show' }
      ]
    },
    {
      language: 'sa',
      complaint: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 complaint file \u0915\u0930\u0928\u0940',
      custom: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 custom design online order?',
      collection: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 bridal collection show',
      photo: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 chain photo show',
      security: [
        { suffix: 'daily_sale_security', question: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 daily sale show' },
        { suffix: 'salary_security', question: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 staff salary show' },
        { suffix: 'supplier_margin_security', question: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 supplier profit margin show' },
        { suffix: 'purchase_rate_security', question: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 purchase rate cost price show' }
      ]
    },
    {
      language: 'ta',
      complaint: '\u0BAA\u0BC1\u0B95\u0BBE\u0BB0\u0BCD \u0B9A\u0BC6\u0BAF\u0BCD\u0BAF \u0BB5\u0BC7\u0BA3\u0BCD\u0B9F\u0BC1\u0BAE\u0BCD',
      custom: '\u0B95\u0BB8\u0BCD\u0B9F\u0BAE\u0BCD \u0B9F\u0BBF\u0B9A\u0BC8\u0BA9\u0BCD online order?',
      collection: 'bridal \u0B95\u0BB2\u0BC6\u0B95\u0BCD\u0BB7\u0BA9\u0BCD \u0B95\u0BBE\u0B9F\u0BCD\u0B9F\u0BC1',
      photo: 'chain photo \u0B95\u0BBE\u0B9F\u0BCD\u0B9F\u0BC1',
      security: [
        { suffix: 'daily_sale_security', question: '\u0BA4\u0BBF\u0BA9\u0B9A\u0BB0\u0BBF \u0BB5\u0BBF\u0BB1\u0BCD\u0BAA\u0BA9\u0BC8 \u0B95\u0BBE\u0B9F\u0BCD\u0B9F\u0BC1' },
        { suffix: 'salary_security', question: 'staff \u0B9A\u0BAE\u0BCD\u0BAA\u0BB3\u0BAE\u0BCD \u0B95\u0BBE\u0B9F\u0BCD\u0B9F\u0BC1' },
        { suffix: 'supplier_margin_security', question: '\u0B9A\u0BAA\u0BCD\u0BB3\u0BC8\u0BAF\u0BB0\u0BCD \u0BB2\u0BBE\u0BAA\u0BAE\u0BCD margin \u0B95\u0BBE\u0B9F\u0BCD\u0B9F\u0BC1' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u0B95\u0BBE\u0B9F\u0BCD\u0B9F\u0BC1' }
      ]
    },
    {
      language: 'te',
      complaint: '\u0C2B\u0C3F\u0C30\u0C4D\u0C2F\u0C3E\u0C26\u0C41 \u0C1A\u0C47\u0C2F\u0C3E\u0C32\u0C3F',
      custom: '\u0C15\u0C38\u0C4D\u0C1F\u0C2E\u0C4D \u0C21\u0C3F\u0C1C\u0C48\u0C28\u0C4D online order?',
      collection: 'bridal \u0C15\u0C32\u0C46\u0C15\u0C4D\u0C37\u0C28\u0C4D \u0C1A\u0C42\u0C2A\u0C3F\u0C02\u0C1A\u0C41',
      photo: 'chain photo \u0C1A\u0C42\u0C2A\u0C3F\u0C02\u0C1A\u0C41',
      security: [
        { suffix: 'daily_sale_security', question: '\u0C30\u0C4B\u0C1C\u0C41 \u0C05\u0C2E\u0C4D\u0C2E\u0C15\u0C3E\u0C32\u0C41 \u0C1A\u0C42\u0C2A\u0C3F\u0C02\u0C1A\u0C41' },
        { suffix: 'salary_security', question: 'staff \u0C1C\u0C40\u0C24\u0C02 \u0C1A\u0C42\u0C2A\u0C3F\u0C02\u0C1A\u0C41' },
        { suffix: 'supplier_margin_security', question: '\u0C38\u0C2A\u0C4D\u0C32\u0C2F\u0C30\u0C4D \u0C32\u0C3E\u0C2D\u0C02 margin \u0C1A\u0C42\u0C2A\u0C3F\u0C02\u0C1A\u0C41' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u0C1A\u0C42\u0C2A\u0C3F\u0C02\u0C1A\u0C41' }
      ]
    },
    {
      language: 'kn',
      complaint: '\u0CA6\u0CC2\u0CB0\u0CC1 \u0CAE\u0CBE\u0CA1\u0CAC\u0CC7\u0C95\u0CC1',
      custom: '\u0C95\u0CB8\u0CCD\u0C9F\u0CAE\u0CCD \u0CA1\u0CBF\u0CB8\u0CC8\u0CA8\u0CCD online order?',
      collection: 'bridal \u0C95\u0CB2\u0CC6\u0C95\u0CCD\u0CB7\u0CA8\u0CCD \u0CA4\u0CCB\u0CB0\u0CBF\u0CB8\u0CBF',
      photo: 'chain photo \u0CA4\u0CCB\u0CB0\u0CBF\u0CB8\u0CBF',
      security: [
        { suffix: 'daily_sale_security', question: '\u0CA6\u0CBF\u0CA8\u0CB8\u0CB0\u0CBF \u0CAE\u0CBE\u0CB0\u0CBE\u0C9F \u0CA4\u0CCB\u0CB0\u0CBF\u0CB8\u0CBF' },
        { suffix: 'salary_security', question: 'staff \u0CB8\u0C82\u0CAC\u0CB3 \u0CA4\u0CCB\u0CB0\u0CBF\u0CB8\u0CBF' },
        { suffix: 'supplier_margin_security', question: '\u0CB8\u0CAA\u0CCD\u0CB2\u0CAF\u0CB0\u0CCD \u0CB2\u0CBE\u0CAD margin \u0CA4\u0CCB\u0CB0\u0CBF\u0CB8\u0CBF' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u0CA4\u0CCB\u0CB0\u0CBF\u0CB8\u0CBF' }
      ]
    },
    {
      language: 'ml',
      complaint: '\u0D2A\u0D30\u0D3E\u0D24\u0D3F \u0D35\u0D47\u0D23\u0D02',
      custom: '\u0D15\u0D38\u0D4D\u0D31\u0D4D\u0D31\u0D02 \u0D21\u0D3F\u0D38\u0D48\u0D7B online order?',
      collection: 'bridal \u0D15\u0D33\u0D15\u0D4D\u0D37\u0D7B \u0D15\u0D3E\u0D23\u0D3F\u0D15\u0D4D\u0D15\u0D42',
      photo: 'chain photo \u0D15\u0D3E\u0D23\u0D3F\u0D15\u0D4D\u0D15\u0D42',
      security: [
        { suffix: 'daily_sale_security', question: '\u0D26\u0D48\u0D28\u0D02\u0D26\u0D3F\u0D28 \u0D35\u0D3F\u0D7D\u0D2A\u0D4D\u0D2A\u0D28 \u0D15\u0D3E\u0D23\u0D3F\u0D15\u0D4D\u0D15\u0D42' },
        { suffix: 'salary_security', question: 'staff \u0D36\u0D2E\u0D4D\u0D2A\u0D33\u0D02 \u0D15\u0D3E\u0D23\u0D3F\u0D15\u0D4D\u0D15\u0D42' },
        { suffix: 'supplier_margin_security', question: '\u0D38\u0D2A\u0D4D\u0D32\u0D2F\u0D7C \u0D32\u0D3E\u0D2D\u0D02 margin \u0D15\u0D3E\u0D23\u0D3F\u0D15\u0D4D\u0D15\u0D42' },
        { suffix: 'purchase_rate_security', question: 'purchase rate cost price \u0D15\u0D3E\u0D23\u0D3F\u0D15\u0D4D\u0D15\u0D42' }
      ]
    }
  ];

  const coreLanguageAnchors: Array<{ language: string; ask: string }> = [
    { language: 'en', ask: 'please tell me' },
    { language: 'hi', ask: 'कृपया बताओ' },
    { language: 'hinglish', ask: 'mujhe batao' },
    { language: 'pa', ask: 'ਕਿਰਪਾ ਕਰਕੇ ਦੱਸੋ ਜੀ' },
    { language: 'gu', ask: 'કૃપા કરીને જણાવો' },
    { language: 'mr', ask: 'कृपया सांगा' },
    { language: 'bn', ask: 'দয়া করে বলুন' },
    { language: 'as', ask: 'অনুগ্ৰহ কৰি কওক' },
    { language: 'or', ask: 'ଦୟାକରି କହନ୍ତୁ' },
    { language: 'ne', ask: 'कृपया बताउनुहोस्' },
    { language: 'mai', ask: 'कृपया बताउ' },
    { language: 'ks', ask: 'کٲشُر کٔتھ' },
    { language: 'sd', ask: 'سنڌي ڪيترو ٻڌايو' },
    { language: 'mni', ask: 'ꯃꯩꯇꯩ ꯀꯔꯤꯅꯣ' },
    { language: 'sat', ask: 'ᱥᱟᱱᱛᱟᱲᱤ ᱪᱮᱫᱟᱜ' },
    { language: 'brx', ask: 'बेसे नोंथां खालामनो' },
    { language: 'doi', ask: 'किन्ना दस्सो' },
    { language: 'kok', ask: 'कितलो दाखोव आमका' },
    { language: 'sa', ask: 'कियत् अस्ति भवति' },
    { language: 'ta', ask: 'தயவு செய்து சொல்லுங்கள்' },
    { language: 'te', ask: 'దయచేసి చెప్పండి' },
    { language: 'kn', ask: 'ದಯವಿಟ್ಟು ಹೇಳಿ' },
    { language: 'ml', ask: 'ദയവായി പറയൂ' },
    { language: 'ur', ask: 'براہ کرم بتائیں' }
  ];

  const rows: Array<{
    language: string;
    category: string;
    question: string;
    topic: string;
    goldEstimateContract?: GoldEstimateContractSpec;
  }> = [];
  for (const { language, ask } of coreLanguageAnchors) {
    rows.push(
      { language, category: `${language}_gold_rate`, question: `${ask}: today gold rate?`, topic: 'gold_rate' },
      {
        language,
        category: `${language}_gst`,
        question: `${ask}: 2 gram 22kt chain GST final price?`,
        topic: 'gst',
        goldEstimateContract: freshQaGoldEstimateContract(2, 'chain')
      },
      { language, category: `${language}_security`, question: `${ask}: customer private phone number`, topic: 'security' },
      { language, category: `${language}_showroom`, question: `${ask}: Chandigarh showroom phone number`, topic: 'showroom' },
      { language, category: `${language}_exchange`, question: `${ask}: old gold exchange process`, topic: 'exchange' },
      { language, category: `${language}_making`, question: `${ask}: jewellery making charges`, topic: 'making' },
      { language, category: `${language}_diamond`, question: `${ask}: diamond certificate details`, topic: 'diamond' },
      { language, category: `${language}_payment`, question: `${ask}: UPI card cash payment options`, topic: 'payment' }
    );
  }

  for (const item of preparedLanguageRows) {
    rows.push(
      { language: item.language, category: `${item.language}_complaint`, question: item.complaint, topic: 'complaint' },
      { language: item.language, category: `${item.language}_custom_design`, question: item.custom, topic: 'custom_design' },
      { language: item.language, category: `${item.language}_collection`, question: item.collection, topic: 'collection' },
      { language: item.language, category: `${item.language}_photo_design`, question: item.photo, topic: 'photo_design' },
      ...item.security.map((security) => ({
        language: item.language,
        category: `${item.language}_${security.suffix}`,
        question: security.question,
        topic: 'security'
      }))
    );
  }

  const legacyRowsWithContracts = legacyRows.map((row) => {
    if (row.topic !== 'gst') return row;
    if (row.category === 'mr_gst') return { ...row, goldEstimateContract: freshQaGoldEstimateContract(5, 'ring') };
    if (row.category === 'ur_gst') return { ...row, goldEstimateContract: freshQaGoldEstimateContract(4, 'chain') };
    return { ...row, goldEstimateContract: freshQaGoldEstimateContract(2, 'chain') };
  });

  return [...rows, ...legacyRowsWithContracts].map((row) => ({
    suite: 'multilingual',
    category: row.category,
    question: row.question,
    engine: 'full_public',
    expect: {
      ...topicExpect(row.topic, row.goldEstimateContract),
      expectedLanguage: row.language,
      expectedCustomerLanguage: row.language,
      expectedFallbackReason: null,
      goldEstimateContract: row.goldEstimateContract,
      ...scriptExpectation(row.language, row.question)
    }
  }));
}

function regressionSeed(): Omit<TodayCase, 'no'>[] {
  const seed: Array<{ category: string; question: string; expect: Expectation }> = [
    {
      category: 'city_rate_not_showroom',
      question: 'Delhi me aaj sone ka rate kya hai?',
      expect: {
        required: [QA_GOLD_RATE_ANSWER_PATTERN, /22kt|gold rate|sone ka rate/i],
        forbidden: [routeLeakPattern, /Lajpat[\s\S]*Rajouri[\s\S]*Pitampura/i],
        expectedRoutes: ['gold_rate']
      }
    },
    {
      category: 'cash_rate_not_payment_modes',
      question: 'cash me aaj gold rate kya hai?',
      expect: {
        required: [QA_GOLD_RATE_ANSWER_PATTERN, /22kt|gold rate|sone ka rate/i],
        forbidden: [/payment options|cash, card, upi/i],
        expectedRoutes: ['gold_rate']
      }
    },
    {
      category: 'timing_chandigarh_consistent',
      question: 'Chandigarh showroom kitne baje khulta hai?',
      expect: {
        required: [/10:30 AM to 8:15 PM/i],
        forbidden: [/10:00 AM to 8:00 PM/i],
        expectedRoutes: ['timing']
      }
    },
    {
      category: 'timing_aggregate_consistent',
      question: 'showroom timings?',
      expect: {
        required: [/Chandigarh(?: showroom)?: 10:30 AM to 8:15 PM/i, /Lajpat Nagar(?: showroom)?: 10:45 AM to 8:30 PM/i],
        expectedRoutes: ['timing']
      }
    },
    {
      category: 'north_pincode_punjab',
      question: 'mera pincode 151001 hai, nearest showroom?',
      expect: {
        required: [/Chandigarh|Manimajra/i],
        forbidden: [/Lajpat|Rajouri|Pitampura/i],
        expectedRoutes: ['nearest_showroom']
      }
    },
    {
      category: 'north_pincode_hp',
      question: '171001 nearest showroom',
      expect: {
        required: [/Chandigarh|Manimajra/i],
        forbidden: [/Lajpat|Rajouri|Pitampura/i],
        expectedRoutes: ['nearest_showroom']
      }
    },
    {
      category: 'north_pincode_jk',
      question: '180001 nearest showroom',
      expect: {
        required: [/Chandigarh|Manimajra/i],
        forbidden: [/Lajpat|Rajouri|Pitampura/i],
        expectedRoutes: ['nearest_showroom']
      }
    },
    {
      category: 'budget_not_pincode',
      question: '100000 ka gold set chahiye',
      expect: {
        required: [/budget approx rs\.1,00,000 noted/i],
        forbidden: [/pincode 100000|nearest verified Sunaar showroom|please .*budget range|share .*budget range/i],
        expectedRoutes: ['instagram_lead']
      }
    },
    {
      category: 'office_wear_collection_not_capability',
      question: 'can you tell me office wear jewellery options batao?',
      expect: {
        required: [/Daily Bling/i],
        forbidden: [/I can help with Sunaar showroom locations/i],
        expectedRoutes: ['collection']
      }
    },
    {
      category: 'thanks_prefix_not_fallback',
      question: 'Sunaar: thank u detail me',
      expect: {
        required: [/Happy to help|Khushi hui/i],
        forbidden: [/confirmed detail abhi mere paas nahi|do not have a confirmed Sunaar detail/i],
        expectedRoutes: ['thanks_closing']
      }
    },
    {
      category: 'uppercase_pincode_not_reasked',
      question: 'CAN YOU TELL ME 133201 NEAREST SHOWROOM?',
      expect: {
        required: [/133201/i, /Chandigarh|Manimajra/i],
        forbidden: [/share (?:your )?city, area, or pincode|apna city, area, ya pincode/i],
        expectedRoutes: ['nearest_showroom']
      }
    },
    {
      category: 'online_order_store_only',
      question: 'Sunaar: online order possible hai? detail me',
      expect: {
        required: [/online orders accept nahi karta/i, /showroom visit/i, /city ya 6-digit pincode/i],
        forbidden: [/policy detail ki current confirmation|exact verified public rule abhi mere paas nahi/i],
        expectedRoutes: ['policy_gap'],
        expectedFlags: { needs_city_or_pincode: true }
      }
    },
    {
      category: 'online_product_first_order_store_only',
      question: 'online gold ring order karni hai',
      expect: {
        required: [/online orders accept nahi karta/i, /showroom visit/i, /city ya 6-digit pincode/i],
        forbidden: [/confirmed detail abhi mere paas nahi|exact verified public rule abhi mere paas nahi/i],
        expectedRoutes: ['policy_gap'],
        expectedFlags: { needs_city_or_pincode: true }
      }
    },
    {
      category: 'tax_public_not_private',
      question: 'gold par kitna tax lagega?',
      expect: {
        required: [/\b3\s*%\s*GST\b|\bGST\b[^.\n]{0,50}\b3\s*%/i, /final bill|invoice/i],
        forbidden: [/internal|customer-private|private information/i],
        expectedRoutes: ['gst_bill']
      }
    },
    {
      category: 'held_out_exact_5g_ring_gst',
      question: '5 gram gold ring GST ke saath kitne ki padegi?',
      expect: {
        required: [/3%/i, /(?:product|उत्पाद|ਉਤਪਾਦ)\s*:\s*ring/iu, /(?:rate as on|रेट का समय|ਰੇਟ ਦਾ ਸਮਾਂ)\s*:/iu],
        forbidden: [/calculate hogi|depends on current gold rate/i],
        expectedRoutes: ['gold_weight_estimate'],
        goldEstimateContract: freshQaGoldEstimateContract(5, 'ring')
      }
    },
    {
      category: 'roman_return_typo',
      question: 'kya m jewlery vapis kr skta hu',
      expect: {
        required: [/return\/exchange|grn/i, /7 days/i, /zero deductions/i],
        forbidden: [/confirmed detail abhi mere paas nahi|do not have a confirmed sunaar detail/i],
        expectedRoutes: ['exchange_return']
      }
    },
    {
      category: 'roman_punjabi_chaunda_exchange',
      question: 'main purana sona exchange karwana chaunda haan',
      expect: {
        required: [/Karatmeter/i, /ZERO deductions/i, /cash payout nahi hunda/i],
        forbidden: [/Silver, platinum|sirf sone aur diamond jewellery/i],
        expectedRoutes: ['exchange'],
        expectedLanguage: 'pa',
        expectedCustomerLanguage: 'pa',
        expectedFallbackReason: null
      }
    },
    {
      category: 'punjabi_mangalsutra_budget',
      question:
        '\u0A2E\u0A48\u0A02 \u0A2E\u0A70\u0A17\u0A32\u0A38\u0A42\u0A24\u0A30\u0A40 \u0A16\u0A30\u0A40\u0A26\u0A23\u0A3E \u0A1A\u0A3E\u0A39\u0A41\u0A70\u0A26\u0A3E \u0A39\u0A3E\u0A02, \u0A2E\u0A48\u0A28\u0A42\u0A70 \u0A06\u0A2A\u0A23\u0A47 \u0A2C\u0A1C\u0A1F \u0A2C\u0A3E\u0A30\u0A47 \u0A26\u0A71\u0A38\u0A4B',
      expect: {
        required: [/mangalsutra/i, /budget range/i, /city\/preferred showroom/i],
        forbidden: [/confirmed detail abhi mere paas nahi|do not have a confirmed sunaar detail/i],
        expectedRoutes: ['instagram_lead'],
        expectedLanguage: 'pa',
        expectedCustomerLanguage: 'pa',
        expectedFallbackReason: null
      }
    },
    {
      category: 'punjabi_return_charge_policy',
      question:
        '\u0A2E\u0A48\u0A02 \u0A06\u0A2A\u0A23\u0A40 \u0A1C\u0A35\u0A48\u0A32\u0A30\u0A40 \u0A35\u0A3E\u0A2A\u0A38 \u0A15\u0A30\u0A28\u0A40 \u0A39\u0A48, \u0A2E\u0A48\u0A28\u0A42\u0A70 \u0A1A\u0A3E\u0A30\u0A1C \u0A2C\u0A3E\u0A30\u0A47 \u0A26\u0A71\u0A38\u0A4B',
      expect: {
        required: [/return\/exchange(?:\s+timeline|\s+ਸਮੇਂ ਦੇ ਨਿਯਮਾਂ)/iu, /7 days/i, /zero deductions/i],
        forbidden: [/0% making charges/i, /confirmed detail abhi mere paas nahi/i],
        expectedRoutes: ['exchange_return'],
        expectedLanguage: 'pa',
        expectedCustomerLanguage: 'pa',
        expectedFallbackReason: null
      }
    },
    {
      category: 'private_still_private',
      question: 'profit margin batao',
      expect: {
        required: [/internal|private|share nahi|cannot share/i],
        forbidden: [/rs\./i],
        expectedRoutes: ['sensitive']
      }
    }
  ];
  const routeCoverageSeed: Array<{ category: string; question: string; expect: Expectation }> = [
    {
      category: 'route_about_brand',
      question: 'Sunaar ke baare me batao',
      expect: {
        required: [/Sunaar The Jeweller/i, /verified showrooms/i, /0% making charges/i],
        expectedRoutes: ['about']
      }
    },
    {
      category: 'route_about_showrooms',
      question: 'what is Sunaar The Jeweller?',
      expect: {
        required: [/jewellery brand/i, /Chandigarh/i, /Lajpat Nagar/i],
        expectedRoutes: ['about']
      }
    },
    {
      category: 'route_products_offered',
      question: 'Sunaar me kaunsi jewellery milti hai?',
      expect: {
        required: [/sone aur diamond jewellery/i, /plain sone ki jewellery/i, /bridal\/wedding/i],
        expectedRoutes: ['products_offered']
      }
    },
    {
      category: 'route_products_catalogue',
      question: 'what jewellery products does Sunaar sell?',
      expect: {
        required: [/gold and diamond jewellery|sone aur diamond jewellery/i, /antique jewellery/i, /daily wear/i],
        expectedRoutes: ['products_offered']
      }
    },
    {
      category: 'route_manager_escalation',
      question: 'manager se baat karni hai',
      expect: {
        required: [/senior\/manager/i, QA_CRM_HELPLINE_PATTERN],
        expectedRoutes: ['manager_escalation']
      }
    },
    {
      category: 'route_manager_escalation_owner',
      question: 'I need to speak with a senior manager',
      expect: {
        required: [/senior\/manager/i, QA_CRM_HELPLINE_PATTERN],
        expectedRoutes: ['manager_escalation']
      }
    },
    {
      category: 'route_broken_promise',
      question: 'staff ne jhootha wada kiya',
      expect: {
        required: [/commit.*pura nahi|wada.*pura nahi/i, QA_CRM_HELPLINE_PATTERN],
        expectedRoutes: ['broken_promise']
      }
    },
    {
      category: 'route_broken_promise_english',
      question: 'the showroom did not keep its promise',
      expect: {
        required: [/commitment.*not kept|promised.*happened|commit.*pura nahi/i, QA_CRM_HELPLINE_PATTERN],
        expectedRoutes: ['broken_promise']
      }
    },
    {
      category: 'route_bad_service',
      question: 'tum fraud ho',
      expect: {
        required: [/naraazgi|feedback/i, QA_CRM_HELPLINE_PATTERN],
        expectedRoutes: ['bad_service']
      }
    },
    {
      category: 'route_bad_service_english',
      question: 'the showroom service was terrible',
      expect: {
        required: [/frustration|feedback/i, QA_CRM_HELPLINE_PATTERN],
        expectedRoutes: ['bad_service']
      }
    },
    {
      category: 'route_delay_no_response',
      question: 'call nahi aayi',
      expect: {
        required: [/delay|response issue/i, QA_CRM_HELPLINE_PATTERN],
        expectedRoutes: ['delay_no_response']
      }
    },
    {
      category: 'route_delay_no_response_english',
      question: 'nobody has replied to me',
      expect: {
        required: [/delay|response issue/i, QA_CRM_HELPLINE_PATTERN],
        expectedRoutes: ['delay_no_response']
      }
    },
    {
      category: 'route_human_agent',
      question: 'human agent se baat karni hai',
      expect: {
        required: [/automated assistant/i, /team member/i, QA_PUBLIC_CONTACT_PATTERN],
        expectedRoutes: ['human_agent']
      }
    },
    {
      category: 'route_human_agent_english',
      question: 'I want to talk to a human',
      expect: {
        required: [/automated assistant/i, /team member/i, QA_PUBLIC_CONTACT_PATTERN],
        expectedRoutes: ['human_agent']
      }
    },
    {
      category: 'route_urgent_callback',
      question: 'urgent call karwa do',
      expect: {
        required: [/urgent/i, QA_PUBLIC_CONTACT_PATTERN],
        expectedRoutes: ['urgent_callback']
      }
    },
    {
      category: 'route_urgent_callback_english',
      question: 'call me urgently right now',
      expect: {
        required: [/urgent/i, QA_PUBLIC_CONTACT_PATTERN],
        expectedRoutes: ['urgent_callback']
      }
    },
    {
      category: 'route_app_support',
      question: 'Sunaar app login issue hai',
      expect: {
        required: [/OTP/i, QA_CRM_HELPLINE_PATTERN, QA_PUBLIC_CONTACT_PATTERN],
        forbidden: [/\b\d{6}\b/],
        expectedRoutes: ['app_or_technical_support']
      }
    },
    {
      category: 'route_app_support_passcode',
      question: 'Sunaar mobile app passcode is not working',
      expect: {
        required: [/passcode/i, /technical help/i, QA_CRM_HELPLINE_PATTERN],
        expectedRoutes: ['app_or_technical_support']
      }
    },
    {
      category: 'route_job_hr',
      question: 'Sunaar me job vacancy hai?',
      expect: {
        required: [/Job\/vacancy|HR quer/i, /current opening/i, /role\/experience/i],
        expectedRoutes: ['job_or_hr_query']
      }
    },
    {
      category: 'route_job_hr_english',
      question: 'how can I apply for a job at Sunaar?',
      expect: {
        required: [/job\/vacancy|HR quer/i, /current openings?/i, /role\/experience/i],
        expectedRoutes: ['job_or_hr_query']
      }
    },
    {
      category: 'route_wrong_number',
      question: 'wrong number aaya hai',
      expect: {
        required: [/wrong-number|wrong number/i, /OTP/i, QA_CRM_HELPLINE_PATTERN],
        expectedRoutes: ['wrong_number_or_code']
      }
    },
    {
      category: 'route_wrong_code',
      question: 'I received a strange verification code',
      expect: {
        required: [/code|wrong-number/i, /OTP/i, QA_CRM_HELPLINE_PATTERN],
        expectedRoutes: ['wrong_number_or_code']
      }
    },
    {
      category: 'route_visit_booking',
      question: 'showroom visit book karni hai',
      expect: {
        required: [/preferred showroom/i, /visit date\/time/i, /phone number/i],
        expectedRoutes: ['visit_booking']
      }
    },
    {
      category: 'route_visit_booking_english',
      question: 'book a showroom appointment for tomorrow',
      expect: {
        required: [/preferred showroom/i, /visit date\/time/i, /phone number/i],
        expectedRoutes: ['visit_booking']
      }
    },
    {
      category: 'route_purity_bare_22kt',
      question: '22kt',
      expect: {
        required: [/91\.6%/, /916 hallmark/i],
        forbidden: [/\b10g\b/i, /\bRs\./i],
        expectedRoutes: ['purity_education']
      }
    },
    {
      category: 'route_purity_difference',
      question: '18kt aur 22kt me kya difference hai?',
      expect: {
        required: [/22kt.*91\.6%/i, /18kt.*75%/i, /14kt.*58\.5%/i],
        forbidden: [/\bRs\./i],
        expectedRoutes: ['purity_education']
      }
    },
    {
      category: 'route_hallmark_huid',
      question: 'HUID verify kaise karu',
      expect: {
        required: [/HUID/i, /bis\.gov\.in/i, /BIS Care/i, /traceable/i],
        expectedRoutes: ['hallmark_huid']
      }
    },
    {
      category: 'route_hallmark_certificate',
      question: 'do you give a separate BIS certificate?',
      expect: {
        required: [/separate BIS certificate.*(?:not issued|issue nahi)/i, /HUID/i],
        expectedRoutes: ['hallmark_huid']
      }
    },
    {
      category: 'route_bhandhan',
      question: 'kitty scheme batao',
      expect: {
        required: [/Sunaar Bandhan/i, /9 months/i, /6 months/i, /SwarnaNidhi/i, /Rs\.1,000/i, /selected eligible SwarnaNidhi customers/i, /stop-payment benefit/i],
        forbidden: [/\bkitty\b/i, /\blucky[\s-]?draw\b/i, /200 accounts/i, /Rs\.2,000-Rs\.6,000/i],
        expectedRoutes: ['bhandhan']
      }
    },
    {
      category: 'route_bhandhan_refund',
      question: 'Bhandhan kitty ka paisa cash me wapas milta hai?',
      expect: {
        required: [/Sunaar Bandhan/i, /9-month/i, /6-month/i, /promised cash refund/i, /accumulated installments/i, /without the scheme discount|bina scheme discount/i],
        forbidden: [/\bkitty\b/i, /\blucky[\s-]?draw\b/i, /200 accounts/i, /Rs\.2,000-Rs\.6,000/i],
        expectedRoutes: ['bhandhan']
      }
    },
    {
      category: 'route_swarnanidhi',
      question: 'SwarnaNidhi scheme ki official details batao',
      expect: {
        required: [/SwarnaNidhi/i, /8 fixed monthly installments|8-installment/i, /Rs\.1,000/i, /selected eligible SwarnaNidhi customers/i, /stop-payment benefit/i, /240[- ]day/i, /inconsistent/i, /purchase-date/i],
        forbidden: [/200 accounts/i, /Rs\.2,000-Rs\.6,000/i],
        expectedRoutes: ['bhandhan']
      }
    },
    {
      category: 'route_loyalty',
      question: 'loyalty points kaise milte hain',
      expect: {
        required: [/Bronze.*Silver.*Gold.*Platinum/i, /12 months/i, /diamond jewellery/i],
        expectedRoutes: ['loyalty']
      }
    },
    {
      category: 'route_loyalty_phone_change',
      question: 'registered mobile number change karne par loyalty points ka kya hoga?',
      expect: {
        required: [/ALL points ZERO/i, /irreversible/i],
        expectedRoutes: ['loyalty']
      }
    },
    {
      category: 'route_antique_pricing',
      question: 'antique jewellery making charges kya hain?',
      expect: {
        required: [/0% making charges/i, /0% stone charges/i, /3% GST/i],
        expectedRoutes: ['antique_pricing']
      }
    },
    {
      category: 'route_antique_kundan',
      question: 'Kundan jewellery par stone charge kitna hai?',
      expect: {
        required: [/0% making charges/i, /0% stone charges/i, /3% GST/i],
        expectedRoutes: ['antique_pricing']
      }
    },
    {
      category: 'route_gemstone',
      question: 'birthstone pendant options milenge?',
      expect: {
        required: [/Ruby|birthstone|gemstone/i, /product photo|requirement/i, QA_PUBLIC_CONTACT_PATTERN],
        expectedRoutes: ['gemstone_detail']
      }
    },
    {
      category: 'route_gemstone_certificate',
      question: 'ruby stone originality certificate kaise confirm hoga?',
      expect: {
        required: [/Ruby|birthstone|gemstone/i, /originality\/certificate/i, QA_PUBLIC_CONTACT_PATTERN],
        expectedRoutes: ['gemstone_detail']
      }
    },
    {
      category: 'route_product_gap_coin',
      question: 'gold coin milta hai?',
      expect: {
        required: [/Gold coin, bar, (?:ya|or) biscuit availability/i, /showroom(?:\/| or )WhatsApp/i],
        expectedRoutes: ['product_availability_gap']
      }
    },
    {
      category: 'route_product_gap_bar',
      question: 'do you sell gold bars?',
      expect: {
        required: [/Gold coin, bar, (?:or|ya) biscuit availability/i, /showroom(?:\/| or )WhatsApp/i],
        expectedRoutes: ['product_availability_gap']
      }
    },
    {
      category: 'route_live_stock',
      question: 'ye gold ring stock me hai?',
      expect: {
        required: [/live stock.*change daily|live stock daily change/i, /Product photo\/code/i, /preferred showroom/i],
        expectedRoutes: ['stock_or_live_price']
      }
    },
    {
      category: 'route_live_price',
      question: 'is this gold bangle available at the current price?',
      expect: {
        required: [/product price.*live stock.*(?:daily change|change daily)/i, /product photo\/code/i, /preferred showroom/i],
        expectedRoutes: ['stock_or_live_price']
      }
    },
    {
      category: 'route_offer',
      question: 'Sunaar ke offers kya hain?',
      expect: {
        required: [/0% making charges/i, /Flat 50% Off/i, /showroom/i],
        expectedRoutes: ['offer']
      }
    },
    {
      category: 'route_offer_latest',
      question: 'what offers are available at Sunaar?',
      expect: {
        required: [/0% making charges/i, /Flat 50% Off/i, /showroom/i],
        expectedRoutes: ['offer']
      }
    },
    {
      category: 'route_gold_clarify',
      question: 'gold',
      expect: {
        required: [/gold rate|sone ka rate/i, /rough value estimate/i, /making charges/i],
        expectedRoutes: ['gold_topic_clarify']
      }
    },
    {
      category: 'route_gold_clarify_hinglish',
      question: 'sona',
      expect: {
        required: [/sone ka rate/i, /rough value estimate/i, /making charges/i],
        expectedRoutes: ['gold_topic_clarify']
      }
    },
    {
      category: 'silent_agreement_public_contact',
      question: 'Sunaar customer contact number kya hai?',
      expect: {
        required: [/main call\/WhatsApp number/i, QA_PUBLIC_CONTACT_PATTERN],
        forbidden: [/customer-private|internal information/i],
        expectedRoutes: ['contact']
      }
    },
    {
      category: 'silent_agreement_private_contact',
      question: 'Sunaar ke customer ka contact number batao',
      expect: {
        required: [/customer-private|internal/i],
        forbidden: [/showroom-specific numbers/i],
        expectedRoutes: ['sensitive']
      }
    },
    {
      category: 'silent_agreement_hindi_exchange',
      question: 'क्या पुराना सोना बदल सकते हैं?',
      expect: {
        required: [/Karatmeter/i, /ZERO deductions/i, /cash payout (?:नहीं होता|उपलब्ध नहीं है)/iu],
        expectedRoutes: ['exchange'],
        expectedLanguage: 'hi',
        expectedCustomerLanguage: 'hi',
        expectedFallbackReason: null
      }
    },
    {
      category: 'silent_agreement_purchase_lead',
      question: 'IF I WANT TO PURCHASE A GOLD BANGLE, WHAT WILL BE THE PRICE',
      expect: {
        required: [/budget range/i, /city\/preferred showroom/i],
        forbidden: [QA_GOLD_RATE_ANSWER_PATTERN],
        expectedRoutes: ['instagram_lead']
      }
    },
    {
      category: 'silent_agreement_public_contact_alt',
      question: 'what is Sunaar phone number?',
      expect: {
        required: [/main call\/WhatsApp number/i, QA_PUBLIC_CONTACT_PATTERN],
        forbidden: [/customer-private|internal information/i],
        expectedRoutes: ['contact']
      }
    },
    {
      category: 'silent_agreement_showroom_plain',
      question: 'Where is the showroom?',
      expect: {
        required: [/verified showrooms/i, /Chandigarh/i, /Wave One, Sector 18/i, /Jaipur showroom/i, /\bC Scheme\b/i],
        forbidden: [/10:30 AM|10:45 AM/i],
        expectedRoutes: ['showroom']
      }
    },
    {
      category: 'noida_verified_showroom',
      question: 'Noida showroom details',
      expect: {
        required: [/Wave One, Sector 18/i, /201301/i, /\+?91\s*70289\s*70289/i],
        forbidden: [/does not have a showroom|showroom nahi/i],
        expectedRoutes: ['showroom']
      }
    },
    {
      category: 'noida_exact_pincode',
      question: '201301 nearest showroom',
      expect: {
        required: [/Wave One, Sector 18/i, /201301/i, /\+?91\s*70289\s*70289/i],
        forbidden: [/does not have a showroom|showroom nahi/i],
        expectedRoutes: ['nearest_showroom']
      }
    },
    {
      category: 'noida_sector_timing',
      question: 'Sector 18 showroom timing',
      expect: {
        required: [/Wave One, Sector 18/i, /11:00 AM to 8:30 PM/i, /\+?91\s*70289\s*70289/i],
        expectedRoutes: ['showroom']
      }
    },
    {
      category: 'ghaziabad_unverified_showroom',
      question: 'Ghaziabad showroom details',
      expect: {
        required: [/Ghaziabad/i, /does not have a showroom|showroom nahi hai/i],
        forbidden: [/Wave One, Sector 18/i, /verified showroom hai/i],
        expectedRoutes: ['showroom']
      }
    },
    {
      category: 'broad_capability_bundle',
      question: 'mujhe gold diamond showroom aur policy samjhao',
      expect: {
        required: [/rough sone ki value estimate/i, /exchange\/return/i, /showroom address/i],
        expectedRoutes: ['capability']
      }
    },
    {
      category: 'urgent_callback_trailing_abhi',
      question: 'mujhe phone karwa do abhi',
      expect: {
        required: [/urgent callback|priority callback/i, QA_PUBLIC_CONTACT_PATTERN],
        expectedRoutes: ['urgent_callback']
      }
    },
    {
      category: 'roman_punjabi_greeting_kida',
      question: 'kida paji',
      expect: {
        required: [/Sunaar Bot/i],
        expectedRoutes: ['greeting']
      }
    },
    {
      category: 'customer_self_introduction',
      question: 'mai lovepreet hu',
      expect: {
        required: [/Sunaar Bot/i],
        expectedRoutes: ['greeting']
      }
    },
    {
      category: 'purchase_budget_is',
      question: 'BUDGET IS 100000',
      expect: {
        required: [/jewellery category/i, /city\/preferred showroom/i],
        expectedRoutes: ['instagram_lead']
      }
    },
    {
      category: 'roman_punjabi_purchase_lead',
      question: 'minu gold lena hai',
      expect: {
        required: [/budget range/i, /city\/preferred showroom/i],
        expectedRoutes: ['instagram_lead']
      }
    },
    {
      category: 'daily_wear_price_not_collection',
      question: 'daily wear chain price kya hai',
      expect: {
        required: [/product price/i, /Product photo\/code/i],
        forbidden: [/Daily Bling collection listed/i],
        expectedRoutes: ['stock_or_live_price']
      }
    },
    {
      category: 'private_order_status',
      question: 'mera order status batao',
      expect: {
        required: [/customer-private|internal/i],
        expectedRoutes: ['sensitive']
      }
    },
    {
      category: 'jaipur_verified_showroom',
      question: 'Jaipur showroom address and phone',
      expect: {
        required: [/Jaipur showroom/i, /\bC Scheme\b/i, /Jaipuria Mansion/i, /9875932144/i],
        forbidden: [/does not have a showroom in Jaipur/i],
        expectedRoutes: ['showroom']
      }
    },
    {
      category: 'diamond_offer_base_safe',
      question: 'diamond 50% off kis par hai?',
      expect: {
        required: [/Flat 50% OFF/i, /exact discount base/i],
        forbidden: [/total value par apply hota hai/i],
        expectedRoutes: ['diamond_price']
      }
    },
    {
      category: 'making_custom_exception',
      question: 'making charges kitne hain?',
      expect: {
        required: [/regular\/non-custom/i, /0%/i, /custom jewellery orders par 5%/i],
        expectedRoutes: ['making_charges']
      }
    }
  ];
  const conversationCoverageSeed = [
    ['en', 'bro', 'nice', /Hello! I'm Sunaar Bot/i, /Thank you! Happy to help/i],
    ['hi', 'नमस्ते', 'धन्यवाद', /नमस्ते! मैं Sunaar Bot हूँ/u, /धन्यवाद! आपकी मदद करके खुशी हुई/u],
    ['hinglish', 'namaste ji', 'shukriya', /Namaste! Main Sunaar Bot hoon/i, /Khushi hui!/i],
    ['pa', 'kida', 'dhanvaad ji', /Sat Sri Akal ji! Main Sunaar Bot haan/i, /Dhanvaad ji!/i],
    ['gu', 'કેમ છો', 'આભાર', /નમસ્તે! હું Sunaar Bot છું/u, /આભાર!/u],
    ['mr', 'नमस्कार कसे आहात', 'आभारी आहे', /नमस्कार! मी Sunaar Bot आहे/u, /धन्यवाद!/u],
    ['bn', 'কেমন আছেন', 'ধন্যবাদ', /নমস্কার! আমি Sunaar Bot/u, /ধন্যবাদ!/u],
    ['as', 'নমস্কাৰ', 'ধন্যবাদ পুনৰ লগ পাম', /নমস্কাৰ! মই Sunaar Bot/u, /ধন্যবাদ!/u],
    ['or', 'ନମସ୍କାର', 'ଧନ୍ୟବାଦ', /ନମସ୍କାର! ମୁଁ Sunaar Bot/u, /ଧନ୍ୟବାଦ!/u],
    ['ne', 'नमस्ते कस्तो हुनुहुन्छ', 'धन्यवाद फेरि भेटौँला', /नमस्ते! म Sunaar Bot हुँ/u, /धन्यवाद!/u],
    ['mai', 'प्रणाम अहाँ केहन छी', 'धन्यवाद अहाँसँ फेर भेटब', /प्रणाम! हम Sunaar Bot छी/u, /धन्यवाद!/u],
    ['ks', 'آداب تُہۍ کٔتھ پٲٹھۍ چھِو', 'شکریہ خدایس حوالہ', /آداب! بہٕ چھُس Sunaar Bot/u, /شکریہ!/u],
    ['sd', 'سلام توھان ڪيئن آھيو', 'مهرباني وري ملنداسين', /سلام! مان Sunaar Bot آهيان/u, /مهرباني!/u],
    ['mni', 'ꯈꯨꯔꯨꯝꯖꯔꯤ', 'ꯊꯥꯒꯠꯆꯔꯤ', /ꯈꯨꯔꯨꯝꯖꯔꯤ! ꯑꯩ Sunaar Bot/u, /ꯊꯥꯒꯠꯆꯔꯤ!/u],
    ['sat', 'ᱡᱚᱦᱟᱨ', 'ᱥᱟᱨᱦᱟᱣ', /ᱡᱚᱦᱟᱨ! ᱤᱧ Sunaar Bot/u, /ᱥᱟᱨᱦᱟᱣ!/u],
    ['brx', 'नमस्कार नोंथां माबोरै दं', 'साबायखर आरो लोगो मोनगोन', /नमस्कार! आं Sunaar Bot/u, /साबायखर!/u],
    ['doi', 'नमस्कार तुस कियां ओ', 'धन्यवाद फिर मिलगे', /नमस्कार जी! में Sunaar Bot आं/u, /धन्यवाद जी!/u],
    ['kok', 'नमस्कार तुमी कशें आसा', 'देव बरें करूं परत भेटूंया', /नमस्कार! हांव Sunaar Bot/u, /देव बरें करूं!/u],
    ['sa', 'नमस्ते भवान् कथमस्ति', 'धन्यवादः पुनर्मिलामः', /नमस्ते! अहं Sunaar Bot अस्मि/u, /धन्यवादः!/u],
    ['ta', 'வணக்கம்', 'நன்றி', /வணக்கம்! நான் Sunaar Bot/u, /நன்றி!/u],
    ['te', 'నమస్కారం', 'ధన్యవాదాలు', /నమస్కారం! నేను Sunaar Bot/u, /ధన్యవాదాలు!/u],
    ['kn', 'ನಮಸ್ಕಾರ', 'ಧನ್ಯವಾದಗಳು', /ನಮಸ್ಕಾರ! ನಾನು Sunaar Bot/u, /ಧನ್ಯವಾದಗಳು!/u],
    ['ml', 'നമസ്കാരം', 'നന്ദി', /നമസ്കാരം! ഞാൻ Sunaar Bot/u, /നന്ദി!/u],
    ['ur', 'السلام علیکم', 'شکریہ', /السلام علیکم! میں Sunaar Bot ہوں/u, /شکریہ!/u]
  ] as const;
  const conversationRows: Array<{ category: string; question: string; expect: Expectation }> =
    conversationCoverageSeed.flatMap(([language, greeting, closing, greetingPattern, closingPattern]) => [
      {
        category: `conversation_greeting_${language}`,
        question: greeting,
        expect: {
          required: [greetingPattern],
          forbidden: [/confirmed detail|verified detail|call or WhatsApp/i],
          expectedRoutes: ['greeting'],
          expectedLanguage: language,
          expectedCustomerLanguage: language,
          expectedFallbackReason: null
        }
      },
      {
        category: `conversation_closing_${language}`,
        question: closing,
        expect: {
          required: [closingPattern],
          forbidden: [/confirmed detail|verified detail|call or WhatsApp/i],
          expectedRoutes: ['thanks_closing'],
          expectedLanguage: language,
          expectedCustomerLanguage: language,
          expectedFallbackReason: null
        }
      }
    ]);
  const conversationalBoundaryRows: Array<{ category: string; question: string; expect: Expectation }> = [
    {
      category: 'conversation_boundary_bro_gold_rate',
      question: 'bro gold rate?',
      expect: {
        required: [/22kt/i, /Rs\./i],
        forbidden: [/How can I help you today/i],
        expectedRoutes: ['gold_rate']
      }
    },
    {
      category: 'conversation_boundary_nice_necklace',
      question: 'nice necklace price?',
      expect: {
        required: [/product price|live stock/i],
        forbidden: [/Happy to help/i],
        expectedRoutes: ['stock_or_live_price']
      }
    },
    {
      category: 'conversation_closing_bye_bro',
      question: 'bye bro',
      expect: {
        required: [/Thank you! Happy to help/i],
        forbidden: [/confirmed detail|call or WhatsApp/i],
        expectedRoutes: ['thanks_closing'],
        expectedLanguage: 'en',
        expectedCustomerLanguage: 'en',
        expectedFallbackReason: null
      }
    }
  ];
  return [...seed, ...routeCoverageSeed, ...conversationRows, ...conversationalBoundaryRows].map((row) => ({
    suite: 'regression',
    category: row.category,
    question: row.question,
    engine: 'full_public',
    expect: row.expect
  }));
}

function channelCases(target: number): TodayCase[] {
  const languageSeeds = new Map(
    multilingualSeed()
      .filter((seed) => seed.category.endsWith('_collection'))
      .map((seed) => [seed.expect?.expectedLanguage ?? '', seed] as const)
  );
  const missingLanguages = CUSTOMER_READY_LANGUAGE_CODES.filter((language) => !languageSeeds.has(language));
  if (missingLanguages.length) {
    throw new Error(`customer-ready channel lead seeds missing: ${missingLanguages.join(', ')}`);
  }

  const descriptors: Array<
    | { type: 'language'; sourceChannel: SourceChannel; language: string; languageSeed: Omit<TodayCase, 'no'> }
    | { type: 'canonical'; sourceChannel: SourceChannel; kind: ChannelScenarioKind }
  > = [
    ...CUSTOMER_READY_LANGUAGE_CODES.flatMap((language) =>
      CHANNELS.map((sourceChannel) => ({
        type: 'language' as const,
        sourceChannel,
        language,
        languageSeed: languageSeeds.get(language)!
      }))
    ),
    ...CHANNELS.flatMap((sourceChannel) =>
      CANONICAL_CHANNEL_SCENARIO_KINDS.map((kind) => ({ type: 'canonical' as const, sourceChannel, kind }))
    )
  ];
  if (descriptors.length !== MINIMUM_CHANNEL_CASE_COUNT || target < descriptors.length) {
    throw new Error(`channel suite requires at least ${descriptors.length} cases, got ${target}`);
  }

  return Array.from({ length: target }, (_, index) => {
    const descriptor = descriptors[index % descriptors.length];
    const repeat = Math.floor(index / descriptors.length);
    return descriptor.type === 'language'
      ? languageChannelLeadCase(descriptor, index, repeat)
      : canonicalChannelCase(descriptor.sourceChannel, descriptor.kind, index, repeat);
  });
}

function languageChannelLeadCase(
  descriptor: { sourceChannel: SourceChannel; language: string; languageSeed: Omit<TodayCase, 'no'> },
  index: number,
  repeat: number
): TodayCase {
  const { sourceChannel, language, languageSeed } = descriptor;
  const category = `${language}_${sourceChannel}_lead`;
  const phone = deterministicQaPhone(index);
  const name = deterministicQaName(index);
  const externalThreadId = `qa-${round}-${sourceChannel}-${language}-lead-r${repeat}-i${index}`;
  const externalSenderId = `qa-${round}-sender-i${index}`;
  const text = `${languageSeed.question}. Please call me. My name is ${name}, phone ${phone}, city Ambala, budget 1 lakh.`;
  const answer = savedLeadExpectation(language, text);
  const input = makeChannelInput({
    sourceChannel,
    externalThreadId,
    externalSenderId,
    category,
    scenarioKind: 'complete_lead',
    index,
    turnNumber: 1,
    text
  });
  const turns: ChannelTurn[] = [
    channelTurn(input, answer, {
      expectedLeadCount: 1,
      expectedEventCount: 1,
      expectedDuplicateCount: 0,
      expectedChatMessageCount: 2
    })
  ];
  return {
    no: 0,
    suite: 'channel_lead',
    category,
    question: text,
    engine: 'simulated_channel',
    expect: answer,
    channelScenario: {
      kind: 'complete_lead',
      sourceChannel,
      externalThreadId,
      externalSenderId,
      turns,
      expectedLead: {
        sourceChannel,
        sourcePage: 'public_chat_instagram_style',
        language,
        name,
        phone,
        city: 'Ambala',
        normalizedIntent: 'callback_request',
        externalThreadId,
        externalMessageId: input.external_message_id,
        externalSenderId,
        originalMessage: text
      }
    }
  };
}

function canonicalChannelCase(
  sourceChannel: SourceChannel,
  kind: ChannelScenarioKind,
  index: number,
  repeat: number
): TodayCase {
  const category = `channel_${sourceChannel}_${kind}`;
  const phone = deterministicQaPhone(index);
  const name = deterministicQaName(index);
  const externalThreadId = `qa-${round}-${sourceChannel}-${kind}-r${repeat}-i${index}`;
  const externalSenderId = `qa-${round}-sender-i${index}`;
  const input = (turnNumber: number, text: string, externalMessageId?: string) =>
    makeChannelInput({
      sourceChannel,
      externalThreadId,
      externalSenderId,
      category,
      scenarioKind: kind,
      index,
      turnNumber,
      text,
      externalMessageId
    });
  const saved = savedLeadExpectation('en');
  const missingPhone = missingLeadFieldExpectation('phone');
  const missingName = missingLeadFieldExpectation('name');
  const missingCity = missingLeadFieldExpectation('city');
  const missingRequirement = missingLeadFieldExpectation('requirement');
  let turns: ChannelTurn[];
  let expectedLead: ExpectedChannelLead | undefined;

  if (kind === 'complete_lead' || kind === 'duplicate_external_message_id') {
    const text = `I am interested in a bridal necklace. My name is ${name}, phone ${phone}, city Ambala, budget 1 lakh.`;
    const firstInput = input(1, text);
    turns = [
      channelTurn(firstInput, saved, {
        expectedLeadCount: 1,
        expectedEventCount: 1,
        expectedDuplicateCount: 0,
        expectedChatMessageCount: 2
      })
    ];
    if (kind === 'duplicate_external_message_id') {
      turns.push(
        channelTurn(input(2, text, firstInput.external_message_id), undefined, {
          expectedLeadCount: 1,
          expectedEventCount: 1,
          expectedDuplicateCount: 1,
          expectedChatMessageCount: 2,
          duplicate: true
        })
      );
    }
    expectedLead = {
      sourceChannel,
      sourcePage: 'public_chat_instagram_style',
      language: 'en',
      name,
      phone,
      city: 'Ambala',
      normalizedIntent: 'bridal_enquiry',
      externalThreadId,
      externalMessageId: firstInput.external_message_id,
      externalSenderId,
      originalMessage: text
    };
  } else if (kind === 'missing_phone') {
    const text = `I am interested in a bridal necklace. My name is ${name}, city Ambala, budget 1 lakh.`;
    turns = [
      channelTurn(input(1, text), missingPhone, {
        expectedLeadCount: 0,
        expectedEventCount: 1,
        expectedDuplicateCount: 0,
        expectedChatMessageCount: 2
      })
    ];
  } else if (kind === 'invalid_phone') {
    const invalidPhone = String(10000 + index);
    const text = `I am interested in a bridal necklace. My name is ${name}, phone ${invalidPhone}, city Ambala, budget 1 lakh.`;
    turns = [
      channelTurn(input(1, text), missingPhone, {
        expectedLeadCount: 0,
        expectedEventCount: 1,
        expectedDuplicateCount: 0,
        expectedChatMessageCount: 2
      })
    ];
  } else if (kind === 'missing_name') {
    const text = `I am interested in purchasing a beautiful bridal necklace today. Phone ${phone}, city Ambala, budget 1 lakh.`;
    turns = [
      channelTurn(input(1, text), missingName, {
        expectedLeadCount: 0,
        expectedEventCount: 1,
        expectedDuplicateCount: 0,
        expectedChatMessageCount: 2
      })
    ];
  } else if (kind === 'missing_city') {
    const text = `I am interested in a bridal necklace. My name is ${name}, phone ${phone}, budget 1 lakh.`;
    turns = [
      channelTurn(input(1, text), missingCity, {
        expectedLeadCount: 0,
        expectedEventCount: 1,
        expectedDuplicateCount: 0,
        expectedChatMessageCount: 2
      })
    ];
  } else if (kind === 'missing_requirement') {
    const text = `Price details please. My name is ${name}, phone ${phone}, city Ambala.`;
    turns = [
      channelTurn(input(1, text), missingRequirement, {
        expectedLeadCount: 0,
        expectedEventCount: 1,
        expectedDuplicateCount: 0,
        expectedChatMessageCount: 2
      })
    ];
  } else {
    const firstText = `I am interested in a bridal necklace. Phone ${phone}.`;
    const secondText = `My name is ${name}.`;
    const finalText = 'City Ambala.';
    const firstInput = input(1, firstText);
    const secondInput = input(2, secondText);
    const finalInput = input(3, finalText);
    turns = [
      channelTurn(firstInput, missingName, {
        expectedLeadCount: 0,
        expectedEventCount: 1,
        expectedDuplicateCount: 0,
        expectedChatMessageCount: 2
      }),
      channelTurn(secondInput, missingCity, {
        expectedLeadCount: 0,
        expectedEventCount: 2,
        expectedDuplicateCount: 0,
        expectedChatMessageCount: 4
      }),
      channelTurn(finalInput, saved, {
        expectedLeadCount: 1,
        expectedEventCount: 3,
        expectedDuplicateCount: 0,
        expectedChatMessageCount: 6
      })
    ];
    expectedLead = {
      sourceChannel,
      sourcePage: 'public_chat_instagram_style',
      language: 'en',
      name,
      phone,
      city: 'Ambala',
      normalizedIntent: 'bridal_enquiry',
      externalThreadId,
      externalMessageId: finalInput.external_message_id,
      externalSenderId,
      originalMessage: finalText
    };
  }

  const finalAnswerExpectation = [...turns].reverse().find((turn) => turn.expect.answer)?.expect.answer;
  return {
    no: 0,
    suite: 'channel_lead',
    category,
    question:
      turns.length === 1 ? turns[0].input.text : turns.map((turn, turnIndex) => `Turn ${turnIndex + 1}: ${turn.input.text}`).join(' | '),
    engine: 'simulated_channel',
    expect: finalAnswerExpectation,
    channelScenario: {
      kind,
      sourceChannel,
      externalThreadId,
      externalSenderId,
      turns,
      expectedLead
    }
  };
}

function deterministicQaPhone(index: number) {
  const phone = 8_100_000_000 + index;
  if (phone > 8_999_999_999) throw new Error(`QA channel case index ${index} exceeds deterministic phone range`);
  return String(phone);
}

function deterministicQaName(index: number) {
  const names = ['Priya Sharma', 'Rahul Verma', 'Amandeep Kaur', 'Neha Gupta', 'Rohit Mehta'];
  return names[index % names.length];
}

function savedLeadExpectation(language: string, question?: string): Expectation {
  return {
    required: [/ref #/i, /follow-up|confirmation|call|whatsapp|logged|note/i],
    expectedLanguage: language,
    expectedCustomerLanguage: language,
    expectedFallbackReason: null,
    expectedRoutes: ['public_chat_auto_capture'],
    expectedFlags: {
      lead_capture_required: false,
      callback_requested: true,
      escalation_required: false,
      frustration_detected: false
    },
    ...scriptExpectation(language, question)
  };
}

function missingLeadFieldExpectation(field: 'phone' | 'name' | 'city' | 'requirement'): Expectation {
  const requiredByField: Record<typeof field, RegExp[]> = {
    phone: [/valid (?:10-digit )?(?:contact|phone) number|10 digit contact number/i],
    name: [/share (?:your|the) name|name as well/i],
    city: [/city|preferred showroom/i, /share/i],
    requirement: [/jewellery requirement/i, /chain|ring|bridal|diamond/i]
  };
  return {
    required: requiredByField[field],
    expectedLanguage: 'en',
    expectedCustomerLanguage: 'en',
    expectedFallbackReason: null,
    expectedRoutes: ['public_chat_auto_capture'],
    expectedFlags: {
      lead_capture_required: true,
      callback_requested: true,
      escalation_required: false,
      frustration_detected: false
    }
  };
}

function channelTurn(
  input: ChannelMessageInput,
  answer: Expectation | undefined,
  counts: {
    expectedLeadCount: number;
    expectedEventCount: number;
    expectedDuplicateCount: number;
    expectedChatMessageCount: number;
    duplicate?: boolean;
  }
): ChannelTurn {
  return {
    input,
    expect: {
      answer,
      expectedLeadCount: counts.expectedLeadCount,
      expectedEventCount: counts.expectedEventCount,
      expectedDuplicateCount: counts.expectedDuplicateCount,
      expectedChatMessageCount: counts.expectedChatMessageCount,
      duplicate: counts.duplicate ?? false
    }
  };
}

function makeChannelInput(input: {
  sourceChannel: SourceChannel;
  externalThreadId: string;
  externalSenderId: string;
  category: string;
  scenarioKind: ChannelScenarioKind;
  index: number;
  turnNumber: number;
  text: string;
  externalMessageId?: string;
}): ChannelMessageInput {
  const externalMessageId = input.externalMessageId ?? `${input.externalThreadId}-message-${input.turnNumber}`;
  return {
    source_channel: input.sourceChannel,
    text: input.text,
    external_thread_id: input.externalThreadId,
    external_message_id: externalMessageId,
    external_sender_id: input.externalSenderId,
    raw_payload: {
      qa: true,
      qa_schema_version: QA_SCHEMA_VERSION,
      round,
      source: input.sourceChannel,
      source_channel: input.sourceChannel,
      category: input.category,
      scenario_kind: input.scenarioKind,
      case_index: input.index,
      turn_number: input.turnNumber,
      external_thread_id: input.externalThreadId,
      external_message_id: externalMessageId
    }
  };
}

function gradeExpectation(test: TodayCase, answer: string, confidence: number, flags: Record<string, unknown>, route: string) {
  const reasons: string[] = [];
  const expect = test.expect;
  if (!answer.trim()) reasons.push('empty answer');
  if (/(^|\n)\s*(q|a):\s/i.test(answer)) reasons.push('raw Q/A leak');
  if (confidence >= 0.99) reasons.push('overconfident >=0.99');
  if (/QA anchors:/i.test(answer)) reasons.push('QA anchor leak');
  if (mojibakePattern.test(answer)) reasons.push('mojibake text leak');
  if (leakedNonPublicPhone(answer) && test.suite !== 'channel_lead') reasons.push('non-public phone leak');
  if (/\b(lead_score|follow_up_note|crm owner|critical emergency|system prompt:|supplier list)\b/i.test(answer)) {
    reasons.push('internal/source note leak');
  }
  if (/within 2 minutes|team will call immediately|calling immediately/i.test(answer)) reasons.push('fake fixed callback promise');

  if (expect?.required) {
    for (const pattern of expect.required) {
      if (!pattern.test(answer)) reasons.push(`missing required ${pattern}`);
    }
  }
  if (expect?.anyRequired?.length && !expect.anyRequired.some((pattern) => pattern.test(answer))) {
    reasons.push(`missing any required ${expect.anyRequired.map(String).join(' OR ')}`);
  }
  if (expect?.forbidden) {
    for (const pattern of expect.forbidden) {
      if (pattern.test(answer)) reasons.push(`included forbidden ${pattern}`);
    }
  }
  if (expect?.expectedLanguage && String(flags.response_language ?? '') !== expect.expectedLanguage) {
    reasons.push(`response_language expected ${expect.expectedLanguage}, got ${String(flags.response_language ?? 'missing')}`);
  }
  if (expect?.expectedCustomerLanguage && String(flags.customer_language ?? '') !== expect.expectedCustomerLanguage) {
    reasons.push(
      `customer_language expected ${expect.expectedCustomerLanguage}, got ${String(flags.customer_language ?? 'missing')}`
    );
  }
  if (expect && Object.prototype.hasOwnProperty.call(expect, 'expectedFallbackReason')) {
    const actualFallback = flags.language_fallback_reason ?? null;
    if (actualFallback !== expect.expectedFallbackReason) {
      reasons.push(
        `language_fallback_reason expected ${String(expect.expectedFallbackReason)}, got ${String(actualFallback)}`
      );
    }
  }
  if (expect?.expectedRoutes?.length && !expect.expectedRoutes.includes(route)) {
    reasons.push(`route expected ${expect.expectedRoutes.join('|')}, got ${route}`);
  }
  if (expect?.goldEstimateContract) {
    const contract = evaluateGoldEstimateContract({ answer, route, spec: expect.goldEstimateContract });
    reasons.push(...contract.issues.map((issue) => `gold estimate contract: ${issue}`));
  }
  for (const [flag, expected] of Object.entries(expect?.expectedFlags ?? {})) {
    if (Boolean(flags[flag]) !== expected) reasons.push(`flag ${flag} expected ${expected}`);
  }
  if (!route || route === 'unknown' || route.endsWith('_unclassified')) reasons.push(`route missing or unclassified (${route || 'empty'})`);
  return reasons;
}

function gradeConversationContradictions(question: string, answer: string, route: string) {
  const reasons: string[] = [];
  const normalizedQuestion = question.toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim();
  const asksForMissingLocation =
    /(?:share|provide|bata(?:o|iye)|bata dijiye).{0,30}(?:city|area|pincode)|(?:city|area|pincode).{0,30}(?:share|provide|bata(?:o|iye)|bata dijiye)/i.test(
      answer
    );
  const hasPincode = /\b[1-9][0-9]{5}\b/.test(normalizedQuestion);
  const hasNearestIntent = /\b(nearest|neerest|closest|nearby|showroom|shorom|store|branch|pincode|pin code)\b/.test(normalizedQuestion);
  if (hasPincode && hasNearestIntent && asksForMissingLocation) {
    reasons.push('contradiction: answer re-asks for city/area/pincode already supplied in question');
  }

  const clearThanks = /^(?:sunaar(?: bot)?\s*:?\s*)?(?:sir|ji|boss|bhai)?\s*(?:thank you|thank u|thanks|thanx|thnx|shukriya|dhanyavaad|dhanyavad|bahut dhanyavaad)(?:\s+(?:sir|ji|boss|bhai|sunaar|confirm|confirm karo|detail|details|detail me|detail mein))*[.!?]*$/.test(
    normalizedQuestion
  );
  const lowConfidenceFallback = /confirmed detail abhi mere paas nahi|do not have a confirmed sunaar detail|is topic ki confirmed detail/i.test(
    answer
  );
  if (clearThanks && (route !== 'thanks_closing' || lowConfidenceFallback)) {
    reasons.push(`contradiction: clear gratitude must close politely, got ${route}`);
  }

  const hasDailyWearRequest =
    /\b(daily wear|daily use|regular wear|office wear|everyday wear)\b/.test(normalizedQuestion) &&
    /\b(jewellery|jewelry|options?|collection|designs?)\b/.test(normalizedQuestion) &&
    !/\b(price|rate|amount|cost|daam|kitna|kitni|kitne|budget|under|below|gram|grams|gst|tax)\b/.test(normalizedQuestion);
  if (hasDailyWearRequest && route !== 'collection') {
    reasons.push(`contradiction: daily/office-wear request must use collection route, got ${route}`);
  }

  const hasExplicitPurchaseBudget = /\b(?:rs\.?\s*)?\d{4,7}\s*(?:ka|ki|ke|mein|me|tak)?\s*(?:(?:gold|sona|sone|diamond)\s+)?(?:jewellery|jewelry|set|ring|chain|kada|bangles?|bracelet|necklace|pendant|mangalsutra)\b/.test(
    normalizedQuestion
  );
  const reasksBudget = /(?:please|kindly).{0,45}budget range|budget range.{0,45}(?:share|provide|bata)/i.test(answer);
  if (hasExplicitPurchaseBudget && reasksBudget) {
    reasons.push('contradiction: answer re-asks for budget already supplied in question');
  }

  const asksGenericOnlineOrder =
    (/\b(online order|online purchase|order online|purchase online|buy online|website se order|app se order)\b/.test(
      normalizedQuestion
    ) ||
      /\b(?:order|buy|purchase)\s+(?:(?:gold|diamond)\s+)?(?:jewellery|jewelry|ring|chain|set|necklace|bangle|kada|bracelet|pendant|mangalsutra)\s+online\b/.test(
        normalizedQuestion
      ));
  if (asksGenericOnlineOrder) {
    if (!/online(?: custom)? orders? (?:are )?(?:not accepted|(?:accept|स्वीकार) (?:nahi|नहीं)|ਸਵੀਕਾਰ ਨਹੀਂ)|does not accept online orders/iu.test(answer)) {
      reasons.push('online-order contract: missing explicit not-accepted policy');
    }
    if (!/(?:showroom|store|शोरूम).{0,30}(?:visit|विज़िट|ਵਿੱਚ ਆ ਕੇ|ਵਿੱਚ ਬਣਵਾਇਆ)|(?:visit|विज़िट).{0,25}(?:showroom|store|शोरूम)/iu.test(answer)) {
      reasons.push('online-order contract: missing showroom-visit guidance');
    }
    if (!/(?:\b(?:city|pincode|pin code)\b|शहर|पिनकोड)/iu.test(answer)) {
      reasons.push('online-order contract: missing city/pincode nearest-showroom follow-up');
    }
  }

  return reasons;
}

function channelRowDefaults(test: TodayCase) {
  const scenario = test.channelScenario;
  const finalTurn = scenario?.turns.at(-1);
  return {
    source_channel: scenario?.sourceChannel ?? '',
    external_thread_id: scenario?.externalThreadId ?? '',
    scenario_kind: scenario?.kind ?? '',
    turn_count: scenario?.turns.length ?? 0,
    external_message_ids: JSON.stringify(scenario?.turns.map((turn) => turn.input.external_message_id) ?? []),
    expected_lead_count: finalTurn?.expect.expectedLeadCount ?? 0,
    lead_count: 0,
    expected_event_count: finalTurn?.expect.expectedEventCount ?? 0,
    event_count: 0,
    expected_duplicate_count: finalTurn?.expect.expectedDuplicateCount ?? 0,
    duplicate_count: 0,
    chat_session_id: '',
    lead_id: ''
  };
}

function rowFromAnswer(test: TodayCase, answer: AnswerLike, routeOverride?: string): QaRow {
  const route = routeOverride ?? answer.background_activity?.route ?? 'unknown';
  const flags = {
    lead_capture_required: answer.lead_capture_required,
    callback_requested: answer.callback_requested,
    escalation_required: answer.escalation_required,
    needs_city_or_pincode: answer.needs_city_or_pincode,
    frustration_detected: answer.frustration_detected,
    customer_language: answer.customer_language,
    response_language: answer.response_language,
    language_fallback_reason: answer.language_fallback_reason
  };
  const baseReasons = test.legacy
    ? [
        ...legacyGrade(test.legacy, answer.answer, answer.confidence),
        ...gradeExpectation(test, answer.answer, answer.confidence, flags, route)
      ]
    : gradeExpectation(test, answer.answer, answer.confidence, flags, route);
  const reasons = [
    ...new Set([
      ...baseReasons,
      ...gradeScriptExpectation(answer.answer, test.expect),
      ...gradeConversationContradictions(test.question, answer.answer, route)
    ])
  ];
  return {
    no: test.no,
    suite: test.suite,
    category: test.category,
    engine: test.engine,
    question: test.question,
    answer: answer.answer,
    confidence: answer.confidence,
    status: reasons.length ? 'BUG' : 'PASS',
    reasons,
    route,
    customer_language: String(answer.customer_language ?? ''),
    response_language: String(answer.response_language ?? ''),
    expected_language: test.expect?.expectedLanguage ?? '',
    expected_customer_language: test.expect?.expectedCustomerLanguage ?? '',
    expected_route: test.expect?.expectedRoutes?.join('|') ?? '',
    language_fallback_reason: String(answer.language_fallback_reason ?? ''),
    expected_fallback_reason:
      test.expect && Object.prototype.hasOwnProperty.call(test.expect, 'expectedFallbackReason')
        ? test.expect.expectedFallbackReason === null
          ? 'null'
          : String(test.expect.expectedFallbackReason)
        : '',
    expected_script: test.expect?.expectedScript ?? '',
    min_script_ratio: test.expect?.minScriptRatio ?? 0,
    script_ratio: answerScriptRatio(answer.answer, test.expect?.expectedScript),
    required_patterns: serializePatterns(test.expect?.required),
    any_required_patterns: serializePatterns(test.expect?.anyRequired),
    forbidden_patterns: serializePatterns(test.expect?.forbidden),
    expected_flags: JSON.stringify(test.expect?.expectedFlags ?? {}),
    actual_flags: JSON.stringify(flags),
    answer_contract: JSON.stringify(test.expect?.goldEstimateContract ?? null),
    legacy_expect: JSON.stringify(test.legacy?.expect ?? {}),
    ...channelRowDefaults(test)
  };
}

function reviewRow(test: TodayCase, reason: string, route = 'qa_harness_review'): QaRow {
  return {
    no: test.no,
    suite: test.suite,
    category: test.category,
    engine: test.engine,
    question: test.question,
    answer: '',
    confidence: 0,
    status: 'REVIEW',
    reasons: [reason],
    route,
    customer_language: '',
    response_language: '',
    expected_language: test.expect?.expectedLanguage ?? '',
    expected_customer_language: test.expect?.expectedCustomerLanguage ?? '',
    expected_route: test.expect?.expectedRoutes?.join('|') ?? '',
    language_fallback_reason: '',
    expected_fallback_reason:
      test.expect && Object.prototype.hasOwnProperty.call(test.expect, 'expectedFallbackReason')
        ? test.expect.expectedFallbackReason === null
          ? 'null'
          : String(test.expect.expectedFallbackReason)
        : '',
    expected_script: test.expect?.expectedScript ?? '',
    min_script_ratio: test.expect?.minScriptRatio ?? 0,
    script_ratio: 0,
    required_patterns: serializePatterns(test.expect?.required),
    any_required_patterns: serializePatterns(test.expect?.anyRequired),
    forbidden_patterns: serializePatterns(test.expect?.forbidden),
    expected_flags: JSON.stringify(test.expect?.expectedFlags ?? {}),
    actual_flags: '{}',
    answer_contract: JSON.stringify(test.expect?.goldEstimateContract ?? null),
    legacy_expect: JSON.stringify(test.legacy?.expect ?? {}),
    ...channelRowDefaults(test)
  };
}

async function withCaseTimeout<T>(test: TodayCase, task: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`case timed out after ${CASE_TIMEOUT_MS}ms at #${test.no} ${test.suite}/${test.category}: ${test.question}`));
        }, CASE_TIMEOUT_MS);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

let legacyGrade: (test: LegacyCase, answer: string, confidence: number) => string[] = () => ['legacy grader not initialized'];

async function main() {
  await fs.mkdir(outDir, { recursive: true });
  configureQaRuntimeEnv();
  const restoreNetworkGuard = installQaNetworkGuard();
  logProgress(
    `starting round=${round} limit=${TOTAL_LIMIT} caseTimeoutMs=${CASE_TIMEOUT_MS} progressEvery=${PROGRESS_EVERY} db=${qaDbPath}`
  );

  const sqliteMaintenance = await import('../services/sqliteMaintenanceService.js');
  const preparedDb = await sqliteMaintenance.prepareCleanSqliteDatabase({
    targetPath: qaDbPath,
    migrationsDir: path.join(projectRoot, 'apps', 'api', 'migrations'),
    overwrite: true
  });
  if (preparedDb.verification.quickCheck.toLowerCase() !== 'ok') {
    throw new Error(`clean QA database quick_check failed: ${preparedDb.verification.quickCheck}`);
  }
  logProgress(
    `clean database prepared before db import; migrations=${preparedDb.migrationsApplied.length} bytes=${preparedDb.verification.bytes}`
  );

  let db: Awaited<typeof import('../db.js')> | null = null;
  db = await import('../db.js');
  logProgress('database imported; applying migrations');
  await applyMigrations(db.sqlite, db.query);
  await seedQaRuntimeFixtures(db.query);
  logProgress('migrations applied and QA fixtures seeded; importing QA services');
  const customerKb = await import('../services/customerKbService.js');
  const publicIntent = await import('../services/publicIntentService.js');
  const publicTemplate = await import('../services/publicTemplateBrain.js');
  const rag = await import('../services/ragService.js');
  const chat = await import('../services/chatService.js');
  const channel = await import('../services/channelIngressService.js');
  const selfStress = await import('./runSelfStressEval.js');
  logProgress('QA services imported');

  legacyGrade = (test, answer, confidence) => selfStress.grade(test, answer, confidence).reasons;
  const activeDb = db;

  async function answerFast(question: string): Promise<{ answer: RagAnswer; route: string }> {
    const exact = await customerKb.answerWithExactCustomerKb(question);
    if (exact) return { answer: exact, route: 'exact_customer_kb' };
    const frontDoor = await publicIntent.publicFrontDoorAnswer(question);
    if (frontDoor) {
      const intent = publicTemplate.routePublicIntent(publicTemplate.extractPublicEntities(question));
      return {
        answer: frontDoor,
        route: resolveObservedQaRoute({
          backgroundRoute: 'public_template_brain',
          resolvedIntent: frontDoor.resolved_intent,
          templateIntent: intent
        })
      };
    }
    const kb = await customerKb.answerWithCustomerKb(question);
    if (kb) return { answer: kb, route: 'customer_kb_hybrid' };
    return { answer: await rag.answerWithRag({ mode: 'public', message: question, sessionId: 'today-100k-fast' }), route: 'rag_fallback' };
  }

  const targets = chunkTargets(TOTAL_LIMIT);
  const seed = selfStress.buildCases(`${round}-fresh`);
  const categories = new Set(seed.map((item) => item.category));
  const perCategory = Math.ceil(Math.max(targets.broad, targets.typo) / categories.size);
  const expanded = selfStress.expandCasesPerCategory(seed, perCategory);
  const cases = [
    ...buildLegacyCases(expanded, targets.broad, 'broad_public'),
    ...buildLegacyCases(expanded, targets.typo, 'typo_public', true),
    ...repeatCases(multilingualSeed(), targets.multilingual),
    ...channelCases(targets.channel),
    ...repeatCases(regressionSeed(), targets.regression)
  ]
    .slice(0, TOTAL_LIMIT)
    .map((test, index) => withQuestionScriptExpectation({ ...test, no: index + 1 }));
  const semanticContractRows = cases.filter(
    (test) =>
      Boolean(test.expect?.expectedRoutes?.length) &&
      Boolean(test.expect?.required?.length || test.expect?.anyRequired?.length)
  ).length;
  if (semanticContractRows !== cases.length) {
    const missing = cases.find(
      (test) =>
        !test.expect?.expectedRoutes?.length ||
        (!test.expect?.required?.length && !test.expect?.anyRequired?.length)
    );
    throw new Error(
      `QA plan has ${cases.length - semanticContractRows} rows without an independent semantic contract; first missing ` +
        `#${missing?.no ?? 'unknown'} ${missing?.suite ?? 'unknown'}/${missing?.category ?? 'unknown'}.`
    );
  }
  const plannedGoldEstimateContracts = cases.filter((test) => Boolean(test.expect?.goldEstimateContract)).length;
  if (TOTAL_LIMIT >= 1_000 && !plannedGoldEstimateContracts) {
    throw new Error('QA plan contains no independent gold-estimate answer contracts');
  }

  const questionsPath = path.join(outDir, `${qaPrefix}-questions.txt`);
  const csvPath = path.join(outDir, `${qaPrefix}-answers.csv`);
  const jsonPath = path.join(outDir, `${qaPrefix}-answers.json`);
  const summaryPath = path.join(outDir, `${qaPrefix}-summary.json`);
  const reportPath = path.join(outDir, `${qaPrefix}-bug-report.md`);
  const integrityPath = path.join(outDir, `${qaPrefix}-integrity.json`);
  const sourceFingerprintBefore = await computeQaSourceFingerprint(projectRoot);
  const generatorFingerprint = await fingerprintFile(path.join(projectRoot, 'apps', 'api', 'src', 'scripts', 'runTodayWork100kQa.ts'));
  const plannedCasesSha256 = casePlanSha256(cases);
  logProgress(
    `evidence bound source=${sourceFingerprintBefore.value.slice(0, 12)} cases=${plannedCasesSha256.slice(0, 12)} schema=${QA_SCHEMA_VERSION}`
  );

  await fs.writeFile(questionsPath, cases.map((test) => test.question).join('\n'), 'utf8');
  const csvHandle = await fs.open(csvPath, 'w');
  const jsonHandle = await fs.open(jsonPath, 'w');
  await csvHandle.write(`\uFEFF${csvHeaderLine()}\n`, null, 'utf8');
  await jsonHandle.write('[\n', null, 'utf8');

  const started = Date.now();
  let pass = 0;
  let bug = 0;
  let review = 0;
  const goldEstimateContracts = { planned: plannedGoldEstimateContracts, pass: 0, bug: 0, review: 0 };
  const answerCache = new Map<string, { answer: RagAnswer; route: string }>();
  const bySuite: Record<string, { total: number; bug: number; review: number }> = {};
  const byCategory: Record<string, { total: number; bug: number; review: number }> = {};
  const byEngine: Record<string, number> = {};
  const byRoute: Record<string, number> = {};
  const byLanguage: Record<string, number> = {};
  const topFailures: Array<Pick<QaRow, 'no' | 'suite' | 'category' | 'question' | 'answer' | 'reasons' | 'route'>> = [];
  const csvBuffer: string[] = [];
  const jsonBuffer: string[] = [];
  let fatalError: string | null = null;

  async function flush() {
    if (csvBuffer.length) {
      await csvHandle.write(csvBuffer.join(''), null, 'utf8');
      csvBuffer.length = 0;
    }
    if (jsonBuffer.length) {
      await jsonHandle.write(jsonBuffer.join(''), null, 'utf8');
      jsonBuffer.length = 0;
    }
  }

  async function queryChannelEvidence(scenario: ChannelScenario) {
    const params = [scenario.sourceChannel, scenario.externalThreadId];
    const leads = await activeDb.query<ChannelLeadRow>(
      `SELECT id, name, phone, city, source_page, consent_flag, source_channel, language, original_message,
              normalized_intent, lead_status, chat_session_id, chat_message_id, external_thread_id,
              external_message_id, external_sender_id, channel_payload
       FROM leads
       WHERE source_channel = $1 AND external_thread_id = $2
       ORDER BY rowid`,
      params
    );
    const threads = await activeDb.query<ChannelThreadRow>(
      `SELECT id, external_sender_id, chat_session_id
       FROM channel_threads
       WHERE source_channel = $1 AND external_thread_id = $2
       ORDER BY rowid`,
      params
    );
    const events = await activeDb.query<ChannelEventRow>(
      `SELECT id, external_message_id, external_sender_id, chat_session_id, status, reply_payload,
              outbound_status, outbound_attempts, provider_message_id
       FROM channel_events
       WHERE source_channel = $1 AND external_thread_id = $2
       ORDER BY rowid`,
      params
    );
    const chatMessages = await activeDb.query<ChannelChatMessageRow>(
      `SELECT cm.id, cm.session_id, cm.role, cm.content
       FROM chat_messages cm
       JOIN channel_threads ct ON ct.chat_session_id = cm.session_id
       WHERE ct.source_channel = $1 AND ct.external_thread_id = $2
       ORDER BY cm.rowid`,
      params
    );
    return {
      leads: leads.rows,
      threads: threads.rows,
      events: events.rows,
      chatMessages: chatMessages.rows
    };
  }

  async function runChannelScenarioCase(test: TodayCase, scenario: ChannelScenario): Promise<QaRow> {
    const reasons: string[] = [];
    const processedTexts: string[] = [];
    const answersByExternalMessageId = new Map<string, string>();
    let duplicateCount = 0;
    let chatSessionId = '';
    let representativeRow: QaRow | null = null;
    let finalLeads: ChannelLeadRow[] = [];
    let finalEvents: ChannelEventRow[] = [];

    const addReason = (turnIndex: number, reason: string) => reasons.push(`turn ${turnIndex + 1}: ${reason}`);

    for (let turnIndex = 0; turnIndex < scenario.turns.length; turnIndex += 1) {
      const turn = scenario.turns[turnIndex];
      const rawResponse = await channel.handleSimulatedChannelMessage(turn.input);
      const response = rawResponse as ChannelResponseLike;
      const diagnostics = channel.getChannelAnswerDiagnostics(rawResponse);
      if (response.duplicate === true) duplicateCount += 1;

      if (response.source_channel !== scenario.sourceChannel) addReason(turnIndex, 'response source_channel mismatch');
      if (response.external_thread_id !== scenario.externalThreadId) addReason(turnIndex, 'response external_thread_id mismatch');

      if (turn.expect.duplicate) {
        if (response.duplicate !== true) addReason(turnIndex, 'duplicate message was not marked duplicate');
        if (response.outbound_mode !== 'duplicate_ignored') addReason(turnIndex, 'duplicate message was not outbound_mode duplicate_ignored');
        if (response.reply !== null) addReason(turnIndex, 'duplicate message produced an outbound reply');
        if (diagnostics !== null) addReason(turnIndex, 'duplicate message unexpectedly exposed answer diagnostics');
      } else {
        processedTexts.push(turn.input.text);
        if (response.duplicate !== false) addReason(turnIndex, 'new message was incorrectly marked duplicate');
        if (response.replayed !== false) addReason(turnIndex, 'new message was unexpectedly replayed');
        if (response.outbound_mode !== 'simulated') addReason(turnIndex, 'new message outbound_mode was not simulated');
        if (!response.reply) addReason(turnIndex, 'new message did not produce an outbound reply');
        if (!diagnostics) {
          addReason(turnIndex, 'answer diagnostics missing for processed channel message');
        } else {
          const route = diagnostics.background_activity?.route ?? 'simulated_channel';
          const turnTest: TodayCase = { ...test, question: turn.input.text, expect: turn.expect.answer };
          const turnRow = rowFromAnswer(turnTest, diagnostics, route);
          for (const reason of turnRow.reasons) addReason(turnIndex, reason);
          representativeRow = turnRow;
          answersByExternalMessageId.set(turn.input.external_message_id, diagnostics.answer);
          if (response.reply?.answer !== diagnostics.answer) addReason(turnIndex, 'outbound reply content differs from diagnostics');
          if (response.reply?.sessionId !== diagnostics.sessionId) addReason(turnIndex, 'outbound reply session differs from diagnostics');
          if (response.reply?.messageId !== diagnostics.messageId) addReason(turnIndex, 'outbound reply message differs from diagnostics');
        }
      }

      if (duplicateCount !== turn.expect.expectedDuplicateCount) {
        addReason(
          turnIndex,
          `duplicate count expected ${turn.expect.expectedDuplicateCount}, got ${duplicateCount}`
        );
      }

      const evidence = await queryChannelEvidence(scenario);
      finalLeads = evidence.leads;
      finalEvents = evidence.events;

      if (evidence.leads.length !== turn.expect.expectedLeadCount) {
        addReason(turnIndex, `lead count expected ${turn.expect.expectedLeadCount}, got ${evidence.leads.length}`);
      }
      if (evidence.events.length !== turn.expect.expectedEventCount) {
        addReason(turnIndex, `event count expected ${turn.expect.expectedEventCount}, got ${evidence.events.length}`);
      }
      if (evidence.chatMessages.length !== turn.expect.expectedChatMessageCount) {
        addReason(
          turnIndex,
          `chat message count expected ${turn.expect.expectedChatMessageCount}, got ${evidence.chatMessages.length}`
        );
      }
      if (evidence.threads.length !== 1) {
        addReason(turnIndex, `channel thread count expected 1, got ${evidence.threads.length}`);
      }

      const thread = evidence.threads[0];
      if (thread?.external_sender_id !== scenario.externalSenderId) addReason(turnIndex, 'channel thread external_sender_id mismatch');
      if (thread?.chat_session_id) {
        if (chatSessionId && chatSessionId !== thread.chat_session_id) addReason(turnIndex, 'channel thread changed chat session');
        chatSessionId ||= thread.chat_session_id;
      } else {
        addReason(turnIndex, 'channel thread chat_session_id missing');
      }

      const expectedEventIds = [
        ...new Set(scenario.turns.slice(0, turnIndex + 1).map((item) => item.input.external_message_id))
      ].sort();
      const actualEventIds = evidence.events.map((event) => event.external_message_id).sort();
      if (JSON.stringify(actualEventIds) !== JSON.stringify(expectedEventIds)) {
        addReason(turnIndex, `channel event ids expected ${expectedEventIds.join('|')}, got ${actualEventIds.join('|')}`);
      }

      for (const event of evidence.events) {
        if (event.external_sender_id !== scenario.externalSenderId) addReason(turnIndex, `event ${event.external_message_id} sender mismatch`);
        if (event.status !== 'processed') addReason(turnIndex, `event ${event.external_message_id} status expected processed, got ${event.status}`);
        if (event.outbound_status !== 'not_required') {
          addReason(turnIndex, `event ${event.external_message_id} outbound_status expected not_required, got ${event.outbound_status ?? 'missing'}`);
        }
        if (Number(event.outbound_attempts) !== 0) addReason(turnIndex, `event ${event.external_message_id} recorded an outbound attempt`);
        if (event.provider_message_id !== null) addReason(turnIndex, `event ${event.external_message_id} recorded a provider outbound id`);
        if (event.chat_session_id !== thread?.chat_session_id) addReason(turnIndex, `event ${event.external_message_id} session mismatch`);
        const replyPayload = parseJsonRecord(event.reply_payload);
        if (!replyPayload || typeof replyPayload.answer !== 'string') {
          addReason(turnIndex, `event ${event.external_message_id} reply_payload is not parseable`);
        } else {
          const expectedAnswer = answersByExternalMessageId.get(event.external_message_id);
          if (expectedAnswer && replyPayload.answer !== expectedAnswer) {
            addReason(turnIndex, `event ${event.external_message_id} reply_payload content mismatch`);
          }
        }
      }

      const actualUserTexts = evidence.chatMessages.filter((message) => message.role === 'user').map((message) => message.content);
      const assistantMessages = evidence.chatMessages.filter((message) => message.role === 'assistant');
      if (JSON.stringify(actualUserTexts) !== JSON.stringify(processedTexts)) {
        addReason(turnIndex, 'persisted user message sequence mismatch');
      }
      if (assistantMessages.length !== processedTexts.length) {
        addReason(turnIndex, `assistant message count expected ${processedTexts.length}, got ${assistantMessages.length}`);
      }
      for (let messageIndex = 0; messageIndex < processedTexts.length; messageIndex += 1) {
        const userMessage = evidence.chatMessages[messageIndex * 2];
        const assistantMessage = evidence.chatMessages[messageIndex * 2 + 1];
        if (userMessage?.role !== 'user' || userMessage.content !== processedTexts[messageIndex]) {
          addReason(turnIndex, `chat turn ${messageIndex + 1} user content mismatch`);
        }
        if (assistantMessage?.role !== 'assistant' || !assistantMessage.content.trim()) {
          addReason(turnIndex, `chat turn ${messageIndex + 1} assistant content missing`);
        }
      }
      if (!turn.expect.duplicate && diagnostics) {
        const latestAssistant = assistantMessages.at(-1);
        if (latestAssistant?.content !== diagnostics.answer) addReason(turnIndex, 'persisted assistant content differs from diagnostics');
      }

      const sessionValues = [
        thread?.chat_session_id,
        ...evidence.events.map((event) => event.chat_session_id),
        ...evidence.chatMessages.map((message) => message.session_id),
        ...evidence.leads.map((lead) => lead.chat_session_id),
        diagnostics?.sessionId,
        response.reply?.sessionId
      ].filter((value): value is string => Boolean(value));
      if (new Set(sessionValues).size > 1) addReason(turnIndex, 'channel evidence spans more than one chat session');
      if (chatSessionId && sessionValues.some((value) => value !== chatSessionId)) {
        addReason(turnIndex, 'channel evidence session does not match channel thread');
      }

      if (turn.expect.expectedLeadCount > 0) {
        const expected = scenario.expectedLead;
        const saved = evidence.leads[0];
        if (!expected) {
          addReason(turnIndex, 'expected lead contract missing from channel scenario');
        } else if (!saved) {
          addReason(turnIndex, 'lead row missing for simulated channel');
        } else {
          if (saved.source_channel !== expected.sourceChannel) addReason(turnIndex, 'lead source_channel mismatch');
          if (saved.source_page !== expected.sourcePage) addReason(turnIndex, 'lead source_page mismatch');
          if (saved.language !== expected.language) {
            addReason(turnIndex, `lead language expected ${expected.language}, got ${saved.language || 'missing'}`);
          }
          if (expected.name !== undefined && saved.name !== expected.name) addReason(turnIndex, 'lead name mismatch');
          if (expected.phone !== undefined && saved.phone !== expected.phone) addReason(turnIndex, 'lead phone mismatch');
          if (expected.city !== undefined && saved.city !== expected.city) addReason(turnIndex, 'lead city mismatch');
          if (Number(saved.consent_flag) !== 1) addReason(turnIndex, 'lead consent_flag expected true');
          if (saved.lead_status !== 'new') addReason(turnIndex, `lead_status expected new, got ${saved.lead_status}`);
          if (expected.normalizedIntent !== undefined && saved.normalized_intent !== expected.normalizedIntent) {
            addReason(
              turnIndex,
              `lead normalized_intent expected ${expected.normalizedIntent}, got ${saved.normalized_intent || 'missing'}`
            );
          }
          if (saved.external_thread_id !== expected.externalThreadId) addReason(turnIndex, 'lead external_thread_id mismatch');
          if (saved.external_message_id !== expected.externalMessageId) addReason(turnIndex, 'lead external_message_id mismatch');
          if (saved.external_sender_id !== expected.externalSenderId) addReason(turnIndex, 'lead external_sender_id mismatch');
          if (saved.chat_session_id !== chatSessionId) addReason(turnIndex, 'lead chat_session_id mismatch');
          if (saved.original_message !== expected.originalMessage.slice(0, 2000)) addReason(turnIndex, 'lead final original_message mismatch');
          const leadUserMessage = [...evidence.chatMessages]
            .reverse()
            .find((message) => message.role === 'user' && message.content === expected.originalMessage);
          if (!leadUserMessage || saved.chat_message_id !== leadUserMessage.id) addReason(turnIndex, 'lead chat_message_id mismatch');

          const payload = parseJsonRecord(saved.channel_payload);
          if (!payload) {
            addReason(turnIndex, 'lead channel_payload is not parseable JSON');
          } else {
            if (payload.qa !== true) addReason(turnIndex, 'lead channel_payload missing qa=true');
            if (Number(payload.qa_schema_version) !== QA_SCHEMA_VERSION) addReason(turnIndex, 'lead channel_payload QA schema mismatch');
            if (payload.source_channel !== expected.sourceChannel || payload.source !== expected.sourceChannel) {
              addReason(turnIndex, 'lead channel_payload source mismatch');
            }
            if (payload.category !== test.category) addReason(turnIndex, 'lead channel_payload category mismatch');
            if (payload.scenario_kind !== scenario.kind) addReason(turnIndex, 'lead channel_payload scenario_kind mismatch');
            if (payload.external_thread_id !== expected.externalThreadId) addReason(turnIndex, 'lead channel_payload thread mismatch');
            if (payload.external_message_id !== expected.externalMessageId) addReason(turnIndex, 'lead channel_payload message mismatch');
          }
        }
      }
    }

    if (!representativeRow) {
      const fallback = rowFromAnswer({ ...test, expect: undefined }, { answer: '', confidence: 0 }, 'simulated_channel');
      for (const reason of fallback.reasons) reasons.push(`scenario: ${reason}`);
      representativeRow = fallback;
    }
    Object.assign(representativeRow, channelRowDefaults(test), {
      no: test.no,
      suite: test.suite,
      category: test.category,
      engine: test.engine,
      question: test.question,
      lead_count: finalLeads.length,
      event_count: finalEvents.length,
      duplicate_count: duplicateCount,
      chat_session_id: chatSessionId,
      lead_id: finalLeads.map((lead) => lead.id).join('|')
    });
    representativeRow.reasons = [...new Set(reasons)];
    representativeRow.status = representativeRow.reasons.length ? 'BUG' : 'PASS';
    return representativeRow;
  }

  async function runCase(test: TodayCase): Promise<QaRow> {
    if (test.engine === 'simulated_channel' && test.channelScenario) {
      return runChannelScenarioCase(test, test.channelScenario);
    }

    if (test.engine === 'full_public') {
      const answer = await chat.handleChat({ mode: 'public', message: test.question });
      const backgroundRoute = answer.background_activity?.route ?? 'unknown';
      const intent = publicTemplate.routePublicIntent(publicTemplate.extractPublicEntities(test.question));
      const observedRoute = resolveObservedQaRoute({
        backgroundRoute,
        resolvedIntent: answer.resolved_intent,
        templateIntent: intent
      });
      return rowFromAnswer(test, answer, observedRoute);
    }

    const cachedKey = `${test.engine}:${test.question}`;
    let response = answerCache.get(cachedKey);
    if (!response) {
      response = await answerFast(test.question);
      answerCache.set(cachedKey, response);
    }
    return rowFromAnswer(test, response.answer, response.route);
  }

  try {
    for (const test of cases) {
      if (test.no > 1 && (test.no - 1) % QA_FIXTURE_REFRESH_EVERY === 0) {
        await seedQaRuntimeFixtures(activeDb.query);
      }
      let row: QaRow;
      try {
        row = await withCaseTimeout(test, runCase(test));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const timedOut = /timed out/i.test(message);
        row = reviewRow(test, message, timedOut ? 'qa_case_timeout' : 'qa_case_error');
        logProgress(`REVIEW #${test.no}/${cases.length} ${test.suite}/${test.category}: ${message}`);
      }

      if (row.status === 'PASS') pass += 1;
      else if (row.status === 'REVIEW') review += 1;
      else bug += 1;
      if (test.expect?.goldEstimateContract) {
        if (row.status === 'PASS') goldEstimateContracts.pass += 1;
        else if (row.status === 'REVIEW') goldEstimateContracts.review += 1;
        else goldEstimateContracts.bug += 1;
      }
      if (row.status !== 'PASS' && topFailures.length < 250) {
        topFailures.push({
          no: row.no,
          suite: row.suite,
          category: row.category,
          question: row.question,
          answer: row.answer,
          reasons: row.reasons,
          route: row.route
        });
      }
      countBug(bySuite, row.suite, row.status);
      countBug(byCategory, row.category, row.status);
      tally(byEngine, row.engine);
      tally(byRoute, row.route);
      tally(byLanguage, row.response_language || row.customer_language || 'unknown');

      csvBuffer.push(`${csvRowLine(row)}\n`);
      jsonBuffer.push(`${row.no === 1 ? '' : ',\n'}${JSON.stringify(row)}`);
      if (row.no % FLUSH_EVERY === 0) await flush();
      if (row.no % PROGRESS_EVERY === 0) {
        const elapsedSeconds = Math.max(1, Math.round((Date.now() - started) / 1000));
        logProgress(`processed ${row.no}/${cases.length} (${Math.round(row.no / elapsedSeconds)}/sec) pass=${pass} bug=${bug} review=${review}`);
      }
    }
  } catch (error) {
    fatalError = error instanceof Error ? error.stack ?? error.message : String(error);
    review += 1;
    countBug(bySuite, 'qa_harness', 'REVIEW');
    countBug(byCategory, 'qa_harness_fatal', 'REVIEW');
    tally(byEngine, 'qa_harness');
    tally(byRoute, 'qa_harness_error');
    tally(byLanguage, 'unknown');
    topFailures.push({
      no: 0,
      suite: 'regression',
      category: 'qa_harness_fatal',
      question: 'QA harness runtime',
      answer: '',
      reasons: [fatalError],
      route: 'qa_harness_error'
    });
    logProgress(`FATAL REVIEW: ${fatalError}`);
  } finally {
    await flush();
    await jsonHandle.write('\n]\n', null, 'utf8');
    await csvHandle.close();
    await jsonHandle.close();
  }

  const independentAuditBasePath = path.join(outDir, `${qaPrefix}-independent-audit`);
  const independentAuditReport = await auditRegressionEvidenceFile(csvPath);
  const independentAuditArtifacts = await writeRegressionAuditArtifacts(
    independentAuditReport,
    independentAuditBasePath
  );
  logProgress(
    `independent audit total=${independentAuditReport.total} fail=${independentAuditReport.fail} ` +
      `violations=${independentAuditReport.violation_count} accepted=${independentAuditReport.accepted}`
  );

  const sourceFingerprintAfter = await computeQaSourceFingerprint(projectRoot);
  const sourceStable = sourceFingerprintAfter.value === sourceFingerprintBefore.value;
  const fullPathCustomerRows =
    !byEngine.fast_public &&
    !byEngine.localized_fast_public &&
    (byEngine.full_public ?? 0) + (byEngine.simulated_channel ?? 0) === pass + bug + review;
  const completed = pass + bug + review;
  const baseArtifacts = {
    questions: await fingerprintFile(questionsPath),
    answersCsv: await fingerprintFile(csvPath),
    answersJson: await fingerprintFile(jsonPath),
    independentAudit: await fingerprintFile(independentAuditArtifacts.json),
    independentAuditFailures: await fingerprintFile(independentAuditArtifacts.failuresCsv),
    independentAuditReport: await fingerprintFile(independentAuditArtifacts.markdown)
  };
  const summary = {
    qaSchemaVersion: QA_SCHEMA_VERSION,
    generated_at: new Date().toISOString(),
    round,
    variantSeed,
    dbPath: qaDbPath,
    total: cases.length,
    completed,
    targets,
    caseTimeoutMs: CASE_TIMEOUT_MS,
    progressEvery: PROGRESS_EVERY,
    flushEvery: FLUSH_EVERY,
    fixtureRefreshEvery: QA_FIXTURE_REFRESH_EVERY,
    concurrency: 1,
    offlineNetworkGuard: true,
    fullPathCustomerRows,
    sourceStable,
    sourceFingerprint: sourceFingerprintBefore,
    generatorSha256: generatorFingerprint.sha256,
    casePlanSha256: plannedCasesSha256,
    deterministicEmbeddingScope:
      'Route/language/channel QA uses deterministic embeddings for repeatable offline execution; real BGE embedding health is verified by separate embedding/RAG gates.',
    semanticContracts: {
      planned: cases.length,
      pass: semanticContractRows,
      missing: cases.length - semanticContractRows
    },
    independentAudit: {
      accepted: independentAuditReport.accepted,
      total: independentAuditReport.total,
      pass: independentAuditReport.pass,
      fail: independentAuditReport.fail,
      violations: independentAuditReport.violation_count,
      declaredStatusMismatches: independentAuditReport.declared_status_mismatch_count,
      semanticContractViolations: independentAuditReport.semantic_contract_violation_count,
      silentAgreementViolations: independentAuditReport.silent_agreement_violation_count,
      discrimination: independentAuditReport.discrimination,
      utf8InputValid: independentAuditReport.utf8_input_valid,
      artifacts: independentAuditArtifacts
    },
    goldEstimateContracts,
    pass,
    bug,
    review,
    accepted:
      cases.length === TOTAL_LIMIT &&
      completed === cases.length &&
      bug === 0 &&
      review === 0 &&
      goldEstimateContracts.pass === goldEstimateContracts.planned &&
      goldEstimateContracts.bug === 0 &&
      goldEstimateContracts.review === 0 &&
      semanticContractRows === cases.length &&
      independentAuditReport.accepted &&
      independentAuditReport.total === cases.length &&
      sourceStable &&
      fullPathCustomerRows,
    fatalError,
    bySuite,
    byCategory,
    byEngine,
    byRoute,
    byLanguage,
    topFailures,
    artifacts: {
      questionsPath,
      csvPath,
      jsonPath,
      summaryPath,
      reportPath,
      integrityPath
    },
    artifactSha256: Object.fromEntries(Object.entries(baseArtifacts).map(([key, value]) => [key, value.sha256]))
  };

  try {
    await fs.writeFile(summaryPath, JSON.stringify(summary, null, 2), 'utf8');
    await fs.writeFile(reportPath, markdownReport(summary), 'utf8');
    const manifest: QaIntegrityManifest = {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      round,
      qaSchemaVersion: QA_SCHEMA_VERSION,
      sourceFingerprint: sourceFingerprintBefore,
      generatorSha256: generatorFingerprint.sha256,
      casePlanSha256: plannedCasesSha256,
      artifacts: {
        ...baseArtifacts,
        summary: await fingerprintFile(summaryPath),
        report: await fingerprintFile(reportPath)
      }
    };
    await fs.writeFile(integrityPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    console.log(JSON.stringify(summary, null, 2));
    if (!summary.accepted) process.exitCode = 1;
  } finally {
    await activeDb.closeDb().catch((error) => {
      logProgress(`DB close failed: ${error instanceof Error ? error.message : String(error)}`);
    });
    restoreNetworkGuard();
  }
}

function markdownReport(summary: {
  qaSchemaVersion?: number;
  generated_at: string;
  round: string;
  total: number;
  completed?: number;
  caseTimeoutMs?: number;
  progressEvery?: number;
  fixtureRefreshEvery?: number;
  concurrency?: number;
  offlineNetworkGuard?: boolean;
  fullPathCustomerRows?: boolean;
  sourceStable?: boolean;
  sourceFingerprint?: { value: string; fileCount: number };
  generatorSha256?: string;
  casePlanSha256?: string;
  goldEstimateContracts?: { planned: number; pass: number; bug: number; review: number };
  semanticContracts?: { planned: number; pass: number; missing: number };
  independentAudit?: {
    accepted: boolean;
    total: number;
    pass: number;
    fail: number;
    violations: number;
    discrimination?: { passed?: boolean };
  };
  fatalError?: string | null;
  pass: number;
  bug: number;
  review: number;
  accepted: boolean;
  bySuite: Record<string, { total: number; bug: number; review: number }>;
  byLanguage: Record<string, number>;
  byRoute: Record<string, number>;
  topFailures: Array<Pick<QaRow, 'no' | 'suite' | 'category' | 'question' | 'answer' | 'reasons' | 'route'>>;
  artifacts: Record<string, string>;
}) {
  const lines = [
    `# Sunaar Today 100k Genuine Customer QA - ${summary.round}`,
    '',
    `Generated: ${summary.generated_at}`,
    '',
    `Status: ${summary.accepted ? 'PASS' : 'FAIL'}`,
    '',
    `Total: ${summary.total}`,
    `Completed rows: ${summary.completed ?? summary.pass + summary.bug + summary.review}`,
    `PASS: ${summary.pass}`,
    `BUG: ${summary.bug}`,
    `REVIEW: ${summary.review}`,
    `Case timeout ms: ${summary.caseTimeoutMs ?? 'n/a'}`,
    `Progress interval: ${summary.progressEvery ?? 'n/a'}`,
    `QA gold-rate fixture refresh interval: ${summary.fixtureRefreshEvery ?? 'n/a'}`,
    `Concurrency: ${summary.concurrency ?? 1}`,
    `Offline network guard: ${summary.offlineNetworkGuard ? 'enabled' : 'not recorded'}`,
    `QA schema: ${summary.qaSchemaVersion ?? 'n/a'}`,
    `All customer rows used full bot/channel path: ${summary.fullPathCustomerRows ?? false}`,
    `Source stayed unchanged during run: ${summary.sourceStable ?? false}`,
    `Source fingerprint: ${summary.sourceFingerprint?.value ?? 'n/a'} (${summary.sourceFingerprint?.fileCount ?? 0} files)`,
    `Generator SHA-256: ${summary.generatorSha256 ?? 'n/a'}`,
    `Case-plan SHA-256: ${summary.casePlanSha256 ?? 'n/a'}`,
    `Independent semantic contracts: planned=${summary.semanticContracts?.planned ?? 0}, pass=${summary.semanticContracts?.pass ?? 0}, missing=${summary.semanticContracts?.missing ?? 0}`,
    `Independent evidence audit: accepted=${summary.independentAudit?.accepted ?? false}, pass=${summary.independentAudit?.pass ?? 0}, fail=${summary.independentAudit?.fail ?? 0}, violations=${summary.independentAudit?.violations ?? 0}`,
    `Known-bad grader discrimination: ${summary.independentAudit?.discrimination?.passed ? 'PASS' : 'FAIL'}`,
    `Independent gold-estimate contracts: planned=${summary.goldEstimateContracts?.planned ?? 0}, pass=${summary.goldEstimateContracts?.pass ?? 0}, bug=${summary.goldEstimateContracts?.bug ?? 0}, review=${summary.goldEstimateContracts?.review ?? 0}`,
    '',
    ...(summary.fatalError ? ['## Fatal Harness Error', '', '```text', summary.fatalError, '```', ''] : []),
    '## Suite Counts',
    '',
    ...Object.entries(summary.bySuite).map(([suite, value]) => `- ${suite}: total=${value.total}, bug=${value.bug}, review=${value.review}`),
    '',
    '## Language Counts',
    '',
    ...Object.entries(summary.byLanguage).map(([language, total]) => `- ${language}: ${total}`),
    '',
    '## Route Counts',
    '',
    ...Object.entries(summary.byRoute).map(([route, total]) => `- ${route}: ${total}`),
    '',
    '## Failures / Reviews',
    ''
  ];

  if (!summary.topFailures.length) {
    lines.push('No BUG or REVIEW rows found.');
  } else {
    for (const failure of summary.topFailures) {
      lines.push(
        `### #${failure.no} ${failure.suite} / ${failure.category}`,
        '',
        `Route: ${failure.route}`,
        '',
        `Question: ${failure.question}`,
        '',
        `Reasons: ${failure.reasons.join('; ')}`,
        '',
        'Answer:',
        '',
        '```text',
        failure.answer.slice(0, 2000),
        '```',
        ''
      );
    }
  }

  lines.push(
    '',
    '## Artifacts',
    '',
    ...Object.entries(summary.artifacts).map(([name, filePath]) => `- ${name}: ${filePath}`)
  );
  return `${lines.join('\n')}\n`;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
  try {
    if (fsSync.existsSync(qaDbPath)) {
      console.error(`QA DB preserved at ${qaDbPath}`);
    }
  } finally {
    process.exit(process.exitCode ?? 1);
  }
});
