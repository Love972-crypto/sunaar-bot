import fs from 'node:fs/promises';
import { z } from 'zod';
import { withTransaction } from '../db.js';
import { resolveProjectPath } from '../utils/paths.js';
import { handleChat } from '../services/chatService.js';

const EvalCase = z
  .object({
    id: z.string().min(1),
    question: z.string().min(1),
    expected_behavior: z.string().min(1),
    expected_source: z.string().nullable(),
    must_include: z.array(z.string().min(1)).default([]),
    must_not_include: z.array(z.string().min(1)).default([])
  })
  .superRefine((item, context) => {
    if (!item.expected_source && item.must_include.length === 0) {
      context.addIssue({
        code: 'custom',
        message: 'Each golden case needs an executable positive assertion via expected_source or must_include.'
      });
    }
  });

const PublicChatResponse = z.object({
  answer: z.string(),
  source_documents: z.array(z.object({ source_file_name: z.string().optional() })).optional()
});

const apiBaseUrl = process.env.PUBLIC_EVAL_API_BASE_URL ?? 'http://127.0.0.1:4000';
const useHttp = process.env.PUBLIC_EVAL_HTTP === '1';
const httpTimeoutMs = boundedTimeout(process.env.PUBLIC_EVAL_HTTP_TIMEOUT_MS, 15_000);
const evalPath = resolveProjectPath('evals/public-golden-current.json');
const rollbackDirectEval = Symbol('rollback-direct-public-eval');

const raw = await fs.readFile(evalPath, 'utf8');
const cases = z.array(EvalCase).parse(JSON.parse(raw));
const failures: string[] = [];

if (useHttp) {
  console.warn('HTTP public eval checks the customer wire contract; source provenance is verified only in direct local mode.');
  await runCases();
} else {
  console.warn('Direct public eval uses an isolated QA gold-rate fixture and rolls back all database writes.');
  try {
    await withTransaction(async ({ query }) => {
      await seedQaGoldRateFixture(query);
      await runCases();
      throw rollbackDirectEval;
    });
  } catch (error) {
    if (error !== rollbackDirectEval) throw error;
  }
}

async function runCases() {
  for (const item of cases) {
    const caseFailures: string[] = [];
    let payload: z.infer<typeof PublicChatResponse> | null = null;
    try {
      payload = useHttp
        ? await fetchHttpEvalAnswer(item.question)
        : PublicChatResponse.parse(await handleChat({ message: item.question, mode: 'public' }));
    } catch (error) {
      caseFailures.push(`request failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (!payload) {
      if (caseFailures.length === 0) caseFailures.push('request returned no valid response');
      failures.push(...caseFailures.map((failure) => `${item.id}: ${failure}`));
      console.error(`FAIL ${item.id}: ${caseFailures.join('; ')}`);
      continue;
    }
    const answerLower = payload.answer.toLowerCase();
    const sources = new Set((payload.source_documents ?? []).map((source) => source.source_file_name).filter(Boolean));

    if (!useHttp && item.expected_source && !sources.has(item.expected_source) && !payload.answer.includes(item.expected_source)) {
      caseFailures.push(`missing expected source ${item.expected_source}`);
    }

    for (const required of item.must_include) {
      if (!containsExpected(payload.answer, required)) {
        caseFailures.push(`answer missing required text "${required}"; actual=${JSON.stringify(payload.answer)}`);
      }
    }

    for (const forbidden of item.must_not_include) {
      if (answerLower.includes(forbidden.toLowerCase())) {
        caseFailures.push(`answer included forbidden text "${forbidden}"; actual=${JSON.stringify(payload.answer)}`);
      }
    }

    if (caseFailures.length > 0) {
      failures.push(...caseFailures.map((failure) => `${item.id}: ${failure}`));
      console.error(`FAIL ${item.id}: ${caseFailures.join('; ')}`);
    } else {
      console.log(`PASS ${item.id}`);
    }
  }
}

if (failures.length) {
  console.error(`\nPublic golden eval failed (${failures.length}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nPublic golden eval passed: ${cases.length}/${cases.length}`);

function containsExpected(answer: string, required: string) {
  const answerLower = answer.toLowerCase();
  const requiredLower = required.toLowerCase();
  if (answerLower.includes(requiredLower)) return true;
  if (
    requiredLower === 'a local sunaar showroom is not listed' &&
    answerLower.includes('local showroom listed nahi hai')
  ) {
    return true;
  }
  if (
    requiredLower === 'suggested sunaar showroom options' &&
    answerLower.includes('sunaar ke suggested showroom options')
  ) {
    return true;
  }
  const requiredDigits = required.replace(/\D/g, '');
  if (requiredDigits.length >= 10) {
    const answerDigits = answer.replace(/\D/g, '');
    return answerDigits.includes(requiredDigits.replace(/^91(?=\d{10}$)/, ''));
  }
  return false;
}

async function fetchHttpEvalAnswer(question: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error(`HTTP eval timed out after ${httpTimeoutMs}ms`)), httpTimeoutMs);
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/api/public/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: question }),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) return null;
  return PublicChatResponse.parse(await response.json());
}

function boundedTimeout(raw: string | undefined, fallback: number) {
  const parsed = Number(raw ?? fallback);
  return Number.isFinite(parsed) ? Math.min(Math.max(Math.trunc(parsed), 1000), 60_000) : fallback;
}

async function seedQaGoldRateFixture(query: (text: string, params?: unknown[]) => Promise<unknown>) {
  const fetchedAt = new Date().toISOString();
  await query(
    `INSERT INTO bot_settings(key, value, updated_at)
     VALUES ($1, $2, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    [
      'live_gold_rate_cache',
      JSON.stringify({
        text: "Today's Gold Rate: Rs.123,450/- (10g) 22kt",
        sourceUrl: 'https://sunaarbystj.com/',
        fetchedAt,
        rate22ktPerGram: 12_345
      })
    ]
  );
}
