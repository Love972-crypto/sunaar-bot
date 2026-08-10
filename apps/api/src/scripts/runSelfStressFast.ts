import fs from 'node:fs/promises';
import path from 'node:path';
import { closeDb, withTransaction } from '../db.js';
import type { RagAnswer } from '../types.js';
import { answerWithExactCustomerKb, answerWithCustomerKb } from '../services/customerKbService.js';
import { publicFrontDoorAnswer } from '../services/publicIntentService.js';
import { answerWithRag } from '../services/ragService.js';
import { buildCases, expandCasesPerCategory, grade } from './runSelfStressEval.js';

type StressRow = {
  no: number;
  category: string;
  originalQuestion: string;
  question: string;
  mutationApplied: boolean;
  answer: string;
  confidence: number;
  status: 'PASS' | 'BUG' | 'REVIEW';
  reasons: string[];
  route: string;
  sources: string;
};

type PreparedStressCase = ReturnType<typeof expandCasesPerCategory>[number] & {
  originalQuestion: string;
  mutationApplied: boolean;
};

const outDir = path.resolve(process.cwd(), 'output', 'self-stress');
const rollbackQaFixture = Symbol('rollback-fast-stress-qa-fixture');

const typoReplacementGroups: Array<Array<[RegExp, string]>> = [
  [
    [/\bshowroom\b/gi, 'shorom'],
    [/\blocation\b/gi, 'locaton'],
    [/\baddress\b/gi, 'adress'],
    [/\bphone\b/gi, 'phne'],
    [/\bnumber\b/gi, 'numbr'],
    [/\bcontact\b/gi, 'contct']
  ],
  [
    [/\bgold\b/gi, 'glod'],
    [/\bsona\b/gi, 'snoa'],
    [/\bsone\b/gi, 'snoe'],
    [/\bsilver\b/gi, 'silvr'],
    [/\bchandi\b/gi, 'chndi'],
    [/\bplatinum\b/gi, 'platinm'],
    [/\bwhite\b/gi, 'whte']
  ],
  [
    [/\bprice\b/gi, 'prise'],
    [/\brate\b/gi, 'rtae'],
    [/\bamount\b/gi, 'amunt'],
    [/\bestimate\b/gi, 'estmate'],
    [/\bapprox\b/gi, 'aprox'],
    [/\bgram\b/gi, 'grm']
  ],
  [
    [/\bdiamond\b/gi, 'dimond'],
    [/\bcertificate\b/gi, 'certifcate'],
    [/\bhallmark\b/gi, 'halmark'],
    [/\bhuid\b/gi, 'hudi'],
    [/\bverify\b/gi, 'verfy'],
    [/\boriginal\b/gi, 'orignal']
  ],
  [
    [/\bmaking\b/gi, 'makng'],
    [/\bcharges\b/gi, 'chrges'],
    [/\bcharge\b/gi, 'chrge'],
    [/\bdiscount\b/gi, 'discunt'],
    [/\boffer\b/gi, 'ofr'],
    [/\bscheme\b/gi, 'schem']
  ],
  [
    [/\brepair\b/gi, 'repiar'],
    [/\bservice\b/gi, 'servce'],
    [/\bresize\b/gi, 'resze'],
    [/\bcleaning\b/gi, 'clening'],
    [/\bpolishing\b/gi, 'polshing'],
    [/\bengraving\b/gi, 'engravng']
  ],
  [
    [/\bpayment\b/gi, 'paymnt'],
    [/\boptions\b/gi, 'optons'],
    [/\binvoice\b/gi, 'invoce'],
    [/\bgst\b/gi, 'gstt'],
    [/\breturn\b/gi, 'retrn'],
    [/\brefund\b/gi, 'refnd']
  ],
  [
    [/\bcollection\b/gi, 'collction'],
    [/\bcollections\b/gi, 'collctions'],
    [/\bdaily\b/gi, 'daliy'],
    [/\bwear\b/gi, 'ware'],
    [/\bbridal\b/gi, 'brdal'],
    [/\bwedding\b/gi, 'wedng']
  ],
  [
    [/\bChandigarh\b/g, 'Chandigrh'],
    [/\bManimajra\b/g, 'Manimajraa'],
    [/\bPanchkula\b/g, 'Panchkulaa'],
    [/\bLajpat\b/g, 'Lajpt'],
    [/\bRajouri\b/g, 'Rajori'],
    [/\bPitampura\b/g, 'Pitampra']
  ],
  [
    [/\bnearest\b/gi, 'neerest'],
    [/\bpincode\b/gi, 'pincod'],
    [/\bdirections\b/gi, 'directionss'],
    [/\broute\b/gi, 'rute'],
    [/\bcomplaint\b/gi, 'complant'],
    [/\bhelpline\b/gi, 'helplne']
  ]
];

