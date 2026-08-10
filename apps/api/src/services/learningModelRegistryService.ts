import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { query, withTransaction } from '../db.js';
import type { IntentLearningModel, LearningPrediction } from './learningClassifierService.js';
import { currentEmbeddingMetadata } from './embeddingService.js';
import { computeQaSourceFingerprint, fingerprintFile } from './qaIntegrityService.js';
import { resolveProjectPath } from '../utils/paths.js';

const sha256 = z.string().regex(/^[0-9a-f]{64}$/i);

const runSummarySchema = z.object({
  schemaVersion: z.literal(1),
  mode: z.literal('observe_only'),
  accepted: z.literal(true),
  promotionAllowed: z.literal(false),
  productionRoutingEnabled: z.literal(false),
  evidence: z.object({
    round: z.string().min(1),
    sourceFingerprint: sha256
  }),
  evidenceSourceMatches: z.literal(true),
  currentSourceFingerprint: sha256,
  embedding: z.object({
    embedding_signature: z.string().min(1)
  }),
  model: z.object({
    accepted: z.literal(true),
    metrics: z.object({
      macroF1: z.number().finite().min(0).max(1),
      candidatePrecision: z.number().finite().min(0).max(1),
      candidateCoverage: z.number().finite().min(0).max(1)
    })
  }),
  observations: z.object({
    privacyViolations: z.literal(0)
  })
});

const integritySchema = z.object({
  schemaVersion: z.literal(1),
  sourceFingerprint: z.object({
    value: sha256
  }),
  artifacts: z.array(
    z.object({
      path: z.string().min(1),
      sha256
    })
  )
});

export interface ActiveShadowLearningModel {
  id: string;
  artifactDir: string;
  modelSha256: string;
  sourceFingerprint: string;
  model: IntentLearningModel;
}

export type ShadowPredictionRecord = {
  assistantMessageId: string;
  modelId: string;
  questionHash: string;
  currentRoute: string | null;
  prediction: LearningPrediction;
  comparison: 'agree' | 'disagree' | 'review' | 'unknown';
  trustedForRetraining: boolean;
};

type LearningModelRow = {
  id: string;
  artifact_dir: string;
  model_sha256: string;
  source_fingerprint: string;
  embedding_signature: string;
};

export async function activateShadowLearningRun(runDirectory: string) {
  const artifactDir = resolveLearningRunDirectory(runDirectory);
  const modelPath = path.join(artifactDir, 'model.json');
  const summaryPath = path.join(artifactDir, 'summary.json');
  const integrityPath = path.join(artifactDir, 'integrity.json');
  const [modelRaw, summaryRaw, integrityRaw] = await Promise.all([
    readJson(modelPath),
    readJson(summaryPath),
    readJson(integrityPath)
  ]);
  const summary = runSummarySchema.parse(summaryRaw);
  const integrity = integritySchema.parse(integrityRaw);
  const model = assertIntentLearningModel(modelRaw);

  const currentSource = await computeQaSourceFingerprint(resolveProjectPath('.'));
  assertEmbeddingSignatureMatches('candidate', summary.embedding.embedding_signature);
  const sourceFingerprints = new Set([
    summary.evidence.sourceFingerprint.toLowerCase(),
    summary.currentSourceFingerprint.toLowerCase(),
    integrity.sourceFingerprint.value.toLowerCase(),
    currentSource.value.toLowerCase()
  ]);
  if (sourceFingerprints.size !== 1) {
    throw new Error('Shadow learning activation blocked because QA, learning, integrity, and current source fingerprints differ.');
  }

  const modelDigest = await verifyArtifactDigest(modelPath, integrity.artifacts);
  const summaryDigest = await verifyArtifactDigest(summaryPath, integrity.artifacts);
  const record = await withTransaction(async (client) => {
    await client.query(
      `UPDATE learning_models
       SET status = 'archived', archived_at = datetime('now')
       WHERE status = 'shadow_active' AND artifact_dir <> $1`,
      [artifactDir]
    );
    const result = await client.query<{ id: string }>(
      `INSERT INTO learning_models(
         status, mode, artifact_dir, model_sha256, summary_sha256, evidence_round,
         source_fingerprint, embedding_signature, macro_f1, candidate_precision,
         candidate_coverage, privacy_violations, accepted, activated_at, archived_at
       )
       VALUES(
         'shadow_active', 'observe_only', $1, $2, $3, $4,
         $5, $6, $7, $8, $9, 0, 1, datetime('now'), NULL
       )
       ON CONFLICT(artifact_dir) DO UPDATE SET
         status = 'shadow_active',
         model_sha256 = excluded.model_sha256,
         summary_sha256 = excluded.summary_sha256,
         evidence_round = excluded.evidence_round,
         source_fingerprint = excluded.source_fingerprint,
         embedding_signature = excluded.embedding_signature,
         macro_f1 = excluded.macro_f1,
         candidate_precision = excluded.candidate_precision,
         candidate_coverage = excluded.candidate_coverage,
         privacy_violations = 0,
         accepted = 1,
         activated_at = datetime('now'),
         archived_at = NULL
       RETURNING id`,
      [
        artifactDir,
        modelDigest,
        summaryDigest,
        summary.evidence.round,
        currentSource.value,
        summary.embedding.embedding_signature,
        summary.model.metrics.macroF1,
        summary.model.metrics.candidatePrecision,
        summary.model.metrics.candidateCoverage
      ]
    );
    return result.rows[0];
  });
  if (!record) throw new Error('Shadow learning registry did not return an activated model id.');

  return {
    id: record.id,
    artifactDir,
    evidenceRound: summary.evidence.round,
    sourceFingerprint: currentSource.value,
    modelSha256: modelDigest,
    metrics: summary.model.metrics,
    productionRoutingEnabled: false as const
  };
}

