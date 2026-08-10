import crypto from 'node:crypto';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { config } from '../config.js';
import { resolveProjectPath } from '../utils/paths.js';

type FeatureExtractor = (text: string | string[], options: { pooling: 'mean' | 'cls'; normalize: boolean }) => Promise<{
  data?: Float32Array | number[];
  tolist?: () => number[] | number[][];
}>;

let transformerExtractorPromise: Promise<FeatureExtractor> | null = null;
let transformerArtifactVerificationPromise: Promise<void> | null = null;
let ollamaIdentityVerificationPromise: Promise<void> | null = null;
let transformerRuntimeIdentityCache: string | null = null;
const packageVersionCache = new Map<string, string | null>();
const runtimeRequire = createRequire(import.meta.url);

function normalize(vector: number[]) {
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => value / magnitude);
}

export async function embedText(text: string): Promise<number[]> {
  if (config.EMBEDDING_PROVIDER === 'transformers') {
    const embedding = await transformerEmbedding(text);
    return validateEmbeddingVector(embedding);
  }

  if (config.EMBEDDING_PROVIDER === 'ollama') {
    try {
      await verifyConfiguredOllamaIdentity();
      return await withEmbeddingRequestTimeout('Ollama', async (signal) => {
        const response = await fetch(`${config.OLLAMA_BASE_URL}/api/embeddings`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            model: config.AI_EMBEDDING_MODEL,
            prompt: text
          }),
          signal
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const payload = (await response.json()) as { embedding?: number[] };
        return validateEmbeddingVector(payload.embedding ?? []);
      });
    } catch (error) {
      throw new Error(`Ollama embedding provider failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (config.EMBEDDING_PROVIDER === 'openai') {
    if (!config.AI_API_KEY) {
      throw new Error('EMBEDDING_PROVIDER=openai requires AI_API_KEY.');
    }
    try {
      return await withEmbeddingRequestTimeout('OpenAI', async (signal) => {
        const response = await fetch('https://api.openai.com/v1/embeddings', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${config.AI_API_KEY}`,
            'content-type': 'application/json'
          },
          body: JSON.stringify({
            model: config.AI_EMBEDDING_MODEL,
            input: text,
            dimensions: config.EMBEDDING_DIMENSIONS
          }),
          signal
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const payload = (await response.json()) as { data?: Array<{ embedding?: number[] }> };
        return validateEmbeddingVector(payload.data?.[0]?.embedding ?? []);
      });
    } catch (error) {
      throw new Error(`OpenAI embedding provider failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (config.EMBEDDING_PROVIDER === 'deterministic') {
    return validateEmbeddingVector(localEmbedding(text));
  }

  throw new Error(`Unsupported embedding provider: ${String(config.EMBEDDING_PROVIDER)}`);
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (!texts.length) return [];
  if (config.EMBEDDING_PROVIDER === 'transformers') {
    try {
      const extractor = await getTransformerExtractor();
      const output = await extractor(texts, {
        pooling: config.LOCAL_EMBEDDING_POOLING,
        normalize: true
      });
      const list = output.tolist?.();
      if (Array.isArray(list) && list.length === texts.length && list.every((row) => Array.isArray(row))) {
        return (list as number[][]).map((row) => validateEmbeddingVector(row.map(Number)));
      }
      if (output.data?.length === texts.length * config.EMBEDDING_DIMENSIONS) {
        const flattened = Array.from(output.data).map(Number);
        return texts.map((_text, index) =>
          validateEmbeddingVector(
            flattened.slice(index * config.EMBEDDING_DIMENSIONS, (index + 1) * config.EMBEDDING_DIMENSIONS)
          )
        );
      }
      throw new Error(`batch output shape did not match ${texts.length} x ${config.EMBEDDING_DIMENSIONS}`);
    } catch (error) {
      throw new Error(
        `Local transformer batch embedding failed for ${config.AI_EMBEDDING_MODEL}: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }
  if (config.EMBEDDING_PROVIDER === 'deterministic') {
    return texts.map((text) => validateEmbeddingVector(localEmbedding(text)));
  }
  const results: number[][] = [];
  for (const text of texts) results.push(await embedText(text));
  return results;
}

