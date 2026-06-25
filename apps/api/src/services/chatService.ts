import { query } from '../db.js';
import type { AuthUser, BackgroundActivityStep, RagAnswer } from '../types.js';
import { answerWithCustomerKb, answerWithExactCustomerKb } from './customerKbService.js';
import { publicFrontDoorAnswer } from './publicIntentService.js';
import { answerWithRag } from './ragService.js';

export async function handleChat(input: {
  message: string;
  mode: 'public' | 'internal';
  user?: AuthUser;
  sessionId?: string;
}) {
  const startedAt = new Date();
  const startedMs = Date.now();
  const sessionId = await ensureSession(input.mode, input.user?.id, input.sessionId, input.message);
  const messageForTemplate =
    input.mode === 'public' ? await rewritePublicTemplateFollowUp(input.message, sessionId) : input.message;
  const messageForAnswer =
    input.mode === 'public' ? await rewriteWithRecentContext(messageForTemplate, sessionId) : input.message;
  await query('INSERT INTO chat_messages(session_id, role, content) VALUES ($1, $2, $3)', [
    sessionId,
    'user',
    input.message
  ]);

  const { answer, route, answerSource, steps } =
    input.mode === 'public'
      ? await answerPublicWithTrace({
          message: input.message,
          mode: 'public',
          sessionId,
          messageForTemplate,
          messageForAnswer
        })
      : {
          answer: await answerWithRag(input),
          route: 'internal_rag',
          answerSource: 'Internal RAG',
          steps: internalActivitySteps(input.message)
        };
  const assistant = await query<{ id: string }>(
    `INSERT INTO chat_messages(session_id, role, content, citations, confidence)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [sessionId, 'assistant', answer.answer, JSON.stringify(answer.source_documents ?? []), answer.confidence]
  );

  return {
    sessionId,
    messageId: assistant.rows[0].id,
    ...answer,
    background_activity: buildBackgroundActivity({
      mode: input.mode,
      route,
      answerSource,
      confidence: answer.confidence,
      startedAt,
      startedMs,
      steps
    })
  };
}

async function answerPublicWithTrace(input: {
  message: string;
  mode: 'public';
  sessionId: string;
  messageForTemplate: string;
  messageForAnswer: string;
}) {
  const steps: BackgroundActivityStep[] = [
    {
      id: 'receive',
      label: 'Question received',
      status: 'completed',
      detail: input.message.slice(0, 140)
    },
    {
      id: 'session',
      label: 'Session and recent context checked',
      status: 'completed',
      detail: input.messageForTemplate !== input.message ? 'Follow-up was rewritten for a clearer branch or item question.' : 'No follow-up rewrite needed.'
    },
    {
      id: 'language',
      label: 'Language and entities detected',
      status: 'completed',
      detail: input.messageForAnswer !== input.messageForTemplate ? 'Recent chat context was attached for resolution.' : 'Standalone query detected.'
    }
  ];

  const exactKb = await answerWithExactCustomerKb(input.messageForTemplate);
  if (exactKb) {
    return {
      answer: exactKb,
      route: 'exact_customer_kb',
      answerSource: 'Exact Customer KB',
      steps: [
        ...steps,
        step('exact-kb', 'Exact customer KB match', 'completed', 'Matched a verified customer-training entry.'),
        step('front-door', 'Template intent guard', 'skipped', 'Exact KB already produced the answer.'),
        step('rag', 'Vector/RAG fallback', 'skipped', 'Fallback not needed.'),
        step('format', 'Response formatted with source and confidence', 'completed')
      ]
    };
  }

  const frontDoor = await publicFrontDoorAnswer(input.messageForTemplate);
  if (frontDoor) {
    return {
      answer: frontDoor,
      route: 'public_template_brain',
      answerSource: 'Template Brain',
      steps: [
        ...steps,
        step('exact-kb', 'Exact customer KB match', 'skipped', 'No exact KB answer was selected.'),
        step('front-door', 'Template intent guard', 'completed', 'A direct public route answered this query.'),
        step('rag', 'Vector/RAG fallback', 'skipped', 'Fallback not needed.'),
        step('format', 'Response formatted with source and confidence', 'completed')
      ]
    };
  }

  const customerKb = await answerWithCustomerKb(input.messageForAnswer);
  if (customerKb) {
    return {
      answer: customerKb,
      route: 'customer_kb_hybrid',
      answerSource: 'Customer KB Hybrid Retrieval',
      steps: [
        ...steps,
        step('exact-kb', 'Exact customer KB match', 'skipped', 'No exact KB answer was selected.'),
        step('front-door', 'Template intent guard', 'skipped', 'No direct route was selected.'),
        step('customer-kb', 'Customer KB semantic/keyword retrieval', 'completed', 'Verified customer KB produced the answer.'),
        step('rag', 'Vector/RAG fallback', 'skipped', 'Fallback not needed.'),
        step('format', 'Response formatted with source and confidence', 'completed')
      ]
    };
  }

  const rag = await answerWithRag({ ...input, message: input.messageForAnswer, sessionId: input.sessionId });
  return {
    answer: rag,
    route: 'rag_fallback',
    answerSource: 'RAG Fallback',
    steps: [
      ...steps,
      step('exact-kb', 'Exact customer KB match', 'skipped', 'No exact KB answer was selected.'),
      step('front-door', 'Template intent guard', 'skipped', 'No direct route was selected.'),
      step('customer-kb', 'Customer KB semantic/keyword retrieval', 'skipped', 'No customer KB answer met the threshold.'),
      step('rag', 'Vector/RAG fallback', 'completed', 'Retrieved verified chunks and applied confidence guard.'),
      step('format', 'Response formatted with source and confidence', 'completed')
    ]
  };
}

function step(
  id: string,
  label: string,
  status: BackgroundActivityStep['status'],
  detail?: string
): BackgroundActivityStep {
  return { id, label, status, ...(detail ? { detail } : {}) };
}

function internalActivitySteps(message: string): BackgroundActivityStep[] {
  return [
    { id: 'receive', label: 'Internal question received', status: 'completed', detail: message.slice(0, 140) },
    { id: 'access', label: 'User role and access level checked', status: 'completed' },
    { id: 'rag', label: 'Internal RAG retrieval', status: 'completed', detail: 'Searched allowed knowledge for the logged-in user.' },
    { id: 'format', label: 'Answer saved with citations and confidence', status: 'completed' }
  ];
}

function buildBackgroundActivity(input: {
  mode: 'public' | 'internal';
  route: string;
  answerSource: string;
  confidence: number;
  startedAt: Date;
  startedMs: number;
  steps: BackgroundActivityStep[];
}) {
  const finishedAt = new Date();
  return {
    mode: input.mode,
    route: input.route,
    answer_source: input.answerSource,
    confidence: input.confidence,
    started_at: input.startedAt.toISOString(),
    finished_at: finishedAt.toISOString(),
    elapsed_ms: Date.now() - input.startedMs,
    steps: input.steps
  };
}

async function rewriteWithRecentContext(message: string, sessionId: string) {
  if (!needsContext(message)) return message;
  const result = await query<{ role: string; content: string }>(
    `SELECT role, content
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY created_at DESC
     LIMIT 4`,
    [sessionId]
  );
  const context = result.rows
    .reverse()
    .map((row) => `${row.role}: ${row.content}`)
    .join('\n');
  return context ? `${message}\n\nRecent chat context:\n${context}` : message;
}

export async function rewritePublicTemplateFollowUp(message: string, sessionId: string) {
  const branchCorrection = rewriteBranchCorrectionFollowUp(message);
  if (branchCorrection) return branchCorrection;
  if (isNotSoldMetalText(message)) return message;

  const purityKt = parsePurityKt(message);
  const grams = parseGrams(message);
  const hasItem = Boolean(parseItem(message));
  const hasGoldWord = /\b(gold|sona|sone|pure gold|pure sona|khara sona|916|750|585|999)\b/i.test(message);
  const hasPriceIntent = /\b(price|amount|estimate|approx|rough|rate|value|cost|how much|tell me price|tax|gst|final|total|kitna|kitni|kitne|padega|padegi|milega|milegi|leni|lena|buy)\b/i.test(message);
  const needsGoldContext =
    (purityKt && !grams && !hasItem && isPurityFollowUp(message)) ||
    (grams && !hasItem && isWeightFollowUp(message));
  if (!needsGoldContext) {
    if (grams && !purityKt && !hasItem && (hasGoldWord || hasPriceIntent)) {
      const asksTaxFinal = /\b(gst|tax|final|total|with tax|with gst|sath|saath)\b/i.test(message);
      if (isHinglish(message)) {
        return asksTaxFinal
          ? `${formatNumber(grams)} gram sone ki jewellery ka final price GST ke sath?`
          : `${formatNumber(grams)} gram sone ki jewellery ka price?`;
      }
      return asksTaxFinal
        ? `${formatNumber(grams)} gram gold jewellery final price with GST?`
        : `${formatNumber(grams)} gram gold jewellery price?`;
    }
    return message;
  }

  const result = await query<{ role: string; content: string }>(
    `SELECT role, content
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY created_at DESC
     LIMIT 8`,
    [sessionId]
  );
  const previousGoldContext = result.rows
    .map((row) => parseGoldEstimateContext(row.content))
    .find((context): context is { grams: number; item: string } => Boolean(context));

  if (!previousGoldContext) return message;
  const gramsText = formatNumber(grams ?? previousGoldContext.grams);
  const purityText = purityKt ? `${purityKt}kt ` : '';
  return isHinglish(message)
    ? `${gramsText} gram ${purityText}${previousGoldContext.item} kitne ki padegi?`
    : `${gramsText} gram ${purityText}${previousGoldContext.item} price?`;
}

function isNotSoldMetalText(message: string) {
  return /\b(silver|chandi|chaandi|platinum|platinum gold|white gold|whitegold|white-gold|safed sona|safed gold)\b/i.test(
    message
  );
}

function rewriteBranchCorrectionFollowUp(message: string) {
  const normalized = message.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ');
  const branch = parseBranch(normalized);
  if (!branch) return null;
  const isCorrection = /\b(i asked|asked|ask|sirf|only|just|maine|bola|pucha|poocha|not all|same branch)\b/.test(normalized);
  if (!isCorrection) return null;
  const asksTiming = /\b(timing|timings|time|hours|open|opening|close|closing|closed|sunday|holiday)\b/.test(normalized);
  return asksTiming ? `${branch} showroom timing` : `${branch} showroom details`;
}

function parseBranch(message: string) {
  if (/\b(chandigarh|sector 22|22d)\b/.test(message)) return 'Chandigarh';
  if (/\b(manimajra|nac)\b/.test(message)) return 'Manimajra';
  if (/\b(panchkula)\b/.test(message)) return 'Panchkula';
  if (/\b(lajpat)\b/.test(message)) return 'Lajpat Nagar';
  if (/\b(rajouri)\b/.test(message)) return 'Rajouri Garden';
  if (/\b(pitampura|pittampura)\b/.test(message)) return 'Pitampura';
  return null;
}

function parseGoldEstimateContext(message: string) {
  const grams = parseGrams(message);
  if (!grams) return null;
  const item = parseItem(message) ?? 'gold jewellery';
  const lower = message.toLowerCase();
  const hasGoldContext = /\b(gold|sona|sone|916|750|585|999|chain|ring|bracelet|bangle|bangles|kada|bali|chudi|haar|necklace|pendant|earring|earrings|mangalsutra|tops|studs|jhumka|jhumke|nosepin|anklet|payal|locket|choker|kangan|jewellery|jewelry)\b/.test(lower);
  const hasPriceIntent = /\b(price|amount|estimate|approx|rough|rate|value|cost|tax|gst|final|total|kitna|kitni|kitne|padega|padegi|milega|milegi|leni|lena|buy)\b/.test(lower);
  return hasGoldContext && hasPriceIntent ? { grams, item } : null;
}

function isPurityFollowUp(message: string) {
  return /\b(aur|or|and|mein|me|same|what about|usme|isme|then|instead|batao|ka batao)\b/i.test(message) || /^\s*(14|18|22|24)\s*(?:k|kt|ct|karat|carat)\s*\??\s*$/i.test(message);
}

function isWeightFollowUp(message: string) {
  return /\b(nahi|nahin|instead|same|aur|or|and|change|badal|batao|me|mein)\b/i.test(message);
}

function parsePurityKt(message: string) {
  const lower = message.toLowerCase();
  const match = lower.match(/\b(14|18|22|24)\s*(?:k|kt|ct|karat|carat)\b/);
  if (match) return Number(match[1]);
  if (/\b(pure gold|pure sona|khara sona|999|999 gold)\b/.test(lower)) return 24;
  if (/\b916\b(?!\s*(?:g|gm|gram|grams|grm|grms)\b)/.test(lower)) return 22;
  if (/\b750\b(?!\s*(?:g|gm|gram|grams|grm|grms)\b)/.test(lower)) return 18;
  if (/\b585\b(?!\s*(?:g|gm|gram|grams|grm|grms)\b)/.test(lower)) return 14;
  return null;
}

function parseGrams(message: string) {
  const match = message.toLowerCase().match(/\b(\d+(?:\.\d+)?)\s*(?:g|gm|gram|grams|grm|grms)\b/);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 && value <= 1000 ? value : null;
}

function parseItem(message: string) {
  const match = message.toLowerCase().match(/\b(chain|ring|bracelet|bangle|bangles|kada|bali|chudi|haar|necklace|pendant|earring|earrings|mangalsutra|tops|studs|jhumka|jhumke|nosepin|anklet|payal|locket|choker|kangan|jewellery|jewelry)\b/);
  return match?.[1] ?? null;
}

function isHinglish(message: string) {
  return /\b(aur|mein|me|kya|hai|hain|ka|ki|ke|kitna|kitni|kitne|padega|padegi|milega|milegi)\b/i.test(message);
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : String(value);
}

function needsContext(message: string) {
  if (isStandaloneLocationQuery(message)) return false;
  return /\b(ye|yeh|is|iska|iski|iss|us|uska|uski|doosra|dusra|second|that|this|it|its|price|number|address)\b/i.test(
    message
  );
}

function isStandaloneLocationQuery(message: string) {
  const normalized = romanizeKnownLocationTerms(message.toLowerCase()).replace(/[^a-z0-9 ]+/g, ' ');
  const hasLocation = /\b(delhi|dilli|chandigarh|manimajra|nac|lajpat|rajouri|pitampura|pittampura|mohali|noida|gurgaon|gurugram)\b/.test(
    normalized
  );
  const asksLocation = /\b(showroom|showrooms|store|stores|kaha|kahan|where|location|locations|address|detail|details)\b/.test(
    normalized
  );
  return hasLocation && asksLocation;
}

function romanizeKnownLocationTerms(text: string) {
  return text
    .replace(/दिल्ली|दिल्लि/g, ' delhi ')
    .replace(/चंडीगढ़|चंडीगढ़|चण्डीगढ़|चण्डीगढ़/g, ' chandigarh ')
    .replace(/मणिमाजरा|मनिमाजरा/g, ' manimajra ')
    .replace(/लाजपत/g, ' lajpat ')
    .replace(/राजौरी/g, ' rajouri ')
    .replace(/पीतमपुरा|पितमपुरा/g, ' pitampura ');
}

async function ensureSession(mode: 'public' | 'internal', userId: string | undefined, sessionId: string | undefined, titleSeed: string) {
  if (sessionId) {
    const result = await query<{ id: string }>('SELECT id FROM chat_sessions WHERE id = $1 AND mode = $2', [sessionId, mode]);
    if (result.rows[0]) return result.rows[0].id;
  }

  const title = titleSeed.slice(0, 80);
  const result = await query<{ id: string }>(
    'INSERT INTO chat_sessions(user_id, mode, title) VALUES ($1, $2, $3) RETURNING id',
    [userId ?? null, mode, title]
  );
  return result.rows[0].id;
}

export function publicResponse(answer: RagAnswer & { sessionId: string; messageId: string }) {
  return {
    sessionId: answer.sessionId,
    messageId: answer.messageId,
    answer: answer.answer,
    suggested_questions: answer.suggested_questions,
    lead_capture_required: answer.lead_capture_required,
    whatsapp_handoff_available: answer.whatsapp_handoff_available,
    source_documents: answer.source_documents,
    confidence: answer.confidence,
    background_activity: answer.background_activity
  };
}
