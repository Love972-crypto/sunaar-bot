import { currentEmbeddingMetadata, embedText, localEmbedding } from './embeddingService.js';
import { getGoldRateHealth } from './liveGoldRateService.js';
import { getVectorCollectionHealth } from './vectorStore.js';

type VectorCanaryHealth = {
  vector_path_active: boolean;
  canary_l1_distance: number;
  canary_status: 'active' | 'pending' | 'failed';
  canary_error?: string;
  canary_pending?: boolean;
};

let vectorCanaryPromise: Promise<VectorCanaryHealth> | null = null;
let lastVectorCanary: VectorCanaryHealth | null = null;

export async function getSystemHealth() {
  const embedding = currentEmbeddingMetadata();
  const [vectorHealth, vectorCanary, goldRate] = await Promise.all([
    getVectorCollectionHealth(),
    getVectorCanary(),
    getGoldRateHealth()
  ]);

  return {
    ok: true,
    name: 'sunaar-bot-api',
    embedding: {
      provider: embedding.embedding_provider,
      model: embedding.embedding_model,
      dimensions: embedding.embedding_dimensions,
      vector_path_active: vectorCanary.vector_path_active,
      canary_status: vectorCanary.canary_status,
      canary_l1_distance: Number(vectorCanary.canary_l1_distance.toFixed(3)),
      canary_error: vectorCanary.canary_error,
      canary_pending: vectorCanary.canary_pending ?? false,
      active_vector_count: vectorHealth.active_vector_count,
      active_total_count: vectorHealth.active_total_count
    },
    gold_rate: goldRate
  };
}

async function getVectorCanary() {
  vectorCanaryPromise ??= runVectorCanary();
  return Promise.race([
    vectorCanaryPromise,
    new Promise<VectorCanaryHealth>((resolve) =>
      setTimeout(
        () =>
          resolve(
            lastVectorCanary ?? {
              vector_path_active: false,
              canary_l1_distance: 0,
              canary_status: 'pending',
              canary_pending: true
            }
          ),
        10000
      )
    )
  ]);
}

async function runVectorCanary() {
    try {
      const text = 'semantic retrieval health check';
      const transformer = await embedText(text);
      const fallback = localEmbedding(text, transformer.length);
      const canary_l1_distance = transformer.reduce((sum, value, index) => sum + Math.abs(value - (fallback[index] ?? 0)), 0);
      lastVectorCanary = {
        vector_path_active: transformer.length > 0 && canary_l1_distance > 5,
        canary_l1_distance,
        canary_status: transformer.length > 0 && canary_l1_distance > 5 ? 'active' : 'failed'
      };
      return lastVectorCanary;
    } catch (error) {
      lastVectorCanary = {
        vector_path_active: false,
        canary_l1_distance: 0,
        canary_status: 'failed',
        canary_error: error instanceof Error ? error.message : String(error)
      };
      return lastVectorCanary;
    }
}
