import { config } from '../config.js';
import { query } from '../db.js';
import type { AuthUser, BackgroundActivityStep, RagAnswer } from '../types.js';
import { answerWithCustomerKb, answerWithExactCustomerKb } from './customerKbService.js';
import { publicFrontDoorAnswer } from './publicIntentService.js';
import {
  detectNamedSunaarCollectionName,
  extractPublicEntities,
  resolveTemplateText,
  routePublicIntent,
  type LanguageKeyedTemplateMap
} from './publicTemplateBrain.js';
import { getCustomerLanguageProfile, normalizeMultilingualInput } from './languageService.js';
import { localizePublicAnswerForCustomer } from './publicAnswerLocalizationService.js';
import { enforcePublicSavingsSchemeTerminology } from './publicTerminologyService.js';
import { applyPublishedBusinessFactsToPublicAnswer } from './publicBusinessFactsService.js';
import { deriveNormalizedLeadIntent, normalizeLeadPhone } from './leadMetadataService.js';
import { enqueueLearningShadowTask } from './learningShadowService.js';
import { answerWithRag } from './ragService.js';
import { AppError } from '../utils/errors.js';

export type LeadSourceChannel = 'web_widget' | 'public_chat' | 'whatsapp' | 'facebook' | 'instagram';

export interface ChatChannelContext {
  sourceChannel: LeadSourceChannel;
  externalThreadId?: string | null;
  externalMessageId?: string | null;
  externalSenderId?: string | null;
  verifiedPhone?: string | null;
  verifiedProfileName?: string | null;
  channelPayload?: unknown;
}

export async function handleChat(input: {
  message: string;
  mode: 'public' | 'internal';
  user?: AuthUser;
  sessionId?: string;
  channelContext?: ChatChannelContext;
}) {
  const startedAt = new Date();
  const startedMs = Date.now();
  const sessionId = await ensureSession(input.mode, input.user?.id, input.sessionId, input.message);
  const messageForTemplate =
    input.mode === 'public' ? await rewritePublicTemplateFollowUp(input.message, sessionId) : input.message;
  const messageForAnswer =
    input.mode === 'public' ? await rewriteWithRecentContext(messageForTemplate, sessionId) : input.message;
  const userMessage = await query<{ id: string }>('INSERT INTO chat_messages(session_id, role, content) VALUES ($1, $2, $3) RETURNING id', [
    sessionId,
    'user',
    input.message
  ]);
  const userMessageId = userMessage.rows[0]?.id ?? null;

  const { answer, route, answerSource, steps } =
    input.mode === 'public'
      ? await answerPublicWithTrace({
          message: input.message,
          mode: 'public',
          sessionId,
          userMessageId,
          channelContext: input.channelContext,
          messageForTemplate,
          messageForAnswer
        })
      : {
          answer: await answerWithRag(input),
          route: 'internal_rag',
          answerSource: 'Internal RAG',
          steps: internalActivitySteps(input.message)
        };
  const formattedAnswer =
    input.mode === 'public'
      ? {
          ...answer,
          answer: normalizePublicPhoneFormatting(answer.answer)
        }
      : answer;
  const localizedAnswer =
    input.mode === 'public'
      ? enforcePublicSavingsSchemeTerminology(
          localizePublicAnswerForCustomer(
            formattedAnswer,
            publicLanguageProbeText(input.message, messageForTemplate)
          )
        )
      : formattedAnswer;
  const finalAnswer =
    input.mode === 'public'
      ? await applyPublishedBusinessFactsToPublicAnswer(localizedAnswer)
      : localizedAnswer;
  const assistant = await query<{ id: string }>(
    `INSERT INTO chat_messages(
       session_id, role, content, citations, confidence, user_message_id,
       route, resolved_intent, answer_source, customer_language,
       response_language, language_fallback_reason
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING id`,
    [
      sessionId,
      'assistant',
      finalAnswer.answer,
      JSON.stringify(finalAnswer.source_documents ?? []),
      finalAnswer.confidence,
      userMessageId,
      route,
      finalAnswer.resolved_intent,
      answerSource,
      finalAnswer.customer_language,
      finalAnswer.response_language,
      finalAnswer.language_fallback_reason
    ]
  );
  const assistantMessageId = assistant.rows[0].id;
  if (input.mode === 'public') {
    enqueueLearningShadowTask({
      assistantMessageId,
      question: input.message,
      currentRoute: finalAnswer.resolved_intent ?? route,
      answerSource,
      answerConfidence: finalAnswer.confidence,
      languageFallbackReason: finalAnswer.language_fallback_reason ?? null
    });
  }

  return {
    sessionId,
    messageId: assistantMessageId,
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
  userMessageId: string | null;
  channelContext?: ChatChannelContext;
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

  const rewrittenTemplateIntent =
    input.messageForTemplate !== input.message
      ? routePublicIntent(extractPublicEntities(input.messageForTemplate))
      : null;
  const shouldAnswerRewrittenFact = rewrittenTemplateIntent === 'custom_design';
  const leadCapture = shouldAnswerRewrittenFact
    ? null
    : await maybeAutoCapturePublicChatLead(
        input.message,
        input.sessionId,
        input.userMessageId,
        input.channelContext
      );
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

type LeadTemplateLanguage = 'english' | 'hinglish' | 'hindi';

const LeadCaptureTemplates: Record<
  | 'duplicate'
  | 'saved'
  | 'savedVisit'
  | 'savedInstagram'
  | 'saveFailed'
  | 'missingPhone'
  | 'missingPhoneEnquiry'
  | 'missingName'
  | 'missingNameEnquiry'
  | 'missingCity'
  | 'missingRequirement'
  | 'missingConsent'
  | 'consentDeclined'
  | 'consentRevoked'
  | 'noActiveConsent',
  LanguageKeyedTemplateMap
> = {
  duplicate: {
    hi: 'आपकी callback/escalation request पहले से note है (ref #{ref}). Direct callback के लिए WhatsApp/call करें: +91 7028970289. Complaint/escalation के लिए CRM Helpline 8968827022.',
    hinglish:
      'Aapki callback/escalation request pehle se note hai (ref #{ref}). Direct callback ke liye WhatsApp/call: +91 7028970289. Complaint/escalation ke liye CRM Helpline 8968827022.',
    en: 'Your callback/escalation request is already logged (ref #{ref}). For direct callback, call/WhatsApp +91 7028970289. For complaint/escalation, call CRM Helpline 8968827022.'
  },
  saved: {
    hi: 'आपकी request note कर ली गई है (ref #{ref}). Sunaar team आपकी details देख पाएगी। Direct callback के लिए WhatsApp/call करें: +91 7028970289. Complaint/escalation के लिए CRM Helpline 8968827022.',
    hinglish:
      'Aapki request note kar li gayi hai (ref #{ref}). Sunaar team aapke details dekh paayegi. Direct callback ke liye WhatsApp/call: +91 7028970289. Complaint/escalation ke liye CRM Helpline 8968827022.',
    en: 'Your request has been logged (ref #{ref}). The Sunaar team can see your details. For direct callback, call/WhatsApp +91 7028970289. For complaint/escalation, call CRM Helpline 8968827022.'
  },
  savedVisit: {
    hi: 'आपकी showroom visit request note कर ली गई है (ref #{ref}). मैंने {showroomLine}{pincodeLine}नाम और phone number note कर लिया है। Preferred visit date/time भी share कर दें, ताकि Sunaar team appointment/current availability confirm कर सके। जल्दी confirmation के लिए call/WhatsApp: +91 7028970289.',
    hinglish:
      'Aapki showroom visit request note kar li gayi hai (ref #{ref}). Maine {showroomLine}{pincodeLine}name aur phone number note kar liya hai. Preferred visit date/time bhi share kar dein, taaki Sunaar team appointment/current availability confirm kar sake. Quick confirmation ke liye call/WhatsApp: +91 7028970289.',
    en: 'Your showroom visit request has been logged (ref #{ref}). I have noted {showroomLine}{pincodeLine}your name and phone number. Please share your preferred visit date/time too, so the Sunaar team can confirm the appointment/current availability. For quick confirmation, call/WhatsApp +91 7028970289.'
  },
  savedInstagram: {
    hi: 'आपकी enquiry note कर ली गई है (ref #{ref}). Sunaar team को {requirement} requirement, {city} city/showroom और contact details मिल गए हैं। Priority: {priority}. जल्दी follow-up के लिए call/WhatsApp: +91 7028970289.',
    hinglish:
      'Aapki enquiry note kar li gayi hai (ref #{ref}). Sunaar team ko {requirement} requirement, {city} city/showroom, aur contact details mil gaye hain. Priority: {priority}. Quick follow-up ke liye call/WhatsApp: +91 7028970289.',
    en: 'Your enquiry has been logged (ref #{ref}). The Sunaar team has your {requirement} requirement, {city} city/showroom, and contact details. Priority: {priority}. For quick follow-up, call/WhatsApp +91 7028970289.'
  },
  saveFailed: {
    hi: 'Details save नहीं हो पाईं, इसलिए मैं capture confirm नहीं करूँगा। Callback के लिए direct call/WhatsApp करें: +91 7028970289. Complaint/escalation के लिए CRM Helpline 8968827022.',
    hinglish:
      'Details save nahi ho paayi, isliye main capture confirm nahi karunga. Callback ke liye direct call/WhatsApp karein: +91 7028970289. Complaint/escalation ke liye CRM Helpline 8968827022.',
    en: 'I could not save the details, so I will not confirm capture. For callback, please call/WhatsApp +91 7028970289. For complaint/escalation, call CRM Helpline 8968827022.'
  },
  missingPhone: {
    hi: 'Valid phone number नहीं मिला। Callback/escalation request save करने के लिए 10 digit contact number share करें। Direct call/WhatsApp करें: +91 7028970289. Complaint/escalation के लिए CRM Helpline 8968827022.',
    hinglish:
      'Phone number valid format me nahi mila. Callback/escalation request save karne ke liye 10 digit contact number share kar dein. Direct call/WhatsApp: +91 7028970289. Complaint/escalation ke liye CRM Helpline 8968827022.',
    en: 'I could not read a valid phone number. To save the callback/escalation request, please share a valid 10-digit contact number. Direct call/WhatsApp: +91 7028970289. For complaint/escalation, CRM Helpline 8968827022.'
  },
  missingPhoneEnquiry: {
    hi: 'Enquiry save करने के लिए valid 10-digit phone number share करें। Quick help के लिए call/WhatsApp: +91 7028970289.',
    hinglish:
      'Enquiry save karne ke liye valid 10-digit phone number share kar dein. Quick help ke liye call/WhatsApp: +91 7028970289.',
    en: 'Please share a valid 10-digit phone number to save the enquiry. For quick help, call/WhatsApp +91 7028970289.'
  },
  missingName: {
    hi: 'Phone number मिल गया। Callback/escalation request save करने के लिए अपना नाम भी share करें। Direct call/WhatsApp करें: +91 7028970289. Complaint/escalation के लिए CRM Helpline 8968827022.',
    hinglish:
      'Phone number mil gaya. Callback/escalation request save karne ke liye apna naam bhi share kar dein. Direct call/WhatsApp: +91 7028970289. Complaint/escalation ke liye CRM Helpline 8968827022.',
    en: 'I have the phone number. To save the callback/escalation request, please share your name as well. Direct call/WhatsApp: +91 7028970289. For complaint/escalation, CRM Helpline 8968827022.'
  },
  missingNameEnquiry: {
    hi: 'Phone number मिल गया। Enquiry save करने के लिए अपना नाम भी share करें।',
    hinglish: 'Phone number mil gaya. Enquiry save karne ke liye apna naam bhi share kar dein.',
    en: 'I have the phone number. Please share your name as well to save the enquiry.'
  },
  missingCity: {
    hi: 'नाम और phone number मिल गया। Enquiry save करने के लिए city या preferred showroom भी share कर दें।',
    hinglish: 'Name aur phone number mil gaya. Enquiry save karne ke liye city ya preferred showroom bhi share kar dein.',
    en: 'I have the name and phone number. To save the enquiry, please share the city or preferred showroom too.'
  },
  missingRequirement: {
    hi: 'नाम और phone number मिल गया। Enquiry save करने के लिए jewellery requirement भी बताएं - chain, ring, bridal set, diamond, old-gold exchange या visit/callback।',
    hinglish:
      'Name aur phone number mil gaya. Enquiry save karne ke liye jewellery requirement bhi bata dein - chain, ring, bridal set, diamond, old-gold exchange, ya visit/callback.',
    en: 'I have the name and phone number. To save the enquiry, please share the jewellery requirement too - chain, ring, bridal set, diamond, old-gold exchange, or visit/callback.'
  },
  missingConsent: {
    hi: 'Details mil gayi hain, lekin request save karne se pehle aapki permission zaroori hai. Kya Sunaar team is enquiry ke baare mein aapse contact kar sakti hai? Kripya haan ya nahin mein batayein.',
    hinglish:
      'Details mil gayi hain, lekin request save karne se pehle aapki permission zaroori hai. Kya Sunaar team is enquiry ke baare me aapse contact kar sakti hai? Please haan ya nahi batayein.',
    en: 'I have the details, but I need your permission before saving the request. May the Sunaar team contact you about this enquiry? Please answer yes or no.'
  },
  consentDeclined: {
    hi: 'ठीक है। आपकी permission के बिना यह request save नहीं की गई है और Sunaar team आपसे contact नहीं करेगी। जब चाहें नई enquiry भेज सकते हैं।',
    hinglish:
      'Theek hai. Aapki permission ke bina yeh request save nahi ki gayi hai aur Sunaar team aapse contact nahi karegi. Jab chahein nayi enquiry bhej sakte hain.',
    en: 'Understood. The request was not saved, and the Sunaar team will not contact you without permission. You can start a new enquiry anytime.'
  },
  consentRevoked: {
    hi: 'ठीक है। इस chat की active callback/contact request cancel करके बंद कर दी गई है। Sunaar team इस request के आधार पर आपसे contact नहीं करेगी।',
    hinglish:
      'Theek hai. Is chat ki active callback/contact request cancel karke close kar di gayi hai. Sunaar team is request ke basis par aapse contact nahi karegi.',
    en: 'Understood. The active callback/contact request from this chat has been cancelled and closed. The Sunaar team will not contact you on the basis of this request.'
  },
  noActiveConsent: {
    hi: 'ठीक है। इस chat में कोई active callback/contact request नहीं मिली और नई request save नहीं की गई है।',
    hinglish:
      'Theek hai. Is chat me koi active callback/contact request nahi mili aur koi nayi request save nahi ki gayi hai.',
    en: 'Understood. No active callback/contact request was found in this chat, and no new request has been saved.'
  }
};

function renderLeadTemplate(
  template: LanguageKeyedTemplateMap,
  language: LeadTemplateLanguage,
  values: Record<string, string> = {}
) {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, value),
    resolveTemplateText(template, language)
  );
}

