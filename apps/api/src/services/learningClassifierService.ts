import crypto from 'node:crypto';
import { HDBSCAN } from 'hdbscan-ts';
import { containsUnredactedLearningPii } from './learningPrivacyService.js';

export interface LearningVectorSample {
  id: string;
  textHash: string;
  label: string;
  vector: number[];
  stratum?: string;
}

export interface IntentLearningModel {
  schemaVersion: 1;
  mode: 'observe_only';
  createdAt: string;
  labels: string[];
  inputDimensions: number;
  projectionDimensions: number;
  projectionSeed: number;
  weights: number[][];
  biases: number[];
  centroids: Array<{ label: string; vector: number[] }>;
  exemplars: Array<{ label: string; textHash: string; vector: number[] }>;
  thresholds: {
    decisionScore: number;
    nearestSimilarity: number;
  };
  training: {
    samples: number;
    calibrationSamples: number;
    testSamples: number;
    epochs: number;
    learningRate: number;
    l2: number;
  };
  metrics: LearningEvaluation;
  accepted: boolean;
  acceptanceReasons: string[];
}

export interface LearningPrediction {
  label: string;
  logisticLabel: string;
  knnLabel: string;
  confidence: number;
  margin: number;
  nearestSimilarity: number;
  centroidSimilarity: number;
  decisionScore: number;
  agreement: boolean;
  outOfDistribution: boolean;
  disposition: 'candidate' | 'review';
}

export interface LearningEvaluation {
  accuracy: number;
  macroF1: number;
  candidatePrecision: number;
  candidateCoverage: number;
  meanConfidence?: number;
  expectedCalibrationError?: number;
  total: number;
  candidates: number;
  correctCandidates: number;
  confusion: Record<string, Record<string, number>>;
}

export interface LearningClusterInput {
  id: string;
  textHash: string;
  redactedText: string;
  vector: number[];
}

export interface LearningCluster {
  clusterId: number;
  size: number;
  meanProbability: number;
  memberIds: string[];
  textHashes: string[];
  redactedExamples: string[];
}

export interface LearningClusterResult {
  algorithm: 'hdbscan';
  total: number;
  clustered: number;
  noise: number;
  truncated: boolean;
  clusters: LearningCluster[];
}

type TrainOptions = {
  projectionDimensions?: number;
  projectionSeed?: number;
  splitSeed?: string;
  epochs?: number;
  learningRate?: number;
  l2?: number;
  exemplarsPerLabel?: number;
  targetCandidatePrecision?: number;
  minMacroF1?: number;
  minCandidateCoverage?: number;
  maxCalibrationError?: number;
};

const defaultOptions = {
  projectionDimensions: 128,
  projectionSeed: 0x51a7f00d,
  splitSeed: 'sunaar-learning-v1',
  epochs: 55,
  learningRate: 0.08,
  l2: 0.0005,
  exemplarsPerLabel: 32,
  targetCandidatePrecision: 0.98,
  minMacroF1: 0.9,
  minCandidateCoverage: 0.35,
  maxCalibrationError: 0.15
} satisfies Required<TrainOptions>;