export async function loadActiveShadowLearningModel(): Promise<ActiveShadowLearningModel | null> {
  const result = await query<LearningModelRow>(
    `SELECT id, artifact_dir, model_sha256, source_fingerprint, embedding_signature
     FROM learning_models
     WHERE status = 'shadow_active' AND accepted = 1 AND mode = 'observe_only'
     ORDER BY activated_at DESC, created_at DESC
     LIMIT 1`
  );
  const row = result.rows[0];
  if (!row) return null;
  const currentSource = await computeQaSourceFingerprint(resolveProjectPath('.'));
  if (currentSource.value.toLowerCase() !== row.source_fingerprint.toLowerCase()) {
    throw new Error(`Active shadow model ${row.id} is stale for the current source fingerprint.`);
  }
  assertEmbeddingSignatureMatches(row.id, row.embedding_signature);
  const artifactDir = resolveLearningRunDirectory(row.artifact_dir);
  const modelPath = path.join(artifactDir, 'model.json');
  const digest = (await fingerprintFile(modelPath)).sha256;
  if (digest.toLowerCase() !== row.model_sha256.toLowerCase()) {
    throw new Error(`Active shadow model digest mismatch for registry model ${row.id}.`);
  }
  const model = assertIntentLearningModel(await readJson(modelPath));
  return {
    id: row.id,
    artifactDir,
    modelSha256: row.model_sha256,
    sourceFingerprint: row.source_fingerprint,
    model
  };
}

export function assertEmbeddingSignatureMatches(
  modelId: string,
  storedSignature: string,
  currentSignature = currentEmbeddingMetadata().embedding_signature
) {
  if (!storedSignature || storedSignature.toLowerCase() !== currentSignature.toLowerCase()) {
    throw new Error(`Shadow model ${modelId} uses an embedding signature that does not match the current runtime.`);
  }
}

export async function getActiveShadowLearningModelId() {
  const result = await query<{ id: string }>(
    `SELECT id
     FROM learning_models
     WHERE status = 'shadow_active' AND accepted = 1 AND mode = 'observe_only'
     ORDER BY activated_at DESC, created_at DESC
     LIMIT 1`
  );
  return result.rows[0]?.id ?? null;
}

export async function recordShadowLearningPrediction(record: ShadowPredictionRecord) {
  await query(
    `INSERT INTO learning_shadow_predictions(
       assistant_message_id, model_id, question_hash, predicted_route, current_route,
       disposition, comparison, confidence, decision_score, nearest_similarity,
       out_of_distribution, trusted_for_retraining
     )
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     ON CONFLICT(assistant_message_id, model_id) DO NOTHING`,
    [
      record.assistantMessageId,
      record.modelId,
      record.questionHash,
      record.prediction.label,
      record.currentRoute,
      record.prediction.disposition,
      record.comparison,
      record.prediction.confidence,
      record.prediction.decisionScore,
      record.prediction.nearestSimilarity,
      record.prediction.outOfDistribution,
      record.trustedForRetraining
    ]
  );
}