async function transformerEmbedding(text: string) {
  try {
    const extractor = await getTransformerExtractor();
    const output = await extractor(text, {
      pooling: config.LOCAL_EMBEDDING_POOLING,
      normalize: true
    });
    const list = output.tolist?.();
    if (Array.isArray(list)) {
      const first = Array.isArray(list[0]) ? (list[0] as number[]) : (list as number[]);
      return first.map(Number);
    }
    if (output.data?.length) return Array.from(output.data).map(Number);
  } catch (error) {
    throw new Error(
      `Local transformer embedding failed for ${config.AI_EMBEDDING_MODEL}: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
  return [];
}

async function getTransformerExtractor() {
  if (transformerExtractorPromise) return transformerExtractorPromise;

  const initializationAttempt = (async () => {
    if (config.AI_EMBEDDING_ARTIFACT_DIGEST && existsSync(transformerArtifactPath())) {
      await verifyConfiguredTransformerArtifact();
    }
    const { pipeline } = await importTransformersPipeline();
    const extractor = (await pipeline('feature-extraction', config.AI_EMBEDDING_MODEL, {
      dtype: config.LOCAL_EMBEDDING_DTYPE,
      revision: config.AI_EMBEDDING_REVISION
    })) as unknown as FeatureExtractor;
    await verifyConfiguredTransformerArtifact();
    return extractor;
  })();
  transformerExtractorPromise = initializationAttempt;

  try {
    return await initializationAttempt;
  } catch (error) {
    if (transformerExtractorPromise === initializationAttempt) transformerExtractorPromise = null;
    throw error;
  }
}

async function importTransformersPipeline() {
  try {
    const module = await import('@huggingface/transformers');
    configureTransformersEnv(module);
    return module;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes('onnxruntime_binding.node') && !message.includes('ERR_DLOPEN_FAILED')) {
      throw error;
    }

    const require = createRequire(import.meta.url);
    const mainEntry = require.resolve('@huggingface/transformers');
    const packageRoot = path.dirname(path.dirname(mainEntry));
    const webBuild = pathToFileURL(path.join(packageRoot, 'dist', 'transformers.web.js')).href;
    const module = await import(webBuild) as typeof import('@huggingface/transformers');
    configureTransformersEnv(module);
    return module;
  }
}

function configureTransformersEnv(module: typeof import('@huggingface/transformers')) {
  module.env.allowRemoteModels = true;
  module.env.allowLocalModels = false;
  if (module.env.useFS) {
    module.env.useFSCache = true;
    module.env.cacheDir = resolveProjectPath('data/model-cache');
  }
}

export function localEmbedding(text: string, dimensions = config.EMBEDDING_DIMENSIONS) {
  const vector = new Array<number>(dimensions).fill(0);
  const tokens = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  for (const token of tokens) {
    const hash = crypto.createHash('sha256').update(token).digest();
    const index = hash.readUInt32BE(0) % dimensions;
    vector[index] += 1;
  }
  return normalize(vector);
}

export function validateEmbeddingVector(
  vector: number[],
  expected = currentEmbeddingMetadata()
) {
  const label = `${expected.embedding_provider}/${expected.embedding_model}`;
  if (vector.length !== expected.embedding_dimensions) {
    throw new Error(
      `Embedding dimension mismatch for ${label}: expected ${expected.embedding_dimensions}, received ${vector.length}. ` +
        'Set EMBEDDING_DIMENSIONS to the model output size and rebuild all vector indexes.'
    );
  }
  const invalidIndex = vector.findIndex((value) => !Number.isFinite(value));
  if (invalidIndex >= 0) {
    throw new Error(`Embedding provider ${label} returned a non-finite value at index ${invalidIndex}.`);
  }
  const magnitudeSquared = vector.reduce((sum, value) => sum + value * value, 0);
  if (magnitudeSquared <= Number.EPSILON) {
    throw new Error(`Embedding provider ${label} returned a zero vector.`);
  }
  return vector;
}

export function toPgVector(vector: number[]) {
  return `[${vector.map((value) => Number(value.toFixed(8))).join(',')}]`;
}

export function currentEmbeddingMetadata() {
  const embeddingModel =
    config.EMBEDDING_PROVIDER === 'deterministic'
      ? `deterministic-hash-${config.EMBEDDING_DIMENSIONS}`
      : config.AI_EMBEDDING_MODEL;
  const embeddingRevision = config.EMBEDDING_PROVIDER === 'transformers' ? config.AI_EMBEDDING_REVISION : null;
  const embeddingPooling = config.EMBEDDING_PROVIDER === 'transformers' ? config.LOCAL_EMBEDDING_POOLING : null;
  const embeddingDtype = config.EMBEDDING_PROVIDER === 'transformers' ? config.LOCAL_EMBEDDING_DTYPE : null;
  const embeddingRuntimeIdentity = currentEmbeddingRuntimeIdentity();
  const embeddingArtifactDigest = currentEmbeddingArtifactDigest();
  const signatureInput = JSON.stringify({
    schema: 2,
    provider: config.EMBEDDING_PROVIDER,
    model: embeddingModel,
    dimensions: config.EMBEDDING_DIMENSIONS,
    revision: embeddingRevision,
    pooling: embeddingPooling,
    dtype: embeddingDtype,
    runtime_identity: embeddingRuntimeIdentity,
    artifact_digest: embeddingArtifactDigest
  });
  return {
    embedding_provider: config.EMBEDDING_PROVIDER,
    embedding_model: embeddingModel,
    embedding_dimensions: config.EMBEDDING_DIMENSIONS,
    embedding_revision: embeddingRevision,
    embedding_pooling: embeddingPooling,
    embedding_dtype: embeddingDtype,
    embedding_runtime_identity: embeddingRuntimeIdentity,
    embedding_artifact_digest: embeddingArtifactDigest,
    embedding_signature: crypto.createHash('sha256').update(signatureInput).digest('hex')
  };
}

async function withEmbeddingRequestTimeout<T>(
  provider: 'OpenAI' | 'Ollama' | 'Ollama identity',
  request: (signal: AbortSignal) => Promise<T>
) {
  const timeoutMs = config.EMBEDDING_REQUEST_TIMEOUT_MS ?? 15_000;
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  timeout.unref?.();

  try {
    return await request(controller.signal);
  } catch (error) {
    if (timedOut) throw new Error(`${provider} embedding request timed out after ${timeoutMs}ms.`);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function verifyConfiguredOllamaIdentity() {
  const expectedDigest = config.AI_EMBEDDING_ARTIFACT_DIGEST?.toLowerCase();
  const expectedRuntime = config.AI_EMBEDDING_RUNTIME_IDENTITY?.trim();
  if (!expectedDigest && !expectedRuntime) return;
  if (ollamaIdentityVerificationPromise) return ollamaIdentityVerificationPromise;

  const verificationAttempt = withEmbeddingRequestTimeout('Ollama identity', async (signal) => {
    const tagsResponse = await fetch(`${config.OLLAMA_BASE_URL}/api/tags`, { signal });
    if (!tagsResponse.ok) throw new Error(`Ollama model identity endpoint returned HTTP ${tagsResponse.status}.`);
    const versionResponse = await fetch(`${config.OLLAMA_BASE_URL}/api/version`, { signal });
    if (!versionResponse.ok) throw new Error(`Ollama runtime identity endpoint returned HTTP ${versionResponse.status}.`);

    const tags = (await tagsResponse.json()) as {
      models?: Array<{ name?: string; model?: string; digest?: string }>;
    };
    const version = (await versionResponse.json()) as { version?: string };
    const configuredModel = normalizeOllamaModelName(config.AI_EMBEDDING_MODEL);
    const model = tags.models?.find((candidate) =>
      [candidate.name, candidate.model].some(
        (name) => typeof name === 'string' && normalizeOllamaModelName(name) === configuredModel
      )
    );
    if (!model?.digest) {
      throw new Error(`Ollama model ${config.AI_EMBEDDING_MODEL} was not present in /api/tags with a digest.`);
    }

    const actualDigest = `sha256:${model.digest.toLowerCase().replace(/^sha256:/, '')}`;
    if (expectedDigest && actualDigest !== expectedDigest) {
      throw new Error(
        `Ollama model digest mismatch: expected ${expectedDigest}, received ${actualDigest}. Rebuild vectors only after pinning the intended model.`
      );
    }

    const actualRuntime = version.version ? `ollama@${version.version.trim()}` : null;
    if (expectedRuntime && actualRuntime !== expectedRuntime) {
      throw new Error(
        `Ollama runtime identity mismatch: expected ${expectedRuntime}, received ${actualRuntime ?? 'missing version'}.`
      );
    }
  });
  ollamaIdentityVerificationPromise = verificationAttempt;

  try {
    await verificationAttempt;
  } catch (error) {
    if (ollamaIdentityVerificationPromise === verificationAttempt) ollamaIdentityVerificationPromise = null;
    throw error;
  }
}

function normalizeOllamaModelName(model: string) {
  const normalized = model.trim().toLowerCase();
  const lastSegment = normalized.split('/').at(-1) ?? normalized;
  return lastSegment.includes(':') ? normalized : `${normalized}:latest`;
}

function currentEmbeddingRuntimeIdentity() {
  const configuredIdentity = config.AI_EMBEDDING_RUNTIME_IDENTITY?.trim();
  let runtimeIdentity: string;

  if (config.EMBEDDING_PROVIDER === 'transformers') {
    runtimeIdentity = transformerRuntimeIdentity();
  } else if (config.EMBEDDING_PROVIDER === 'openai') {
    runtimeIdentity = 'openai-embeddings-http-v1';
  } else if (config.EMBEDDING_PROVIDER === 'ollama') {
    runtimeIdentity = 'ollama-embeddings-http-v1';
  } else {
    runtimeIdentity = 'sunaar-deterministic-sha256-token-v1';
  }

  return configuredIdentity ? `${runtimeIdentity}|deployment:${configuredIdentity}` : runtimeIdentity;
}

function currentEmbeddingArtifactDigest() {
  if (
    ['transformers', 'ollama'].includes(config.EMBEDDING_PROVIDER) &&
    config.AI_EMBEDDING_ARTIFACT_DIGEST
  ) {
    return config.AI_EMBEDDING_ARTIFACT_DIGEST.toLowerCase();
  }
  if (config.EMBEDDING_PROVIDER === 'deterministic') {
    return `sha256:${crypto.createHash('sha256').update('sunaar-deterministic-sha256-token-v1').digest('hex')}`;
  }
  return null;
}

function transformerRuntimeIdentity() {
  if (transformerRuntimeIdentityCache) return transformerRuntimeIdentityCache;

  const transformersVersion = packageVersion('@huggingface/transformers');
  if (!transformersVersion) throw new Error('Unable to resolve the installed @huggingface/transformers runtime version.');
  const nodeRuntime = packageVersion('onnxruntime-node') ?? 'absent';
  const webRuntime = packageVersion('onnxruntime-web') ?? 'absent';
  transformerRuntimeIdentityCache = [
    `@huggingface/transformers@${transformersVersion}`,
    `onnxruntime-node@${nodeRuntime}`,
    `onnxruntime-web@${webRuntime}`,
    `${process.platform}-${process.arch}`
  ].join('|');
  return transformerRuntimeIdentityCache;
}

function packageVersion(packageName: string) {
  if (packageVersionCache.has(packageName)) return packageVersionCache.get(packageName) ?? null;

  try {
    let directory = path.dirname(runtimeRequire.resolve(packageName));
    const root = path.parse(directory).root;
    while (directory !== root) {
      const packageJsonPath = path.join(directory, 'package.json');
      if (existsSync(packageJsonPath)) {
        const manifest = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as { name?: string; version?: string };
        if (manifest.name === packageName && manifest.version) {
          packageVersionCache.set(packageName, manifest.version);
          return manifest.version;
        }
      }
      directory = path.dirname(directory);
    }
  } catch {
    // Optional runtime packages are represented as absent in the compatibility identity.
  }

  packageVersionCache.set(packageName, null);
  return null;
}

async function verifyConfiguredTransformerArtifact() {
  const expectedDigest = config.AI_EMBEDDING_ARTIFACT_DIGEST?.toLowerCase();
  if (!expectedDigest) return;
  if (transformerArtifactVerificationPromise) return transformerArtifactVerificationPromise;

  const verificationAttempt = (async () => {
    const artifactPath = transformerArtifactPath();
    const actualDigest = await computeEmbeddingArtifactDigest(artifactPath);
    if (actualDigest !== expectedDigest) {
      throw new Error(
        `Transformer artifact digest mismatch for ${artifactPath}: expected ${expectedDigest}, received ${actualDigest}. ` +
          'Do not reuse existing vectors; restore the pinned artifact or update the digest and rebuild every vector index.'
      );
    }
  })();
  transformerArtifactVerificationPromise = verificationAttempt;

  try {
    await verificationAttempt;
  } catch (error) {
    if (transformerArtifactVerificationPromise === verificationAttempt) transformerArtifactVerificationPromise = null;
    throw error;
  }
}

export function transformerArtifactDirectory() {
  const parts = config.AI_EMBEDDING_MODEL.replace(/\\/g, '/').split('/').filter(Boolean);
  if (!parts.length || path.isAbsolute(config.AI_EMBEDDING_MODEL) || parts.some((part) => part === '.' || part === '..')) {
    throw new Error(`AI_EMBEDDING_MODEL must be a safe model repository id, received ${config.AI_EMBEDDING_MODEL}.`);
  }
  return path.join(resolveProjectPath('data/model-cache'), ...parts);
}

export function transformerArtifactPath() {
  const suffixByDtype: Record<typeof config.LOCAL_EMBEDDING_DTYPE, string> = {
    auto: '',
    fp32: '',
    fp16: '_fp16',
    q8: '_quantized',
    q4: '_q4',
    q4f16: '_q4f16'
  };
  if (config.LOCAL_EMBEDDING_DTYPE === 'auto') {
    throw new Error(
      'Cannot verify a transformer artifact while LOCAL_EMBEDDING_DTYPE=auto; configure an explicit dtype.'
    );
  }
  return path.join(transformerArtifactDirectory(), 'onnx', `model${suffixByDtype[config.LOCAL_EMBEDDING_DTYPE]}.onnx`);
}

export async function computeEmbeddingArtifactDigest(artifactPath: string) {
  if (!existsSync(artifactPath)) throw new Error(`Embedding model artifact does not exist: ${artifactPath}.`);
  const digest = crypto.createHash('sha256');
  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(artifactPath);
    stream.on('data', (chunk) => digest.update(chunk));
    stream.once('error', reject);
    stream.once('end', resolve);
  });
  return `sha256:${digest.digest('hex')}`;
}
