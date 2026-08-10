import { describe, expect, it } from 'vitest';
import type { IntentLearningModel } from '../services/learningClassifierService.js';
import {
  assertEmbeddingSignatureMatches,
  assertIntentLearningModel
} from '../services/learningModelRegistryService.js';

describe('learning model registry validation', () => {
  it('accepts a structurally valid observe-only model', () => {
    expect(assertIntentLearningModel(model())).toMatchObject({
      schemaVersion: 1,
      mode: 'observe_only',
      accepted: true
    });
  });

  it('rejects malformed or non-accepted models before shadow activation', () => {
    expect(() => assertIntentLearningModel({ ...model(), accepted: false })).toThrow(/accepted schema-1 observe-only/i);
    expect(() =>
      assertIntentLearningModel({
        ...model(),
        weights: [[1, 0]]
      })
    ).toThrow(/weights/i);
  });

  it('blocks a shadow model built with a different embedding runtime', () => {
    expect(() => assertEmbeddingSignatureMatches('model-a', 'abc123', 'abc123')).not.toThrow();
    expect(() => assertEmbeddingSignatureMatches('model-a', 'old-signature', 'new-signature')).toThrow(
      /embedding signature.*current runtime/i
    );
  });
});

function model(): IntentLearningModel {
  return {
    schemaVersion: 1,
    mode: 'observe_only',
    createdAt: '2026-07-23T00:00:00.000Z',
    labels: ['exchange', 'gold_rate'],
    inputDimensions: 2,
    projectionDimensions: 2,
    projectionSeed: 1,
    weights: [
      [1, 0],
      [-1, 0]
    ],
    biases: [0, 0],
    centroids: [
      { label: 'exchange', vector: [1, 0] },
      { label: 'gold_rate', vector: [-1, 0] }
    ],
    exemplars: [
      { label: 'exchange', textHash: 'a'.repeat(64), vector: [1, 0] },
      { label: 'gold_rate', textHash: 'b'.repeat(64), vector: [-1, 0] }
    ],
    thresholds: { decisionScore: 0.5, nearestSimilarity: 0.6 },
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
