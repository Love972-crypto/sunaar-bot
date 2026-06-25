import fs from 'node:fs/promises';
import { z } from 'zod';
import {
  answerWithCustomerKb,
  buildCustomerKbIndex,
  loadCustomerKbEntries,
  loadCustomerKbIndex
} from '../services/customerKbService.js';
import { resolveProjectPath } from '../utils/paths.js';

const EvalCase = z.object({
  id: z.string(),
  entry_id: z.string(),
  lang: z.enum(['en', 'hi', 'hinglish']),
  query: z.string(),
  expected_behavior: z.string(),
  must_include: z.array(z.string()).default([]),
  must_not_include: z.array(z.string()).default([])
});

const testsetPath = resolveProjectPath('data/sunaar_testset.jsonl');
const reportPath = resolveProjectPath('qa_report.md');
const failures: string[] = [];
const rows: string[] = [];
const entries = await loadCustomerKbEntries();
const existingIndex = await loadCustomerKbIndex();
if (!existingIndex) await buildCustomerKbIndex();
const entryPayload = JSON.stringify(entries);
for (const code of ['CHK', 'MMK', 'DLK', 'PRA', 'DRG']) {
  if (entryPayload.includes(code)) failures.push(`static: customer KB leaks internal code ${code}`);
}
if (entryPayload.includes('????')) failures.push('static: customer KB contains replacement-question-mark encoding artifact');

const raw = await fs.readFile(testsetPath, 'utf8');
const cases = raw
  .split(/\r?\n/)
  .filter((line) => line.trim())
  .map((line) => EvalCase.parse(JSON.parse(line)));

for (const item of cases) {
  const answer = await answerWithCustomerKb(item.query);
  const text = answer?.answer ?? '';
  const sourceId = answer?.source_documents[0]?.document_id.replace('sunaar-kb:', '') ?? '';
  if (!answer) failures.push(`${item.id}: no KB answer`);
  if (sourceId !== item.entry_id) failures.push(`${item.id}: expected ${item.entry_id}, got ${sourceId || 'none'}`);
  for (const required of item.must_include) {
    if (!text.toLowerCase().includes(required.toLowerCase())) {
      failures.push(`${item.id}: missing "${required}"`);
    }
  }
  for (const forbidden of item.must_not_include) {
    if (text.toLowerCase().includes(forbidden.toLowerCase())) {
      failures.push(`${item.id}: included forbidden "${forbidden}"`);
    }
  }
  rows.push(`| ${item.id} | ${item.lang} | ${item.entry_id} | ${sourceId || 'none'} | ${answer ? answer.confidence.toFixed(3) : '0.000'} |`);
  console.log(`${answer && sourceId === item.entry_id ? 'PASS' : 'CHECK'} ${item.id} -> ${sourceId || 'none'}`);
}

const report = [
  '# Sunaar Customer KB QA Report',
  '',
  `Generated: ${new Date().toISOString()}`,
  `KB entries: ${entries.length}`,
  `Eval cases: ${cases.length}`,
  `Failures: ${failures.length}`,
  '',
  '## Summary',
  failures.length ? 'Status: FAIL' : 'Status: PASS',
  '',
  '## Locked Runtime Behavior',
  '- Existing public pricing route remains canonical: live 22K website rate, 18K/14K rough purity estimates, and 24K manual CTA.',
  '- Customer KB is a fallback after the existing template brain and before generic RAG.',
  '- Staff-only/internal manual sections are excluded from the customer KB.',
  '',
  '## Results',
  '| Case | Lang | Expected | Returned | Confidence |',
  '| --- | --- | --- | --- | --- |',
  ...rows,
  '',
  '## Failures',
  ...(failures.length ? failures.map((failure) => `- ${failure}`) : ['- None'])
].join('\n');

await fs.writeFile(reportPath, report);
if (failures.length) {
  console.error(`Sunaar KB eval failed with ${failures.length} failures. See ${reportPath}`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Sunaar KB eval passed. Wrote ${reportPath}`);
