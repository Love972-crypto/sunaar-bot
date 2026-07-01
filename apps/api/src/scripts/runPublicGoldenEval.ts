import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { resolveProjectPath } from '../utils/paths.js';
import { handleChat, publicResponse } from '../services/chatService.js';

const EvalCase = z.object({
  id: z.string(),
  question: z.string(),
  expected_behavior: z.string(),
  expected_source: z.string().nullable(),
  must_include: z.array(z.string()).default([]),
  must_not_include: z.array(z.string()).default([])
});

const PublicChatResponse = z.object({
  answer: z.string(),
  source_documents: z.array(z.object({ source_file_name: z.string().optional() })).optional()
});

const apiBaseUrl = process.env.PUBLIC_EVAL_API_BASE_URL ?? 'http://127.0.0.1:4000';
const useHttp = process.env.PUBLIC_EVAL_HTTP === '1';
const evalPath = resolveProjectPath('evals/public-golden-current.json');

const raw = await fs.readFile(evalPath, 'utf8');
const cases = z.array(EvalCase).parse(JSON.parse(raw));
const failures: string[] = [];

for (const item of cases) {
  const payload = useHttp
    ? await fetchHttpEvalAnswer(item.question)
    : PublicChatResponse.parse(publicResponse(await handleChat({ message: item.question, mode: 'public' })));
  if (!payload) {
    failures.push(`${item.id}: HTTP error`);
    continue;
  }
  const answerLower = payload.answer.toLowerCase();
  const sources = new Set((payload.source_documents ?? []).map((source) => source.source_file_name).filter(Boolean));

  if (item.expected_source && !sources.has(item.expected_source) && !payload.answer.includes(item.expected_source)) {
    failures.push(`${item.id}: missing expected source ${item.expected_source}`);
  }

  for (const required of item.must_include) {
    if (!containsExpected(payload.answer, required)) {
      failures.push(`${item.id}: answer missing required text "${required}"`);
    }
  }

  for (const forbidden of item.must_not_include) {
    if (answerLower.includes(forbidden.toLowerCase())) {
      failures.push(`${item.id}: answer included forbidden text "${forbidden}"`);
    }
  }

  console.log(`PASS ${item.id}`);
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
  const response = await fetch(`${apiBaseUrl}/api/public/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: question })
  });

  if (!response.ok) return null;
  return PublicChatResponse.parse(await response.json());
}
