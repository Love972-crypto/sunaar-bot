import { config } from '../config.js';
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
  const finalAnswer =
    input.mode === 'public'
      ? {
          ...answer,
          answer: normalizePublicPhoneFormatting(answer.answer)
        }
      : answer;
  const assistant = await query<{ id: string }>(
    `INSERT INTO chat_messages(session_id, role, content, citations, confidence)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [sessionId, 'assistant', finalAnswer.answer, JSON.stringify(finalAnswer.source_documents ?? []), finalAnswer.confidence]
  );

  return {
    sessionId,
    messageId: assistant.rows[0].id,
    ...finalAnswer,
    background_activity: buildBackgroundActivity({
      mode: input.mode,
      route,
      answerSource,
      confidence: finalAnswer.confidence,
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

  const leadCapture = await maybeAutoCapturePublicChatLead(input.message, input.sessionId);
  if (leadCapture) {
    return {
      answer: leadCapture,
      route: 'public_chat_auto_capture',
      answerSource: 'Public Chat Lead Capture',
      steps: [
        ...steps,
        step('lead-capture', 'Callback/escalation lead capture', 'completed', 'Name and phone were detected and saved to the leads table.'),
        step('front-door', 'Template intent guard', 'skipped', 'Lead capture confirmation was returned.'),
        step('rag', 'Vector/RAG fallback', 'skipped', 'Fallback not needed.'),
        step('format', 'Response formatted with lead reference', 'completed')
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
        step('exact-kb', 'Exact customer KB match', 'skipped', 'Template brain gets first pass for public safety routes.'),
        step('front-door', 'Template intent guard', 'completed', 'A direct public route answered this query.'),
        step('rag', 'Vector/RAG fallback', 'skipped', 'Fallback not needed.'),
        step('format', 'Response formatted with source and confidence', 'completed')
      ]
    };
  }

  const exactKb = await answerWithExactCustomerKb(input.messageForTemplate);
  if (exactKb) {
    return {
      answer: exactKb,
      route: 'exact_customer_kb',
      answerSource: 'Exact Customer KB',
      steps: [
        ...steps,
        step('exact-kb', 'Exact customer KB match', 'completed', 'Matched a verified customer-training entry after direct safety routes.'),
        step('front-door', 'Template intent guard', 'skipped', 'No direct route was selected.'),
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
  const isLowConfidenceFallback =
    rag.confidence < config.RAG_MIN_CONFIDENCE ||
    (rag.assumptions ?? []).some((assumption) => /No sufficiently relevant verified knowledge chunks/i.test(assumption));
  const ragRoute = isLowConfidenceFallback ? 'low_confidence_fallback' : 'rag_fallback';
  return {
    answer: rag,
    route: ragRoute,
    answerSource: isLowConfidenceFallback ? 'Low Confidence Fallback' : 'RAG Fallback',
    steps: [
      ...steps,
      step('exact-kb', 'Exact customer KB match', 'skipped', 'No exact KB answer was selected.'),
      step('front-door', 'Template intent guard', 'skipped', 'No direct route was selected.'),
      step('customer-kb', 'Customer KB semantic/keyword retrieval', 'skipped', 'No customer KB answer met the threshold.'),
      step(
        'rag',
        'Vector/RAG fallback',
        'completed',
        isLowConfidenceFallback
          ? 'No verified chunk met the confidence guard, so the safe fallback was returned.'
          : 'Retrieved verified chunks and applied confidence guard.'
      ),
      step('format', 'Response formatted with source and confidence', 'completed')
    ]
  };
}

async function maybeAutoCapturePublicChatLead(message: string, sessionId: string): Promise<RagAnswer | null> {
  const lead = extractLeadDetails(message);

  const result = await query<{ role: string; content: string }>(
    `SELECT role, content
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY created_at DESC
     LIMIT 8`,
    [sessionId]
  );
  const previousRows = result.rows.filter((row, index) => !(index === 0 && row.role === 'user' && row.content === message));
  const recentText = previousRows.map((row) => row.content).join('\n');
  if (!isCallbackOrEscalationContext(message, recentText)) return null;

  const languageSignal = `${message}\n${recentText}`;
  const language: 'english' | 'hinglish' | 'hindi' = /[\u0900-\u097F]/.test(languageSignal)
    ? 'hindi'
    : isHinglish(languageSignal)
      ? 'hinglish'
      : 'english';
  if (!lead.phone) {
    return hasPhoneAttempt(message) || hasLeadFollowUpWithoutPhone(message) ? leadCapturePrompt(language, 'phone') : null;
  }
  if (!lead.name) {
    return leadCapturePrompt(language, 'name');
  }

  const interestCategory = deriveLeadInterestCategory(`${message}\n${recentText}`);
  try {
    const existing = await query<{ id: string }>(
      `SELECT id
       FROM leads
       WHERE phone = $1 AND source_page = $2
       ORDER BY created_at DESC
       LIMIT 1`,
      [lead.phone, 'public_chat_auto_capture']
    );
    const existingRef = existing.rows[0]?.id?.slice(0, 8);
    if (existingRef) {
      return {
        answer:
          language === 'hindi'
            ? `आपकी callback/escalation request पहले से note है (ref #${existingRef}). Direct callback के लिए WhatsApp/call करें: +91 7028970289. Complaint/escalation के लिए CRM Helpline 8968827022.`
            : language === 'hinglish'
            ? `Aapki callback/escalation request pehle se note hai (ref #${existingRef}). Direct callback ke liye WhatsApp/call: +91 7028970289. Complaint/escalation ke liye CRM Helpline 8968827022.`
            : `Your callback/escalation request is already logged (ref #${existingRef}). For direct callback, call/WhatsApp +91 7028970289. For complaint/escalation, call CRM Helpline 8968827022.`,
        source_documents: [],
        confidence: 0.94,
        assumptions: [],
        lead_capture_required: false,
        whatsapp_handoff_available: true,
        callback_requested: true,
        escalation_required: interestCategory === 'complaint/escalation',
        frustration_detected: interestCategory === 'complaint/escalation'
      };
    }

    const insert = await query<{ id: string }>(
      `INSERT INTO leads(name, phone, city, interest_category, message, source_page, consent_flag)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id`,
      [
        lead.name,
        lead.phone,
        lead.city,
        interestCategory,
        message.slice(0, 2000),
        'public_chat_auto_capture',
        true
      ]
    );
    const ref = insert.rows[0]?.id?.slice(0, 8) ?? 'saved';
    return {
      answer:
        language === 'hindi'
          ? `आपकी request note कर ली गई है (ref #${ref}). Sunaar team आपकी details देख पाएगी। Direct callback के लिए WhatsApp/call करें: +91 7028970289. Complaint/escalation के लिए CRM Helpline 8968827022.`
          : language === 'hinglish'
          ? `Aapki request note kar li gayi hai (ref #${ref}). Sunaar team aapke details dekh paayegi. Direct callback ke liye WhatsApp/call: +91 7028970289. Complaint/escalation ke liye CRM Helpline 8968827022.`
          : `Your request has been logged (ref #${ref}). The Sunaar team can see your details. For direct callback, call/WhatsApp +91 7028970289. For complaint/escalation, call CRM Helpline 8968827022.`,
      source_documents: [],
      confidence: 0.95,
      assumptions: [],
      lead_capture_required: false,
      whatsapp_handoff_available: true,
      callback_requested: true,
      escalation_required: interestCategory === 'complaint/escalation',
      frustration_detected: interestCategory === 'complaint/escalation'
    };
  } catch {
    return {
      answer:
        language === 'hindi'
          ? 'Details save नहीं हो पाईं, इसलिए मैं capture confirm नहीं करूँगा। Callback के लिए direct call/WhatsApp करें: +91 7028970289. Complaint/escalation के लिए CRM Helpline 8968827022.'
          : language === 'hinglish'
          ? 'Details save nahi ho paayi, isliye main capture confirm nahi karunga. Callback ke liye direct call/WhatsApp karein: +91 7028970289. Complaint/escalation ke liye CRM Helpline 8968827022.'
          : 'I could not save the details, so I will not confirm capture. For callback, please call/WhatsApp +91 7028970289. For complaint/escalation, call CRM Helpline 8968827022.',
      source_documents: [],
      confidence: 0.82,
      assumptions: [],
      lead_capture_required: true,
      whatsapp_handoff_available: true,
      callback_requested: true,
      escalation_required: false,
      frustration_detected: false
    };
  }
}