function csvCell(value: unknown) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function toCsv(rows: StressRow[]) {
  const headers: Array<keyof StressRow> = [
    'no',
    'category',
    'question',
    'answer',
    'confidence',
    'status',
    'reasons',
    'route',
    'sources'
  ];
  return [
    headers.map(csvCell).join(','),
    ...rows.map((row) => headers.map((header) => csvCell(header === 'reasons' ? row.reasons.join('; ') : row[header])).join(','))
  ].join('\n');
}

const csvHeaders: Array<keyof StressRow> = [
  'no',
  'category',
  'originalQuestion',
  'question',
  'mutationApplied',
  'answer',
  'confidence',
  'status',
  'reasons',
  'route',
  'sources'
];

function csvHeaderLine() {
  return csvHeaders.map(csvCell).join(',');
}

function csvRowLine(row: StressRow) {
  return csvHeaders.map((header) => csvCell(header === 'reasons' ? row.reasons.join('; ') : row[header])).join(',');
}

function mutateQuestionSpelling(question: string, index: number) {
  let value = question;
  const groups = [
    typoReplacementGroups[index % typoReplacementGroups.length],
    typoReplacementGroups[Math.floor(index / typoReplacementGroups.length) % typoReplacementGroups.length]
  ];
  for (const group of groups) {
    for (const [pattern, replacement] of group) {
      if (pattern.test(value)) {
        value = value.replace(pattern, replacement);
        break;
      }
    }
  }
  if (value === question) {
    for (const group of typoReplacementGroups) {
      for (const [pattern, replacement] of group) {
        if (pattern.test(value)) {
          value = value.replace(pattern, replacement);
          return value;
        }
      }
    }
  }
  if (value === question) return `${question} plese`;
  return value;
}

async function answerFast(question: string): Promise<{ answer: RagAnswer; route: string }> {
  const exact = await answerWithExactCustomerKb(question);
  if (exact) return { answer: exact, route: 'exact_customer_kb' };

  const frontDoor = await publicFrontDoorAnswer(question);
  if (frontDoor) return { answer: frontDoor, route: 'public_template_brain' };

  const customerKb = await answerWithCustomerKb(question);
  if (customerKb) return { answer: customerKb, route: 'customer_kb_hybrid' };

  const rag = await answerWithRag({ mode: 'public', message: question, sessionId: 'self-stress-fast' });
  return { answer: rag, route: 'rag_fallback' };
}

function sourceList(answer: RagAnswer) {
  return answer.source_documents
    .map((source) => source.source_file_name ?? source.chunk_id ?? source.document_id)
    .filter(Boolean)
    .join('; ');
}

async function main() {
  const round = process.argv[2] ?? 'round-customer-random-50000-fast';
  const perCategoryArg = process.argv.find((arg) => arg.startsWith('--per-category='));
  const limitArg = process.argv.find((arg) => arg.startsWith('--limit='));
  const typoMutated = process.argv.includes('--typo-mutated');
  const perCategory = perCategoryArg ? Number(perCategoryArg.split('=')[1]) : 2632;
  const limit = limitArg ? Number(limitArg.split('=')[1]) : 50000;
  const seedCases = buildCases(round);
  const cases = expandCasesPerCategory(seedCases, perCategory).slice(0, limit).map((test, index) => {
    const originalQuestion = test.question;
    const question = typoMutated ? mutateQuestionSpelling(test.question, index) : test.question;
    return {
      ...test,
      no: index + 1,
      originalQuestion,
      question,
      mutationApplied: question !== originalQuestion
    };
  });

  const summary = await withQaGoldRateFixture(() => runFastStress(round, perCategory, limit, typoMutated, cases));
  console.log(JSON.stringify(summary, null, 2));
}

