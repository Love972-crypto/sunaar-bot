import { config } from '../config.js';
import { query } from '../db.js';
import type { AuthUser, RagAnswer, RetrievedChunk } from '../types.js';
import { generateChatCompletion, generateDeterministicChatCompletion } from './llmService.js';
import { publicLowConfidenceAnswer, publicSuggestedQuestions } from './publicIntentService.js';
import { retrieveChunks } from './retrievalService.js';

const missingDataAnswer = 'I do not have enough verified company data to answer this accurately.';

export async function answerWithRag(input: {
  message: string;
  mode: 'public' | 'internal';
  user?: AuthUser;
  sessionId?: string;
}) {
  const chunks = await retrieveChunks({ queryText: input.message, mode: input.mode, user: input.user });
  const confidence = calculateConfidence(input.message, chunks);
  const citations = chunks.slice(0, 5).map((chunk) => ({
    document_id: chunk.documentId,
    chunk_id: chunk.id,
    source_file_name: chunk.sourceFileName,
    document_category: chunk.documentCategory,
    page_number: chunk.pageNumber,
    row_number: chunk.rowNumber
  }));

  if (chunks.length === 0 || !Number.isFinite(confidence) || confidence < config.RAG_MIN_CONFIDENCE) {
    return formatAnswer(input.mode, input.mode === 'public' ? publicLowConfidenceAnswer(input.message) : missingDataAnswer, [], confidence, [
      'No sufficiently relevant verified knowledge chunks were retrieved.'
    ]);
  }

  const systemPrompt = await getSystemPrompt();
  const context = buildContext(chunks);
  const messages = [
    { role: 'system', content: systemPrompt },
    {
      role: 'system',
      content: `Mode: ${input.mode}. Use only the verified context below. If the answer is not in context, say: "${missingDataAnswer}".

${context}`
    },
    { role: 'user', content: input.message }
  ] as const;
  const raw =
    config.RAG_ANSWER_MODE === 'llm'
      ? await generateChatCompletion([...messages])
      : generateDeterministicChatCompletion([...messages]);

  const safeAnswer = raw.includes('Based on the verified') || raw.includes(missingDataAnswer) ? raw : raw.trim();
  return formatAnswer(input.mode, safeAnswer || missingDataAnswer, citations, confidence, []);
}

export function calculateConfidence(queryText: string, chunks: RetrievedChunk[]) {
  if (!chunks.length) return 0;
  const topChunk = [...chunks].sort((a, b) => b.score - a.score)[0];
  const top = Math.max(...chunks.map((chunk) => chunk.score));
  const lexical = answerLexicalOverlap(queryText, topChunk.content);
  const strongBusinessMatch = hasStrongBusinessMatch(queryText, topChunk.content);

  let cap = 0.88;
  if (lexical >= 0.72 || strongBusinessMatch) cap = 0.97;
  else if (lexical >= 0.5) cap = 0.82;
  else if (lexical >= 0.3) cap = 0.62;
  else cap = 0.18;

  const value = Math.max(0, Math.min(cap, Number(Math.min(top, 0.99).toFixed(3))));
  return Number.isFinite(value) ? value : 0;
}

function buildContext(chunks: RetrievedChunk[]) {
  return chunks
    .map(
      (chunk, index) =>
        `Source ${index + 1}: ${chunk.sourceFileName} | ${chunk.documentCategory} | ${chunk.businessArea} | score ${chunk.score.toFixed(3)}
${chunk.content}`
    )
    .join('\n\n---\n\n');
}

async function getSystemPrompt() {
  const result = await query<{ value: string | { text: string } }>('SELECT value FROM bot_settings WHERE key = $1', ['system_prompt']);
  const raw = result.rows[0]?.value;
  const fallback = 'You are Sunaar Bot. Use verified company context only.';
  if (!raw) return fallback;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return parsed?.text ?? fallback;
  } catch {
    return fallback;
  }
}

function formatAnswer(
  mode: 'public' | 'internal',
  answer: string,
  citations: RagAnswer['source_documents'],
  confidence: number,
  assumptions: string[]
): RagAnswer {
  if (mode === 'public') {
    return {
      answer,
      source_documents: citations,
      confidence,
      assumptions,
      suggested_questions: [
        ...publicSuggestedQuestions()
      ],
      lead_capture_required: shouldCaptureLead(answer),
      whatsapp_handoff_available: true
    };
  }

  return {
    answer,
    key_points: answer
      .split(/[.\n]/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 4),
    source_documents: citations,
    confidence,
    assumptions,
    recommended_next_action:
      confidence >= config.RAG_MIN_CONFIDENCE
        ? 'Review the cited sources before using this for customer or management action.'
        : 'Upload verified company data for this topic and ask again.'
  };
}

function shouldCaptureLead(answer: string) {
  const lower = answer.toLowerCase();
  return lower.includes('appointment') || lower.includes('visit') || lower.includes('quotation') || lower.includes('contact');
}

function answerLexicalOverlap(queryText: string, content: string) {
  const terms = importantConfidenceTerms(queryText);
  if (!terms.length) return 0;
  const lower = content.toLowerCase();
  const matches = terms.filter((term) => lower.includes(term)).length;
  return matches / terms.length;
}

function hasStrongBusinessMatch(queryText: string, content: string) {
  const query = queryText.toLowerCase();
  const lower = content.toLowerCase();
  return (
    /\b(making|charge|charges|0|zero)\b/.test(query) && /0\s*% making charges/.test(lower)
  ) || (
    /\b(huid|hallmark|bis)\b/.test(query) && /\b(huid|hallmark|bis)\b/.test(lower)
  ) || (
    /\b(exchange|purana|old gold)\b/.test(query) && /\b(exchange|old gold|purana)\b/.test(lower)
  ) || (
    /\b(showroom|store|branch|address|phone|location)\b/.test(query) && /\b(showroom|address|phone)\b/.test(lower)
  );
}

function importantConfidenceTerms(text: string) {
  return [
    ...new Set(
      (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
        .map((term) => confidenceAliases[term] ?? term)
        .filter((term) => term.length > 2 || /^\d+$/.test(term))
        .filter((term) => !genericConfidenceTerms.has(term))
    )
  ];
}

const confidenceAliases: Record<string, string> = {
  sone: 'gold',
  sona: 'gold',
  bhav: 'rate',
  daam: 'price',
  showroom: 'showroom',
  showrooms: 'showroom',
  shoroom: 'showroom',
  showrom: 'showroom',
  adress: 'address',
  addres: 'address',
  huid: 'huid',
  hallmark: 'hallmark',
  hallmarked: 'hallmark'
};

const genericConfidenceTerms = new Set([
  'sunaar',
  'mujhe',
  'muj',
  'tum',
  'aap',
  'please',
  'pls',
  'plz',
  'batao',
  'btao',
  'detail',
  'details',
  'kya',
  'hai',
  'ka',
  'ki',
  'ke',
  'and',
  'the',
  'for',
  'what',
  'where',
  'tell',
  'give',
  'show'
]);
