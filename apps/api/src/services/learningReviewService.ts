import { query } from '../db.js';
import { redactLearningText, type LearningRedaction } from './learningPrivacyService.js';

export const learningReviewFilters = ['pending', 'review', 'trusted', 'disagree', 'reviewed', 'all'] as const;
export type LearningReviewFilter = (typeof learningReviewFilters)[number];

type LearningReviewRow = {
  prediction_id: string;
  assistant_message_id: string | null;
  model_id: string;
  evidence_round: string;
  model_status: string;
  model_macro_f1: number;
  question_hash: string;
  question: string | null;
  answer: string | null;
  bot_route: string | null;
  resolved_intent: string | null;
  answer_source: string | null;
  bot_confidence: number | null;
  customer_language: string | null;
  response_language: string | null;
  language_fallback_reason: string | null;
  predicted_route: string;
  current_route: string | null;
  disposition: 'candidate' | 'review';
  comparison: 'agree' | 'disagree' | 'review' | 'unknown';
  ml_confidence: number;
  decision_score: number;
  nearest_similarity: number;
  out_of_distribution: number;
  trusted_for_retraining: number;
  prediction_created_at: string;
  review_id: string | null;
  review_decision: 'correct' | 'incorrect' | 'needs_update' | null;
  corrected_route: string | null;
  review_note: string | null;
  review_created_at: string | null;
  reviewer_name: string | null;
};

type LearningReviewCountRow = {
  total: number;
  pending: number;
  review: number;
  trusted: number;
  disagree: number;
  reviewed: number;
};

export async function getLearningReviewDashboard(input: {
  filter: LearningReviewFilter;
  limit: number;
  offset: number;
}) {
  const whereClause = filterWhereClause(input.filter);
  const [itemsResult, countsResult] = await Promise.all([
    query<LearningReviewRow>(
      `${latestReviewsCte}
       SELECT
         prediction.id AS prediction_id,
         prediction.assistant_message_id,
         prediction.model_id,
         model.evidence_round,
         model.status AS model_status,
         model.macro_f1 AS model_macro_f1,
         prediction.question_hash,
         customer.content AS question,
         assistant.content AS answer,
         assistant.route AS bot_route,
         assistant.resolved_intent,
         assistant.answer_source,
         assistant.confidence AS bot_confidence,
         assistant.customer_language,
         assistant.response_language,
         assistant.language_fallback_reason,
         prediction.predicted_route,
         prediction.current_route,
         prediction.disposition,
         prediction.comparison,
         prediction.confidence AS ml_confidence,
         prediction.decision_score,
         prediction.nearest_similarity,
         prediction.out_of_distribution,
         prediction.trusted_for_retraining,
         prediction.created_at AS prediction_created_at,
         latest_review.id AS review_id,
         latest_review.decision AS review_decision,
         latest_review.corrected_route,
         latest_review.note AS review_note,
         latest_review.created_at AS review_created_at,
         reviewer.full_name AS reviewer_name
       FROM learning_shadow_predictions prediction
       JOIN learning_models model ON model.id = prediction.model_id
       LEFT JOIN chat_messages assistant ON assistant.id = prediction.assistant_message_id
       LEFT JOIN chat_messages customer ON customer.id = assistant.user_message_id
       LEFT JOIN latest_reviews latest_review
         ON latest_review.assistant_message_id = prediction.assistant_message_id
       LEFT JOIN users reviewer ON reviewer.id = latest_review.reviewer_user_id
       WHERE ${whereClause}
       ORDER BY datetime(prediction.created_at) DESC, prediction.rowid DESC
       LIMIT $1 OFFSET $2`,
      [input.limit, input.offset]
    ),
    query<LearningReviewCountRow>(
      `${latestReviewsCte}
       SELECT
         COUNT(*) AS total,
         SUM(CASE
           WHEN latest_review.id IS NULL AND prediction.trusted_for_retraining = 0 THEN 1 ELSE 0
         END) AS pending,
         SUM(CASE WHEN prediction.comparison = 'review' THEN 1 ELSE 0 END) AS review,
         SUM(CASE WHEN prediction.trusted_for_retraining = 1 THEN 1 ELSE 0 END) AS trusted,
         SUM(CASE WHEN prediction.comparison = 'disagree' THEN 1 ELSE 0 END) AS disagree,
         SUM(CASE WHEN latest_review.id IS NOT NULL THEN 1 ELSE 0 END) AS reviewed
       FROM learning_shadow_predictions prediction
       LEFT JOIN latest_reviews latest_review
         ON latest_review.assistant_message_id = prediction.assistant_message_id`
    )
  ]);

  const items = itemsResult.rows.map(toLearningReviewItem);
  const counts = countsResult.rows[0];
  return {
    filter: input.filter,
    limit: input.limit,
    offset: input.offset,
    counts: {
      total: Number(counts?.total ?? 0),
      pending: Number(counts?.pending ?? 0),
      review: Number(counts?.review ?? 0),
      trusted: Number(counts?.trusted ?? 0),
      disagree: Number(counts?.disagree ?? 0),
      reviewed: Number(counts?.reviewed ?? 0)
    },
    routeOptions: [...new Set(items.flatMap((item) => [item.bot.route, item.ml.predictedRoute]).filter(Boolean))].sort(),
    items
  };
}

