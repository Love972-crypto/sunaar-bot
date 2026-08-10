import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { closeDb } from '../db.js';
import { embedTexts, currentEmbeddingMetadata } from '../services/embeddingService.js';
import {
  discoverLearningClusters,
  predictIntentWithModel,
  trainObserveOnlyIntentModel,
  type IntentLearningModel,
  type LearningClusterInput,
  type LearningPrediction,
  type LearningVectorSample
} from '../services/learningClassifierService.js';
import { loadTrustedLearningDataset, type TrustedLearningTextSample } from '../services/learningDatasetService.js';
import { activateShadowLearningRun } from '../services/learningModelRegistryService.js';
import { loadLearningObservations, type LearningObservation } from '../services/learningObservationService.js';
import { containsUnredactedLearningPii } from '../services/learningPrivacyService.js';
import { loadTrustedShadowLearningSamples } from '../services/learningTrustedObservationService.js';
import { computeQaSourceFingerprint, fingerprintFile } from '../services/qaIntegrityService.js';
import { resolveProjectPath } from '../utils/paths.js';

type Args = {
  summaryPath: string;
  outDir: string;
  maxPerLabel: number;
  minPerLabel: number;
  maxObservations: number;
  clusterMinSize: number;
  allowStaleEvidence: boolean;
  activateShadow: boolean;
};

type ObservationResult = LearningObservation & {
  prediction: LearningPrediction;
  comparison: 'agree' | 'disagree' | 'unknown_route' | 'feedback_blocked' | 'model_review';
};

const args = parseArgs(process.argv.slice(2));
const outDir = resolveOutputDirectory(args.outDir);
await fs.mkdir(outDir, { recursive: true });

