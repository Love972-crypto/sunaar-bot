import { describe, expect, it } from 'vitest';
import { buildLearningReviewPayload, formatLearningPercent } from './InternalApp';

describe('learning review UI helpers', () => {
  it('maps review actions to the audited API decisions', () => {
    expect(buildLearningReviewPayload('message-1', 'approve', 'ignored', 'Verified answer')).toEqual({
      messageId: 'message-1',
      decision: 'correct',
      note: 'Verified answer'
    });
    expect(buildLearningReviewPayload('message-2', 'correct', ' gold_weight_estimate ', 'Correct route')).toEqual({
      messageId: 'message-2',
      decision: 'incorrect',
      correctedRoute: 'gold_weight_estimate',
      note: 'Correct route'
    });
    expect(buildLearningReviewPayload('message-3', 'reject', '', '')).toEqual({
      messageId: 'message-3',
      decision: 'needs_update'
    });
  });

  it('blocks malformed corrected routes before sending a review', () => {
    expect(() => buildLearningReviewPayload('message-1', 'correct', 'DROP TABLE', '')).toThrow(
      'Enter a valid corrected route'
    );
    expect(() => buildLearningReviewPayload('message-1', 'correct', '', '')).toThrow(
      'Enter a valid corrected route'
    );
  });

  it('formats only finite confidence values', () => {
    expect(formatLearningPercent(0.9387)).toBe('94%');
    expect(formatLearningPercent(null)).toBe('n/a');
    expect(formatLearningPercent(Number.NaN)).toBe('n/a');
  });
});