export function trainObserveOnlyIntentModel(samples: LearningVectorSample[], inputOptions: TrainOptions = {}) {
  const options = { ...defaultOptions, ...inputOptions };
  validateSamples(samples);
  const split = stratifiedThreeWaySplit(samples, options.splitSeed);
  const inputDimensions = samples[0].vector.length;
  const projectionDimensions = Math.min(inputDimensions, options.projectionDimensions);
  const labels = [...new Set(split.training.map((sample) => sample.label))].sort();
  const projectedTraining = split.training.map((sample) => ({
    ...sample,
    vector: projectEmbedding(sample.vector, projectionDimensions, options.projectionSeed)
  }));

  const fitted = fitSoftmax(projectedTraining, labels, {
    epochs: options.epochs,
    learningRate: options.learningRate,
    l2: options.l2,
    seed: options.projectionSeed
  });
  const centroids = buildCentroids(projectedTraining, labels);
  const exemplars = buildExemplars(projectedTraining, centroids, options.exemplarsPerLabel);
  const baseModel: IntentLearningModel = {
    schemaVersion: 1,
    mode: 'observe_only',
    createdAt: new Date().toISOString(),
    labels,
    inputDimensions,
    projectionDimensions,
    projectionSeed: options.projectionSeed,
    weights: fitted.weights.map((row) => Array.from(row)),
    biases: Array.from(fitted.biases),
    centroids,
    exemplars,
    thresholds: { decisionScore: 1.1, nearestSimilarity: -1 },
    training: {
      samples: split.training.length,
      calibrationSamples: split.calibration.length,
      testSamples: split.test.length,
      epochs: options.epochs,
      learningRate: options.learningRate,
      l2: options.l2
    },
    metrics: emptyEvaluation(),
    accepted: false,
    acceptanceReasons: []
  };

  const calibration = split.calibration.map((sample) => ({
    expected: sample.label,
    prediction: predictIntentWithModel(baseModel, sample.vector, true)
  }));
  const correctSimilarities = calibration
    .filter((item) => item.prediction.label === item.expected)
    .map((item) => item.prediction.nearestSimilarity)
    .sort((a, b) => a - b);
  baseModel.thresholds.nearestSimilarity = clamp(quantile(correctSimilarities, 0.05) - 0.03, -0.25, 0.95);
  baseModel.thresholds.decisionScore = calibrateDecisionThreshold(
    calibration,
    baseModel.thresholds.nearestSimilarity,
    1
  );

  const testResults = split.test.map((sample) => ({
    expected: sample.label,
    prediction: predictIntentWithModel(baseModel, sample.vector)
  }));
  baseModel.metrics = evaluatePredictions(testResults, labels);
  baseModel.acceptanceReasons = acceptanceReasons(baseModel.metrics, options);
  baseModel.accepted = baseModel.acceptanceReasons.length === 0;
  return baseModel;
}