let exitCode = 0;
try {
  const currentSource = await computeQaSourceFingerprint(resolveProjectPath('.'));
  const dataset = await loadTrustedLearningDataset({
    summaryPath: args.summaryPath,
    maxPerLabel: args.maxPerLabel,
    minPerLabel: args.minPerLabel,
    minimumTotal: 100_000
  });
  const evidenceSourceMatches = dataset.summary.sourceFingerprint === currentSource.value;
  if (!evidenceSourceMatches && !args.allowStaleEvidence) {
    throw new Error(
      `QA evidence source ${dataset.summary.sourceFingerprint ?? 'missing'} does not match current source ${currentSource.value}. ` +
        'Run fresh accepted QA or use --allow-stale-evidence for a non-accepted development diagnostic.'
    );
  }

  const embeddingMetadata = currentEmbeddingMetadata();
  if (!['transformers', 'deterministic'].includes(embeddingMetadata.embedding_provider)) {
    throw new Error(
      `Learning audit blocks remote embedding provider ${embeddingMetadata.embedding_provider}; use transformers or deterministic embeddings.`
    );
  }

  console.log(
    `learning evidence round=${dataset.summary.round} labels=${Object.keys(dataset.stats.labels).length} samples=${dataset.samples.length}`
  );
  const trustedObservations = await loadTrustedShadowLearningSamples(
    config.LEARNING_PSEUDO_LABEL_MAX_PER_ROUTE,
    currentSource.value
  );
  const combinedSamples = mergeLearningSamples(dataset.samples, trustedObservations.samples);
  console.log(
    `learning trusted observations selected=${trustedObservations.stats.selectedRows} combined_samples=${combinedSamples.length}`
  );
  const embeddingCache = new Map<string, number[]>();
  await populateEmbeddingCache(
    combinedSamples.map((sample) => ({ textHash: sample.textHash, text: sample.text })),
    embeddingCache,
    'training embeddings'
  );
  const trainingVectors: LearningVectorSample[] = combinedSamples.map((sample) => ({
    id: sample.id,
    textHash: sample.textHash,
    label: sample.label,
    vector: requiredCachedEmbedding(sample.textHash, embeddingCache),
    stratum: sample.stratum
  }));

  const model = trainObserveOnlyIntentModel(trainingVectors);
  const observations = await loadLearningObservations(args.maxObservations);
  await populateEmbeddingCache(
    observations.map((observation) => ({ textHash: observation.questionHash, text: observation.redactedQuestion })),
    embeddingCache,
    'observation embeddings'
  );
  const observationResults: ObservationResult[] = [];
  const clusterInputs: LearningClusterInput[] = [];
  for (let index = 0; index < observations.length; index += 1) {
    const observation = observations[index];
    if (containsUnredactedLearningPii(observation.redactedQuestion)) {
      throw new Error(`Observation ${observation.id} still contains PII after redaction.`);
    }
    const vector = requiredCachedEmbedding(observation.questionHash, embeddingCache);
    const prediction = predictIntentWithModel(model, vector);
    const comparison = compareObservation(observation, prediction);
    observationResults.push({ ...observation, prediction, comparison });
    if (comparison !== 'agree') {
      clusterInputs.push({
        id: observation.id,
        textHash: observation.questionHash,
        redactedText: observation.redactedQuestion,
        vector
      });
    }
  }
  const clusters = discoverLearningClusters(clusterInputs, {
    minClusterSize: args.clusterMinSize,
    maxPoints: Math.min(2000, args.maxObservations)
  });

  const sourceAccepted = evidenceSourceMatches;
  const privacyViolations = observationResults.filter((row) => containsUnredactedLearningPii(row.redactedQuestion)).length;
  const accepted = model.accepted && sourceAccepted && privacyViolations === 0;
  const summary = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    mode: 'observe_only',
    accepted,
    promotionAllowed: false,
    productionRoutingEnabled: false,
    evidence: dataset.summary,
    evidenceSourceMatches,
    currentSourceFingerprint: currentSource.value,
    currentSourceFileCount: currentSource.fileCount,
    embedding: embeddingMetadata,
    dataset: dataset.stats,
    trustedObservations: trustedObservations.stats,
    model: {
      accepted: model.accepted,
      acceptanceReasons: model.acceptanceReasons,
      labels: model.labels.length,
      thresholds: model.thresholds,
      training: model.training,
      metrics: model.metrics
    },
    observations: {
      total: observationResults.length,
      agree: observationResults.filter((row) => row.comparison === 'agree').length,
      disagree: observationResults.filter((row) => row.comparison === 'disagree').length,
      modelReview: observationResults.filter((row) => row.comparison === 'model_review').length,
      feedbackBlocked: observationResults.filter((row) => row.comparison === 'feedback_blocked').length,
      unknownRoute: observationResults.filter((row) => row.comparison === 'unknown_route').length,
      privacyViolations
    },
    clustering: {
      algorithm: clusters.algorithm,
      total: clusters.total,
      clustered: clusters.clustered,
      noise: clusters.noise,
      clusterCount: clusters.clusters.length,
      truncated: clusters.truncated
    }
  };

  const modelPath = path.join(outDir, 'model.json');
  const observationsPath = path.join(outDir, 'observations.json');
  const clustersPath = path.join(outDir, 'clusters.json');
  const summaryPath = path.join(outDir, 'summary.json');
  const reportPath = path.join(outDir, 'report.md');
  await writeJson(modelPath, model);
  await writeJson(observationsPath, observationResults);
  await writeJson(clustersPath, clusters);
  await writeJson(summaryPath, summary);
  await fs.writeFile(reportPath, renderReport(summary), 'utf8');

  const artifacts = await Promise.all(
    [modelPath, observationsPath, clustersPath, summaryPath, reportPath].map(async (filePath) => fingerprintFile(filePath))
  );
  const integrityPath = path.join(outDir, 'integrity.json');
  await writeJson(integrityPath, {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    sourceFingerprint: currentSource,
    artifacts
  });
  const shadowActivation = args.activateShadow && accepted ? await activateShadowLearningRun(outDir) : null;

  console.log(`learning model accepted=${model.accepted} macro_f1=${model.metrics.macroF1.toFixed(4)}`);
  console.log(`learning audit accepted=${accepted} promotion_allowed=false`);
  if (shadowActivation) console.log(`learning shadow active model=${shadowActivation.id}`);
  console.log(`learning artifacts=${outDir}`);
  if (!accepted) exitCode = 1;
} catch (error) {
  exitCode = 1;
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  await writeJson(path.join(outDir, 'failure.json'), {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    accepted: false,
    promotionAllowed: false,
    productionRoutingEnabled: false,
    error: message
  });
  await fs.writeFile(
    path.join(outDir, 'report.md'),
    `# Sunaar Observe-Only Learning Audit\n\nAccepted: false\n\nPromotion allowed: false\n\n## Failure\n\n\`\`\`text\n${message}\n\`\`\`\n`,
    'utf8'
  );
  console.error(message);
} finally {
  await closeDb().catch(() => undefined);
}

