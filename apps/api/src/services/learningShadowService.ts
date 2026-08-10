import { config } from '../config.js';
import { embedText } from './embeddingService.js';
import { predictIntentWithModel } from './learningClassifierService.js';
import {
  getActiveShadowLearningModelId,
  loadActiveShadowLearningModel,
  recordShadowLearningPrediction,
  type ActiveShadowLearningModel,
  type ShadowPredictionRecord
} from './learningModelRegistryService.js';
import { containsUnredactedLearningPii, hashLearningText, redactLearningText } from './learningPrivacyService.js';

export type LearningShadowTask = {
  assistantMessageId: string;
  question: string;
  currentRoute: string | null;
  answerSource: string;
  answerConfidence: number | null;
  languageFallbackReason: string | null;
};

type ShadowTaskDependencies = {
  getModel: () => Promise<ActiveShadowLearningModel | null>;
  embed: (text: string) => Promise<number[]>;
  record: (record: ShadowPredictionRecord) => Promise<void>;
};

const queue: LearningShadowTask[] = [];
let processing = false;
let stopped = false;
let cachedModel: ActiveShadowLearningModel | null = null;
let cachedModelId: string | null = null;
let cacheCheckedAt = 0;
let processed = 0;
let dropped = 0;
let failures = 0;

export function enqueueLearningShadowTask(task: LearningShadowTask) {
  if (!isShadowEnabled() || stopped) return false;
  if (queue.length >= config.LEARNING_SHADOW_QUEUE_MAX) {
    dropped += 1;
    return false;
  }
  queue.push(task);
  void drainQueue();
  return true;
}

export async function processLearningShadowTask(task: LearningShadowTask, dependencies: ShadowTaskDependencies) {
  const model = await dependencies.getModel();
  if (!model) return { status: 'no_model' as const };
  const redacted = redactLearningText(task.question);
  if (!redacted.text) return { status: 'empty' as const };
  if (containsUnredactedLearningPii(redacted.text)) {
    throw new Error('Learning shadow input still contains PII after redaction.');
  }
  const currentRoute = normalizeLearningRoute(task.currentRoute);
  const vector = await dependencies.embed(redacted.text);
  const prediction = predictIntentWithModel(model.model, vector);
  const comparison =
    prediction.disposition === 'review'
      ? 'review'
      : !currentRoute
        ? 'unknown'
        : prediction.label === currentRoute
          ? 'agree'
          : 'disagree';
  const trustedForRetraining =
    comparison === 'agree' &&
    prediction.disposition === 'candidate' &&
    task.answerSource === 'Template Brain' &&
    (task.answerConfidence ?? 0) >= 0.9 &&
    task.languageFallbackReason === null;
  const record: ShadowPredictionRecord = {
    assistantMessageId: task.assistantMessageId,
    modelId: model.id,
    questionHash: hashLearningText(redacted.text),
    currentRoute,
    prediction,
    comparison,
    trustedForRetraining
  };
  await dependencies.record(record);
  return {
    status: 'recorded' as const,
    comparison,
    trustedForRetraining,
    predictedRoute: prediction.label
  };
}

export function getLearningShadowQueueStatus() {
  return {
    enabled: isShadowEnabled(),
    productionRoutingEnabled: false as const,
    queued: queue.length,
    processing,
    processed,
    dropped,
    failures,
    activeModelId: cachedModelId
  };
}

export async function stopLearningShadowQueue(timeoutMs = 5000) {
  stopped = true;
  queue.length = 0;
  const deadline = Date.now() + Math.max(0, timeoutMs);
  while (processing && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

async function drainQueue() {
  if (processing || stopped) return;
  processing = true;
  try {
    while (queue.length && !stopped) {
      const task = queue.shift();
      if (!task) continue;
      try {
        const result = await processLearningShadowTask(task, {
          getModel: getCachedActiveModel,
          embed: embedText,
          record: recordShadowLearningPrediction
        });
        if (result.status === 'recorded') processed += 1;
      } catch (error) {
        failures += 1;
        console.error(`Learning shadow observation failed: ${safeError(error)}`);
      }
    }
  } finally {
    processing = false;
  }
}

async function getCachedActiveModel() {
  const now = Date.now();
  if (now - cacheCheckedAt < config.LEARNING_MODEL_CACHE_TTL_MS) return cachedModel;
  cacheCheckedAt = now;
  const activeId = await getActiveShadowLearningModelId();
  if (!activeId) {
    cachedModel = null;
    cachedModelId = null;
    return null;
  }
  if (cachedModel && cachedModelId === activeId) return cachedModel;
  cachedModel = await loadActiveShadowLearningModel();
  cachedModelId = cachedModel?.id ?? null;
  return cachedModel;
}

function isShadowEnabled() {
  return config.NODE_ENV !== 'test' && process.env.SUNAAR_QA_OFFLINE !== '1' && config.LEARNING_SHADOW_ENABLED;
}

function normalizeLearningRoute(value: string | null) {
  const route = value?.trim() ?? '';
  return /^[a-z][a-z0-9_]{1,79}$/.test(route) ? route : null;
}

function safeError(error: unknown) {
  return (error instanceof Error ? error.message : String(error)).replace(/[\r\n]+/g, ' ').slice(0, 500);
}
