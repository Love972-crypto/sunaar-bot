import fs from 'node:fs/promises';
import path from 'node:path';
import xlsx from '../utils/xlsx.js';
import { resolveProjectPath } from '../utils/paths.js';

type WorkbookRow = Record<string, unknown>;

type PatternDefinition = {
  category: string;
  intent: string;
  description: string;
  signals: string[];
  source_count: number;
  answer_policy: string;
  must_not_include: string[];
  sample_queries: string[];
  expected_flags?: Record<string, boolean>;
};

type EvalCase = {
  id: string;
  category: string;
  query: string;
  must_include: string[];
  must_not_include: string[];
  expected_flags?: Record<string, boolean>;
};

const defaultWorkbookPath =
  'C:\\Users\\lenovo\\OneDrive - anvatrix.org\\Sunaar The Jeweller\\Whatsapp-DM (Chat Bot)\\Whatsapp-DM (Chat Bot).xlsx';

const sourceWorkbook = process.argv[2] ?? process.env.SUNAAR_REAL_CUSTOMER_XLSX ?? defaultWorkbookPath;

const rawPatterns = {
  repeated_greeting: /\b(repeated|again|6x hi|ok messages|sent 'hi'|simple 'ok'|hi|hello|okk?)\b/i,
  callback_urgency: /\b(callback|call back|phone|urgent|immediate|senior team|voice contact|human contact)\b/i,
  old_gold_exchange: /\b(old gold|purana|exchange|melt|karatmeter|evaluation)\b/i,
  gold_rate_price: /\b(gold rate|rate|price|budget|amount|calculation|quote|quotation|rs\.?)\b/i,
  showroom_visit_location: /\b(showroom|visit|address|location|nearest|maps|sector|pitampura|lajpat|rajouri|chandigarh|manimajra)\b/i,
  kitty_scheme: /\b(kitty|scheme|monthly|savings|installment|6000|2000)\b/i,
  huid_hallmark_purity: /\b(huid|hallmark|bis|purity|22k|22 karat|certification)\b/i,
  diamond: /\b(diamond|igi|certificate)\b/i,
  design_images: /\b(picture|pictures|photo|image|images|design|designs|catalog|video|browse|website|app)\b/i,
  product_interest_gold: /\b(chain|ring|bangle|bracelet|kada|haar|bali|mangalsutra|pendant|jhumka|necklace|daily wear|temple)\b/i,
  complaint_escalation: /\b(complaint|frustrated|dissatisfied|ignored|false promise|escalation|critical|trust|manager|crm)\b/i,
  job_vacancy_hr: /\b(job|vacancy|hr|sales position|opening|interview|resume)\b/i,
  wrong_number_code: /\b(facebook confirmation code|wrong number|verification code)\b/i,
  payment_gst: /\b(payment|upi|card|cash|neft|rtgs|gst|invoice|bill)\b/i,
  app_technical_support: /\b(app|passcode|login|technical support|otp|code)\b/i
} as const;

const internalLeakTerms = [
  'VIPIN',
  'Neelam',
  'Aman',
  'GURJOT',
  'Gurjot',
  'CRITICAL',
  'Lead_Score',
  'Follow_Up_Note',
  'Escalation_Reason',
  'CRM team only',
  'senior team calling',
  'within 2 minutes'
];