async function maybeAutoCapturePublicChatLead(
  message: string,
  sessionId: string,
  userMessageId: string | null,
  channelContext?: ChatChannelContext
): Promise<RagAnswer | null> {
  if (isExplicitLeadRevocation(message)) {
    const language = getCustomerLanguageProfile(message).templateLanguage;
    const revokedLead = await closeLatestActiveSessionLead(sessionId);
    return leadConsentRevokedAnswer(language, Boolean(revokedLead));
  }
  if (isDirectShowroomInfoQuestion(message)) return null;
  if (shouldAnswerPublicFactBeforeLeadCapture(message, channelContext)) return null;

  let lead = extractLeadDetails(message);
  const channelLeadDetails = extractVerifiedChannelLeadDetails(channelContext);
  lead = mergeLeadDetails(lead, channelLeadDetails);

  const result = await query<{ role: string; content: string }>(
    `SELECT role, content
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY created_at DESC, rowid DESC
     LIMIT 16`,
    [sessionId]
  );
  const unboundedPreviousRows = result.rows.filter(
    (row, index) => !(index === 0 && row.role === 'user' && row.content === message)
  );
  const immediateLeadDuplicate = findImmediateLeadDuplicate(
    message,
    lead,
    unboundedPreviousRows
  );
  const previousRows = activeLeadHistoryRows(unboundedPreviousRows);
  const recentText = previousRows.map((row) => row.content).join('\n');
  const recentUserText = previousRows
    .filter((row) => row.role === 'user')
    .map((row) => row.content)
    .join('\n');
  if (isExchangeFactFollowUp(message, recentUserText)) {
    return null;
  }
  const latestAssistant = previousRows.find((row) => row.role === 'assistant');
  const continuingLeadPrompt = Boolean(latestAssistant && isLeadDetailPrompt(latestAssistant.content));
  const continuingConsentPrompt = Boolean(latestAssistant && isLeadConsentPrompt(latestAssistant.content));
  if (continuingLeadPrompt) {
    for (const [index, row] of previousRows.entries()) {
      if (row.role !== 'user') continue;
      let historicalDetails = extractLeadDetails(row.content);
      const precedingAssistantText =
        previousRows.slice(index + 1).find((candidate) => candidate.role === 'assistant')?.content ?? '';
      if (!historicalDetails.name && isLeadNamePrompt(precedingAssistantText)) {
        const historicalName = extractBareLeadName(row.content);
        if (historicalName) historicalDetails = { ...historicalDetails, name: historicalName };
      }
      lead = mergeLeadDetails(lead, historicalDetails);
    }
  }
  const leadContext =
    immediateLeadDuplicate?.context ??
    classifyLeadCaptureContext(message, recentUserText, lead);
  const currentBareName = leadContext ? extractBareLeadName(message) : null;
  if (leadContext && !lead.name && currentBareName) {
    lead = { ...lead, name: currentBareName };
  }
  const hasRecentLeadNamePrompt = previousRows
    .filter((row) => row.role === 'assistant')
    .some((row) => isLeadNamePrompt(row.content));
  if (leadContext && lead.phone && !lead.name) {
    const followUpName =
      (hasRecentLeadNamePrompt ? extractBareLeadName(message) : null) ??
      previousRows
        .filter((row) => row.role === 'user')
        .map((row) => extractBareLeadName(row.content))
        .find(Boolean) ??
      null;
    if (followUpName) lead = { ...lead, name: followUpName };
  }
  const languageSignal = `${message}\n${recentText}`;
  const languageProfile = getCustomerLanguageProfile(languageSignal);
  const language = languageProfile.templateLanguage;
  if (!leadContext) {
    return null;
  }
  if (immediateLeadDuplicate) {
    return duplicateLeadAnswer(
      language,
      immediateLeadDuplicate.ref,
      leadContext.interestCategory
    );
  }
  const escalationLead = leadContext.interestCategory === 'complaint/escalation';
  if (!lead.phone) {
    const hasExplicitLeadIdentity = Boolean(lead.name || lead.city);
    return hasPhoneAttempt(message) ||
      (hasExplicitLeadIdentity && (hasLeadFollowUpWithoutPhone(message) || Boolean(currentBareName)))
      ? leadCapturePrompt(language, 'phone', escalationLead)
      : null;
  }
  if (!lead.name) {
    return leadCapturePrompt(language, 'name', escalationLead);
  }
  if (leadContext.sourcePage === 'public_chat_instagram_style' && !lead.city) {
    return leadCapturePrompt(language, 'city', escalationLead);
  }
  if (leadContext.sourcePage === 'public_chat_instagram_style' && !leadContext.requirement) {
    return leadCapturePrompt(language, 'requirement', escalationLead);
  }

  const interestCategory = leadContext.interestCategory;
  const sourcePage = leadContext.sourcePage;
  const sourceChannel = channelContext?.sourceChannel ?? 'public_chat';
  if (continuingConsentPrompt && isNegativeLeadConsent(message)) {
    return leadConsentDeclinedAnswer(language);
  }
  const consent =
    sourcePage === 'public_chat_auto_capture' ||
    deriveChatLeadConsent(message, recentUserText, channelContext, continuingConsentPrompt);
  if (!consent) return leadCapturePrompt(language, 'consent', escalationLead);
  const decoratedMessage = decorateLeadMessage(message, leadContext, lead, sourceChannel);
  const normalizedIntent = deriveNormalizedLeadIntent({
    message,
    interestCategory,
    sourcePage,
    sourceChannel
  });
  try {
    const insert = await query<{ id: string }>(
      `INSERT INTO leads(
         name, phone, city, interest_category, message, source_page, consent_flag,
         source_channel, language, original_message, normalized_intent, lead_status, chat_session_id, chat_message_id,
         external_thread_id, external_message_id, external_sender_id, channel_payload
        )
        SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18
        WHERE NOT EXISTS (
          SELECT 1
          FROM leads
          WHERE phone = $2
            AND COALESCE(source_channel, CASE WHEN source_page = 'public_chat_instagram_style' THEN 'instagram' ELSE 'public_chat' END) = $8
            AND COALESCE(normalized_intent, '') = $11
            AND COALESCE(lead_status, 'new') <> 'closed'
            AND datetime(created_at) >= datetime('now', '-24 hours')
            AND lower(trim(COALESCE(message, ''))) = lower(trim($5))
        )
        RETURNING id`,
      [
        lead.name,
        lead.phone,
        lead.city,
        interestCategory,
        decoratedMessage.slice(0, 2000),
        sourcePage,
        consent,
        sourceChannel,
        languageProfile.detectedLanguage,
        message.slice(0, 2000),
        normalizedIntent,
        'new',
        sessionId,
        userMessageId,
        channelContext?.externalThreadId ?? null,
        channelContext?.externalMessageId ?? null,
        channelContext?.externalSenderId ?? null,
        serializeChannelPayload(channelContext?.channelPayload)
      ]
    );
    if (!insert.rows[0]) {
      const existing = await query<{ id: string }>(
        `SELECT id
         FROM leads
         WHERE phone = $1
           AND COALESCE(source_channel, CASE WHEN source_page = 'public_chat_instagram_style' THEN 'instagram' ELSE 'public_chat' END) = $2
           AND COALESCE(normalized_intent, '') = $3
           AND COALESCE(lead_status, 'new') <> 'closed'
           AND datetime(created_at) >= datetime('now', '-24 hours')
           AND lower(trim(COALESCE(message, ''))) = lower(trim($4))
         ORDER BY created_at DESC, rowid DESC
         LIMIT 1`,
        [lead.phone, sourceChannel, normalizedIntent, decoratedMessage.slice(0, 2000)]
      );
      const existingRef = existing.rows[0]?.id?.slice(0, 8);
      if (!existingRef) throw new Error('Lead dedupe insert returned no lead');
      return duplicateLeadAnswer(language, existingRef, interestCategory);
    }
    const ref = insert.rows[0]?.id?.slice(0, 8) ?? 'saved';
    if (sourcePage === 'public_chat_instagram_style' && interestCategory === 'showroom visit') {
      return {
        answer: visitLeadSavedAnswer(language, ref, lead),
        source_documents: [],
        confidence: 0.95,
        assumptions: [],
        lead_capture_required: false,
        whatsapp_handoff_available: true,
        callback_requested: true,
        escalation_required: false,
        frustration_detected: false
      };
    }
    if (sourcePage === 'public_chat_instagram_style') {
      return {
        answer: renderLeadTemplate(LeadCaptureTemplates.savedInstagram, language, {
          ref,
          requirement: leadContext.requirement ?? interestCategory,
          city: lead.city ?? 'shared',
          priority: leadContext.priority
        }),
        source_documents: [],
        confidence: 0.95,
        assumptions: [],
        lead_capture_required: false,
        whatsapp_handoff_available: true,
        callback_requested: true,
        escalation_required: interestCategory === 'complaint/escalation',
        frustration_detected: interestCategory === 'complaint/escalation'
      };
    }
    return {
      answer: renderLeadTemplate(LeadCaptureTemplates.saved, language, { ref }),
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
      answer: renderLeadTemplate(LeadCaptureTemplates.saveFailed, language),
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

function duplicateLeadAnswer(
  language: 'english' | 'hinglish' | 'hindi',
  ref: string,
  interestCategory: string
): RagAnswer {
  return {
    answer: renderLeadTemplate(LeadCaptureTemplates.duplicate, language, { ref }),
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

function leadCapturePrompt(
  language: 'english' | 'hinglish' | 'hindi',
  missing: 'name' | 'phone' | 'city' | 'requirement' | 'consent',
  escalationRequired = false
): RagAnswer {
  const template =
    missing === 'phone'
      ? escalationRequired
        ? LeadCaptureTemplates.missingPhone
        : LeadCaptureTemplates.missingPhoneEnquiry
      : missing === 'name'
        ? escalationRequired
          ? LeadCaptureTemplates.missingName
          : LeadCaptureTemplates.missingNameEnquiry
        : missing === 'city'
          ? LeadCaptureTemplates.missingCity
          : missing === 'requirement'
            ? LeadCaptureTemplates.missingRequirement
            : LeadCaptureTemplates.missingConsent;
  const answer = renderLeadTemplate(template, language);
  return {
    answer,
    source_documents: [],
    confidence: 0.9,
    assumptions: [],
    lead_capture_required: true,
    whatsapp_handoff_available: true,
    callback_requested: true,
    escalation_required: escalationRequired,
    frustration_detected: escalationRequired
  };
}

function leadConsentDeclinedAnswer(language: LeadTemplateLanguage): RagAnswer {
  return {
    answer: renderLeadTemplate(LeadCaptureTemplates.consentDeclined, language),
    source_documents: [],
    confidence: 0.96,
    assumptions: [],
    lead_capture_required: false,
    whatsapp_handoff_available: true,
    callback_requested: false,
    escalation_required: false,
    frustration_detected: false
  };
}

function leadConsentRevokedAnswer(
  language: LeadTemplateLanguage,
  activeLeadClosed: boolean
): RagAnswer {
  return {
    answer: renderLeadTemplate(
      activeLeadClosed ? LeadCaptureTemplates.consentRevoked : LeadCaptureTemplates.noActiveConsent,
      language
    ),
    source_documents: [],
    confidence: 0.97,
    assumptions: [],
    lead_capture_required: false,
    whatsapp_handoff_available: true,
    callback_requested: false,
    escalation_required: false,
    frustration_detected: false
  };
}

async function closeLatestActiveSessionLead(sessionId: string) {
  const result = await query<{ id: string }>(
    `UPDATE leads
     SET lead_status = 'closed'
     WHERE id = (
       SELECT id
       FROM leads
       WHERE chat_session_id = $1
         AND COALESCE(lead_status, 'new') <> 'closed'
       ORDER BY created_at DESC, rowid DESC
       LIMIT 1
     )
     RETURNING id`,
    [sessionId]
  );
  return result.rows[0]?.id ?? null;
}

function extractLeadDetails(message: string) {
  const phone = extractPhone(message);
  const showroom = extractLeadShowroom(message);
  const city = extractLeadCity(message, showroom);
  return {
    phone,
    name: extractLeadName(message, phone),
    city,
    pincode: extractLeadPincode(message),
    showroom: showroom?.label ?? null
  };
}

function extractVerifiedChannelLeadDetails(
  channelContext?: ChatChannelContext
): ReturnType<typeof extractLeadDetails> {
  const verifiedPhone = channelContext?.verifiedPhone
    ? normalizeLeadPhone(channelContext.verifiedPhone)
    : null;
  const verifiedProfileName = channelContext?.verifiedProfileName
    ? extractBareLeadName(channelContext.verifiedProfileName)
    : null;
  return {
    phone: verifiedPhone,
    name: verifiedProfileName,
    city: null,
    pincode: null,
    showroom: null
  };
}

function mergeLeadDetails(primary: ReturnType<typeof extractLeadDetails>, fallback: ReturnType<typeof extractLeadDetails>) {
  return {
    phone: primary.phone ?? fallback.phone,
    name: primary.name ?? fallback.name,
    city: primary.city ?? fallback.city,
    pincode: primary.pincode ?? fallback.pincode,
    showroom: primary.showroom ?? fallback.showroom
  };
}

function activeLeadHistoryRows<T extends { role: string; content: string }>(rows: T[]) {
  const activeRows = contextRowsSinceReset(rows);
  const completedLeadIndex = activeRows.findIndex(
    (row) => row.role === 'assistant' && isCompletedLeadCaptureAnswer(row.content)
  );
  return completedLeadIndex >= 0 ? activeRows.slice(0, completedLeadIndex) : activeRows;
}

function findImmediateLeadDuplicate<T extends { role: string; content: string }>(
  currentMessage: string,
  currentLead: ReturnType<typeof extractLeadDetails>,
  rows: T[]
) {
  const completedAnswer = rows[0];
  if (
    !completedAnswer ||
    completedAnswer.role !== 'assistant' ||
    !isCompletedLeadCaptureAnswer(completedAnswer.content)
  ) {
    return null;
  }

  const previousUser = rows.find((row) => row.role === 'user');
  if (
    !previousUser ||
    normalizeMultilingualInput(previousUser.content).toLowerCase().trim() !==
      normalizeMultilingualInput(currentMessage).toLowerCase().trim()
  ) {
    return null;
  }

  const previousLead = extractLeadDetails(previousUser.content);
  if (
    !currentLead.phone ||
    !previousLead.phone ||
    currentLead.phone !== previousLead.phone
  ) {
    return null;
  }

  const ref = completedAnswer.content.match(/\bref\s*#?([a-z0-9-]{3,})\b/i)?.[1];
  if (!ref) return null;

  const recentUserText = rows
    .filter((row) => row.role === 'user')
    .map((row) => row.content)
    .join('\n');
  const context = classifyLeadCaptureContext(
    currentMessage,
    recentUserText,
    mergeLeadDetails(currentLead, previousLead)
  );
  return context ? { ref, context } : null;
}

function isCompletedLeadCaptureAnswer(message: string) {
  const normalized = normalizeMultilingualInput(message).toLowerCase();
  return (
    /\bref\s*#?[a-z0-9-]{3,}\b/.test(normalized) &&
    /\b(enquiry|request|lead|details).{0,100}\b(logged|saved|noted|mil gaye|note kar)\b/.test(normalized)
  );
}

function isLeadDetailPrompt(message: string) {
  if (isLeadNamePrompt(message) || isLeadConsentPrompt(message)) return true;
  const normalized = normalizeMultilingualInput(message).toLowerCase();
  return (
    /\b(valid\s+)?(?:10[- ]?digit\s+)?(?:phone|mobile|contact)(?:\s+number)?\b/.test(normalized) ||
    /\b(?:city|showroom|requirement|jewellery interest)\b.{0,100}\b(?:share|send|provide|tell|bata|bataye)\b/.test(
      normalized
    ) ||
    /\b(?:share|send|provide|tell|bata|bataye)\b.{0,100}\b(?:city|showroom|requirement|jewellery interest)\b/.test(
      normalized
    )
  );
}

function isLeadConsentPrompt(message: string) {
  const normalized = normalizeMultilingualInput(message).toLowerCase();
  return (
    /\b(permission|consent|agree)\b/.test(normalized) ||
    /\bmay\b.{0,80}\b(?:sunaar|team)\b.{0,80}\bcontact\b/.test(normalized) ||
    /\bkya\b.{0,80}\b(?:sunaar|team)\b.{0,80}\bcontact\b/.test(normalized)
  );
}

function deriveChatLeadConsent(
  currentMessage: string,
  recentUserText: string,
  channelContext?: ChatChannelContext,
  continuingConsentPrompt = false
) {
  if (
    channelContext?.sourceChannel === 'whatsapp' ||
    channelContext?.sourceChannel === 'facebook' ||
    channelContext?.sourceChannel === 'instagram'
  ) {
    return true;
  }
  const normalized = normalizeMultilingualInput(`${currentMessage}\n${recentUserText}`).toLowerCase();
  const currentNormalized = normalizeMultilingualInput(currentMessage).toLowerCase().trim();
  if (continuingConsentPrompt && isAffirmativeLeadConsent(currentNormalized)) {
    return true;
  }
  return /\b(callback|call back|call me|please call|mujhe call|call karo|call karwa|call karvao|phone karo|phone karwa|contact me|whatsapp me|baat karwa|human se baat|live agent|book(?:ing)? (?:a )?(?:showroom )?visit|visit booking|appointment|(?:want|need|plan)(?: to)? visit|(?:kal|aaj|today|tomorrow) visit|visit (?:tomorrow|today|kal|aaj|karna))\b/.test(
    normalized
  );
}

function isAffirmativeLeadConsent(message: string) {
  if (isNegativeLeadConsent(message)) return false;
  const normalized = normalizeMultilingualInput(message).toLowerCase().trim();
  return (
    /^(?:yes|yes please|haan|han|ha|ji haan|agree|i agree|you may)\b/i.test(normalized) ||
    /(?:permission (?:hai|he)|contact kar sak(?:ti|te) (?:hai|ho)|you may contact|team may contact|i consent|i agree)/i.test(
      normalized
    ) ||
    /^(?:हाँ|हां|जी हाँ|ਹਾਂ|હા|हो|हँ|হ্যাঁ|হয়|হয়|ହଁ|आम्|ஆம்|అవును|ಹೌದು|അതെ|ہاں|ها|ꯍꯣꯏ|ᱦᱚᱭ|आं)(?:\s|[,!?؛.!।]|$)/u.test(
      normalized
    )
  );
}

function isNegativeLeadConsent(message: string) {
  const normalized = normalizeMultilingualInput(message).toLowerCase().trim();
  return (
    /^(?:no|nope|nah|nahi|nahin|mat|do not|don't)\b/i.test(normalized) ||
    /^(?:नहीं|नही|ना|ਨਹੀਂ|ਨਾ|નહીં|ના|नाही|না|নাই|ନା|होइन|नहि|இல்லை|வேண்டாம்|కాదు|వద్దు|ಇಲ್ಲ|ಬೇಡ|അല്ല|വേണ്ട|نہیں|نه|نہ)(?:\s|[.!।]|$)/u.test(
      normalized
    )
  );
}

function isExplicitLeadRevocation(message: string) {
  const normalized = normalizeMultilingualInput(message).toLowerCase().trim();
  return (
    /\b(?:contact|callback|call back|call)\s+(?:mat|cancel|band)\b/.test(
      normalized
    ) ||
    /\b(?:contact|callback|call back|call)\s+(?:nahi|nahin|nhi)\s+(?:karna|karo|karein|chahiye|chaahiye)\b/.test(
      normalized
    ) ||
    /\b(?:mat|do not|don't)\s+(?:contact|call|callback)\b/.test(normalized) ||
    /\b(?:nahi|nahin|nhi)\s+(?:contact|call|callback)\s+(?:karna|karo|karein|chahiye|chaahiye)\b/.test(
      normalized
    ) ||
    /\bconsent\s+(?:nahi|nahin|nhi|withdraw|withdrawn|revoke|revoked|cancel)\b/.test(
      normalized
    ) ||
    /\b(?:callback|contact request)\s+(?:cancel|band|close)\b/.test(normalized)
  );
}

function hasPhoneAttempt(message: string) {
  return /\b(phone|mobile|number|contact)\b/i.test(message) && /\d{4,}/.test(message);
}

function hasLeadFollowUpWithoutPhone(message: string) {
  if (/\bcity\s+unknown\b/i.test(message)) return false;
  return /(?:\b(mera naam|my name is|i am|main|mai|city\s+[a-z][a-z ]{1,30}|from\s+[a-z][a-z ]{1,30})\b|मेरा\s+नाम|मैं\s+[\p{L}])/iu.test(
    message
  );
}

function isDirectShowroomInfoQuestion(message: string) {
  const normalized = message.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!normalized) return false;
  if (/\b(my name is|mera naam|phone|mobile)\b/.test(normalized) && /\b[6-9]\d{9}\b/.test(normalized)) return false;
  if (/\b(callback|call me|please call|mujhe call|call karo|call karwa|call karvao|phone karo|baat karwa)\b/.test(normalized)) {
    return false;
  }
  const hasShowroomTarget = /\b(showroom|showrooms|store|stores|branch|branches|location|locations|address|addresses)\b/.test(
    normalized
  );
  const asksInfo = /\b(nearest|near|nearby|closest|which|where|kaha|kahan|kaunsa|kaun sa|kon sa|details?|address|location|available|hai kya)\b/.test(
    normalized
  );
  return hasShowroomTarget && asksInfo;
}

function extractPhone(message: string) {
  const matches = message.matchAll(/(?:^|[^\d])((?:\+?91[-\s]?)?[6-9](?:[\s-]?\d){9})(?![\s-]?\d)/g);
  for (const match of matches) {
    const phone = normalizeLeadPhone(match[1]);
    if (phone) return phone;
  }
  return null;
}

function extractLeadName(message: string, phone: string | null) {
  const phonePattern = /(?:\+?91[-\s]?)?[6-9](?:[\s-]?\d){9}\b/;
  const phoneMatch = message.match(phonePattern);
  const withoutPhone = phone ? message.replace(new RegExp(phone.split('').join('[\\s-]?')), ' ') : message;
  const explicitlyNamedEnglish = withoutPhone.match(
    /\b(?:my name is|mera naam)\s+([a-z][a-z\s.'-]{1,60}?)(?=\s*(?:\b(?:hai|hu|hoon|phone|number|mobile|city|from|se)\b|,|\.|and\s+(?:my\s+)?(?:phone|mobile|number|contact|pincode)\b|$))/i
  );
  const explicitEnglish = withoutPhone.match(
    /\b(?:my name is|mera naam|i am|main|mai)\s+([a-z][a-z\s.'-]{1,60}?)(?=\s*(?:\b(?:hai|hu|hoon|phone|number|mobile|city|from|se)\b|,|\.|and\s+(?:my\s+)?(?:phone|mobile|number|contact|pincode)\b|$))/i
  );
  const explicit = withoutPhone.match(
    /(?:\b(?:mera naam|my name is|i am|main|mai)\b|मेरा\s+नाम|मैं)\s+([\p{L}][\p{L}\s.'-]{1,60}?)(?=\s*(?:hai|hu|hoon|है|हूँ|हूं|,|\.|phone|number|mobile|city|from|se|$))/iu
  );
  const beforePhone = phone && phoneMatch?.index ? message.slice(0, phoneMatch.index) : '';
  const fallback = phone
    ? beforePhone
        .replace(/\b(?:phone|number|mobile|contact|mera|my|name|naam|is|main|mai)\b/gi, ' ')
        .match(/([\p{L}][\p{L}\s.'-]{1,40})$/iu)?.[1]
    : null;
  const candidate = explicitlyNamedEnglish?.[1] ?? explicitEnglish?.[1] ?? explicit?.[1] ?? fallback;
  if (!candidate) return null;
  const cleaned = candidate
    .replace(/\b(?:phone|number|mobile|city|from|callback|call|urgent|complaint|manager|senior|naam|mera|my|name|is|main|mai)\b/gi, ' ')
    .replace(/(?:फोन|नंबर|मोबाइल|शहर|नाम|मेरा|मैं|है|हूँ|हूं)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const delimiterSafeName = withoutPhone
    .match(/\b(?:my name is|mera naam|i am|main|mai)\s+([a-z][a-z\s.'-]{1,60}?)(?=\s+(?:and\s+)?(?:phone|number|mobile|contact|city|from|se|pincode)\b|[,.\n]|$)/i)?.[1]
    ?.replace(/\s+/g, ' ')
    .trim();
  const wasExplicitlyNamed = Boolean(explicitlyNamedEnglish || explicitEnglish || explicit);
  const finalName = !wasExplicitlyNamed && cleaned.length < 3 && delimiterSafeName ? delimiterSafeName : cleaned;
  if (finalName.length < 2 || finalName.split(/\s+/).length > 4) return null;
  return finalName;
}

function isLeadNamePrompt(message: string) {
  const normalized = normalizeMultilingualInput(message).toLowerCase();
  const native = message.normalize('NFC').toLowerCase();
  return (
    /\b(?:name|naam)\b.{0,80}\b(?:share|send|provide|tell|bata|bataye|batayein)\b/.test(normalized) ||
    /\b(?:share|send|provide|tell|bata|bataye|batayein)\b.{0,80}\b(?:name|naam)\b/.test(normalized) ||
    /(?:नाम|ਨਾਮ|নাম|பெயர்|పేరు|ಹೆಸರು|പേര്).{0,80}(?:बताएं|बताइए|साझा|ਦੱਸੋ|ਸਾਂਝਾ|জানান|বলুন|பகிர|சொல்ல|తెలప|ಹಂಚಿ|പങ്കിട)/u.test(
      native
    ) ||
    /(?:बताएं|बताइए|साझा|ਦੱਸੋ|ਸਾਂਝਾ|জানান|বলুন|பகிர|சொல்ல|తెలప|ಹಂಚಿ|പങ്കിട).{0,80}(?:नाम|ਨਾਮ|নাম|பெயர்|పేరు|ಹೆಸರು|പേര്)/u.test(
      native
    )
  );
}

function extractBareLeadName(message: string) {
  const candidate = message
    .trim()
    .replace(/^[,.;:!?]+|[,.;:!?]+$/g, '')
    .replace(/\s+/g, ' ');
  if (candidate.length < 2 || candidate.length > 60 || /\d|https?:|www\.|@/i.test(candidate)) return null;
  if (isCallbackOrEscalationContext(candidate, '')) return null;

  const words = candidate.split(' ');
  if (
    words.length > 4 ||
    !words.every((word) => /^[\p{L}][\p{L}\p{M}.'’-]*$/u.test(word))
  ) {
    return null;
  }

  const normalized = normalizePublicFollowUpIntentText(candidate).toLowerCase();
  if (
    /\b(?:hi|hello|hey|haan|han|yes|no|nahi|nahin|ok|okay|thanks|thank|nice|bro|brother|sir|madam|gold|rate|phone|number|city|pincode|showroom|callback|call|ring|chain|necklace|pendant|earring|jhumka|kada|bangle|bracelet|jewellery|jewelry|bridal|wedding|shaadi|diamond|exchange|complaint|gst|tax|price|available|details|design|collection|service|address|nearest|online|order|chahiye|batao|bataye|interested|budget|process|procedure|document|documents|deduction|deductions|cash|payout|valuation|melting|karatmeter)\b/.test(
      normalized
    )
  ) {
    return null;
  }
  if (routePublicIntent(extractPublicEntities(candidate))) return null;
  return candidate;
}

function extractLeadCity(message: string, showroom = extractLeadShowroom(message)) {
  const explicit = message.match(/\b(?:city|from)\s*[:\-]?\s*([a-zA-Z ]{2,40})(?=,|\.|phone|number|mobile|requirement|budget|under|below|$)/i);
  const city = explicit?.[1]?.replace(/\s+/g, ' ').trim();
  if (city && city.length <= 40 && !/\b(and my|my name|phone|number|mobile|pincode)\b/i.test(city)) return normalizeLeadCity(city);
  if (showroom?.city) return showroom.city;
  const knownCity = message.match(/\b(ambala|chandigarh|panchkula|manimajra|mohali|delhi|new delhi|lajpat|rajouri|pitampura|jaipur|gurgaon|gurugram|noida|kharar|zirakpur|patiala)\b/i)?.[1];
  if (knownCity && /\b(lajpat|rajouri|pitampura|delhi|new delhi)\b/i.test(knownCity)) return 'New Delhi';
  if (knownCity) return knownCity.replace(/\b\w/g, (letter) => letter.toUpperCase());
  return null;
}

function normalizeLeadCity(city: string) {
  if (/\b(delhi|new delhi|lajpat|rajouri|pitampura)\b/i.test(city)) return 'New Delhi';
  return city.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function extractLeadPincode(message: string) {
  return message.match(/\b[1-9]\d{5}\b/)?.[0] ?? null;
}

function extractLeadShowroom(message: string) {
  const lower = message.toLowerCase();
  if (/\b(chandigarh|sector\s*22|22d)\b/.test(lower)) return { label: 'Chandigarh showroom', city: 'Chandigarh' };
  if (/\b(manimajra|panchkula|nac)\b/.test(lower)) return { label: 'NAC Manimajra/Panchkula showroom', city: 'Panchkula / Manimajra' };
  if (/\b(lajpat)\b/.test(lower)) return { label: 'New Delhi Lajpat Nagar showroom', city: 'New Delhi' };
  if (/\b(rajouri)\b/.test(lower)) return { label: 'New Delhi Rajouri Garden showroom', city: 'New Delhi' };
  if (/\b(pitampura)\b/.test(lower)) return { label: 'New Delhi Pitampura showroom', city: 'New Delhi' };
  if (/\b(noida|wave one)\b|\bsector\s*18\b/.test(lower)) {
    return { label: 'Wave One, Sector 18 showroom', city: 'Noida' };
  }
  if (/\b(delhi|new delhi)\b/.test(lower)) return { label: 'Delhi showroom option', city: 'New Delhi' };
  return null;
}

function isCallbackOrEscalationContext(currentMessage: string, recentText: string) {
  const native = `${currentMessage}\n${recentText}`.normalize('NFC').toLowerCase();
  const combined = `${native}\n${normalizeMultilingualInput(native).toLowerCase()}`;
  return (
    /\b(callback|call back|call me|mujhe call|call karo|call karwa|call karvao|phone karo|phone karwa|urgent|emergency|abhi call|abhi baat|turant call|turant baat|right now call|immediate call|baat karni|baat karwa|human se baat|live agent|senior|manager|owner|supervisor|higher authority|complaint|escalation|crm helpline|false promise|jhootha|commitment|dhokha|response nahi|no response|reply nahi|call nahi|delay|frustrated|gussa|naraz|pareshan|showroom visit|visit booking|book(?:ing)? (?:a )?(?:showroom )?visit|appointment|visit in|visit to|visit karna|visit krna)\b/i.test(
      combined
    ) ||
    /(?:शिकायत|कॉल\s*बैक|कॉलबैक|मुझे\s*(?:कॉल|फोन)|वापस\s*(?:कॉल|फोन)|ਸ਼ਿਕਾਇਤ|ਸ਼ਿਕਾਇਤ|ਕਾਲ\s*ਬੈਕ|ਕਾਲਬੈਕ|ਮੈਨੂੰ\s*(?:ਕਾਲ|ਫੋਨ)|ਵਾਪਸ\s*(?:ਕਾਲ|ਫੋਨ)|অভিযোগ|কল\s*ব্যাক|কলব্যাক|আমাকে\s*(?:কল|ফোন)|ফিরে\s*(?:কল|ফোন)|புகார்|திரும்ப\s*அழை|என்னை\s*(?:திரும்ப\s*)?அழை|ఫిర్యాదు|తిరిగి\s*(?:కాల్|ఫోన్)|ದೂರು|ಮರಳಿ\s*(?:ಕರೆ|ಫೋನ್)|പരാതി|തിരിച്ച്\s*(?:വിളി|ഫോൺ))/u.test(
      native
    )
  );
}

function hasComplaintEscalationSignal(text: string) {
  const native = text.normalize('NFC').toLowerCase();
  const normalized = normalizeMultilingualInput(native).toLowerCase();
  return (
    /\b(senior|manager|complaint|escalation|false promise|jhootha|commitment|dhokha|response nahi|no response|reply nahi|call nahi|delay|frustrated|gussa|naraz|pareshan)\b/.test(
      normalized
    ) ||
    /(?:शिकायत|मैनेजर|वरिष्ठ|ਸ਼ਿਕਾਇਤ|ਸ਼ਿਕਾਇਤ|ਮੈਨੇਜਰ|অভিযোগ|ম্যানেজার|புகார்|மேலாளர்|ఫిర్యాదు|మేనేజర్|ದೂರು|ಮ್ಯಾನೇಜರ್|പരാതി|മാനേജർ)/u.test(
      native
    )
  );
}

function isExchangeFactFollowUp(currentMessage: string, recentText: string) {
  const current = normalizePublicFollowUpIntentText(currentMessage)
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!current) return false;

  const history = normalizePublicFollowUpIntentText(recentText)
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const hasExchangeContext =
    /\b(old gold|purana sona|purane sone|exchange|karatmeter|melting|evaluation)\b/.test(
      `${current}\n${history}`
    );
  const asksExchangeFact =
    /\b(process|procedure|document|documents|valuation|melt|melting|karatmeter|deduction|deductions|deduct|katoti|cut|cash|payout)\b/.test(
      current
    );
  const asksForContact =
    /\b(callback|call me|call karo|phone karo|contact me|visit|appointment|book)\b/.test(
      current
    ) ||
    Boolean(extractPhone(currentMessage)) ||
    /\b(?:my name is|mera naam|city|from)\b/i.test(currentMessage);
  return hasExchangeContext && asksExchangeFact && !asksForContact;
}

type LeadCaptureContext = {
  sourcePage: 'public_chat_auto_capture' | 'public_chat_instagram_style';
  interestCategory: string;
  requirement: string | null;
  priority: 'high' | 'medium' | 'low';
  budget: number | null;
};

function classifyLeadCaptureContext(
  currentMessage: string,
  recentText: string,
  lead: ReturnType<typeof extractLeadDetails>
): LeadCaptureContext | null {
  const combined = `${currentMessage}\n${recentText}`;
  if (isCallbackOrEscalationContext(currentMessage, recentText) && !isInstagramLeadContext(combined)) {
    return {
      sourcePage: 'public_chat_auto_capture',
      interestCategory: deriveLeadInterestCategory(combined),
      requirement: deriveLeadInterestCategory(combined),
      priority: deriveLeadPriority(combined, null),
      budget: extractLeadBudget(combined)
    };
  }
  if (!isInstagramLeadContext(combined)) return null;
  const requirement = extractLeadRequirement(combined);
  return {
    sourcePage: 'public_chat_instagram_style',
    interestCategory: requirement ?? deriveLeadInterestCategory(combined),
    requirement,
    priority: deriveLeadPriority(combined, extractLeadBudget(combined)),
    budget: extractLeadBudget(combined)
  };
}

function isInstagramLeadContext(text: string) {
  const lower = normalizeMultilingualInput(text).toLowerCase();
  return /(?:\bpp\s*\?|\bprice(?:\s+details?)?\b|\bhow much\b|\brate\s*\?|\bavailable\s*\?|\bavl\s*\?|\bdetails?\s*\?|\bpic\b|\bpics\b|\bphoto\b|\bphotos\b|\bimage\b|\bdesigns?\b|\bcollections?\b|\bcatalog\b|\bcatalogue\b|\bdm me\b|\binterested\b|\bbridal\b|\bwedding\b|\bshaadi\b|\bdiamond\b|\bchain\b|\bring\b|\bkada\b|\bbangle\b|\bbracelet\b|\bnecklace\b|\bdaily wear\b|\bold gold\b|\bpurana sona\b|\bbudget\b|\bunder\s+\d|\bbelow\s+\d|\b\d+(?:\.\d+)?\s*(?:lakh|lac|l)\s+tak\b|\bvisit\b|\bappointment\b|\bdekhna\b|\bdekhni\b)/.test(
    lower
  );
}

function shouldAnswerPublicFactBeforeLeadCapture(text: string, channelContext?: ChatChannelContext) {
  if (channelContext?.sourceChannel && channelContext.sourceChannel !== 'public_chat' && channelContext.sourceChannel !== 'web_widget') {
    return false;
  }
  if (isClearStandalonePublicFactQuestion(text)) return true;
  const lower = text.toLowerCase();
  if (!hasPhoneAttempt(text) && !/\b(?:my name is|mera naam|naam|city|shehar)\b/i.test(text)) return false;
  if (/\b(?:call me|callback|phone karo|call karo|complaint|manager|urgent|visit|appointment|book|interested|dm me)\b/i.test(text)) {
    return false;
  }
  const asksDiamondFact =
    /\b(?:diamond|heera)\b.{0,48}\b(?:price|amount|rate|cost|kitna|details?|certificate|igi|offer|flat\s*50)\b/i.test(
      lower
    ) ||
    /\b(?:price|amount|rate|cost|kitna|details?|certificate|igi|offer|flat\s*50)\b.{0,48}\b(?:diamond|heera)\b/i.test(
      lower
    );
  return (
    asksDiamondFact ||
    /(?:\bgold\s+rate\b|\bsone?\s+ka\s+rate\b|\bsona\s+rate\b|\btax\b|\bgst\b|\bshowroom\b|\bnearest\b|\bpincode\b|\baddress\b|\bmaking\s+charges?\b|\b22kt\b|\b24kt\b|\bsilver\s+rate\b|\bigi\b|\bcertificate\b|\bflat\s*50\b|\boffer\b)/i.test(
      lower
    )
  );
}

function isClearStandalonePublicFactQuestion(text: string) {
  const intent = routePublicIntent(extractPublicEntities(text));
  if (!intent) return false;
  if (
    [
      'gold_rate',
      'gold_weight_estimate',
      'gold_purity_rate',
      'gst_bill',
      'making_charges',
      'hallmark_huid',
      'payment_modes',
      'not_sold_metal',
      'product_availability_gap'
    ].includes(intent)
  ) {
    return true;
  }
  if (
    ![
      'exchange',
      'exchange_return',
      'diamond_detail',
      'diamond_price',
      'collection',
      'service_care',
      'bhandhan',
      'loyalty',
      'policy_gap',
      'offer'
    ].includes(intent)
  ) {
    return false;
  }
  const normalized = normalizeMultilingualInput(text).toLowerCase();
  return (
    /[?]/.test(text) ||
    /\b(?:what|how|why|when|where|which|can|do|does|is|are|kya|kaise|kab|kahan|kitna|kitni|kitne|batao|bataye|detail|details|process|policy|rate|price|offer|charge|charges|deduction|return|refund|available)\b/.test(
      normalized
    )
  );
}

function extractLeadRequirement(text: string) {
  const lower = normalizeMultilingualInput(text).toLowerCase();
  if (/\b(complaint|manager|senior|false promise|service kharab|staff rude)\b/.test(lower)) return 'complaint/escalation';
  if (
    /\b(bridal|wedding|shaadi|dulhan)\b|शादी|विवाह|दुल्हन|ब्राइडल|ਬ੍ਰਾਇਡਲ|ਵਿਆਹ|ਦੁਲਹਨ|બ્રાઇડલ|લગ્ન|દુલ્હન|ব্রাইডাল|বিয়ে|বিবাহ|ବିବାହ|திருமண|பிரைடல்|పెళ్లి|వివాహ|బ్రైడల్|ಮದುವೆ|ವಿವಾಹ|ಬ್ರೈಡಲ್|വിവാഹ|ബ്രൈഡൽ|شادی|دلہن|برائیڈل|ꯂꯨꯍꯣꯡ/.test(
      lower
    )
  ) {
    return 'bridal/wedding jewellery';
  }
  if (/\b(diamond|heera)\b/.test(lower)) return 'diamond jewellery';
  if (/\b(old gold|purana sona|purane sone|exchange)\b/.test(lower)) return 'old gold exchange';
  if (/\b(showroom visit|visit|appointment|kal visit|aaj visit|tomorrow visit|today visit)\b/.test(lower)) return 'showroom visit';
  if (/\b(daily wear|regular wear|office wear)\b/.test(lower)) return 'daily wear jewellery';
  if (/\b(chain|ring|kada|bangle|bracelet|necklace|pendant|earring|jhumka|kangan|haar|jewellery|jewelry|collection|collections|design|designs)\b/.test(lower)) {
    return 'jewellery enquiry';
  }
  if (/\b(price|available|details|budget|pic|photo|catalog)\b/.test(lower)) return null;
  return null;
}

function extractLeadBudget(text: string) {
  const lower = text.toLowerCase();
  const lakh = lower.match(/\b(?:budget|under|below|within|approx|around)?\s*(\d+(?:\.\d+)?)\s*(?:lakh|lac|l)\b/);
  if (lakh) return Math.round(Number(lakh[1]) * 100000);
  const k = lower.match(/\b(?:budget|under|below|within|approx|around)?\s*(\d+(?:\.\d+)?)\s*k\b/);
  if (k) return Math.round(Number(k[1]) * 1000);
  const amount = lower.match(/\b(?:budget|under|below|within|approx|around)\s*(?:rs\.?\s*)?(\d{4,7})\b/);
  return amount ? Number(amount[1]) : null;
}

function deriveLeadPriority(text: string, budget: number | null): 'high' | 'medium' | 'low' {
  const lower = normalizeMultilingualInput(text).toLowerCase();
  if (/\b(urgent|call me|callback|bridal|wedding|shaadi|diamond|complaint|manager|visit|appointment|aaj|today|kal|tomorrow)\b/.test(lower)) return 'high';
  if (budget && budget >= 50000) return 'high';
  if (budget || /\b(chain|ring|kada|bangle|bracelet|necklace|city|showroom|pincode)\b/.test(lower)) return 'medium';
  return 'low';
}

function decorateLeadMessage(
  message: string,
  context: LeadCaptureContext,
  lead: ReturnType<typeof extractLeadDetails>,
  sourceChannel: LeadSourceChannel
) {
  const metadata = [
    `channel=${sourceChannel}`,
    `source=${context.sourcePage}`,
    `priority=${context.priority}`,
    `requirement=${context.requirement ?? 'missing'}`,
    `budget=${context.budget ?? 'not_shared'}`,
    `city=${lead.city ?? 'missing'}`,
    `showroom=${lead.showroom ?? 'not_shared'}`,
    `pincode=${lead.pincode ?? 'not_shared'}`
  ].join('; ');
  return `[lead_meta ${metadata}]\n${message}`;
}

function serializeChannelPayload(payload: unknown) {
  if (!payload) return null;
  try {
    const json = JSON.stringify(payload);
    if (!json) return null;
    if (json.length <= 4000) return json;
    return JSON.stringify({ truncated: true, preview: json.slice(0, 3800) });
  } catch {
    return JSON.stringify({ unserializable: true });
  }
}

function visitLeadSavedAnswer(language: 'english' | 'hinglish' | 'hindi', ref: string, lead: ReturnType<typeof extractLeadDetails>) {
  const showroomLine = lead.showroom ? `${lead.showroom}, ` : '';
  const pincodeLine = lead.pincode ? `pincode ${lead.pincode}, ` : '';
  return renderLeadTemplate(LeadCaptureTemplates.savedVisit, language, { ref, showroomLine, pincodeLine });
}

function deriveLeadInterestCategory(text: string) {
  const lower = normalizeMultilingualInput(text).toLowerCase();
  if (hasComplaintEscalationSignal(text)) {
    return 'complaint/escalation';
  }
  if (/\b(owner|supervisor|higher authority|authority)\b/.test(lower)) return 'complaint/escalation';
  const requirement = extractLeadRequirement(lower);
  if (requirement) return requirement;
  if (/\b(old gold|purana sona|exchange|melt|karatmeter)\b/.test(lower)) return 'old gold exchange';
  if (/\b(kitty|bhandhan|bandhan|swarnanidhi|monthly savings|lucky draw)\b/.test(lower)) return 'Sunaar gold purchase scheme';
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
     ORDER BY created_at DESC, rowid DESC
     LIMIT 4`,
    [sessionId]
  );
  const context = contextRowsSinceReset(result.rows)
    .reverse()
    .map((row) => `${row.role}: ${row.content}`)
    .join('\n');
  return context ? `${message}\n\nRecent chat context:\n${context}` : message;
}

export async function rewritePublicTemplateFollowUp(message: string, sessionId: string) {
  if (isExplicitConversationReset(message)) return 'hello';
  if (isExplicitPoliteClosing(message)) return 'thanks';
  const completedLeadAcknowledgement = await rewriteCompletedLeadAcknowledgement(message, sessionId);
  if (completedLeadAcknowledgement) return completedLeadAcknowledgement;
  const contextualSmallTalk = await rewriteRepeatedSmallTalkWithRecentContext(message, sessionId);
  if (contextualSmallTalk) return contextualSmallTalk;

  const branchCorrection = rewriteBranchCorrectionFollowUp(message);
  if (branchCorrection) return branchCorrection;
  if (isNotSoldMetalText(message)) return message;

  const contextualFollowUp = await rewriteAmbiguousPublicFollowUpWithRecentContext(message, sessionId);
  if (contextualFollowUp) return contextualFollowUp;

  const goldCorrection = await rewriteGoldCorrectionFollowUp(message, sessionId);
  if (goldCorrection) return goldCorrection;

  const purityKt = parsePurityKt(message);
  const grams = parseGrams(message);
  const hasItem = Boolean(parseItem(message));
  const hasGoldWord = /\b(gold|sona|sone|pure gold|pure sona|khara sona|916|750|585|999)\b/i.test(message);
  const hasPriceIntent = /\b(price|amount|estimate|approx|rough|rate|value|cost|how much|tell me price|tax|gst|final|total|kitna|kitni|kitne|padega|padegi|milega|milegi|leni|lena|buy)\b/i.test(message);
  const asksTaxFinal = isTaxFinalFollowUp(message);
  const needsGoldContext =
    (purityKt && !grams && !hasItem && isPurityFollowUp(message)) ||
    (grams && !hasItem && isWeightFollowUp(message)) ||
    (!grams && !purityKt && !hasItem && asksTaxFinal);
  if (!needsGoldContext) {
    if (grams && !purityKt && !hasItem && (hasGoldWord || hasPriceIntent)) {
      const asksStandaloneTaxFinal = /\b(gst|tax|final|total|with tax|with gst|sath|saath)\b/i.test(message);
      if (isHinglish(message)) {
        return asksStandaloneTaxFinal
          ? `${formatNumber(grams)} gram sone ki jewellery ka final price GST ke sath?`
          : `${formatNumber(grams)} gram sone ki jewellery ka price?`;
      }
      return asksStandaloneTaxFinal
        ? `${formatNumber(grams)} gram gold jewellery final price with GST?`
        : `${formatNumber(grams)} gram gold jewellery price?`;
    }
    return message;
  }

  const result = await query<{ role: string; content: string }>(
    `SELECT role, content
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY created_at DESC, rowid DESC
     LIMIT 8`,
    [sessionId]
  );
  const activeRows = contextRowsSinceReset(result.rows);
  const previousGoldContext = activeRows
    .map((row) => parseGoldEstimateContext(row.content))
    .find((context): context is GoldEstimateContext => Boolean(context));

  if (!previousGoldContext) {
    const previousGoldRequest = activeRows
      .filter((row) => row.role === 'user')
      .map((row) => parseGoldRequestContext(row.content))
      .find((context): context is GoldRequestContext => Boolean(context));
    if (!previousGoldRequest || !grams) return message;
    const effectivePurity = purityKt ?? previousGoldRequest.purityKt;
    return `${formatNumber(grams)} gram ${effectivePurity ? `${effectivePurity}kt ` : ''}gold ${previousGoldRequest.item} price?`;
  }
  const gramsText = formatNumber(grams ?? previousGoldContext.grams);
  const effectivePurityKt = purityKt ?? previousGoldContext.purityKt;
  const purityText = effectivePurityKt ? `${effectivePurityKt}kt ` : '';
  const requestText = asksTaxFinal
    ? isHinglish(message)
      ? 'GST ke sath final kitne ki padegi?'
      : 'final price with GST?'
    : isHinglish(message)
      ? 'kitne ki padegi?'
      : 'price?';
  return `${gramsText} gram ${purityText}${previousGoldContext.item} ${requestText}`;
}

async function rewriteAmbiguousPublicFollowUpWithRecentContext(message: string, sessionId: string) {
  const normalized = normalizePublicFollowUpIntentText(message)
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const wordCount = normalized ? normalized.split(' ').length : 0;
  if (!normalized || wordCount > 10) return null;
  const standaloneIntent = routePublicIntent(extractPublicEntities(message));

  const asksTiming = /\b(kal|tomorrow|timing|timings|time|hours|open|opening|close|closing|closed|sunday|holiday)\b/.test(normalized);
  const asksPhone = /\b(phone|number|contact|call number|whatsapp number)\b/.test(normalized);
  const asksAddress = /\b(address|location|where|kaha|kahan)\b/.test(normalized);
  const asksDirections =
    /\b(direction|directions|route|map|reach|kaise pahu|kaise jaun|how to get|how do i get|how can i get|get there)\b/.test(
      normalized
    );
  const asksParking = /\b(parking|park car|car park)\b/.test(normalized);
  const asksNearest = /\b(nearest|closest|nearby|paas|nazdeek|konsa|kaunsa|which one)\b/.test(normalized);
  const asksCollectionDetail =
    (/\b(iska|iski|iske|uska|uski|uske|ye|this|that|collection)\b/.test(normalized) &&
      /\b(price|quote|stock|available|availability|design|gold|diamond|metal)\b/.test(normalized)) ||
    /^(?:current\s+)?(?:price|quote|stock|availability|price and stock|stock and price)\b/.test(normalized);
  const isCustomFragment =
    /^(?:gold|sona|sone)(?:\s+(?:ki|ka|ke|me|mein))?(?:\s+(?:chahiye|chaiye|banana|banwana|banwani|banaoge))?$/.test(
      normalized
    ) ||
    /^(?:\d+(?:\.\d+)?\s*(?:g|gm|gram|grams|grm|grms))(?:\s+(?:me|mein))?(?:\s+(?:chahiye|chaiye|banana|banwana|banwani|banaoge))?$/.test(
      normalized
    );
  const isPurityFragment =
    /^(?:14|18|22|24)\s*(?:k|kt|ct|karat|carat)(?:\s+(?:me|mein))?(?:\s+(?:chahiye|chaiye|banana|banwana|banwani|banaoge))?$/.test(
      normalized
    );
  const isItemFragment = /^(?:ring|chain|bracelet|bangle|kada|necklace|pendant|earring|mangalsutra)(?:\s+(?:me|mein))?$/.test(
    normalized
  );
  const asksTimeline = /\b(how long|timeline|kitne din|kitna time|kab tak|delivery time|ready kab)\b/.test(normalized);
  const asksChargesOrDeduction =
    /\b(charges?|costs?|amount|kitna lagega|kitne lagenge|deductions?|deduct|katoti|cut)\b/.test(normalized);
  const asksExchangeProcess =
    /\b(process|procedure|document|documents|valuation|melt|melting|karatmeter)\b/.test(normalized);
  const asksExchangeCashPayout = /\b(cash|payout)\b/.test(normalized);
  const asksSchemeContinuation =
    /\b(monthly|installment|instalment|payment|pay|stop|band|ruk|resume|restart|benefit|maturity|redeem|withdraw|cash|refund|refundable)\b/.test(
      normalized
    );
  const asksComplaintCallback = /\b(call karo|phone karo|callback|call back|mujhe call|call me)\b/.test(normalized);
  const asksReturnInvoiceAge =
    /\b(?:invoice|bill)\s+(?:is\s+)?\d+\s*(?:days?|din)\s+(?:old|purana|purani)?\b/.test(
      normalized
    );
  const asksMissingCertificate =
    /\b(?:certificate|cert|igi)\b.{0,24}\b(?:nahi|nahin|nhi|missing|lost|gum)\b/.test(
      normalized
    );
  const canUseRecentCustomContext = isCustomFragment || isPurityFragment || isItemFragment;
  if (
    shouldPreserveStandalonePublicIntent(message) &&
    standaloneIntent !== 'exchange_return' &&
    !canUseRecentCustomContext &&
    !asksSchemeContinuation &&
    !asksReturnInvoiceAge &&
    !asksMissingCertificate
  ) {
    return null;
  }
  if (
    !asksTiming &&
    !asksPhone &&
    !asksAddress &&
    !asksDirections &&
    !asksParking &&
    !asksNearest &&
    !asksCollectionDetail &&
    !isCustomFragment &&
    !isPurityFragment &&
    !isItemFragment &&
    !asksTimeline &&
    !asksChargesOrDeduction &&
    !asksExchangeProcess &&
    !asksExchangeCashPayout &&
    !asksSchemeContinuation &&
    !asksComplaintCallback &&
    !asksReturnInvoiceAge &&
    !asksMissingCertificate
  ) {
    return null;
  }

  const result = await query<{ role: string; content: string }>(
    `SELECT role, content
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY created_at DESC, rowid DESC
     LIMIT 8`,
    [sessionId]
  );
  const activeRows = contextRowsSinceReset(result.rows);
  if (activeRows.length === 0) return null;

  const userTexts = activeRows.filter((row) => row.role === 'user').map((row) => row.content);
  const assistantTexts = activeRows.filter((row) => row.role === 'assistant').map((row) => row.content);
  const recentTexts = [...userTexts, ...assistantTexts];
  const recentCombined = recentTexts.join('\n');
  const normalizedRecentCombined = normalizePublicFollowUpIntentText(recentCombined)
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ');
  const recentUserCombined = userTexts.join('\n');

  if (
    asksReturnInvoiceAge &&
    /\b(return|refund|exchange|grn|goods return note|sep|return policy)\b/i.test(recentCombined)
  ) {
    return `jewellery return policy ${message}`;
  }

  if (
    asksMissingCertificate &&
    /\b(diamond|diamonds|igi|heera|heere)\b/i.test(recentCombined)
  ) {
    return 'diamond IGI certificate missing';
  }

  if (
    asksSchemeContinuation &&
    /\b(sunaar bandhan|bandhan|swarnanidhi|swarna nidhi|gold purchase scheme|savings scheme|monthly savings)\b/i.test(recentCombined)
  ) {
    const schemeName = /\b(swarnanidhi|swarna nidhi)\b/i.test(recentCombined) ? 'SwarnaNidhi' : 'Bandhan';
    const keepsHinglishStyle = isHinglish(message) || isHinglish(recentUserCombined);
    if (/\b(cash|refund|refundable|wapas)\b/.test(normalized)) {
      return keepsHinglishStyle
        ? `${schemeName} gold purchase scheme me cash refund aur premature closure policy kya hai?`
        : `${schemeName} gold purchase scheme cash refund and premature closure policy`;
    }
    if (/\b(stop|band|ruk|resume|restart)\b/.test(normalized)) {
      return keepsHinglishStyle
        ? `${schemeName} gold purchase scheme me missed payment, account suspension aur premature closure ke terms kya hain?`
        : `${schemeName} gold purchase scheme missed payment suspension and premature closure terms`;
    }
    if (/\b(payment|pay|installment|instalment)\b/.test(normalized)) {
      return keepsHinglishStyle
        ? `${schemeName} gold purchase scheme me payment methods kya hain?`
        : `${schemeName} gold purchase scheme payment methods`;
    }
    return `${schemeName} gold purchase scheme: ${message}`;
  }

  if (
    (asksTimeline || asksChargesOrDeduction) &&
    /\b(repair|restoration|cleaning|resize|resizing|stone setting|service care|jewellery service)\b/i.test(recentCombined)
  ) {
    const item = recentTexts.map((text) => parseItem(text)).find(Boolean) ?? 'jewellery';
    return `${item} repair/service ${asksTimeline ? 'timeline' : 'charges'} showroom inspection ke baad kaise confirm honge?`;
  }

  if (
    (asksTimeline || asksChargesOrDeduction || asksExchangeProcess || asksExchangeCashPayout) &&
    /\b(old gold|purana sona|purane sone|exchange|karatmeter|melting|evaluation)\b/i.test(
      normalizedRecentCombined
    )
  ) {
    return `old gold exchange ${
      asksExchangeCashPayout
        ? 'cash payout available'
        : asksChargesOrDeduction
          ? 'deduction and valuation'
          : asksTimeline
            ? 'timeline'
            : 'process and documents'
    }?`;
  }

  if (asksCollectionDetail) {
    const collection = recentTexts.map((text) => detectNamedSunaarCollectionName(text)).find(Boolean);
    if (collection) return `${collection} collection ${message}`;
  }

  if (asksTiming || asksPhone || asksAddress || asksDirections || asksParking) {
    const explicitBranch = parseBranch(normalized);
    const branch =
      explicitBranch ??
      recentTexts
        .map((text) => parseBranch(normalizePublicFollowUpIntentText(text).replace(/[^a-z0-9 ]+/g, ' ')))
        .find(Boolean);
    if (branch) {
      if (asksTiming) return `${branch} showroom timing${asksPhone ? ' and phone number' : ''}`;
      if (asksDirections) return `${branch} showroom directions and route`;
      if (asksParking) return `${branch} showroom parking available hai?`;
      if (asksAddress) return `${branch} showroom address`;
      return `${branch} showroom phone number`;
    }
    if (asksTiming && !/\b(visit|appointment|booking)\b/.test(normalized)) {
      return 'showroom timings';
    }
  }

  if (asksNearest) {
    const city = userTexts.map((text) => extractLeadCity(text)).find(Boolean);
    if (city) return `${city} nearest showroom`;
  }

  if (
    (isCustomFragment || isPurityFragment || isItemFragment || asksTimeline || asksChargesOrDeduction) &&
    hasCustomOrderContext(recentUserCombined.toLowerCase())
  ) {
    const item = parseItem(message) ?? recentTexts.map((text) => parseItem(text)).find(Boolean) ?? 'jewellery';
    const grams = parseGrams(message) ?? recentTexts.map((text) => parseGrams(text)).find(Boolean) ?? null;
    const purity = parsePurityKt(message) ?? recentTexts.map((text) => parsePurityKt(text)).find(Boolean) ?? null;
    const hasGold = /\b(gold|sona|sone)\b/i.test(`${message}\n${recentCombined}`);
    const detail = asksTimeline ? 'timeline' : asksChargesOrDeduction ? 'charges' : 'details';
    const keepsHinglishStyle = isHinglish(message) || isHinglish(recentUserCombined);
    return `${grams ? `${formatNumber(grams)} gram ` : ''}${purity ? `${purity}kt ` : ''}${hasGold ? 'gold ' : ''}custom ${item} ${
      keepsHinglishStyle && detail === 'details' ? 'banwana hai' : detail
    }`;
  }

  if (isItemFragment) {
    const previousGoldContext = recentTexts
      .map((text) => parseGoldEstimateContext(text))
      .find((context): context is GoldEstimateContext => Boolean(context));
    const item = parseItem(message);
    if (previousGoldContext && item) {
      const purityText = previousGoldContext.purityKt ? `${previousGoldContext.purityKt}kt ` : '';
      return `${formatNumber(previousGoldContext.grams)} gram ${purityText}gold ${item} price?`;
    }
  }

  if (
    asksComplaintCallback &&
    /\b(complaint|complain|bad service|rude|naraaz|naraz|frustrated|manager|no response|reply nahi)\b/i.test(recentCombined)
  ) {
    return 'complaint hai; urgent callback chahiye';
  }

  return null;
}

function shouldPreserveStandalonePublicIntent(message: string) {
  const intent = routePublicIntent(extractPublicEntities(message));
  return Boolean(
    intent &&
      [
        'gold_rate',
        'gold_weight_estimate',
        'gst_bill',
        'making_charges',
        'diamond_detail',
        'diamond_price',
        'exchange',
        'exchange_return',
        'bhandhan',
        'loyalty',
        'service_care',
        'hallmark_huid',
        'not_sold_metal',
        'product_availability_gap',
        'offer'
      ].includes(intent)
  );
}

function normalizePublicFollowUpIntentText(message: string) {
  return normalizeMultilingualInput(message)
    .toLowerCase()
    .replace(
      /(?:समय|वक़्त|वक्त|वेळ|ਕਦੋਂ|ਸਮਾਂ|ਵੇਲਾ|સમય|ક્યારે|વાગ્યે|وقت|کب|সময়|সময়|কখন|நேரம்|எப்போது|సమయం|ఎప్పుడు|ಸಮಯ|ಯಾವಾಗ|സമയം|എപ്പോൾ|എപ്പോള്)/gu,
      ' timing '
    )
    .replace(
      /(?:पता|पत्ता|ठिकाना|ਪਤਾ|સરનામું|پتہ|ঠিকানা|முகவரி|చిరునామా|ವಿಳಾಸ|വിലാസം)/gu,
      ' address location '
    )
    .replace(
      /(?:खुलता|खुलती|खुला|खुली|खुले|खुलेगा|खुलेगी|उघडते|उघडेल|खुलं|ਖੁੱਲ੍ਹਦਾ|ਖੁੱਲਦਾ|ਖੁੱਲ੍ਹਾ|ਖੁੱਲ੍ਹੀ|ਖੁੱਲ੍ਹੇ|ਖੁੱਲੇ|ખુલશે|ખુલે|کھلتا|کھلے|খোলে|খোলা|খুলবে|திறக்கும்|திறக்க|திறந்திருப்பதா|திறந்திருக்கும்|తెరుస్తారు|తెరుచు|ತೆರೆಯುತ್ತದೆ|ತೆರೆಯುವ|തുറക്കും|തുറക്ക)/gu,
      ' open '
    )
    .replace(
      /(?:बंद|बन्द|ਬੰਦ|બંધ|بند|বন্ধ|மூடும்|மூட|మూసి|మూసే|ಮುಚ್ಚ|അടയ്ക്കും|അടയ്ക്ക)/gu,
      ' close '
    )
    .replace(
      /(?:रास्ता|रस्ता|मार्ग|ਰਸਤਾ|રસ્તો|راستہ|রাস্তা|வழி|போவது|దారి|వెళ్లాలి|ದಾರಿ|ಹೋಗಬೇಕು|വഴി|പോകാം)/gu,
      ' directions route '
    )
    .replace(
      /(?:पार्किंग|ਪਾਰਕਿੰਗ|પાર્કિંગ|پارکنگ|পার্কিং|பார்க்கிங்|పార్కింగ్|ಪಾರ್ಕಿಂಗ್|പാർക്കിംഗ്)/gu,
      ' parking '
    )
    .replace(
      /(?:कटौती|कटेगा|कपात|ਕਟੌਤੀ|ਕੱਟੋਗੇ|કપાત|કપાશે|کٹوتی|কাটবে|கழிப்பீர்கள்|கழிவு|கழித்தல்|తగ్గింపు|ಕಡಿತ|കുറയ്ക്കും)/gu,
      ' deduction cut '
    )
    .replace(
      /(?:प्रक्रिया|तरीका|ਕਾਰਵਾਈ|ਪ੍ਰਕਿਰਿਆ|প্রক্রিয়া|পদ্ধতি|செயல்முறை|முறை|ప్రక్రియ|ವಿಧಾನ|പ്രക്രിയ)/gu,
      ' process procedure '
    )
    .replace(
      /(?:दस्तावेज़|दस्तावेज|कागज़|कागज|ਦਸਤਾਵੇਜ਼|ਕਾਗਜ਼|নথি|কাগজপত্র|ஆவணம்|ஆவணங்கள்|పత్రాలు|ದಾಖಲೆ|രേഖകൾ)/gu,
      ' documents '
    )
    .replace(
      /(?:नकद|कैश|ਨਕਦ|ਕੈਸ਼|নগদ|ক্যাশ|ரொக்கம்|கேஷ்|నగదు|ನಗದು|പണം)/gu,
      ' cash payout '
    )
    .replace(
      /(?:कॉल\s*बैक|कॉलबैक|मुझे\s*(?:कॉल|फोन)\s*करो|ਕਾਲ\s*ਬੈਕ|ਕਾਲਬੈਕ|ਮੈਨੂੰ\s*(?:ਕਾਲ|ਫੋਨ)\s*ਕਰੋ|কল\s*ব্যাক|কলব্যাক|আমাকে\s*(?:কল|ফোন)\s*করুন|திரும்ப\s*அழைக்க|என்னை\s*(?:திரும்ப\s*)?அழைக்க|తిరిగి\s*(?:కాల్|ఫోన్)|ಮರಳಿ\s*(?:ಕರೆ|ಫೋನ್)|തിരിച്ച്\s*(?:വിളി|ഫോൺ))/gu,
      ' callback call '
    )
    .replace(
      /(?:फाइनल|अंतिम|अन्तिम|ਫਾਈਨਲ|ਅੰਤਿਮ|ફાઇનલ|અંતિમ|فائنل|آخری|চূড়ান্ত|চুড়ান্ত|ফাইনাল|இறுதி|ஃபைனல்|ఫైనల్|చివరి|ಅಂತಿಮ|ಫೈನಲ್|അന്തിമ|ഫൈനൽ)/gu,
      ' final '
    );
}

async function rewriteCompletedLeadAcknowledgement(message: string, sessionId: string) {
  const normalized = normalizeMultilingualInput(message).toLowerCase().trim();
  const wordCount = normalized.split(/\s+/).filter(Boolean).length;
  if (!normalized || wordCount > 10) return null;

  const acknowledgement =
    isAffirmativeLeadConsent(message) ||
    /^(?:ok|okay|thanks|thank you|theek hai|thik hai|noted|done|got it)\b/i.test(normalized) ||
    /^(?:ठीक है|धन्यवाद|ਠੀਕ ਹੈ|ਧੰਨਵਾਦ|ঠিক আছে|ধন্যবাদ|சரி|நன்றி|సరే|ధన్యవాదాలు|ಸರಿ|ಧನ್ಯವಾದ|ശരി|നന്ദി)(?:\s|[.!।]|$)/u.test(
      message.trim()
    );
  if (!acknowledgement) return null;

  const currentIntent = routePublicIntent(extractPublicEntities(message));
  if (
    currentIntent &&
    !['generic_callback', 'contact', 'thanks_closing', 'greeting'].includes(currentIntent)
  ) {
    return null;
  }

  const result = await query<{ role: string; content: string }>(
    `SELECT role, content
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY created_at DESC, rowid DESC
     LIMIT 4`,
    [sessionId]
  );
  const latestAssistant = result.rows.find((row) => row.role === 'assistant');
  return latestAssistant && isCompletedLeadCaptureAnswer(latestAssistant.content) ? 'thanks' : null;
}

async function rewriteRepeatedSmallTalkWithRecentContext(message: string, sessionId: string) {
  void sessionId;
  if (!isWaitingSmallTalk(message)) return null;
  return null;
}

function isWaitingSmallTalk(message: string) {
  const cleaned = message
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/^(?:please|pls|mujhe|can you tell me|tell me)\s+/, '')
    .replace(/\s+(?:sir|ji|boss|bhai|abhi|please|pls|batao|detail|details|detail me)$/, '')
    .trim();
  return /^(hi|hii|hiii|hello|hello ji|hey|heyy|hyy|gm|good morning|ok|okk|okkk|okay|yes|haan|han|theek hai|thik hai)$/.test(cleaned);
}

function isNotSoldMetalText(message: string) {
  return routePublicIntent(extractPublicEntities(message)) === 'not_sold_metal';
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

async function rewriteGoldCorrectionFollowUp(message: string, sessionId: string) {
  const normalized = message.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const mentionsGold = /\b(gold|sona|sone)\b/.test(normalized);
  const isCorrection = /\b(i asked|asked|ask|maine|mene|sirf|only|just|pucha|poocha|puchha|bola|bol raha|galat|wrong|not diamond|not silver|nahi|nahin)\b/.test(
    normalized
  );
  if (!mentionsGold || !isCorrection) return null;
  if (shouldPreserveStandalonePublicIntent(message)) return null;

  const result = await query<{ role: string; content: string }>(
    `SELECT role, content
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY created_at DESC, rowid DESC
     LIMIT 8`,
    [sessionId]
  );
  const recentUserText = contextRowsSinceReset(result.rows)
    .filter((row) => row.role === 'user')
    .map((row) => row.content.toLowerCase())
    .join('\n');
  if (!recentUserText.trim()) return null;

  if (hasCustomOrderContext(recentUserText)) {
    return isHinglish(message) ? 'gold custom jewellery order/design banwana hai' : 'gold custom jewellery order';
  }
  if (/\b(making|charge|charges|banwai|karigari|labour|labor)\b/.test(recentUserText)) {
    return isHinglish(message) ? 'gold jewellery making charges kya hain?' : 'gold jewellery making charges';
  }
  if (/\b(rate|price|amount|estimate|approx|rough|kitna|kitni|kitne|cost|value|padega|padegi)\b/.test(recentUserText)) {
    return isHinglish(message) ? 'gold jewellery price/rate batao' : 'gold jewellery price or rate';
  }
  if (/\b(jewellery|jewelry|ring|chain|kada|bangle|bracelet|necklace|pendant|mangalsutra)\b/.test(recentUserText)) {
    return isHinglish(message) ? 'gold jewellery ke baare me batao' : 'gold jewellery details';
  }

  return isHinglish(message) ? 'gold ke baare me batao' : 'gold';
}

function hasCustomOrderContext(text: string) {
  const normalized = text.replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ');
  const hasCustomOrderTerm = /\b(custom|customised|customized|bespoke|made to order|made on order|make to order|on order|design banwa|design banwana|design banwane|apna design|own design|photo se design|photo se jewellery|online custom|custom order|custom jewellery|custom jewelry|to order|order jewellery|order jewelry|bana dete|bana sakte|banate|banwa|banwana|banwane|banwate)\b/.test(
    normalized
  );
  const hasJewelleryContext = /\b(jewellery|jewelry|gold|sona|sone|design|ring|chain|kada|bangle|bracelet|necklace|pendant|mangalsutra)\b/.test(
    normalized
  );
  return hasCustomOrderTerm && hasJewelleryContext;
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

interface GoldEstimateContext {
  grams: number;
  item: string;
  purityKt: number | null;
}

interface GoldRequestContext {
  item: string;
  purityKt: number | null;
}

function parseGoldRequestContext(message: string): GoldRequestContext | null {
  const entities = extractPublicEntities(message);
  if (entities.metal !== 'gold' || !entities.asksPrice) return null;
  return {
    item: entities.item ?? 'gold jewellery',
    purityKt: entities.purityKt
  };
}

function parseGoldEstimateContext(message: string): GoldEstimateContext | null {
  const grams = parseGrams(message);
  if (!grams) return null;
  const normalized = normalizeMultilingualInput(message).toLowerCase();
  const item = parseItem(message) ?? 'gold jewellery';
  const purityKt = parsePurityKt(message);
  const hasGoldContext =
    /\b(gold|sona|sone|916|750|585|999|chain|ring|bracelet|bangle|bangles|kada|bali|chudi|haar|necklace|pendant|earring|earrings|mangalsutra|tops|studs|jhumka|jhumke|nosepin|anklet|payal|locket|choker|kangan|jewellery|jewelry)\b/.test(
      normalized
    );
  const hasPriceIntent =
    /\b(price|amount|estimate|approx|rough|rate|value|cost|tax|gst|final|total|kitna|kitni|kitne|padega|padegi|milega|milegi|leni|lena|buy)\b/.test(
      normalized
    );
  if (!hasGoldContext || !hasPriceIntent) return null;
  return {
    grams,
    item,
    purityKt
  };
}

function isPurityFollowUp(message: string) {
  const entities = extractPublicEntities(message);
  const normalized = normalizePublicFollowUpIntentText(message).replace(/[^a-z0-9 ]+/g, ' ').trim();
  return Boolean(entities.purityKt) && normalized.split(/\s+/).filter(Boolean).length <= 8;
}

function isWeightFollowUp(message: string) {
  const entities = extractPublicEntities(message);
  const normalized = normalizePublicFollowUpIntentText(message).replace(/[^a-z0-9 ]+/g, ' ').trim();
  return Boolean(entities.grams) && normalized.split(/\s+/).filter(Boolean).length <= 8;
}

function isTaxFinalFollowUp(message: string) {
  const normalized = normalizePublicFollowUpIntentText(message)
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized || normalized.split(' ').length > 8) return false;
  return (
    /\b(gst|tax|final|total)\b/.test(normalized) &&
    (normalized.split(' ').length <= 4 || /\b(with|ke|sath|saath|final|total|milake|mila ke)\b/.test(normalized))
  );
}

function parsePurityKt(message: string) {
  const normalized = normalizeMultilingualInput(message).toLowerCase();
  const match = normalized.match(/\b(14|18|22|24)\s*(?:k|kt|ct|karat|carat)\b/);
  if (match) return Number(match[1]);
  if (/\b(pure gold|pure sona|khara sona|999|999 gold)\b/.test(normalized)) return 24;
  if (/\b916\b(?!\s*(?:g|gm|gram|grams|grm|grms)\b)/.test(normalized)) return 22;
  if (/\b750\b(?!\s*(?:g|gm|gram|grams|grm|grms)\b)/.test(normalized)) return 18;
  if (/\b585\b(?!\s*(?:g|gm|gram|grams|grm|grms)\b)/.test(normalized)) return 14;
  return null;
}

function parseGrams(message: string) {
  const normalized = normalizeMultilingualInput(message).toLowerCase();
  const fraction = normalized.match(
    /(?:^|[^\d])(\d+)\s*\/\s*(\d+)\s*(?:g|gm|gram|grams|grm|grms)\b/
  );
  if (fraction) {
    const numerator = Number(fraction[1]);
    const denominator = Number(fraction[2]);
    const value = denominator === 0 ? Number.NaN : numerator / denominator;
    return Number.isFinite(value) && value > 0 && value <= 1000 ? value : null;
  }
  const match = normalized.match(
    /(?:^|[^\d.])(\.\d+|\d+(?:\.\d+)?)\s*(?:g|gm|gram|grams|grm|grms)\b/
  );
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 && value <= 1000 ? value : null;
}

function parseItem(message: string) {
  const normalized = normalizeMultilingualInput(message).toLowerCase();
  const specific = normalized.match(
    /\b(chain|ring|bracelet|bangle|bangles|kada|bali|chudi|haar|necklace|pendant|earring|earrings|mangalsutra|tops|studs|jhumka|jhumke|nosepin|anklet|payal|locket|choker|kangan)\b/
  );
  if (specific) return specific[1];
  return normalized.match(/\b(jewellery|jewelry)\b/)?.[1] ?? null;
}

function isHinglish(message: string) {
  return /\b(ji|abhi|muj|mujhe|mujko|mujhko|mera|maine|mene|naam|aur|mein|me|kya|hai|hain|ka|ki|ke|se|chahiye|pucha|poocha|puchha|bola|karwa|karwa do|karvao|karo|tha|thi|kiya|jhootha|vaada|wada|rude tha|staff rude|kitna|kitni|kitne|padega|padegi|milega|milegi|phone|number|city|baat|call)\b/i.test(
    message
  );
}

function publicLanguageProbeText(originalMessage: string, rewrittenMessage: string) {
  if (originalMessage === rewrittenMessage) return originalMessage;
  const normalized = normalizeMultilingualInput(originalMessage)
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const hasStrongHinglishCue =
    /\b(banaoge|banana|banwana|banwani|chahiye|chaiye|hai|hain|mein|kya|kitna|kitni|kitne|milega|milegi|padega|padegi|batao|karni|karwana)\b/.test(
      normalized
    );
  return hasStrongHinglishCue ? `${originalMessage} kya hai` : originalMessage;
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
    '9056905222': '+91 90569 05222',
    '9875932144': '+91 9875932144'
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

function isExplicitConversationReset(message: string) {
  const native = message
    .normalize('NFC')
    .toLowerCase()
    .replace(/[.!?।,:;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (
    /^(?:नया सवाल शुरू करो|नया प्रश्न शुरू करो|नया सवाल आरंभ करो|ਨਵਾਂ ਸਵਾਲ ਸ਼ੁਰੂ ਕਰੋ|ਨਵਾਂ ਸਵਾਲ ਸ਼ੁਰੂ ਕਰੋ|নতুন প্রশ্ন শুরু করি|নতুন প্রশ্ন শুরু করুন|নতুন প্রশ্ন শুরু করো|புதிய கேள்வி தொடங்குவோம்|புதிய கேள்வியை தொடங்குங்கள்|புதிய கேள்வி தொடங்கு|కొత్త ప్రశ్న ప్రారంభించు|ಹೊಸ ಪ್ರಶ್ನೆ ಪ್ರಾರಂಭಿಸಿ|പുതിയ ചോദ്യം തുടങ്ങാം)$/.test(
      native
    )
  ) {
    return true;
  }
  const normalized = normalizeMultilingualInput(message)
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return /^(?:(?:hi|hello|hey)\s+)?(?:reset(?: chat)?|start over|new question(?: start)?(?: karo)?|start (?:a )?new question|naya question(?: shuru|start)?(?: karo)?|topic (?:change|reset)|purana context (?:hatao|bhool jao))$/.test(
    normalized
  );
}

function isExplicitPoliteClosing(message: string) {
  const normalized = normalizeMultilingualInput(message)
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return false;
  return /^(?:(?:theek|thik|okay|ok|acha|accha|great|done)(?:\s+hai)?\s+)?(?:bahut\s+)?(?:shukriya|thanks|thank you|dhanyavaad|dhanyavad)(?:\s+ji)?$/.test(
    normalized
  );
}

function contextRowsSinceReset<T extends { role: string; content: string }>(rows: T[]) {
  const resetIndex = rows.findIndex((row) => row.role === 'user' && isExplicitConversationReset(row.content));
  return resetIndex >= 0 ? rows.slice(0, resetIndex) : rows;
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
    if (mode === 'internal') {
      const result = await query<{ id: string }>('SELECT id FROM chat_sessions WHERE id = $1 AND mode = $2 AND user_id = $3', [
        sessionId,
        mode,
        userId
      ]);
      if (result.rows[0]) return result.rows[0].id;
      throw new AppError(404, 'Chat session not found', 'CHAT_SESSION_NOT_FOUND');
    }

    const result = await query<{ id: string }>(
      `SELECT id
       FROM chat_sessions
       WHERE id = $1
         AND mode = $2
         AND COALESCE(
           (SELECT MAX(created_at) FROM chat_messages WHERE session_id = $1),
           created_at
         ) >= datetime('now', '-30 minutes')`,
      [sessionId, mode]
    );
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
    customer_language: answer.customer_language,
    response_language: answer.response_language
  };
}