process.exitCode = exitCode;

async function populateEmbeddingCache(
  inputs: Array<{ textHash: string; text: string }>,
  cache: Map<string, number[]>,
  label: string
) {
  const unique = [...new Map(inputs.map((input) => [input.textHash, input])).values()].filter(
    (input) => !cache.has(input.textHash)
  );
  const batchSize = 8;
  for (let offset = 0; offset < unique.length; offset += batchSize) {
    const batch = unique.slice(offset, offset + batchSize);
    const vectors = await embedTexts(batch.map((input) => input.text));
    if (vectors.length !== batch.length) throw new Error(`Embedding batch returned ${vectors.length} rows for ${batch.length} inputs.`);
    batch.forEach((input, index) => cache.set(input.textHash, vectors[index]));
    logProgress(label, Math.min(offset + batch.length, unique.length), unique.length, 24);
  }
}

function requiredCachedEmbedding(textHash: string, cache: Map<string, number[]>) {
  const vector = cache.get(textHash);
  if (!vector) throw new Error(`Missing cached embedding for ${textHash}.`);
  return vector;
}

function compareObservation(observation: LearningObservation, prediction: LearningPrediction): ObservationResult['comparison'] {
  if (
    (observation.feedback === 'incorrect' || observation.feedback === 'needs_update') &&
    observation.routeSource !== 'reviewed_route'
  ) {
    return 'feedback_blocked';
  }
  if (prediction.disposition === 'review') return 'model_review';
  if (!observation.currentRoute) return 'unknown_route';
  return prediction.label === observation.currentRoute ? 'agree' : 'disagree';
}

function renderReport(summary: Record<string, any>) {
  const metrics = summary.model.metrics as IntentLearningModel['metrics'];
  return [
    '# Sunaar Observe-Only Learning Audit',
    '',
    `Generated: ${summary.generatedAt}`,
    `Accepted: ${summary.accepted}`,
    'Promotion allowed: false',
    'Production routing enabled: false',
    '',
    '## Safety Boundary',
    '',
    '- This model does not answer customers and cannot update the knowledge base.',
    '- Accepted source-bound QA is authoritative; a small capped set of high-confidence shadow agreements or authenticated corrected reviews may extend phrasing coverage.',
    '- Disagreements and uncorrected negative reviews never become training labels.',
    '- Customer observations are PII-redacted before embedding or artifact writing.',
    '- Disagreement means REVIEW; it is not treated as a proven bot bug.',
    '',
    '## Evidence',
    '',
    `- Round: ${summary.evidence.round}`,
    `- Evidence source matches current source: ${summary.evidenceSourceMatches}`,
    `- Current source fingerprint: ${summary.currentSourceFingerprint}`,
    `- Selected samples: ${summary.dataset.selectedRows}`,
    `- Labels: ${Object.keys(summary.dataset.labels).length}`,
    `- Trusted shadow samples added: ${summary.trustedObservations.selectedRows}`,
    `- Authenticated reviewed samples: ${summary.trustedObservations.reviewedRows}`,
    '',
    '## Model Test Metrics',
    '',
    `- Model accepted: ${summary.model.accepted}`,
    `- Accuracy: ${metrics.accuracy.toFixed(4)}`,
    `- Macro F1: ${metrics.macroF1.toFixed(4)}`,
    `- Candidate precision: ${metrics.candidatePrecision.toFixed(4)}`,
    `- Candidate coverage: ${metrics.candidateCoverage.toFixed(4)}`,
    `- Mean confidence: ${(metrics.meanConfidence ?? 0).toFixed(4)}`,
    `- Expected calibration error: ${(metrics.expectedCalibrationError ?? 1).toFixed(4)}`,
    `- Test samples: ${metrics.total}`,
    `- Acceptance blockers: ${summary.model.acceptanceReasons.join('; ') || 'none'}`,
    '',
    '## Observations',
    '',
    `- Total: ${summary.observations.total}`,
    `- Agree: ${summary.observations.agree}`,
    `- Disagree candidates: ${summary.observations.disagree}`,
    `- Model review: ${summary.observations.modelReview}`,
    `- Feedback blocked: ${summary.observations.feedbackBlocked}`,
    `- Unknown route: ${summary.observations.unknownRoute}`,
    `- Privacy violations: ${summary.observations.privacyViolations}`,
    '',
    '## Topic Discovery',
    '',
    `- Algorithm: ${summary.clustering.algorithm}`,
    `- Candidate points: ${summary.clustering.total}`,
    `- Clusters: ${summary.clustering.clusterCount}`,
    `- Noise: ${summary.clustering.noise}`,
    '',
    '## Verdict',
    '',
    summary.accepted
      ? 'The shadow learning audit is technically accepted. It remains observe-only and cannot be promoted without a separate release decision.'
      : 'The shadow learning audit is not accepted. Keep it isolated and resolve the listed evidence or model-quality blockers.'
  ].join('\n');
}