export function predictIntentWithModel(model: IntentLearningModel, vector: number[], ignoreThresholds = false): LearningPrediction {
  if (vector.length !== model.inputDimensions) {
    throw new Error(`Learning model expected ${model.inputDimensions} dimensions, received ${vector.length}.`);
  }
  const projected = projectEmbedding(vector, model.projectionDimensions, model.projectionSeed);
  const logisticProbabilities = softmax(model.weights.map((weights, index) => dot(weights, projected) + model.biases[index]));
  const logisticRanked = rankProbabilities(model.labels, logisticProbabilities);
  const logisticLabel = logisticRanked[0].label;

  const neighbors = model.exemplars
    .map((exemplar) => ({ label: exemplar.label, similarity: cosine(exemplar.vector, projected) }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 5);
  const knnVotes = new Map<string, number>();
  for (const neighbor of neighbors) {
    const weight = Math.max(0, neighbor.similarity) ** 4;
    knnVotes.set(neighbor.label, (knnVotes.get(neighbor.label) ?? 0) + weight);
  }
  const voteTotal = [...knnVotes.values()].reduce((sum, value) => sum + value, 0);
  const knnProbabilities = model.labels.map((label) => (voteTotal ? (knnVotes.get(label) ?? 0) / voteTotal : 0));
  const knnRanked = rankProbabilities(model.labels, knnProbabilities);
  const knnLabel = voteTotal ? knnRanked[0].label : logisticLabel;

  const combinedProbabilities = logisticProbabilities.map((value, index) => value * 0.7 + knnProbabilities[index] * 0.3);
  const combinedRanked = rankProbabilities(model.labels, combinedProbabilities);
  const label = combinedRanked[0].label;
  const confidence = combinedRanked[0].probability;
  const margin = confidence - (combinedRanked[1]?.probability ?? 0);
  const nearestSimilarity = neighbors[0]?.similarity ?? -1;
  const centroidSimilarity = Math.max(
    ...model.centroids.map((centroid) => cosine(centroid.vector, projected))
  );
  const agreement = logisticLabel === knnLabel && label === logisticLabel;
  const outOfDistribution = nearestSimilarity < model.thresholds.nearestSimilarity;
  const decisionScore =
    confidence * 0.55 +
    margin * 0.2 +
    similarityScore(nearestSimilarity) * 0.15 +
    similarityScore(centroidSimilarity) * 0.1;
  const candidate = ignoreThresholds
    ? agreement
    : agreement && !outOfDistribution && decisionScore >= model.thresholds.decisionScore;

  return {
    label,
    logisticLabel,
    knnLabel,
    confidence,
    margin,
    nearestSimilarity,
    centroidSimilarity,
    decisionScore,
    agreement,
    outOfDistribution,
    disposition: candidate ? 'candidate' : 'review'
  };
}

export function projectEmbedding(vector: number[], targetDimensions: number, seed: number) {
  if (!Number.isInteger(targetDimensions) || targetDimensions < 2) {
    throw new Error('Projection dimensions must be an integer greater than one.');
  }
  if (targetDimensions >= vector.length) return normalize(vector);

  const projected = new Array<number>(targetDimensions).fill(0);
  for (let index = 0; index < vector.length; index += 1) {
    const mixed = mix32((index + 1) ^ seed);
    const bucket = mixed % targetDimensions;
    const sign = (mixed & 0x80000000) === 0 ? 1 : -1;
    projected[bucket] += vector[index] * sign;
  }
  return normalize(projected);
}

export function discoverLearningClusters(
  inputs: LearningClusterInput[],
  options: { projectionDimensions?: number; projectionSeed?: number; minClusterSize?: number; minSamples?: number; maxPoints?: number } = {}
): LearningClusterResult {
  const maxPoints = options.maxPoints ?? 2000;
  const selected = inputs
    .slice()
    .sort((a, b) => a.textHash.localeCompare(b.textHash))
    .slice(0, maxPoints);
  for (const input of selected) {
    if (containsUnredactedLearningPii(input.redactedText)) {
      throw new Error(`Learning cluster input ${input.id} contains unredacted PII.`);
    }
  }
  const minClusterSize = Math.max(2, options.minClusterSize ?? 4);
  if (selected.length < minClusterSize) {
    return {
      algorithm: 'hdbscan',
      total: selected.length,
      clustered: 0,
      noise: selected.length,
      truncated: inputs.length > selected.length,
      clusters: []
    };
  }

  const dimensions = Math.min(selected[0].vector.length, options.projectionDimensions ?? 32);
  const seed = options.projectionSeed ?? defaultOptions.projectionSeed;
  const projected = selected.map((input) => projectEmbedding(input.vector, dimensions, seed));
  const hdbscan = new HDBSCAN({
    minClusterSize,
    minSamples: Math.max(2, options.minSamples ?? Math.min(4, minClusterSize)),
    shouldSkipRootCluster: true
  });
  const labels = hdbscan.fit(projected);
  const probabilities = hdbscan.probabilities_ ?? labels.map(() => 0);
  const groups = new Map<number, number[]>();
  labels.forEach((label, index) => {
    if (label < 0) return;
    const group = groups.get(label) ?? [];
    group.push(index);
    groups.set(label, group);
  });
  const clusters = [...groups.entries()]
    .map(([clusterId, indices]) => ({
      clusterId,
      size: indices.length,
      meanProbability: average(indices.map((index) => probabilities[index] ?? 0)),
      memberIds: indices.map((index) => selected[index].id),
      textHashes: indices.map((index) => selected[index].textHash),
      redactedExamples: indices.slice(0, 3).map((index) => selected[index].redactedText)
    }))
    .sort((a, b) => b.size - a.size || a.clusterId - b.clusterId);
  const clustered = clusters.reduce((sum, cluster) => sum + cluster.size, 0);
  return {
    algorithm: 'hdbscan',
    total: selected.length,
    clustered,
    noise: selected.length - clustered,
    truncated: inputs.length > selected.length,
    clusters
  };
}

function validateSamples(samples: LearningVectorSample[]) {
  if (!samples.length) throw new Error('Learning model requires samples.');
  const dimensions = samples[0].vector.length;
  if (dimensions < 2) throw new Error('Learning vectors must have at least two dimensions.');
  const byLabel = new Map<string, number>();
  const ids = new Set<string>();
  for (const sample of samples) {
    if (!sample.id || !sample.textHash || !sample.label) throw new Error('Learning samples require id, textHash, and label.');
    if (ids.has(sample.id)) throw new Error(`Duplicate learning sample id: ${sample.id}.`);
    ids.add(sample.id);
    if (sample.vector.length !== dimensions || sample.vector.some((value) => !Number.isFinite(value))) {
      throw new Error(`Learning sample ${sample.id} has an invalid vector.`);
    }
    byLabel.set(sample.label, (byLabel.get(sample.label) ?? 0) + 1);
  }
  if (byLabel.size < 2) throw new Error('Learning model requires at least two labels.');
  const undersized = [...byLabel.entries()].filter(([, count]) => count < 10);
  if (undersized.length) {
    throw new Error(`Each learning label requires at least 10 samples: ${undersized.map(([label, count]) => `${label}=${count}`).join(', ')}.`);
  }
}

function stratifiedThreeWaySplit(samples: LearningVectorSample[], seed: string) {
  const groups = new Map<string, LearningVectorSample[]>();
  for (const sample of samples) {
    const group = groups.get(sample.label) ?? [];
    group.push(sample);
    groups.set(sample.label, group);
  }
  const training: LearningVectorSample[] = [];
  const calibration: LearningVectorSample[] = [];
  const test: LearningVectorSample[] = [];
  for (const [label, group] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const labelTraining: LearningVectorSample[] = [];
    const labelCalibration: LearningVectorSample[] = [];
    const labelTest: LearningVectorSample[] = [];
    const strata = new Map<string, LearningVectorSample[]>();
    for (const sample of group) {
      const stratum = sample.stratum ?? 'und';
      const stratumSamples = strata.get(stratum) ?? [];
      stratumSamples.push(sample);
      strata.set(stratum, stratumSamples);
    }
    for (const [stratum, stratumSamples] of [...strata.entries()].sort(([left], [right]) => left.localeCompare(right))) {
      const sorted = stratumSamples
        .slice()
        .sort((left, right) =>
          stableKey(`${seed}|${label}|${stratum}|${left.textHash}`).localeCompare(
            stableKey(`${seed}|${label}|${stratum}|${right.textHash}`)
          )
        );
      if (sorted.length < 3) {
        labelTraining.push(...sorted);
        continue;
      }
      const testCount = Math.max(1, Math.floor(sorted.length * 0.2));
      const calibrationCount = Math.max(1, Math.floor(sorted.length * 0.2));
      labelTest.push(...sorted.slice(0, testCount));
      labelCalibration.push(...sorted.slice(testCount, testCount + calibrationCount));
      labelTraining.push(...sorted.slice(testCount + calibrationCount));
    }
    ensureMinimumHoldout(labelTraining, labelTest, 2, `${seed}|${label}|test`);
    ensureMinimumHoldout(labelTraining, labelCalibration, 2, `${seed}|${label}|calibration`);
    test.push(...labelTest);
    calibration.push(...labelCalibration);
    training.push(...labelTraining);
  }
  return { training, calibration, test };
}

function fitSoftmax(
  samples: LearningVectorSample[],
  labels: string[],
  options: { epochs: number; learningRate: number; l2: number; seed: number }
) {
  const dimensions = samples[0].vector.length;
  const weights = labels.map(() => new Float64Array(dimensions));
  const biases = new Float64Array(labels.length);
  const labelIndexes = new Map(labels.map((label, index) => [label, index]));
  const random = mulberry32(options.seed);
  const indexes = samples.map((_sample, index) => index);

  for (let epoch = 0; epoch < options.epochs; epoch += 1) {
    shuffle(indexes, random);
    const learningRate = options.learningRate / Math.sqrt(1 + epoch * 0.15);
    const shrink = 1 - (learningRate * options.l2) / samples.length;
    for (const sampleIndex of indexes) {
      const sample = samples[sampleIndex];
      const expected = labelIndexes.get(sample.label);
      if (expected === undefined) continue;
      const probabilities = softmax(weights.map((row, index) => dot(row, sample.vector) + biases[index]));
      for (let classIndex = 0; classIndex < labels.length; classIndex += 1) {
        const error = probabilities[classIndex] - (classIndex === expected ? 1 : 0);
        const row = weights[classIndex];
        for (let dimension = 0; dimension < dimensions; dimension += 1) {
          row[dimension] = row[dimension] * shrink - learningRate * error * sample.vector[dimension];
        }
        biases[classIndex] -= learningRate * error;
      }
    }
  }
  return { weights, biases };
}

function buildCentroids(samples: LearningVectorSample[], labels: string[]) {
  return labels.map((label) => {
    const matching = samples.filter((sample) => sample.label === label);
    const centroid = new Array<number>(samples[0].vector.length).fill(0);
    for (const sample of matching) {
      sample.vector.forEach((value, index) => {
        centroid[index] += value;
      });
    }
    return { label, vector: normalize(centroid) };
  });
}

function buildExemplars(
  samples: LearningVectorSample[],
  centroids: Array<{ label: string; vector: number[] }>,
  perLabel: number
) {
  return centroids.flatMap((centroid) => {
    const matching = samples
      .filter((sample) => sample.label === centroid.label)
      .slice()
      .sort((left, right) => left.textHash.localeCompare(right.textHash));
    const count = Math.min(perLabel, matching.length);
    const byStratum = new Map<string, LearningVectorSample[]>();
    for (const sample of matching) {
      const stratum = sample.stratum ?? 'und';
      const group = byStratum.get(stratum) ?? [];
      group.push(sample);
      byStratum.set(stratum, group);
    }
    const selected = [...byStratum.entries()]
      .sort(([left], [right]) =>
        stableKey(`sunaar-exemplar-stratum-v1|${centroid.label}|${left}`).localeCompare(
          stableKey(`sunaar-exemplar-stratum-v1|${centroid.label}|${right}`)
        )
      )
      .map(([, group]) =>
        group
          .slice()
          .sort(
            (left, right) =>
              cosine(right.vector, centroid.vector) - cosine(left.vector, centroid.vector) ||
              left.textHash.localeCompare(right.textHash)
          )[0]
      )
      .slice(0, count);
    const selectedHashes = new Set(selected.map((sample) => sample.textHash));
    while (selected.length < count) {
      const next = matching
        .filter((sample) => !selectedHashes.has(sample.textHash))
        .map((sample) => ({
          sample,
          distance: selected.length
            ? Math.min(...selected.map((chosen) => 1 - cosine(sample.vector, chosen.vector)))
            : 1 - cosine(sample.vector, centroid.vector)
        }))
        .sort((left, right) => right.distance - left.distance || left.sample.textHash.localeCompare(right.sample.textHash))[0]
        ?.sample;
      if (!next) break;
      selected.push(next);
      selectedHashes.add(next.textHash);
    }
    return selected.map((sample) => ({
      label: centroid.label,
      textHash: sample.textHash,
      vector: sample.vector
    }));
  });
}

function calibrateDecisionThreshold(
  items: Array<{ expected: string; prediction: LearningPrediction }>,
  nearestSimilarity: number,
  targetPrecision: number
) {
  const eligible = items
    .filter((item) => item.prediction.agreement && item.prediction.nearestSimilarity >= nearestSimilarity)
    .sort((a, b) => b.prediction.decisionScore - a.prediction.decisionScore);
  const minCandidates = Math.max(4, Math.ceil(items.length * 0.15));
  let correct = 0;
  let selectedThreshold = 1.1;
  for (let index = 0; index < eligible.length; index += 1) {
    if (eligible[index].prediction.label === eligible[index].expected) correct += 1;
    const count = index + 1;
    const precision = correct / count;
    if (count >= minCandidates && precision >= targetPrecision) {
      selectedThreshold = eligible[index].prediction.decisionScore;
    }
  }
  return selectedThreshold;
}

function evaluatePredictions(
  results: Array<{ expected: string; prediction: LearningPrediction }>,
  labels: string[]
): LearningEvaluation {
  const confusion: Record<string, Record<string, number>> = {};
  let correct = 0;
  let candidates = 0;
  let correctCandidates = 0;
  const calibrationBins = Array.from({ length: 10 }, () => ({ count: 0, correct: 0, confidence: 0 }));
  for (const label of labels) confusion[label] = {};
  for (const result of results) {
    confusion[result.expected] ??= {};
    confusion[result.expected][result.prediction.label] = (confusion[result.expected][result.prediction.label] ?? 0) + 1;
    if (result.prediction.label === result.expected) correct += 1;
    const bin = calibrationBins[Math.min(9, Math.floor(clamp(result.prediction.confidence, 0, 1) * 10))];
    bin.count += 1;
    bin.confidence += result.prediction.confidence;
    if (result.prediction.label === result.expected) bin.correct += 1;
    if (result.prediction.disposition === 'candidate') {
      candidates += 1;
      if (result.prediction.label === result.expected) correctCandidates += 1;
    }
  }
  const f1Scores = labels.map((label) => {
    const truePositive = confusion[label]?.[label] ?? 0;
    const falsePositive = labels.reduce((sum, expected) => sum + (expected === label ? 0 : confusion[expected]?.[label] ?? 0), 0);
    const falseNegative = Object.entries(confusion[label] ?? {}).reduce(
      (sum, [predicted, count]) => sum + (predicted === label ? 0 : count),
      0
    );
    const precision = truePositive / Math.max(1, truePositive + falsePositive);
    const recall = truePositive / Math.max(1, truePositive + falseNegative);
    return precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  });
  const expectedCalibrationError = calibrationBins.reduce((total, bin) => {
    if (!bin.count) return total;
    const accuracy = bin.correct / bin.count;
    const confidence = bin.confidence / bin.count;
    return total + (bin.count / Math.max(1, results.length)) * Math.abs(accuracy - confidence);
  }, 0);
  return {
    accuracy: correct / Math.max(1, results.length),
    macroF1: average(f1Scores),
    candidatePrecision: correctCandidates / Math.max(1, candidates),
    candidateCoverage: candidates / Math.max(1, results.length),
    meanConfidence: average(results.map((result) => result.prediction.confidence)),
    expectedCalibrationError,
    total: results.length,
    candidates,
    correctCandidates,
    confusion
  };
}

function acceptanceReasons(metrics: LearningEvaluation, options: Required<TrainOptions>) {
  const reasons: string[] = [];
  if (metrics.macroF1 < options.minMacroF1) {
    reasons.push(`macro F1 ${metrics.macroF1.toFixed(4)} is below ${options.minMacroF1.toFixed(4)}`);
  }
  if (metrics.candidatePrecision < options.targetCandidatePrecision) {
    reasons.push(
      `candidate precision ${metrics.candidatePrecision.toFixed(4)} is below ${options.targetCandidatePrecision.toFixed(4)}`
    );
  }
  if (metrics.candidateCoverage < options.minCandidateCoverage) {
    reasons.push(`candidate coverage ${metrics.candidateCoverage.toFixed(4)} is below ${options.minCandidateCoverage.toFixed(4)}`);
  }
  if ((metrics.expectedCalibrationError ?? 1) > options.maxCalibrationError) {
    reasons.push(
      `calibration error ${(metrics.expectedCalibrationError ?? 1).toFixed(4)} is above ${options.maxCalibrationError.toFixed(4)}`
    );
  }
  return reasons;
}

function emptyEvaluation(): LearningEvaluation {
  return {
    accuracy: 0,
    macroF1: 0,
    candidatePrecision: 0,
    candidateCoverage: 0,
    meanConfidence: 0,
    expectedCalibrationError: 0,
    total: 0,
    candidates: 0,
    correctCandidates: 0,
    confusion: {}
  };
}

function ensureMinimumHoldout(
  training: LearningVectorSample[],
  holdout: LearningVectorSample[],
  minimum: number,
  seed: string
) {
  while (holdout.length < minimum && training.length > minimum) {
    const stratumCounts = new Map<string, number>();
    for (const sample of training) {
      const stratum = sample.stratum ?? 'und';
      stratumCounts.set(stratum, (stratumCounts.get(stratum) ?? 0) + 1);
    }
    const candidates = training
      .filter((sample) => (stratumCounts.get(sample.stratum ?? 'und') ?? 0) > 1)
      .sort((left, right) =>
        stableKey(`${seed}|${left.textHash}`).localeCompare(stableKey(`${seed}|${right.textHash}`))
      );
    const selected = candidates[0] ?? training
      .slice()
      .sort((left, right) =>
        stableKey(`${seed}|fallback|${left.textHash}`).localeCompare(
          stableKey(`${seed}|fallback|${right.textHash}`)
        )
      )[0];
    if (!selected) break;
    training.splice(training.indexOf(selected), 1);
    holdout.push(selected);
  }
}

function rankProbabilities(labels: string[], probabilities: number[]) {
  return labels
    .map((label, index) => ({ label, probability: probabilities[index] ?? 0 }))
    .sort((a, b) => b.probability - a.probability || a.label.localeCompare(b.label));
}

function softmax(logits: number[]) {
  const maximum = Math.max(...logits);
  const exponentials = logits.map((value) => Math.exp(clamp(value - maximum, -60, 60)));
  const total = exponentials.reduce((sum, value) => sum + value, 0) || 1;
  return exponentials.map((value) => value / total);
}

function normalize(vector: ArrayLike<number>) {
  const values = Array.from(vector);
  const magnitude = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
  if (!Number.isFinite(magnitude) || magnitude <= Number.EPSILON) {
    throw new Error('Learning vector must be finite and non-zero.');
  }
  return values.map((value) => value / magnitude);
}

function dot(left: ArrayLike<number>, right: ArrayLike<number>) {
  let total = 0;
  for (let index = 0; index < left.length; index += 1) total += left[index] * right[index];
  return total;
}

function cosine(left: ArrayLike<number>, right: ArrayLike<number>) {
  return dot(left, right);
}

function similarityScore(similarity: number) {
  return clamp((similarity + 1) / 2, 0, 1);
}

function quantile(sorted: number[], value: number) {
  if (!sorted.length) return 1;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor(value * (sorted.length - 1))));
  return sorted[index];
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function stableKey(input: string) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function mix32(value: number) {
  let mixed = value >>> 0;
  mixed = Math.imul(mixed ^ (mixed >>> 16), 0x7feb352d);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x846ca68b);
  return (mixed ^ (mixed >>> 16)) >>> 0;
}

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(values: number[], random: () => number) {
  for (let index = values.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [values[index], values[other]] = [values[other], values[index]];
  }
}
