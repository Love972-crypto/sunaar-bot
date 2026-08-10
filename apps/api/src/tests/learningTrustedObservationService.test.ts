import { describe, expect, it } from 'vitest';
import { hashLearningText } from '../services/learningPrivacyService.js';
import {
  selectTrustedShadowLearningRows,
  type TrustedObservationRow
} from '../services/learningTrustedObservationService.js';

describe('trusted shadow learning observations', () => {
  it('accepts only safe agreement pseudo-labels and authenticated corrected routes', () => {
    const rows: TrustedObservationRow[] = [
      row({
        prediction_id: 'pseudo',
        question: 'my name is Aman phone 9876543210 old gold exchange',
        current_route: 'exchange',
        trusted_for_retraining: 1
      }),
      row({
        prediction_id: 'corrected',
        question: 'online gold ring order karni hai',
        current_route: 'instagram_lead',
        trusted_for_retraining: 0,
        review_decision: 'incorrect',
        corrected_route: 'policy_gap'
      }),
      row({
        prediction_id: 'unverified-disagreement',
        question: 'daily sale kitni hai',
        current_route: 'sensitive',
        trusted_for_retraining: 0
      })
    ];

    const result = selectTrustedShadowLearningRows(rows, 5);

    expect(result.samples).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'shadow-pseudo', label: 'exchange' }),
        expect.objectContaining({ id: 'shadow-corrected', label: 'policy_gap' })
      ])
    );
    expect(result.samples).toHaveLength(2);
    expect(result.samples[0].text).not.toContain('9876543210');
    expect(result.stats).toMatchObject({
      pseudoLabelRows: 1,
      reviewedRows: 1,
      excludedRows: 1,
      selectedRows: 2
    });
  });

  it('blocks negative reviews without a corrected route and hash mismatches', () => {
    const negative = row({
      prediction_id: 'negative',
      question: 'wrong answer',
      current_route: 'greeting',
      trusted_for_retraining: 1,
      review_decision: 'needs_update',
      corrected_route: null
    });
    const tampered = {
      ...row({
        prediction_id: 'tampered',
        question: 'gold rate kya hai',
        current_route: 'gold_rate',
        trusted_for_retraining: 1
      }),
      question_hash: 'f'.repeat(64)
    };

    const result = selectTrustedShadowLearningRows([negative, tampered], 5);

    expect(result.samples).toHaveLength(0);
    expect(result.stats.excludedRows).toBe(2);
  });
});

function row(
  input: Partial<TrustedObservationRow> &
    Pick<TrustedObservationRow, 'prediction_id' | 'question' | 'current_route' | 'trusted_for_retraining'>
): TrustedObservationRow {
  return {
    prediction_id: input.prediction_id,
    question: input.question,
    question_hash: hashLearningText(input.question),
    current_route: input.current_route,
    trusted_for_retraining: input.trusted_for_retraining,
    review_decision: input.review_decision ?? null,
    corrected_route: input.corrected_route ?? null
  };
}
