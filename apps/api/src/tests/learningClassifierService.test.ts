import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  discoverLearningClusters,
  predictIntentWithModel,
  projectEmbedding,
  trainObserveOnlyIntentModel,
  type LearningVectorSample
} from '../services/learningClassifierService.js';

describe('learning classifier service', () => {
  it('trains a deterministic three-way evaluated shadow classifier', () => {
    const samples = syntheticSamples();
    const first = trainObserveOnlyIntentModel(samples, { epochs: 70 });
    const second = trainObserveOnlyIntentModel(samples, { epochs: 70 });

    expect(first.weights).toEqual(second.weights);
    expect(first.thresholds).toEqual(second.thresholds);
    expect(first.metrics.accuracy).toBeGreaterThanOrEqual(0.95);
    expect(first.metrics.macroF1).toBeGreaterThanOrEqual(0.95);
    expect(first.metrics.expectedCalibrationError).toBeLessThanOrEqual(0.15);
    expect(first.metrics.meanConfidence).toBeGreaterThan(0);
    expect(first.accepted).toBe(true);

    expect(predictIntentWithModel(first, [1, 0.03, 0.01, 0, 0, 0]).label).toBe('gold_rate');
    expect(predictIntentWithModel(first, [0.02, 1, 0.01, 0, 0, 0]).label).toBe('exchange');
    expect(predictIntentWithModel(first, [0.01, 0.02, 1, 0, 0, 0]).label).toBe('showroom');
  });

  it('sends an out-of-distribution vector to review', () => {
    const model = trainObserveOnlyIntentModel(syntheticSamples(), { epochs: 70 });
    const prediction = predictIntentWithModel(model, [0, 0, 0, 1, 0, 0]);

    expect(prediction.outOfDistribution).toBe(true);
    expect(prediction.disposition).toBe('review');
  });

  it('projects embeddings deterministically and preserves unit length', () => {
    const projected = projectEmbedding(Array.from({ length: 64 }, (_value, index) => index + 1), 12, 42);
    const magnitude = Math.sqrt(projected.reduce((sum, value) => sum + value * value, 0));
    expect(projected).toEqual(projectEmbedding(Array.from({ length: 64 }, (_value, index) => index + 1), 12, 42));
    expect(magnitude).toBeCloseTo(1, 8);
  });

  it('keeps a rare language stratum represented in the exemplar bank', () => {
    const samples = syntheticSamples().map((sample) => ({
      ...sample,
      stratum: sample.id.endsWith('-29') ? 'pa:gurmukhi' : 'en:latin'
    }));
    const model = trainObserveOnlyIntentModel(samples, { epochs: 70, exemplarsPerLabel: 2 });
    const rareHashes = new Set(
      samples.filter((sample) => sample.stratum === 'pa:gurmukhi').map((sample) => sample.textHash)
    );

    expect(model.exemplars.filter((exemplar) => rareHashes.has(exemplar.textHash))).toHaveLength(3);
  });

  it('runs bounded HDBSCAN discovery and rejects unsafe text', () => {
    const inputs = [
      ...clusterPoints('a', [1, 0], 6),
      ...clusterPoints('b', [0, 1], 6)
    ];
    const result = discoverLearningClusters(inputs, { minClusterSize: 3, minSamples: 2 });

    expect(result.algorithm).toBe('hdbscan');
    expect(result.total).toBe(12);
    expect(result.clustered + result.noise).toBe(12);
    expect(() =>
      discoverLearningClusters([
        { id: 'unsafe', textHash: hash('unsafe'), redactedText: 'call 9876543210', vector: [1, 0] },
        ...inputs
      ])
    ).toThrow(/unredacted PII/i);
  });

  it('rejects undersized labels instead of reporting a misleading model', () => {
    const samples = syntheticSamples();
    const undersized = [...samples.slice(0, 10), ...samples.slice(30, 35)];
    expect(() => trainObserveOnlyIntentModel(undersized)).toThrow(/at least 10 samples/i);
  });
});

function syntheticSamples(): LearningVectorSample[] {
  const definitions: Array<[string, number[]]> = [
    ['gold_rate', [1, 0, 0, 0, 0, 0]],
    ['exchange', [0, 1, 0, 0, 0, 0]],
    ['showroom', [0, 0, 1, 0, 0, 0]]
  ];
  return definitions.flatMap(([label, center]) =>
    Array.from({ length: 30 }, (_value, index) => {
      const vector = center.map((value, dimension) => value + (((index + 1) * (dimension + 3)) % 7) * 0.002);
      const id = `${label}-${index}`;
      return { id, textHash: hash(id), label, vector };
    })
  );
}

function clusterPoints(prefix: string, center: number[], count: number) {
  return Array.from({ length: count }, (_value, index) => {
    const vector = [center[0] + index * 0.002, center[1] + (count - index) * 0.002];
    return {
      id: `${prefix}-${index}`,
      textHash: hash(`${prefix}-${index}`),
      redactedText: `${prefix} jewellery question ${index}`,
      vector
    };
  });
}

function hash(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex');
}
