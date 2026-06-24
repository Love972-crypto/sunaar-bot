import crypto from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { config } from '../config.js';
import { resolveProjectPath } from '../utils/paths.js';

type FeatureExtractor = (text: string, options: { pooling: 'mean' | 'cls'; normalize: boolean }) => Promise<{
  data?: Float32Array | number[];
  tolist?: () => number[] | number[][];
}>;

let transformerExtractorPromise: Promise<FeatureExtractor> | null = null;

function normalize(vector: number[]) {
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => value / magnitude);
}

export async function embedText(text: string): Promise<number[]> {
  if (config.EMBEDDING_PROVIDER === 'transformers') {
    const embedding = await transformerEmbedding(text);
    if (embedding.length) return embedding;
    throw new Error(`Local transformer embedding returned an empty vector for ${config.AI_EMBEDDING_MODEL}`);
  }

  if (config.EMBEDDING_PROVIDER === 'ollama' || config.AI_PROVIDER === 'ollama') {
    try {
      const response = await fetch(`${config.OLLAMA_BASE_URL}/api/embeddings`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model: config.AI_EMBEDDING_MODEL,
          prompt: text
        })
      });

      if (!response.ok) {
        throw new Error(`Ollama embedding provider failed: ${response.status}`);
      }

      const payload = (await response.json()) as { embedding?: number[] };
      if (payload.embedding?.length) return payload.embedding;
    } catch {
      return localEmbedding(text);
    }
  }

  if ((config.EMBEDDING_PROVIDER === 'openai' || config.AI_PROVIDER === 'openai') && config.AI_API_KEY) {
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
      })
    });

    if (!response.ok) {
      throw new Error(`Embedding provider failed: ${response.status}`);
    }

    const payload = (await response.json()) as { data: Array<{ embedding: number[] }> };
    return payload.data[0]?.embedding ?? localEmbedding(text);
  }

  return localEmbedding(text);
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
      return first.map(Number).filter((value) => Number.isFinite(value));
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
  transformerExtractorPromise ??= (async () => {
    const { pipeline } = await importTransformersPipeline();
    return (await pipeline('feature-extraction', config.AI_EMBEDDING_MODEL, {
      dtype: config.LOCAL_EMBEDDING_DTYPE
    })) as unknown as FeatureExtractor;
  })();
  return transformerExtractorPromise;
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

export function toPgVector(vector: number[]) {
  return `[${vector.map((value) => Number(value.toFixed(8))).join(',')}]`;
}

export function currentEmbeddingMetadata() {
  return {
    embedding_provider: config.EMBEDDING_PROVIDER,
    embedding_model:
      config.EMBEDDING_PROVIDER === 'deterministic'
        ? `deterministic-hash-${config.EMBEDDING_DIMENSIONS}`
        : config.AI_EMBEDDING_MODEL,
    embedding_dimensions: config.EMBEDDING_DIMENSIONS
  };
}
