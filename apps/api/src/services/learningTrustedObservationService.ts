import { query } from '../db.js';
import { learningTextStratum, type TrustedLearningTextSample } from './learningDatasetService.js';
import {
  containsUnredactedLearningPii,
  hashLearningText,
  normalizeLearningText,
  redactLearningText
} from './learningPrivacyService.js';

export type TrustedObservationRow = {
  prediction_id: string;
  question: string;
  question_hash: string;
  current_route: string | null;
  trusted_for_retraining: number;
  review_decision: 'correct' | 'incorrect' | 'needs_update' | null;
  corrected_route: string | null;
};

export type TrustedObservationStats = {
  rowsRead: number;
  pseudoLabelRows: number;
  reviewedRows: number;
  redactedRows: number;
  excludedRows: number;
  duplicateRows: number;
  conflictingRows: number;
  selectedRows: number;
  labels: Record<string, number>;
};

export async function loadTrustedShadowLearningSamples(maxPerLabel: number, sourceFingerprint: string) {
  if (!Number.isInteger(maxPerLabel) || maxPerLabel < 0 || maxPerLabel > 20) {
    throw new Error('Trusted shadow maxPerLabel must be an integer from 0 to 20.');
  }
  if (!/^[0-9a-f]{64}$/i.test(sourceFingerprint)) {
    throw new Error('Trusted shadow observations require the current source fingerprint.');
  }
  if (maxPerLabel === 0) return selectTrustedShadowLearningRows([], 0);
  const result = await query<TrustedObservationRow>(
    `SELECT
       prediction.id AS prediction_id,
       user_message.content AS question,
       prediction.question_hash,
       prediction.current_route,
       prediction.trusted_for_retraining,
       (
         SELECT decision.decision
         FROM learning_review_decisions decision
         WHERE decision.assistant_message_id = assistant.id
         ORDER BY decision.created_at DESC, decision.id DESC
         LIMIT 1
       ) AS review_decision,
       (
         SELECT decision.corrected_route
         FROM learning_review_decisions decision
         WHERE decision.assistant_message_id = assistant.id
         ORDER BY decision.created_at DESC, decision.id DESC
         LIMIT 1
       ) AS corrected_route
     FROM learning_shadow_predictions prediction
     JOIN learning_models model
       ON model.id = prediction.model_id AND model.source_fingerprint = $1
     JOIN chat_messages assistant
       ON assistant.id = prediction.assistant_message_id AND assistant.role = 'assistant'
     JOIN chat_messages user_message
       ON user_message.id = assistant.user_message_id AND user_message.role = 'user'
     JOIN chat_sessions session
       ON session.id = assistant.session_id AND session.mode = 'public'
     WHERE prediction.trusted_for_retraining = 1
        OR EXISTS (
          SELECT 1
          FROM learning_review_decisions decision
          WHERE decision.assistant_message_id = assistant.id
        )
     ORDER BY prediction.created_at DESC, prediction.id DESC
     LIMIT 5000`,
    [sourceFingerprint]
  );
  return selectTrustedShadowLearningRows(result.rows, maxPerLabel);
}

export function selectTrustedShadowLearningRows(rows: TrustedObservationRow[], maxPerLabel: number) {
  const stats: TrustedObservationStats = {
    rowsRead: rows.length,
    pseudoLabelRows: 0,
    reviewedRows: 0,
    redactedRows: 0,
    excludedRows: 0,
    duplicateRows: 0,
    conflictingRows: 0,
    selectedRows: 0,
    labels: {}
  };
  const byHash = new Map<string, TrustedLearningTextSample>();
  const conflicts = new Set<string>();

  for (const row of rows) {
    const label = trustedLabel(row);
    if (!label) {
      stats.excludedRows += 1;
      continue;
    }
    const redacted = redactLearningText(row.question);
    if (!redacted.text || containsUnredactedLearningPii(redacted.text)) {
      stats.excludedRows += 1;
      continue;
    }
    if (redacted.redactions.length) stats.redactedRows += 1;
    const normalized = normalizeLearningText(redacted.text);
    const textHash = hashLearningText(normalized);
    if (textHash !== row.question_hash.toLowerCase()) {
      stats.excludedRows += 1;
      continue;
    }
    if (row.review_decision) stats.reviewedRows += 1;
    else stats.pseudoLabelRows += 1;
    if (conflicts.has(textHash)) {
      stats.conflictingRows += 1;
      continue;
    }
    const previous = byHash.get(textHash);
    if (previous) {
      if (previous.label !== label) {
        byHash.delete(textHash);
        conflicts.add(textHash);
        stats.conflictingRows += 1;
      } else {
        stats.duplicateRows += 1;
      }
      continue;
    }
    byHash.set(textHash, {
      id: `shadow-${row.prediction_id}`,
      text: redacted.text,
      textHash,
      label,
      stratum: learningTextStratum(redacted.text)
    });
  }

  const grouped = new Map<string, TrustedLearningTextSample[]>();
  for (const sample of byHash.values()) {
    const group = grouped.get(sample.label) ?? [];
    group.push(sample);
    grouped.set(sample.label, group);
  }
  const samples: TrustedLearningTextSample[] = [];
  for (const [label, group] of [...grouped.entries()].sort(([left], [right]) => left.localeCompare(right))) {
    const selected = group
      .slice()
      .sort((left, right) => left.textHash.localeCompare(right.textHash))
      .slice(0, maxPerLabel);
    if (!selected.length) continue;
    stats.labels[label] = selected.length;
    samples.push(...selected);
  }
  stats.selectedRows = samples.length;
  return { samples, stats };
}

function trustedLabel(row: TrustedObservationRow) {
  const currentRoute = normalizeRoute(row.current_route);
  const correctedRoute = normalizeRoute(row.corrected_route);
  if (row.review_decision === 'correct') return correctedRoute ?? currentRoute;
  if (row.review_decision === 'incorrect' || row.review_decision === 'needs_update') return correctedRoute;
  if (row.trusted_for_retraining === 1) return currentRoute;
  return null;
}

function normalizeRoute(value: string | null) {
  const route = value?.trim() ?? '';
  return /^[a-z][a-z0-9_]{1,79}$/.test(route) ? route : null;
}