function leadCapturePrompt(language: 'english' | 'hinglish' | 'hindi', missing: 'name' | 'phone'): RagAnswer {
  const answer =
    missing === 'phone'
      ? language === 'hindi'
        ? `Valid phone number नहीं मिला। Callback/escalation request save करने के लिए 10 digit contact number share करें। Direct call/WhatsApp करें: +91 7028970289. Complaint/escalation के लिए CRM Helpline 8968827022.`
        : language === 'hinglish'
        ? `Phone number valid format me nahi mila. Callback/escalation request save karne ke liye 10 digit contact number share kar dein. Direct call/WhatsApp: +91 7028970289. Complaint/escalation ke liye CRM Helpline 8968827022.`
        : `I could not read a valid phone number. To save the callback/escalation request, please share a valid 10-digit contact number. Direct call/WhatsApp: +91 7028970289. For complaint/escalation, CRM Helpline 8968827022.`
      : language === 'hindi'
        ? `Phone number मिल गया। Callback/escalation request save करने के लिए अपना नाम भी share करें। Direct call/WhatsApp करें: +91 7028970289. Complaint/escalation के लिए CRM Helpline 8968827022.`
        : language === 'hinglish'
        ? `Phone number mil gaya. Callback/escalation request save karne ke liye apna naam bhi share kar dein. Direct call/WhatsApp: +91 7028970289. Complaint/escalation ke liye CRM Helpline 8968827022.`
        : `I have the phone number. To save the callback/escalation request, please share your name as well. Direct call/WhatsApp: +91 7028970289. For complaint/escalation, CRM Helpline 8968827022.`;
  return {
    answer,
    source_documents: [],
    confidence: 0.9,
    assumptions: [],
    lead_capture_required: true,
    whatsapp_handoff_available: true,
    callback_requested: true,
    escalation_required: false,
    frustration_detected: false
  };
}