export async function getShadowLearningRegistryStatus() {
  const active = await query<{
    id: string;
    evidence_round: string;
    source_fingerprint: string;
    macro_f1: number;
    candidate_precision: number;
    candidate_coverage: number;
    activated_at: string | null;
  }>(
    `SELECT id, evidence_round, source_fingerprint, macro_f1, candidate_precision,
            candidate_coverage, activated_at
     FROM learning_models
     WHERE status = 'shadow_active'
     ORDER BY activated_at DESC, created_at DESC
     LIMIT 1`
  );
  const counts = await query<{
    total: number;
    agree_count: number;
    disagree_count: number;
    review_count: number;
    trusted_count: number;
  }>(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN comparison = 'agree' THEN 1 ELSE 0 END) AS agree_count,
       SUM(CASE WHEN comparison = 'disagree' THEN 1 ELSE 0 END) AS disagree_count,
       SUM(CASE WHEN comparison = 'review' THEN 1 ELSE 0 END) AS review_count,
       SUM(CASE WHEN trusted_for_retraining = 1 THEN 1 ELSE 0 END) AS trusted_count
     FROM learning_shadow_predictions
     WHERE datetime(created_at) >= datetime('now', '-24 hours')`
  );
  const countRow = counts.rows[0];
  return {
    mode: 'observe_only' as const,
    productionRoutingEnabled: false as const,
    activeModel: active.rows[0] ?? null,
    last24Hours: {
      total: Number(countRow?.total ?? 0),
      agree_count: Number(countRow?.agree_count ?? 0),
      disagree_count: Number(countRow?.disagree_count ?? 0),
      review_count: Number(countRow?.review_count ?? 0),
      trusted_count: Number(countRow?.trusted_count ?? 0)
    }
  };
}

export function assertIntentLearningModel(value: unknown): IntentLearningModel {
  if (!value || typeof value !== 'object') throw new Error('Learning model must be an object.');
  const model = value as IntentLearningModel;
  if (model.schemaVersion !== 1 || model.mode !== 'observe_only' || model.accepted !== true) {
    throw new Error('Only accepted schema-1 observe-only models can become shadow active.');
  }
  if (!Number.isInteger(model.inputDimensions) || model.inputDimensions < 2) {
    throw new Error('Learning model input dimensions are invalid.');
  }
  if (
    !Number.isInteger(model.projectionDimensions) ||
    model.projectionDimensions < 2 ||
    model.projectionDimensions > model.inputDimensions
  ) {
    throw new Error('Learning model projection dimensions are invalid.');
  }
  if (
    !Array.isArray(model.labels) ||
    model.labels.length < 2 ||
    new Set(model.labels).size !== model.labels.length ||
    model.labels.some((label) => !/^[a-z][a-z0-9_]{1,79}$/.test(label))
  ) {
    throw new Error('Learning model labels are invalid.');
  }
  if (
    !Array.isArray(model.weights) ||
    model.weights.length !== model.labels.length ||
    model.weights.some((row) => !isFiniteVector(row, model.projectionDimensions)) ||
    !isFiniteVector(model.biases, model.labels.length)
  ) {
    throw new Error('Learning model classifier weights are invalid.');
  }
  if (
    !model.thresholds ||
    !Number.isFinite(model.thresholds.decisionScore) ||
    !Number.isFinite(model.thresholds.nearestSimilarity)
  ) {
    throw new Error('Learning model decision thresholds are invalid.');
  }
  const centroidLabels = new Set(Array.isArray(model.centroids) ? model.centroids.map((item) => item.label) : []);
  const exemplarLabels = new Set(Array.isArray(model.exemplars) ? model.exemplars.map((item) => item.label) : []);
  if (
    !Array.isArray(model.centroids) ||
    model.labels.some((label) => !centroidLabels.has(label)) ||
    model.centroids.some(
      (item) => !model.labels.includes(item.label) || !isFiniteVector(item.vector, model.projectionDimensions)
    ) ||
    !Array.isArray(model.exemplars) ||
    model.labels.some((label) => !exemplarLabels.has(label)) ||
    model.exemplars.some(
      (item) =>
        !model.labels.includes(item.label) ||
        !/^[0-9a-f]{64}$/i.test(item.textHash) ||
        !isFiniteVector(item.vector, model.projectionDimensions)
    )
  ) {
    throw new Error('Learning model centroids or exemplars are invalid.');
  }
  return model;
}

function isFiniteVector(value: unknown, expectedLength: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === expectedLength &&
    value.every((item) => typeof item === 'number' && Number.isFinite(item))
  );
}

async function verifyArtifactDigest(filePath: string, artifacts: Array<{ path: string; sha256: string }>) {
  const expected = artifacts.find((artifact) => path.basename(artifact.path).toLowerCase() === path.basename(filePath).toLowerCase());
  if (!expected) throw new Error(`Learning integrity file does not cover ${path.basename(filePath)}.`);
  const actual = (await fingerprintFile(filePath)).sha256.toLowerCase();
  if (actual !== expected.sha256.toLowerCase()) {
    throw new Error(`Learning artifact digest mismatch for ${path.basename(filePath)}.`);
  }
  return actual;
}

function resolveLearningRunDirectory(value: string) {
  const resolved = path.isAbsolute(value) ? path.resolve(value) : resolveProjectPath(value);
  const allowedRoot = resolveProjectPath('output/learning-engine/runs');
  if (resolved === allowedRoot || !resolved.startsWith(`${allowedRoot}${path.sep}`)) {
    throw new Error(`Learning model artifacts must stay under ${allowedRoot}.`);
  }
  return resolved;
}

async function readJson(filePath: string) {
  return JSON.parse(await fs.readFile(filePath, 'utf8')) as unknown;
}