async function runFastStress(
  round: string,
  perCategory: number,
  limit: number,
  typoMutated: boolean,
  cases: PreparedStressCase[]
) {
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, `sunaar-self-stress-${round}-questions.txt`), cases.map((test) => test.question).join('\n'), 'utf8');

  const csvPath = path.join(outDir, `sunaar-self-stress-${round}-answers.csv`);
  const jsonPath = path.join(outDir, `sunaar-self-stress-${round}-answers.json`);
  const csvHandle = await fs.open(csvPath, 'w');
  const jsonHandle = await fs.open(jsonPath, 'w');
  await csvHandle.write(`${csvHeaderLine()}\n`);
  await jsonHandle.write('[\n');

  let total = 0;
  let pass = 0;
  let bug = 0;
  let mutationApplied = 0;
  let mutationUnchanged = 0;
  const uniqueQuestions = new Set<string>();
  const byCategory = new Map<string, { total: number; bugs: number }>();
  const topFailures: Array<Pick<StressRow, 'no' | 'category' | 'question' | 'reasons' | 'answer'>> = [];
  const answerCache = new Map<string, { answer: RagAnswer; route: string }>();
  const csvBuffer: string[] = [];
  const jsonBuffer: string[] = [];
  async function flushBuffers() {
    if (csvBuffer.length) {
      await csvHandle.write(csvBuffer.join(''));
      csvBuffer.length = 0;
    }
    if (jsonBuffer.length) {
      await jsonHandle.write(jsonBuffer.join(''));
      jsonBuffer.length = 0;
    }
  }
  const started = Date.now();
  try {
    for (const test of cases) {
      let response = answerCache.get(test.question);
      if (!response) {
        response = await answerFast(test.question);
        answerCache.set(test.question, response);
      }
      const result = grade(test, response.answer.answer, response.answer.confidence);
      const row: StressRow = {
        no: test.no,
        category: test.category,
        originalQuestion: test.originalQuestion,
        question: test.question,
        mutationApplied: test.mutationApplied,
        answer: response.answer.answer,
        confidence: response.answer.confidence,
        ...result,
        route: response.route,
        sources: sourceList(response.answer)
      };

      total += 1;
      uniqueQuestions.add(row.question);
      if (row.mutationApplied) mutationApplied += 1;
      else mutationUnchanged += 1;
      if (row.status === 'PASS') pass += 1;
      if (row.status === 'BUG') {
        bug += 1;
        if (topFailures.length < 100) {
          topFailures.push({
            no: row.no,
            category: row.category,
            question: row.question,
            reasons: row.reasons,
            answer: row.answer
          });
        }
      }
      const categoryCount = byCategory.get(row.category) ?? { total: 0, bugs: 0 };
      categoryCount.total += 1;
      if (row.status === 'BUG') categoryCount.bugs += 1;
      byCategory.set(row.category, categoryCount);

      csvBuffer.push(`${csvRowLine(row)}\n`);
      jsonBuffer.push(`${row.no === 1 ? '' : ',\n'}${JSON.stringify(row)}`);
      if (test.no % 500 === 0) await flushBuffers();

      if (test.no % 1000 === 0) {
        const elapsedSeconds = Math.max(1, Math.round((Date.now() - started) / 1000));
        console.log(`Answered ${test.no}/${cases.length} (${Math.round(test.no / elapsedSeconds)}/sec)`);
      }
    }
  } finally {
    await flushBuffers();
    await jsonHandle.write('\n]\n');
    await csvHandle.close();
    await jsonHandle.close();
  }

  const completedSummary = {
    round,
    perCategory,
    limit,
    typoMutated,
    mutationApplied,
    mutationUnchanged,
    uniqueQuestions: uniqueQuestions.size,
    duplicateQuestions: total - uniqueQuestions.size,
    total,
    pass,
    bug,
    byCategory: Object.fromEntries(byCategory.entries()),
    topFailures
  };

  await fs.writeFile(
    path.join(outDir, `sunaar-self-stress-${round}-summary.json`),
    JSON.stringify(completedSummary, null, 2),
    'utf8'
  );
  return completedSummary;
}

async function withQaGoldRateFixture<T>(work: () => Promise<T>): Promise<T> {
  let completed = false;
  let result!: T;
  try {
    await withTransaction(async ({ query }) => {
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
      await query(
        `INSERT INTO bot_settings(key, value, updated_at)
         VALUES ($1, $2, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
        [
          'live_gold_rate_sanity',
          JSON.stringify({
            status: 'accepted',
            valueSanityFail: false,
            rate22ktPerGram: 12_345,
            updatedAt: fetchedAt
          })
        ]
      );
      result = await work();
      completed = true;
      throw rollbackQaFixture;
    });
  } catch (error) {
    if (error !== rollbackQaFixture) throw error;
  }
  if (!completed) throw new Error('Fast stress QA fixture transaction ended before the run completed.');
  return result;
}

try {
  await main();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await closeDb();
}