function extractLeadDetails(message: string) {
  const phone = extractPhone(message);
  return {
    phone,
    name: phone ? extractLeadName(message, phone) : null,
    city: extractLeadCity(message)
  };
}

function hasPhoneAttempt(message: string) {
  return /\b(phone|mobile|number|contact)\b/i.test(message) && /\d{4,}/.test(message);
}

function hasLeadFollowUpWithoutPhone(message: string) {
  return /(?:\b(mera naam|my name is|i am|main|mai|city\s+[a-z][a-z ]{1,30}|from\s+[a-z][a-z ]{1,30})\b|मेरा\s+नाम|मैं\s+[\p{L}])/iu.test(
    message
  );
}

function extractPhone(message: string) {
  const match = message.match(/(?:\+?91[-\s]?)?[6-9](?:[\s-]?\d){9}\b/);
  if (!match) return null;
  return match[0].replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
}

function extractLeadName(message: string, phone: string) {
  const phonePattern = /(?:\+?91[-\s]?)?[6-9](?:[\s-]?\d){9}\b/;
  const phoneMatch = message.match(phonePattern);
  const withoutPhone = message.replace(new RegExp(phone.split('').join('[\\s-]?')), ' ');
  const explicit = withoutPhone.match(
    /(?:\b(?:mera naam|my name is|i am|main|mai)\b|मेरा\s+नाम|मैं)\s+([\p{L}][\p{L}\s.'-]{1,60}?)(?=\s*(?:hai|hu|hoon|है|हूँ|हूं|,|\.|phone|number|mobile|city|from|se|$))/iu
  );
  const beforePhone = phoneMatch?.index ? message.slice(0, phoneMatch.index) : '';
  const fallback = beforePhone
    .replace(/\b(?:phone|number|mobile|contact|mera|my|name|naam|is|main|mai)\b/gi, ' ')
    .match(/([\p{L}][\p{L}\s.'-]{1,40})$/iu)?.[1];
  const candidate = explicit?.[1] ?? fallback;
  if (!candidate) return null;
  const cleaned = candidate
    .replace(/\b(?:phone|number|mobile|city|from|callback|call|urgent|complaint|manager|senior|naam|mera|my|name|is|main|mai)\b/gi, ' ')
    .replace(/(?:फोन|नंबर|मोबाइल|शहर|नाम|मेरा|मैं|है|हूँ|हूं)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2 || cleaned.split(/\s+/).length > 4) return null;
  return cleaned;
}

function extractLeadCity(message: string) {
  const explicit = message.match(/\b(?:city|from|se|showroom)\s*[:\-]?\s*([a-zA-Z ]{2,40})(?=,|\.|phone|number|mobile|requirement|$)/i);
  const city = explicit?.[1]?.replace(/\s+/g, ' ').trim();
  return city && city.length <= 40 ? city : null;
}

function isCallbackOrEscalationContext(currentMessage: string, recentText: string) {
  const combined = `${currentMessage}\n${recentText}`.toLowerCase();
  return /\b(callback|call back|call me|mujhe call|call karo|phone karo|urgent|human se baat|live agent|senior|manager|owner|supervisor|complaint|escalation|crm helpline|false promise|jhootha|commitment|dhokha|response nahi|no response|reply nahi|call nahi|delay|frustrated|gussa|naraz|pareshan)\b/i.test(
    combined
  );
}

function deriveLeadInterestCategory(text: string) {
  const lower = text.toLowerCase();
  if (/\b(senior|manager|complaint|escalation|false promise|jhootha|commitment|dhokha|response nahi|no response|reply nahi|call nahi|delay|frustrated|gussa|naraz|pareshan)\b/.test(lower)) {
    return 'complaint/escalation';
  }
  if (/\b(old gold|purana sona|exchange|melt|karatmeter)\b/.test(lower)) return 'old gold exchange';
  if (/\b(kitty|bhandhan|monthly savings|lucky draw)\b/.test(lower)) return 'kitty scheme';
  if (/\b(showroom|visit|appointment|location|nearest)\b/.test(lower)) return 'showroom visit';
  if (/\b(price|rate|amount|estimate|chain|ring|jewellery|jewelry)\b/.test(lower)) return 'jewellery enquiry';
  return 'callback request';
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
  const contextualSmallTalk = await rewriteRepeatedSmallTalkWithRecentContext(message, sessionId);
  if (contextualSmallTalk) return contextualSmallTalk;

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

async function rewriteRepeatedSmallTalkWithRecentContext(message: string, sessionId: string) {
  if (!isWaitingSmallTalk(message)) return null;

  const result = await query<{ role: string; content: string }>(
    `SELECT role, content
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY created_at DESC
     LIMIT 8`,
    [sessionId]
  );
  const recentText = result.rows.map((row) => row.content).join('\n').toLowerCase();
  if (!recentText.trim()) return null;

  if (/\b(frustrated|ignored|no response|reply nahi|call nahi|callback nahi|false promise|complaint|urgent|emergency|wait kar)\b/i.test(recentText)) {
    return 'urgent callback request for unresolved customer support issue';
  }
  if (/\b(old gold|purana sona|purane sone|exchange|melt|karatmeter|evaluation)\b/i.test(recentText)) {
    return isHinglish(message) ? 'old gold exchange ke liye callback chahiye' : 'callback request for old gold exchange';
  }
  if (/\b(kitty|bhandhan|monthly savings|lucky draw)\b/i.test(recentText)) {
    return isHinglish(message) ? 'kitty scheme ke liye callback chahiye' : 'callback request for kitty scheme';
  }
  if (/\b(gold rate|sone ka rate|price|amount|estimate|chain|ring|bangle|bracelet|kada|necklace|jewellery|jewelry)\b/i.test(recentText)) {
    return isHinglish(message) ? 'jewellery price aur showroom visit ke liye callback chahiye' : 'callback request for jewellery price and showroom visit';
  }
  if (/\b(showroom|store|visit|location|address|nearest|pincode)\b/i.test(recentText)) {
    return isHinglish(message) ? 'showroom visit ke liye callback chahiye' : 'callback request for showroom visit';
  }
  return null;
}

function isWaitingSmallTalk(message: string) {
  const cleaned = message
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/^(?:please|pls|mujhe|can you tell me|tell me)\s+/, '')
    .replace(/\s+(?:abhi|please|pls|batao|detail|details|detail me)$/, '')
    .trim();
  return /^(hi|hii|hiii|hello|hello ji|hey|heyy|hyy|gm|good morning|ok|okk|okkk|okay|theek hai|thik hai)$/.test(cleaned);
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
  return /\b(ji|abhi|muj|mujhe|mujko|mujhko|mera|naam|aur|mein|me|kya|hai|hain|ka|ki|ke|se|chahiye|karwa|karwa do|karvao|karo|tha|thi|kiya|jhootha|vaada|wada|rude tha|staff rude|kitna|kitni|kitne|padega|padegi|milega|milegi|phone|number|city|baat|call)\b/i.test(
    message
  );
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : String(value);
}

function normalizePublicPhoneFormatting(answer: string) {
  const phoneMap: Record<string, string> = {
    '7028970289': '+91 70289 70289',
    '8968827022': '+91 89688 27022',
    '8699777022': '+91 86997 77022',
    '9056555022': '+91 90565 55022',
    '9056904615': '+91 90569 04615',
    '9875929296': '+91 98759 29296',
    '9056905222': '+91 90569 05222'
  };
  let normalized = answer;
  for (const [digits, formatted] of Object.entries(phoneMap)) {
    const pattern = new RegExp(`(?:\\+?91[-\\s]?)?${digits.slice(0, 5)}[-\\s]?${digits.slice(5)}\\b`, 'g');
    normalized = normalized.replace(pattern, formatted);
  }
  return normalized;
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
    callback_requested: answer.callback_requested,
    escalation_required: answer.escalation_required,
    needs_city_or_pincode: answer.needs_city_or_pincode,
    frustration_detected: answer.frustration_detected,
    source_documents: answer.source_documents,
    confidence: answer.confidence,
    background_activity: answer.background_activity
  };
}
