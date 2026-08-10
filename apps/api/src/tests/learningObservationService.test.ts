import { beforeEach, describe, expect, it, vi } from 'vitest';

const queryMock = vi.hoisted(() => vi.fn());
const routePublicIntentMock = vi.hoisted(() => vi.fn());

vi.mock('../db.js', () => ({ query: queryMock }));
vi.mock('../services/publicTemplateBrain.js', () => ({
  extractPublicEntities: (message: string) => ({ message }),
  routePublicIntent: routePublicIntentMock
}));

describe('learning observation service', () => {
  beforeEach(() => {
    queryMock.mockReset();
    routePublicIntentMock.mockReset();
  });

  it('prefers stored resolved intent and redacts PII', async () => {
    queryMock.mockResolvedValue({
      rows: [row({ question: 'my name is Aman, phone 9876543210 gold rate?', resolved_intent: 'gold_rate' })],
      rowCount: 1
    });
    const { loadLearningObservations } = await import('../services/learningObservationService.js');

    const [observation] = await loadLearningObservations(20);

    expect(observation.currentRoute).toBe('gold_rate');
    expect(observation.routeSource).toBe('stored_intent');
    expect(observation.redactedQuestion).toContain('[NAME]');
    expect(observation.redactedQuestion).toContain('[PHONE]');
    expect(observation.redactedQuestion).not.toContain('9876543210');
    expect(routePublicIntentMock).not.toHaveBeenCalled();
  });

  it('recomputes only the intent label for legacy observations', async () => {
    queryMock.mockResolvedValue({
      rows: [row({ question: 'old gold exchange karna hai', route: null, resolved_intent: null })],
      rowCount: 1
    });
    routePublicIntentMock.mockReturnValue('exchange');
    const { loadLearningObservations } = await import('../services/learningObservationService.js');

    const [observation] = await loadLearningObservations(20);

    expect(observation.currentRoute).toBe('exchange');
    expect(observation.routeSource).toBe('recomputed_intent');
  });

  it('uses an authenticated corrected route as the observation label', async () => {
    queryMock.mockResolvedValue({
      rows: [
        row({
          question: 'online gold ring order karni hai',
          resolved_intent: 'instagram_lead',
          corrected_route: 'policy_gap',
          feedback: 'incorrect'
        })
      ],
      rowCount: 1
    });
    const { loadLearningObservations } = await import('../services/learningObservationService.js');

    const [observation] = await loadLearningObservations(20);

    expect(observation.currentRoute).toBe('policy_gap');
    expect(observation.routeSource).toBe('reviewed_route');
    expect(observation.feedback).toBe('incorrect');
  });
});

function row(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    assistant_message_id: 'assistant-1',
    question: 'gold rate?',
    route: 'public_template_brain',
    resolved_intent: 'gold_rate',
    answer_source: 'Template Brain',
    confidence: 0.94,
    customer_language: 'hinglish',
    response_language: 'hinglish',
    language_fallback_reason: null,
    feedback: null,
    corrected_route: null,
    created_at: '2026-07-22T00:00:00.000Z',
    ...overrides
  };
}