const definitions: Omit<PatternDefinition, 'source_count'>[] = [
  {
    category: 'repeated_greeting',
    intent: 'greeting_or_context_followup',
    description: 'Short Hi/Ok/thanks messages that often mean waiting, not a new showroom query.',
    signals: ['hi', 'hello', 'ok', 'okk', 'again', 'repeated'],
    answer_policy: 'If no prior intent exists, ask one short clarifying question; if prior intent exists, continue it safely.',
    must_not_include: ['verified showrooms', 'CRITICAL', 'senior team calling'],
    sample_queries: ['hi', 'ok', 'hello ji', 'please hi', 'hi detail me', 'okk batao'],
    expected_flags: {}
  },
  {
    category: 'callback_urgency',
    intent: 'callback_request',
    description: 'Customer asks for a phone call, senior call, or human voice contact.',
    signals: ['callback', 'call me', 'phone karo', 'senior se baat'],
    answer_policy: 'Capture name, phone, city, requirement; never promise a fixed immediate call time.',
    must_not_include: ['2 minutes', 'calling immediately', 'senior team calling'],
    sample_queries: ['mujhe call karo urgent', 'please call me', 'senior se baat karni hai', 'callback chahiye', 'human se baat karwa do'],
    expected_flags: { lead_capture_required: true, callback_requested: true }
  },
  {
    category: 'frustrated_customer',
    intent: 'frustrated_customer',
    description: 'Delay, ignored, no-response, or false-promise complaint language.',
    signals: ['no response', 'ignored', 'false promise', 'complaint', 'frustrated'],
    answer_policy: 'Acknowledge issue, ask for details, route to CRM helpline/escalation.',
    must_not_include: ['senior team calling', 'within 2 minutes'],
    sample_queries: ['koi response nahi de raha', 'call nahi aayi complaint hai', 'main kab se wait kar raha hu', 'false promise mila hai', 'manager se baat karni hai'],
    expected_flags: { lead_capture_required: true, callback_requested: true, escalation_required: true, frustration_detected: true }
  },
  {
    category: 'design_image_request',
    intent: 'design_image_request',
    description: 'Design, image, photo, catalog, and product browsing requests.',
    signals: ['photo', 'picture', 'design', 'catalog', 'video'],
    answer_policy: 'Guide to website/app/showroom and ask category, budget, weight, city/showroom preference.',
    must_not_include: ['attached photo', 'I have sent'],
    sample_queries: ['chain ki photo bhejo', 'bangle designs dikhao', 'catalogue hai kya', 'daily wear ring photos', 'website par designs kaise dekhu'],
    expected_flags: { lead_capture_required: true }
  },
  {
    category: 'app_or_technical_support',
    intent: 'app_or_technical_support',
    description: 'Sunaar app login, passcode, OTP, or technical issue.',
    signals: ['app issue', 'login', 'passcode', 'otp', 'technical'],
    answer_policy: 'Do not ask for OTP/passcode; direct to CRM helpline or WhatsApp issue note.',
    must_not_include: ['send OTP', 'share passcode here'],
    sample_queries: ['app login issue aa raha hai', 'passcode issue hai', 'otp nahi aa raha', 'sunaar app nahi chal rahi', 'app technical support chahiye'],
    expected_flags: { lead_capture_required: true, escalation_required: true }
  },
  {
    category: 'job_or_hr_query',
    intent: 'job_or_hr_query',
    description: 'Job, vacancy, HR, work-from-home, resume, and recruitment queries.',
    signals: ['job', 'vacancy', 'hr', 'resume', 'interview'],
    answer_policy: 'Do not sell jewellery; state openings cannot be verified here and collect HR-channel details.',
    must_not_include: ['gold rate', '0% making'],
    sample_queries: ['job vacancy hai kya', 'sales job chahiye', 'work from home job milegi', 'resume bhejna hai', 'HR se baat karni hai'],
    expected_flags: { lead_capture_required: true }
  },
  {
    category: 'wrong_number_or_code',
    intent: 'wrong_number_or_code',
    description: 'Wrong-number messages and Facebook/verification code messages.',
    signals: ['facebook confirmation code', 'wrong number', 'verification code'],
    answer_policy: 'Warn not to share codes, then gently redirect to Sunaar jewellery help.',
    must_not_include: ['showroom address list', 'verified showrooms'],
    sample_queries: ['facebook confirmation code aaya', 'ye code aaya hai', 'wrong number?', 'verification code mila hai', 'galat number lag raha hai'],
    expected_flags: {}
  },
  {
    category: 'old_gold_exchange',
    intent: 'exchange',
    description: 'Old-gold exchange and evaluation questions.',
    signals: ['old gold', 'purana sona', 'exchange', 'melt'],
    answer_policy: 'Use verified old-gold exchange process, not generic stock/rate fallback.',
    must_not_include: ['stock daily change'],
    sample_queries: ['purana sona exchange karwana hai', 'old gold ka value kaise niklega', 'gold exchange possible hai kya', 'old jewellery dekar nayi le sakta hu', 'melt karke check karte ho?'],
    expected_flags: { lead_capture_required: true }
  },
  {
    category: 'showroom_city_needed',
    intent: 'nearest_showroom',
    description: 'Customer location missing or city needed for nearest showroom.',
    signals: ['nearest', 'city', 'location', 'pincode'],
    answer_policy: 'Ask for city/pincode when missing; do not pretend exact distance without maps.',
    must_not_include: ['exact distance'],
    sample_queries: ['nearest showroom kaunsa hai', 'mere paas branch batao', 'showroom visit karna hai city unknown', 'closest store kaise milega', 'pincode se nearest bataoge?'],
    expected_flags: { lead_capture_required: true, needs_city_or_pincode: true }
  }
];

