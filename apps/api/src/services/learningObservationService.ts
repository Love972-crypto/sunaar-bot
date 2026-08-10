import { query } from '../db.js';
import { extractPublicEntities, routePublicIntent } from './publicTemplateBrain.js';
import { hashLearningText, redactLearningText } from './learningPrivacyService.js';

export interface LearningObservation {
  id: string;
  assistantMessageId: string;
  questionHash: string;
  redactedQuestion: string;
  redactions: string[];
  currentRoute: string | null;
  storedResolvedIntent: string | null;
  routeSource: 'reviewed_route' | 'stored_intent' | 'recomputed_intent' | 'stored_route' | 'unknown';
  answerSource: string | null;
  confidence: number | null;
  customerLanguage: string | null;
  responseLanguage: string | null;
  languageFallbackReason: string | null;
  feedback: 'correct' | 'incorrect' | 'needs_update' | null;
  createdAt: string;
}

type ObservationRow = {
  assistant_message_id: string;
  question: string;
  route: string | null;
  resolved_intent: string | null;
  answer_source: string | null;
  confidence: number | null;
  customer_language: string | null;
  response_language: string | null;
  language_fallback_reason: string | null;
  feedback: 'correct' | 'incorrect' | 'needs_update' | null;
  corrected_route: string | null;
  created_at: string;
};

export async function loadLearningObservations(limit = 500): Promise<LearningObservation[]> {
  const safeLimit = Math.max(1, Math.min(5000, Math.trunc(limit)));
  const result = await query<ObservationRow>(
    `WITH ordered_messages AS (
       SELECT
         m.*,
         LAG(m.id) OVER (PARTITION BY m.session_id ORDER BY m.created_at, m.id) AS previous_id,
         LAG(m.role) OVER (PARTITION BY m.session_id ORDER BY m.created_at, m.id) AS previous_role
       FROM chat_messages m
     ),
     latest_review AS (
       SELECT assistant_message_id, decision, corrected_route
       FROM (
         SELECT
           decision.*,
           ROW_NUMBER() OVER (
             PARTITION BY decision.assistant_message_id
             ORDER BY decision.created_at DESC, decision.id DESC
           ) AS review_rank
         FROM learning_review_decisions decision
       )
       WHERE review_rank = 1
     )
     SELECT
       assistant.id AS assistant_message_id,
       COALESCE(direct_user.content, previous_user.content) AS question,
       assistant.route,
       assistant.resolved_intent,
       assistant.answer_source,
       assistant.confidence,
       assistant.customer_language,
       assistant.response_language,
       assistant.language_fallback_reason,
       CASE
         WHEN latest_review.decision IS NOT NULL THEN latest_review.decision
         WHEN EXISTS (
           SELECT 1 FROM bot_feedback feedback
           WHERE feedback.message_id = assistant.id AND feedback.rating = 'incorrect'
         ) THEN 'incorrect'
         WHEN EXISTS (
           SELECT 1 FROM bot_feedback feedback
           WHERE feedback.message_id = assistant.id AND feedback.rating = 'needs_update'
         ) THEN 'needs_update'
         WHEN EXISTS (
           SELECT 1 FROM bot_feedback feedback
           WHERE feedback.message_id = assistant.id AND feedback.rating = 'correct'
         ) THEN 'correct'
         ELSE NULL
       END AS feedback,
       latest_review.corrected_route,
       assistant.created_at
     FROM ordered_messages assistant
     JOIN chat_sessions session ON session.id = assistant.session_id AND session.mode = 'public'
     LEFT JOIN chat_messages direct_user
       ON direct_user.id = assistant.user_message_id AND direct_user.role = 'user'
     LEFT JOIN chat_messages previous_user
       ON previous_user.id = assistant.previous_id AND assistant.previous_role = 'user'
     LEFT JOIN latest_review
       ON latest_review.assistant_message_id = assistant.id
     WHERE assistant.role = 'assistant'
       AND COALESCE(direct_user.content, previous_user.content) IS NOT NULL
     ORDER BY assistant.created_at DESC, assistant.id DESC
     LIMIT $1`,
    [safeLimit]
  );

  return result.rows.map((row) => {
    const redacted = redactLearningText(row.question);
    const recomputedIntent = row.resolved_intent ? null : routePublicIntent(extractPublicEntities(row.question));
    const correctedRoute = normalizeReviewedRoute(row.corrected_route);
    const currentRoute = correctedRoute ?? row.resolved_intent ?? recomputedIntent ?? row.route;
    const routeSource = correctedRoute
      ? 'reviewed_route'
      : row.resolved_intent
      ? 'stored_intent'
      : recomputedIntent
        ? 'recomputed_intent'
        : row.route
          ? 'stored_route'
          : 'unknown';
    return {
      id: `observation-${row.assistant_message_id}`,
      assistantMessageId: row.assistant_message_id,
      questionHash: hashLearningText(redacted.text),
      redactedQuestion: redacted.text,
      redactions: redacted.redactions,
      currentRoute,
      storedResolvedIntent: row.resolved_intent,
      routeSource,
      answerSource: row.answer_source,
      confidence: row.confidence,
      customerLanguage: row.customer_language,
      responseLanguage: row.response_language,
      languageFallbackReason: row.language_fallback_reason,
      feedback: row.feedback,
      createdAt: row.created_at
    };
  });
}

function normalizeReviewedRoute(value: string | null) {
  const route = value?.trim() ?? '';
  return /^[a-z][a-z0-9_]{1,79}$/.test(route) ? route : null;
}
