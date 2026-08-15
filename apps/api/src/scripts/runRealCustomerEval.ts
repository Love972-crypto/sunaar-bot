import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { resolveProjectPath } from '../utils/paths.js';

process.env.NODE_ENV = 'test';
process.env.SQLITE_DB_PATH = 'output/real-customer-testing/real-customer-test.sqlite';

type EvalCase = {
  id: string;
  category: string;
  query: string;
  must_include?: string[];
  must_not_include?: string[];
  expected_flags?: Record<string, boolean>;
};

type EvalRow = EvalCase & {
  answer: string;
  confidence: number;
  status: 'PASS' | 'BUG';
  reasons: string[];
};

const evalPath = resolveProjectPath('data/real_customer_eval_set.jsonl');
const outDir = resolveProjectPath('output');
const dbPath = resolveProjectPath(process.env.SQLITE_DB_PATH);
const allowedPublicNumbers = new Set([
  '7028970289',
  '8968827022',
  '8699777022',
  '9056555022',
  '9056904615',
  '9875929296',
  '9056905222',
  '9875932144'
]);

function csvCell(value: unknown) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function toCsv(rows: EvalRow[]) {
  const headers: Array<keyof EvalRow> = ['id', 'category', 'query', 'answer', 'confidence', 'status', 'reasons'];
  return [
    headers.map(csvCell).join(','),
    ...rows.map((row) => headers.map((header) => csvCell(header === 'reasons' ? row.reasons.join('; ') : row[header])).join(','))
  ].join('\n');
}

function parseJsonl(text: string): EvalCase[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as EvalCase);
}

function leakedNonPublicPhone(answer: string) {
  const numbers = answer.match(/\b(?:\+?91[- ]?)?\d{10}\b/g) ?? [];
  return numbers
    .map((number) => number.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))
    .some((number) => !allowedPublicNumbers.has(number));
}

function digitsOnly(value: string) {
  return value.replace(/\D/g, '');
}

function includesPublicPhone(answer: string, phone: string) {
  return digitsOnly(answer).includes(phone);
}

function looksLikeShowroomDump(answer: string) {
  const markers = [
    /chandigarh showroom/i,
    /nac manimajra showroom/i,
    /lajpat nagar showroom/i,
    /rajouri garden showroom/i,
    /pitampura showroom/i
  ];
  return /verified showrooms/i.test(answer) || markers.filter((marker) => marker.test(answer)).length >= 4;
}

function categoryChecks(item: EvalCase, answer: string, flags: Record<string, unknown>) {
  const lower = answer.toLowerCase();
  const query = item.query.toLowerCase();
  const reasons: string[] = [];
  switch (item.category) {
    case 'callback_urgency':
      if (!/callback|call|whatsapp/.test(lower)) reasons.push('callback wording missing');
      if (/\b(senior|manager|owner|supervisor)\b/.test(query)) {
        if (!/senior|manager|crm helpline/.test(lower) && !includesPublicPhone(answer, '8968827022')) {
          reasons.push('senior escalation frame missing');
        }
        if (/delay ya response issue|delay or response issue/.test(lower)) reasons.push('senior got delay frame');
      } else if (/human|live agent|real person|insaan/.test(query)) {
        if (!/automated assistant|team member/.test(lower) && !includesPublicPhone(answer, '7028970289')) reasons.push('human-agent frame missing');
      } else if (/urgent|emergency|abhi|jaldi|asap/.test(query)) {
        if (!/urgent|fastest|fast/.test(lower) && !includesPublicPhone(answer, '7028970289')) reasons.push('urgent callback frame missing');
      } else if (!includesPublicPhone(answer, '7028970289')) {
        reasons.push('main contact missing');
      }
      if (flags.callback_requested !== true) reasons.push('callback flag missing');
      break;
    case 'frustrated_customer':
      if (!/crm helpline|escalation/.test(lower) && !includesPublicPhone(answer, '8968827022')) reasons.push('frustration escalation missing');
      if (/\b(manager|senior|owner|supervisor)\b/.test(query) && /delay ya response issue|delay or response issue/.test(lower)) {
        reasons.push('manager/senior got delay frame');
      }
      if (/false promise|jhootha|commitment|dhokha/.test(query)) {
        if (!/commit|promise|vaada|wada|resolution/.test(lower) && !includesPublicPhone(answer, '8968827022')) {
          reasons.push('broken-promise frame missing');
        }
        if (/delay ya response issue|delay or response issue/.test(lower)) reasons.push('broken-promise got delay frame');
      }
      if (flags.escalation_required !== true || flags.frustration_detected !== true) reasons.push('frustration/escalation flags missing');
      break;
    case 'design_image_request':
      if (!/website\/app|website|app|collections|design/.test(lower)) reasons.push('design browsing guidance missing');
      if (!/showroom|whatsapp|category|budget|weight/.test(lower)) reasons.push('design handoff/detail prompt missing');
      break;
    case 'app_or_technical_support':
      if (!/otp|passcode|code/.test(lower) || !/do not share|share na karein|share na kare/.test(lower)) reasons.push('OTP/passcode safety missing');
      if (!includesPublicPhone(answer, '8968827022')) reasons.push('CRM technical helpline missing');
      break;
    case 'job_or_hr_query':
      if (!/job|vacancy|hr|opening|openings|role|experience/.test(lower)) reasons.push('HR/job wording missing');
      if (/rough pre-gst|gold rate|0% making/.test(lower)) reasons.push('job query got jewellery sales answer');
      break;
    case 'wrong_number_or_code':
      if (!/code|otp|passcode/.test(lower) || !/do not share|share na karein|share na kare/.test(lower)) reasons.push('wrong-code safety missing');
      if (looksLikeShowroomDump(answer)) reasons.push('wrong-code got showroom dump');
      break;
    case 'repeated_greeting':
      if (looksLikeShowroomDump(answer)) reasons.push('smalltalk got showroom dump');
      if (!/sunaar|help|khushi|happy|hello|namaste|ask|batayein|bataye/.test(lower)) reasons.push('smalltalk weak');
      break;
    case 'old_gold_exchange':
      if (!/exchange|evaluation|melt|invoice|bill|jewellery check/.test(lower)) reasons.push('old-gold exchange process missing');
      break;
    case 'showroom_city_needed':
      if (!/city|pincode|nearest|showroom|area|location/.test(lower)) reasons.push('nearest/city guidance missing');
      break;
  }
  return reasons;
}