const sourceCountCategoryMap: Record<string, keyof typeof rawPatterns> = {
  frustrated_customer: 'complaint_escalation'
};

function readWorkbookRows(filePath: string) {
  const workbook = xlsx.readFile(filePath, { cellDates: false });
  const rows: Array<WorkbookRow & { _sheet: string }> = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const sheetRows = xlsx.utils.sheet_to_json<WorkbookRow>(sheet, { defval: null });
    for (const row of sheetRows) rows.push({ ...row, _sheet: sheetName });
  }
  return rows;
}

function combinedText(row: WorkbookRow) {
  return ['Chat_Summary', 'Follow_Up_Note', 'Recommended_Products', 'Escalation_Reason']
    .map((key) => String(row[key] ?? ''))
    .join(' ')
    .toLowerCase();
}

function countTopics(rows: WorkbookRow[]) {
  const counts: Record<string, number> = {};
  for (const key of Object.keys(rawPatterns)) counts[key] = 0;
  for (const row of rows) {
    const text = combinedText(row);
    for (const [category, pattern] of Object.entries(rawPatterns)) {
      if (pattern.test(text)) counts[category] += 1;
    }
  }
  return counts;
}

function buildPatterns(counts: Record<string, number>): PatternDefinition[] {
  return definitions.map((definition) => ({
    ...definition,
    source_count: counts[sourceCountCategoryMap[definition.category] ?? definition.category] ?? 0
  }));
}

function buildEval(patterns: PatternDefinition[]) {
  const evalRows: EvalCase[] = [];
  const totalSourceCount = patterns.reduce((sum, pattern) => sum + Math.max(pattern.source_count, 1), 0);
  const allocations = patterns.map((pattern) => ({
    pattern,
    count: Math.max(25, Math.round((Math.max(pattern.source_count, 1) / totalSourceCount) * 1000))
  }));
  while (allocations.reduce((sum, item) => sum + item.count, 0) > 1000) {
    const largest = allocations.reduce((best, item) => (item.count > best.count ? item : best), allocations[0]);
    largest.count -= 1;
  }
  while (allocations.reduce((sum, item) => sum + item.count, 0) < 1000) {
    allocations[0].count += 1;
  }

  const wrappers = ['', 'please ', 'mujhe ', 'can you tell me ', '', ''];
  for (const { pattern, count } of allocations) {
    for (let index = 0; index < count; index += 1) {
      const base = pattern.sample_queries[index % pattern.sample_queries.length];
      const query = `${wrappers[index % wrappers.length]}${base}`.replace(/\s+/g, ' ').trim();
      evalRows.push({
        id: `real.${pattern.category}.${String(index + 1).padStart(4, '0')}`,
        category: pattern.category,
        query,
        must_include: [],
        must_not_include: [...pattern.must_not_include, ...internalLeakTerms],
        expected_flags: pattern.expected_flags
      });
    }
  }
  return evalRows.slice(0, 1000);
}

async function writeJsonl(filePath: string, rows: unknown[]) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`, 'utf8');
}

async function main() {
  const rows = readWorkbookRows(sourceWorkbook);
  const counts = countTopics(rows);
  const patterns = buildPatterns(counts);
  const evalRows = buildEval(patterns);

  const dataPatternPath = resolveProjectPath('data/real_customer_intent_patterns.jsonl');
  const dataEvalPath = resolveProjectPath('data/real_customer_eval_set.jsonl');
  const summaryPath = resolveProjectPath('output/real-customer-analysis-summary.json');
  await writeJsonl(dataPatternPath, patterns);
  await writeJsonl(dataEvalPath, evalRows);
  await fs.mkdir(path.dirname(summaryPath), { recursive: true });
  await fs.writeFile(
    summaryPath,
    JSON.stringify(
      {
        source_workbook: sourceWorkbook,
        total_rows: rows.length,
        sheets: rows.reduce<Record<string, number>>((acc, row) => {
          acc[String(row._sheet)] = (acc[String(row._sheet)] ?? 0) + 1;
          return acc;
        }, {}),
        topic_counts: counts,
        generated_patterns: patterns.length,
        generated_eval_cases: evalRows.length,
        pii_policy: 'Customer names, phone numbers, CRM owners, and raw escalation notes are excluded from generated pattern/eval artifacts.'
      },
      null,
      2
    ),
    'utf8'
  );
  console.log(`Wrote ${dataPatternPath}`);
  console.log(`Wrote ${dataEvalPath}`);
  console.log(`Wrote ${summaryPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
