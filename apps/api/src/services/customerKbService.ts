import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { config } from '../config.js';
import type { RagAnswer } from '../types.js';
import { resolveProjectPath } from '../utils/paths.js';
import { currentEmbeddingMetadata, embedText } from './embeddingService.js';
import { publicSuggestedQuestions } from './publicIntentService.js';

const Language = z.enum(['en', 'hi', 'hinglish']);
type KbLanguage = z.infer<typeof Language>;

const CtaSchema = z
  .object({
    type: z.string(),
    en: z.string(),
    hi: z.string(),
    hinglish: z.string()
  })
  .nullable();

const KbEntrySchema = z.object({
  id: z.string(),
  category: z.string(),
  audience: z.enum(['customer', 'both', 'staff']),
  tags: z.array(z.string()),
  questions: z.object({
    en: z.array(z.string()).min(8),
    hi: z.array(z.string()).min(8),
    hinglish: z.array(z.string()).min(8)
  }),
  answer: z.object({
    en: z.string(),
    hi: z.string(),
    hinglish: z.string()
  }),
  guardrails: z.array(z.string()),
  cta: CtaSchema,
  source: z.string()
});

const IndexSchema = z.object({
  version: z.string(),
  embedding: z.object({
    provider: z.string(),
    model: z.string(),
    dimensions: z.number()
  }),
  records: z.array(
    z.object({
      id: z.string(),
      entryId: z.string(),
      language: Language,
      question: z.string(),
      sparseText: z.string(),
      embedding: z.array(z.number())
    })
  )
});

export type CustomerKbEntry = z.infer<typeof KbEntrySchema>;
export type CustomerKbIndex = z.infer<typeof IndexSchema>;

const kbPath = resolveProjectPath('data/sunaar_kb.jsonl');
const indexPath = resolveProjectPath('data/chroma/sunaar_kb_questions.json');
const embeddingCachePath = resolveProjectPath('data/chroma/sunaar_kb_embedding_cache.json');
const forbiddenCustomerCodes = ['CHK', 'MMK', 'DLK', 'PRA', 'DRG'];

let entriesPromise: Promise<CustomerKbEntry[]> | null = null;
let indexPromise: Promise<CustomerKbIndex | null> | null = null;

export async function answerWithExactCustomerKb(message: string): Promise<RagAnswer | null> {
  const entries = await loadCustomerKbEntries();
  const normalizedMessage = normalizeExactQuestion(message);
  for (const entry of entries) {
    if (entry.audience === 'staff') continue;
    for (const language of ['en', 'hi', 'hinglish'] as const) {
      const matchIndex = entry.questions[language].findIndex(
        (question) => normalizeExactQuestion(question) === normalizedMessage
      );
      if (matchIndex === -1) continue;
      const guardedAnswer = applyCustomerGuardrails(entry.answer[language]);
      if (!guardedAnswer) return null;
      return {
        answer: guardedAnswer,
        source_documents: [
          {
            document_id: `sunaar-kb:${entry.id}`,
            chunk_id: `${entry.id}.${language}.${matchIndex + 1}`,
            source_file_name: 'data/sunaar_kb.jsonl',
            document_category: entry.category,
            page_number: null,
            row_number: null
          }
        ],
        confidence: 0.96,
        assumptions: [],
        suggested_questions: publicSuggestedQuestions(),
        lead_capture_required: Boolean(entry.cta),
        whatsapp_handoff_available: true
      };
    }
  }
  return null;
}