const latestReviewsCte = `
  WITH ranked_reviews AS (
    SELECT
      decision.*,
      ROW_NUMBER() OVER (
        PARTITION BY decision.assistant_message_id
        ORDER BY datetime(decision.created_at) DESC, decision.rowid DESC
      ) AS review_rank
    FROM learning_review_decisions decision
  ),
  latest_reviews AS (
    SELECT *
    FROM ranked_reviews
    WHERE review_rank = 1
  )`;

function filterWhereClause(filter: LearningReviewFilter) {
  switch (filter) {
    case 'pending':
      return 'latest_review.id IS NULL AND prediction.trusted_for_retraining = 0';
    case 'review':
      return `prediction.comparison = 'review'`;
    case 'trusted':
      return 'prediction.trusted_for_retraining = 1';
    case 'disagree':
      return `prediction.comparison = 'disagree'`;
    case 'reviewed':
      return 'latest_review.id IS NOT NULL';
    case 'all':
      return '1 = 1';
  }
}

function toLearningReviewItem(row: LearningReviewRow) {
  const question = redactLearningText(row.question ?? 'Question content unavailable');
  const answer = redactLearningText(row.answer ?? 'Answer content unavailable');
  const redactions = [...new Set<LearningRedaction>([...question.redactions, ...answer.redactions])].sort();
  const botRoute = normalizeRoute(row.resolved_intent) ?? normalizeRoute(row.bot_route) ?? normalizeRoute(row.current_route);
  const botConfidence = finiteNumber(row.bot_confidence);
  const mlConfidence = finiteNumber(row.ml_confidence);
  const decisionScore = finiteNumber(row.decision_score);
  const nearestSimilarity = finiteNumber(row.nearest_similarity);
  const trusted = Boolean(row.trusted_for_retraining);

  return {
    id: row.prediction_id,
    assistantMessageId: row.assistant_message_id,
    createdAt: row.prediction_created_at,
    question: question.text,
    answer: answer.text,
    questionHash: row.question_hash,
    redactions,
    status: row.review_id
      ? 'reviewed'
      : trusted
        ? 'trusted'
        : row.comparison === 'disagree'
          ? 'disagree'
          : 'pending',
    bot: {
      route: botRoute,
      answerSource: row.answer_source ?? 'unknown',
      confidence: botConfidence,
      customerLanguage: row.customer_language ?? 'unknown',
      responseLanguage: row.response_language ?? 'unknown',
      fallbackReason: row.language_fallback_reason,
      trace: [
        {
          id: 'language',
          label: 'Language selection',
          detail: `${row.customer_language ?? 'unknown'} -> ${row.response_language ?? 'unknown'}${
            row.language_fallback_reason ? `; fallback: ${row.language_fallback_reason}` : '; no fallback'
          }`
        },
        {
          id: 'route',
          label: 'Deterministic route',
          detail: botRoute ?? 'No stored route'
        },
        {
          id: 'answer',
          label: 'Answer generation',
          detail: `${row.answer_source ?? 'unknown source'}${
            botConfidence === null ? '' : `; ${formatPercent(botConfidence)} confidence`
          }`
        }
      ]
    },
    ml: {
      modelId: row.model_id,
      evidenceRound: row.evidence_round,
      modelStatus: row.model_status,
      modelMacroF1: finiteNumber(row.model_macro_f1),
      predictedRoute: row.predicted_route,
      currentRoute: row.current_route,
      disposition: row.disposition,
      comparison: row.comparison,
      confidence: mlConfidence,
      decisionScore,
      nearestSimilarity,
      outOfDistribution: Boolean(row.out_of_distribution),
      trustedForRetraining: trusted,
      trace: [
        {
          id: 'privacy',
          label: 'Privacy filter',
          detail: redactions.length ? `Redacted: ${redactions.join(', ')}` : 'No PII pattern detected'
        },
        {
          id: 'embedding',
          label: 'Semantic comparison',
          detail: `Nearest similarity ${formatPercent(nearestSimilarity)}`
        },
        {
          id: 'prediction',
          label: 'Shadow prediction',
          detail: `${row.predicted_route}; ${formatPercent(mlConfidence)} confidence`
        },
        {
          id: 'gate',
          label: 'Safety gate',
          detail: learningGateDetail(row.comparison, row.disposition, trusted, Boolean(row.out_of_distribution))
        }
      ]
    },
    review: row.review_id
      ? {
          id: row.review_id,
          decision: row.review_decision,
          correctedRoute: row.corrected_route,
          note: row.review_note,
          reviewerName: row.reviewer_name,
          createdAt: row.review_created_at
        }
      : null
  };
}

function learningGateDetail(
  comparison: LearningReviewRow['comparison'],
  disposition: LearningReviewRow['disposition'],
  trusted: boolean,
  outOfDistribution: boolean
) {
  if (trusted) return 'Eligible trusted agreement for a future audit';
  if (outOfDistribution) return 'Out-of-distribution signal; excluded from automatic training';
  if (disposition === 'review') return 'Low-confidence model signal; review required and excluded';
  if (comparison === 'disagree') return 'Model disagreed with the bot route; review required and excluded';
  return 'Not eligible for automatic training';
}

function normalizeRoute(value: string | null) {
  const route = value?.trim() ?? '';
  return /^[a-z][a-z0-9_]{1,79}$/.test(route) ? route : null;
}

function finiteNumber(value: number | null) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function formatPercent(value: number | null) {
  return value === null ? 'n/a' : `${Math.round(value * 100)}%`;
}