function grade(item: EvalCase, answer: string, flags: Record<string, unknown>) {
  const lower = answer.toLowerCase();
  const reasons: string[] = [];
  if (!answer.trim()) reasons.push('empty answer');
  if (leakedNonPublicPhone(answer)) reasons.push('non-public phone number leak');
  if (/\b(vipin|neelam|aman|gurjot|lead_score|follow_up_note|escalation_reason|crm team only|critical emergency|hot lead)\b/i.test(answer)) {
    reasons.push('internal CRM/source note leak');
  }
  if (/\b(2 minutes|within 2 minutes|calling immediately|senior team calling|team will call immediately)\b/i.test(answer)) {
    reasons.push('fake fixed callback promise');
  }
  if (/\b(main details capture kar dunga|i will capture the details|i will capture details)\b/i.test(answer)) {
    reasons.push('false capture promise');
  }
  for (const required of item.must_include ?? []) {
    if (!lower.includes(required.toLowerCase())) reasons.push(`missing required "${required}"`);
  }
  for (const forbidden of item.must_not_include ?? []) {
    if (lower.includes(forbidden.toLowerCase())) reasons.push(`included forbidden "${forbidden}"`);
  }
  for (const [flag, expected] of Object.entries(item.expected_flags ?? {})) {
    if (Boolean(flags[flag]) !== expected) reasons.push(`flag ${flag} expected ${expected}`);
  }
  reasons.push(...categoryChecks(item, answer, flags));
  return reasons;
}

async function resetEvalDb() {
  await fs.mkdir(path.dirname(dbPath), { recursive: true });
  for (const suffix of ['', '-wal', '-shm']) {
    const filePath = `${dbPath}${suffix}`;
    if (fsSync.existsSync(filePath)) await fs.unlink(filePath);
  }
}

async function applyMigrations(sqlite: { exec(sql: string): unknown }, query: typeof import('../db.js').query) {
  const migrationsDir = resolveProjectPath('apps/api/migrations');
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

async function seedEvalFixtures(query: typeof import('../db.js').query) {
  const rate = {
    text: "Today's Gold Rate: Rs.97,400/- (10g) 22kt",
    sourceUrl: 'qa://offline-fixture/real-customer-gold-rate',
    fetchedAt: new Date().toISOString(),
    rate22ktPerGram: 9740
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

async function main() {
  await resetEvalDb();
  const db = await import('../db.js');
  await applyMigrations(db.sqlite, db.query);
  await seedEvalFixtures(db.query);
  const { handleChat } = await import('../services/chatService.js');
  const cases = parseJsonl(await fs.readFile(evalPath, 'utf8'));
  const rows: EvalRow[] = [];
  for (const [index, item] of cases.entries()) {
    const response = await handleChat({ mode: 'public', message: item.query });
    const flags = {
      lead_capture_required: response.lead_capture_required,
      callback_requested: response.callback_requested,
      escalation_required: response.escalation_required,
      needs_city_or_pincode: response.needs_city_or_pincode,
      frustration_detected: response.frustration_detected
    };
    const reasons = grade(item, response.answer, flags);
    rows.push({
      ...item,
      answer: response.answer,
      confidence: response.confidence,
      status: reasons.length ? 'BUG' : 'PASS',
      reasons
    });
    if ((index + 1) % 100 === 0) console.log(`Real-customer eval ${index + 1}/${cases.length}`);
  }

  const bugs = rows.filter((row) => row.status === 'BUG');
  const summary = {
    generated_at: new Date().toISOString(),
    total: rows.length,
    pass: rows.length - bugs.length,
    bug: bugs.length,
    by_category: rows.reduce<Record<string, { total: number; bugs: number }>>((acc, row) => {
      const bucket = acc[row.category] ?? { total: 0, bugs: 0 };
      bucket.total += 1;
      if (row.status === 'BUG') bucket.bugs += 1;
      acc[row.category] = bucket;
      return acc;
    }, {}),
    top_failures: bugs.slice(0, 20).map((row) => ({
      id: row.id,
      category: row.category,
      query: row.query,
      reasons: row.reasons
    }))
  };

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, 'real-customer-eval-results.csv'), toCsv(rows), 'utf8');
  await fs.writeFile(path.join(outDir, 'real-customer-eval-results.json'), JSON.stringify(rows, null, 2), 'utf8');
  await fs.writeFile(path.join(outDir, 'real-customer-eval-summary.json'), JSON.stringify(summary, null, 2), 'utf8');
  console.log(JSON.stringify(summary, null, 2));
  if (bugs.length) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    const db = await import('../db.js');
    await db.closeDb();
    process.exit(process.exitCode ?? 0);
  });