export async function answerWithCustomerKb(message: string): Promise<RagAnswer | null> {
  const exact = await answerWithExactCustomerKb(message);
  if (exact) return exact;

  const entries = await loadCustomerKbEntries();
  if (!entries.length) return null;
  const index = await loadCustomerKbIndex();
  if (!index) return null;

  const language = detectKbLanguage(message);
  const queryEmbedding = await embedText(message);
  const queryTokens = tokenizeSparse(message);
  const alpha = config.KB_HYBRID_ALPHA;
  const candidateRecords = index.records
    .filter((record) => record.embedding.length === queryEmbedding.length)
    .map((record) => {
      const dense = cosineSimilarity(queryEmbedding, record.embedding);
      const sparse = lexicalScore(queryTokens, tokenizeSparse(record.sparseText));
      return {
        ...record,
        dense,
        sparse,
        score: alpha * dense + (1 - alpha) * sparse
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, config.KB_TOP_K);

  const top = candidateRecords[0];
  if (!top || top.score < config.KB_MIN_CONFIDENCE) return null;
  const entry = entries.find((item) => item.id === top.entryId);
  if (!entry || entry.audience === 'staff') return null;

  const selectedAnswer = entry.answer[language];
  const guardedAnswer = applyCustomerGuardrails(selectedAnswer);
  if (!guardedAnswer) return null;

  return {
    answer: guardedAnswer,
    source_documents: [
      {
        document_id: `sunaar-kb:${entry.id}`,
        chunk_id: top.id,
        source_file_name: 'data/sunaar_kb.jsonl',
        document_category: entry.category,
        page_number: null,
        row_number: null
      }
    ],
    confidence: Math.min(0.94, Math.max(0.72, Number(top.score.toFixed(3)))),
    assumptions: [],
    suggested_questions: publicSuggestedQuestions(),
    lead_capture_required: Boolean(entry.cta),
    whatsapp_handoff_available: true
  };
}

export async function loadCustomerKbEntries() {
  entriesPromise ??= readKbEntries();
  return entriesPromise;
}

export async function loadCustomerKbIndex() {
  indexPromise ??= readKbIndex();
  return indexPromise;
}

export async function buildCustomerKbIndex() {
  const entries = await readKbEntries();
  const embeddingMetadata = currentEmbeddingMetadata();
  const embeddingCache = await readEmbeddingCache();
  const records: CustomerKbIndex['records'] = [];
  let cacheWrites = 0;
  for (const entry of entries.filter((item) => item.audience === 'customer' || item.audience === 'both')) {
    for (const language of ['en', 'hi', 'hinglish'] as const) {
      for (const [questionIndex, question] of entry.questions[language].entries()) {
        const sparseText = [question, ...entry.tags, entry.category, entry.id].join(' ');
        const embedding = await cachedEmbedText(sparseText, embeddingCache);
        cacheWrites += 1;
        if (cacheWrites % 10 === 0) await writeEmbeddingCache(embeddingCache);
        records.push({
          id: `${entry.id}.${language}.${questionIndex + 1}`,
          entryId: entry.id,
          language,
          question,
          sparseText,
          embedding
        });
      }
    }
  }
  await writeEmbeddingCache(embeddingCache);
  const index: CustomerKbIndex = {
    version: new Date().toISOString(),
    embedding: {
      provider: embeddingMetadata.embedding_provider,
      model: embeddingMetadata.embedding_model,
      dimensions: embeddingMetadata.embedding_dimensions
    },
    records
  };
  await fs.mkdir(path.dirname(indexPath), { recursive: true });
  await fs.writeFile(indexPath, JSON.stringify(index, null, 2));
  indexPromise = Promise.resolve(index);
  return index;
}

type EmbeddingCache = {
  embedding: {
    provider: string;
    model: string;
    dimensions: number;
  };
  values: Record<string, number[]>;
};

async function cachedEmbedText(text: string, cache: EmbeddingCache) {
  const key = cacheKey(text);
  const existing = cache.values[key];
  if (existing?.length === cache.embedding.dimensions) return existing;
  const embedding = await embedText(text);
  cache.values[key] = embedding;
  return embedding;
}

async function readEmbeddingCache(): Promise<EmbeddingCache> {
  const embedding = currentEmbeddingMetadata();
  try {
    const parsed = JSON.parse(await fs.readFile(embeddingCachePath, 'utf8')) as EmbeddingCache;
    if (
      parsed.embedding.provider === embedding.embedding_provider &&
      parsed.embedding.model === embedding.embedding_model &&
      parsed.embedding.dimensions === embedding.embedding_dimensions
    ) {
      return parsed;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
  }
  return {
    embedding: {
      provider: embedding.embedding_provider,
      model: embedding.embedding_model,
      dimensions: embedding.embedding_dimensions
    },
    values: {}
  };
}

async function writeEmbeddingCache(cache: EmbeddingCache) {
  await fs.mkdir(path.dirname(embeddingCachePath), { recursive: true });
  await fs.writeFile(embeddingCachePath, JSON.stringify(cache));
}

function cacheKey(text: string) {
  return text.normalize('NFKC').trim();
}

function normalizeExactQuestion(text: string) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function detectKbLanguage(text: string): KbLanguage {
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return /\b(namaste|namaskar|sat sri akal|muj|mujhe|mera|tumhara|naam|kya|kaha|kahan|kab|kaise|batao|dikhao|bhejo|hai|hain|ka|ki|ke|kis|par|ya|sab|sare|saare|kon|kaun|chahiye|kitna|kitne|kitni|milega|milegi|milenge|milte|karte|karte ho|karoge|accept karte|verify karoge|padega|padegi|karu|karein|karna|sakta|sakte|sakti|hota|hogi|banwa|alag|purana|purane|sona|sone|shaadi|shadi|gehne|madad|baat|anguthi|wali|wale|chandi|chaandi|options)\b/i.test(text)
    ? 'hinglish'
    : 'en';
}

async function readKbEntries() {
  const raw = await fs.readFile(kbPath, 'utf8');
  const parsed: CustomerKbEntry[] = [];
  for (const [lineIndex, line] of raw.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const entry = KbEntrySchema.parse(JSON.parse(line));
    validateCustomerKbEntry(entry, lineIndex + 1);
    if (entry.audience === 'customer' || entry.audience === 'both') parsed.push(entry);
  }
  return parsed;
}

async function readKbIndex() {
  try {
    const parsed = IndexSchema.parse(JSON.parse(await fs.readFile(indexPath, 'utf8')));
    const embeddingMetadata = currentEmbeddingMetadata();
    if (
      parsed.embedding.provider !== embeddingMetadata.embedding_provider ||
      parsed.embedding.model !== embeddingMetadata.embedding_model ||
      parsed.embedding.dimensions !== embeddingMetadata.embedding_dimensions
    ) {
      return null;
    }
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

function validateCustomerKbEntry(entry: CustomerKbEntry, lineNumber: number) {
  const customerText = JSON.stringify({
    questions: entry.questions,
    answer: entry.answer,
    tags: entry.tags
  });
  for (const code of forbiddenCustomerCodes) {
    if (customerText.includes(code)) {
      throw new Error(`Customer KB line ${lineNumber} leaks internal code ${code}`);
    }
  }
}

function applyCustomerGuardrails(answer: string) {
  let safe = answer;
  for (const code of forbiddenCustomerCodes) safe = safe.replaceAll(code, '[internal]');
  if (forbiddenCustomerCodes.some((code) => safe.includes(code))) return null;
  return safe;
}

function tokenizeSparse(text: string) {
  return new Set(
    (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
      .map((token) => token.trim())
      .filter((token) => token.length > 1)
  );
}

function lexicalScore(queryTokens: Set<string>, docTokens: Set<string>) {
  if (!queryTokens.size || !docTokens.size) return 0;
  let overlap = 0;
  for (const token of queryTokens) if (docTokens.has(token)) overlap += 1;
  return overlap / Math.sqrt(queryTokens.size * docTokens.size);
}

function cosineSimilarity(a: number[], b: number[]) {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index];
    normA += a[index] * a[index];
    normB += b[index] * b[index];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
