import { describe, expect, it, vi } from 'vitest';
import type { IntentLearningModel } from '../services/learningClassifierService.js';
import type { ActiveShadowLearningModel } from '../services/learningModelRegistryService.js';
import { processLearningShadowTask } from '../services/learningShadowService.js';

describe('learning shadow service', () => {
  it('redacts PII, records an agreeing shadow prediction, and never changes the answer route', async () => {
    const embed = vi.fn().mockResolvedValue([1, 0]);
    const record = vi.fn().mockResolvedValue(undefined);

    const result = await processLearningShadowTask(
      {
        assistantMessageId: 'assistant-1',
        question: 'my name is Aman phone 9876543210, purana sona exchange karna hai',
        currentRoute: 'exchange',
        answerSource: 'Template Brain',
        answerConfidence: 0.99,
        languageFallbackReason: null
      },
      {
        getModel: async () => activeModel(),
        embed,
        record
      }
    );

    expect(result).toMatchObject({
      status: 'recorded',
      comparison: 'agree',
      trustedForRetraining: true,
      predictedRoute: 'exchange'
    });
    expect(embed).toHaveBeenCalledWith(expect.stringContaining('[PHONE]'));
    expect(embed).toHaveBeenCalledWith(expect.stringContaining('[NAME]'));
    expect(embed.mock.calls[0][0]).not.toContain('9876543210');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        assistantMessageId: 'assistant-1',
        modelId: 'model-1',
        currentRoute: 'exchange',
        comparison: 'agree',
        trustedForRetraining: true
      })
    );
    expect(record.mock.calls[0][0]).not.toHaveProperty('question');
  });

  it('never trusts a disagreement as a retraining label', async () => {
    const record = vi.fn().mockResolvedValue(undefined);
    const result = await processLearningShadowTask(
      {
        assistantMessageId: 'assistant-2',
        question: 'purana sona exchange karna hai',
        currentRoute: 'not_sold_metal',
        answerSource: 'Template Brain',
        answerConfidence: 0.99,
        languageFallbackReason: null
      },
      {
        getModel: async () => activeModel(),
        embed: async () => [1, 0],
        record
      }
    );

    expect(result).toMatchObject({ comparison: 'disagree', trustedForRetraining: false });
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ trustedForRetraining: false }));
  });

  it('does not create a prediction when no accepted shadow model is active', async () => {
    const embed = vi.fn();
    const record = vi.fn();
    const result = await processLearningShadowTask(
      {
        assistantMessageId: 'assistant-3',
        question: 'gold rate',
        currentRoute: 'gold_rate',
        answerSource: 'Template Brain',
        answerConfidence: 0.99,
        languageFallbackReason: null
      },
      {
        getModel: async () => null,
        embed,
        record
      }
    );

    expect(result).toEqual({ status: 'no_model' });
    expect(embed).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });
});

function activeModel(): ActiveShadowLearningModel {
  return {
    id: 'model-1',
    artifactDir: 'output/learning-engine/runs/test',
    modelSha256: 'a'.repeat(64),
    sourceFingerprint: 'b'.repeat(64),
    model: testModel()
  };
}

function testModel(): IntentLearningModel {
  return {
    schemaVersion: 1,
    mode: 'observe_only',
    createdAt: '2026-07-23T00:00:00.000Z',
    labels: ['exchange', 'not_sold_metal'],
    inputDimensions: 2,
    projectionDimensions: 2,
    projectionSeed: 1,
    weights: [
      [5, 0],
      [-5, 0]
    ],
    biases: [0, 0],
    centroids: [
      { label: 'exchange', vector: [1, 0] },
      { label: 'not_sold_metal', vector: [-1, 0] }
    ],
    exemplars: [
      { label: 'exchange', textHash: 'a'.repeat(64), vector: [1, 0] },
      { label: 'not_sold_metal', textHash: 'b'.repeat(64), vector: [-1, 0] }
    ],
    thresholds: { decisionScore: 0, nearestSimilarity: -1 },
    training: {
      samples: 20,
      calibrationSamples: 10,
      testSamples: 10,
      epochs: 1,
      learningRate: 0.1,
      l2: 0
    },
    metrics: {
      accuracy: 1,
      macroF1: 1,
      candidatePrecision: 1,
      candidateCoverage: 1,
      total: 10,
      candidates: 10,
      correctCandidates: 10,
      confusion: {}
    },
    accepted: true,
    acceptanceReasons: []
  };
}
