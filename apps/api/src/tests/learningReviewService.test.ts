import { beforeEach, describe, expect, it, vi } from 'vitest';

const queryMock = vi.hoisted(() => vi.fn());

vi.mock('../db.js', () => ({ query: queryMock }));

describe('learning review dashboard service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryMock.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT\n         prediction.id AS prediction_id')) {
        return {
          rows: [
            {
              prediction_id: 'prediction-1',
              assistant_message_id: 'assistant-1',
              model_id: 'model-1',
              evidence_round: 'fresh-100k',
              model_status: 'shadow_active',
              model_macro_f1: 0.94,
              question_hash: 'a'.repeat(64),
              question: 'my name is Aman phone 9876543210 otp 123456 gold rate kya hai',
              answer: 'Gold rate ke liye call 7028970289.',
              bot_route: 'gold_rate',
              resolved_intent: 'gold_rate',
              answer_source: 'Template Brain',
              bot_confidence: 0.99,
              customer_language: 'hinglish',
              response_language: 'hinglish',
              language_fallback_reason: null,
              predicted_route: 'gold_rate',
              current_route: 'gold_rate',
              disposition: 'candidate',
              comparison: 'agree',
              ml_confidence: 0.82,
              decision_score: 0.88,
              nearest_similarity: 0.91,
              out_of_distribution: 0,
              trusted_for_retraining: 1,
              prediction_created_at: '2026-07-23 10:00:00',
              review_id: null,
              review_decision: null,
              corrected_route: null,
              review_note: null,
              review_created_at: null,
              reviewer_name: null
            }
          ],
          rowCount: 1
        };
      }
      if (sql.includes('COUNT(*) AS total')) {
        return {
          rows: [{ total: 8, pending: 2, review: 3, trusted: 4, disagree: 1, reviewed: 2 }],
          rowCount: 1
        };
      }
      throw new Error(`Unexpected query: ${sql}`);
    });
  });

  it('returns PII-redacted questions, structured bot/ML traces, and queue counts', async () => {
    const { getLearningReviewDashboard } = await import('../services/learningReviewService.js');

    const result = await getLearningReviewDashboard({ filter: 'trusted', limit: 25, offset: 0 });

    expect(result.counts).toEqual({ total: 8, pending: 2, review: 3, trusted: 4, disagree: 1, reviewed: 2 });
    expect(result.routeOptions).toEqual(['gold_rate']);
    expect(result.items[0]).toMatchObject({
      status: 'trusted',
      redactions: ['name', 'phone', 'secret_code'],
      bot: {
        route: 'gold_rate',
        answerSource: 'Template Brain',
        trace: expect.arrayContaining([expect.objectContaining({ id: 'route', detail: 'gold_rate' })])
      },
      ml: {
        predictedRoute: 'gold_rate',
        trustedForRetraining: true,
        trace: expect.arrayContaining([
          expect.objectContaining({ id: 'gate', detail: 'Eligible trusted agreement for a future audit' })
        ])
      }
    });
    expect(result.items[0]?.question).not.toContain('Aman');
    expect(result.items[0]?.question).not.toContain('9876543210');
    expect(result.items[0]?.question).not.toContain('123456');
    expect(result.items[0]?.answer).not.toContain('7028970289');

    const itemQuery = String(queryMock.mock.calls[0]?.[0]);
    expect(itemQuery).toContain('prediction.trusted_for_retraining = 1');
    expect(queryMock.mock.calls[0]?.[1]).toEqual([25, 0]);
  });

  it('uses a fixed SQL condition for pending rows and never interpolates user text', async () => {
    const { getLearningReviewDashboard } = await import('../services/learningReviewService.js');

    await getLearningReviewDashboard({ filter: 'pending', limit: 10, offset: 5 });

    const itemQuery = String(queryMock.mock.calls[0]?.[0]);
    expect(itemQuery).toContain('latest_review.id IS NULL AND prediction.trusted_for_retraining = 0');
    expect(queryMock.mock.calls[0]?.[1]).toEqual([10, 5]);
  });
});