function parseArgs(argv: string[]): Args {
  const date = new Date().toISOString().replace(/[:.]/g, '-');
  const args: Args = {
    summaryPath: '',
    outDir: `output/learning-engine/runs/${date}`,
    maxPerLabel: config.LEARNING_QA_MAX_PER_ROUTE,
    minPerLabel: 10,
    maxObservations: 500,
    clusterMinSize: 4,
    allowStaleEvidence: false,
    activateShadow: false
  };
  for (const arg of argv) {
    if (arg.startsWith('--summary=')) args.summaryPath = arg.slice('--summary='.length);
    else if (arg.startsWith('--out-dir=')) args.outDir = arg.slice('--out-dir='.length);
    else if (arg.startsWith('--max-per-label=')) args.maxPerLabel = integerArg(arg, '--max-per-label=', 10, 500);
    else if (arg.startsWith('--min-per-label=')) args.minPerLabel = integerArg(arg, '--min-per-label=', 10, 100);
    else if (arg.startsWith('--max-observations=')) args.maxObservations = integerArg(arg, '--max-observations=', 1, 5000);
    else if (arg.startsWith('--cluster-min-size=')) args.clusterMinSize = integerArg(arg, '--cluster-min-size=', 2, 100);
    else if (arg === '--allow-stale-evidence') args.allowStaleEvidence = true;
    else if (arg === '--activate-shadow') args.activateShadow = true;
  }
  if (!args.summaryPath) throw new Error('Usage: npm run learning:audit -- --summary=output/self-stress/<accepted-summary>.json');
  return args;
}

function integerArg(value: string, prefix: string, minimum: number, maximum: number) {
  const parsed = Number(value.slice(prefix.length));
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`${prefix.slice(2, -1)} must be an integer from ${minimum} to ${maximum}.`);
  }
  return parsed;
}

function resolveOutputDirectory(value: string) {
  const resolved = path.isAbsolute(value) ? path.resolve(value) : resolveProjectPath(value);
  const allowedRoot = resolveProjectPath('output/learning-engine/runs');
  if (resolved === allowedRoot || !resolved.startsWith(`${allowedRoot}${path.sep}`)) {
    throw new Error(`Learning output must be a child directory of ${allowedRoot}.`);
  }
  return resolved;
}

async function writeJson(filePath: string, value: unknown) {
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function mergeLearningSamples(
  qaSamples: TrustedLearningTextSample[],
  observationSamples: TrustedLearningTextSample[]
) {
  const merged = new Map(qaSamples.map((sample) => [sample.textHash, sample]));
  const qaLabels = new Set(qaSamples.map((sample) => sample.label));
  for (const sample of observationSamples) {
    if (!qaLabels.has(sample.label)) {
      console.warn(`trusted observation label ${sample.label} is not present in accepted QA and was blocked`);
      continue;
    }
    const existing = merged.get(sample.textHash);
    if (!existing) {
      merged.set(sample.textHash, sample);
      continue;
    }
    if (existing.label !== sample.label) {
      console.warn(`trusted observation conflict blocked for text hash ${sample.textHash}`);
    }
  }
  return [...merged.values()];
}

function logProgress(label: string, completed: number, total: number, every: number) {
  if (completed === total || completed % every === 0) console.log(`${label}: ${completed}/${total}`);
}
