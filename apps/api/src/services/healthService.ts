import { query } from '../db.js';
import { config } from '../config.js';
import { getCustomerKbIndexHealth } from './customerKbService.js';
import { getDocumentVectorSyncHealth } from './documentVectorSyncService.js';
import { currentEmbeddingMetadata, embedText, localEmbedding } from './embeddingService.js';
import { getGoldRateHealth } from './liveGoldRateService.js';
import { getChatProviderHealth } from './llmService.js';
import { getVectorCollectionHealth } from './vectorStore.js';

type VectorCanaryHealth = {
  vector_path_active: boolean;
  canary_l1_distance: number;
  canary_status: 'active' | 'pending' | 'failed';
  canary_error?: string;
  canary_pending?: boolean;
};

type ActiveVectorIdentity = {
  chunk_id: string;
  content_hash: string;
  document_id: string;
  access_level: string;
  document_category: string;
  business_area: string;
  source_file_name: string;
  version: string;
};

type VectorCanaryAttempt = {
  visible: Promise<VectorCanaryHealth>;
  timedOut: boolean;
};

let vectorCanaryAttempt: VectorCanaryAttempt | null = null;
let lastVectorCanary: VectorCanaryHealth | null = null;
let lastCanaryAt = 0;
const CANARY_TTL_MS = 30_000;
const CANARY_TIMEOUT_MS = config.EMBEDDING_CANARY_TIMEOUT_MS;

export async function getSystemHealth() {
  const embedding = currentEmbeddingMetadata();
  const [database, vectorHealth, vectorCanary, customerKb, goldRate, vectorSync, chatProvider] = await Promise.all([
    getDatabaseHealth(),
    getVectorCollectionHealth(),
    getVectorCanary(),
    getCustomerKbIndexHealth(),
    getGoldRateHealth(),
    getDocumentVectorSyncHealth(),
    getChatProviderHealth()
  ]);
  const vectorMetadataCompatible =
    vectorHealth.integrity_ok &&
    (vectorHealth.active_total_count === 0 || vectorHealth.active_vector_count === vectorHealth.active_total_count);
  const vectorDatabase = await getVectorDatabaseConsistency(vectorHealth.active_chunk_hashes);
  const vectorCollectionCompatible = vectorMetadataCompatible && vectorDatabase.compatible;
  const goldRateActive =
    goldRate.status === 'active' && goldRate.available === true && goldRate.sane === true && goldRate.fresh === true;
  const chatProviderActive =
    chatProvider.answer_mode === 'deterministic'
      ? chatProvider.status === 'offline' && chatProvider.checked === false
      : chatProvider.status === 'active' && chatProvider.checked === true;
  const ok =
    database.status === 'active' &&
    vectorCanary.canary_status === 'active' &&
    vectorCanary.vector_path_active &&
    vectorCollectionCompatible &&
    vectorSync.status === 'active' &&
    customerKb.status === 'active' &&
    goldRateActive &&
    chatProviderActive;

  return {
    ok,
    name: 'sunaar-bot-api',
    database,
    embedding: {
      provider: embedding.embedding_provider,
      model: embedding.embedding_model,
      dimensions: embedding.embedding_dimensions,
      vector_path_active: vectorCanary.vector_path_active,
      canary_status: vectorCanary.canary_status,
      canary_l1_distance: Number(vectorCanary.canary_l1_distance.toFixed(3)),
      canary_error: vectorCanary.canary_error,
      canary_pending: vectorCanary.canary_pending ?? false,
      collection_generation: vectorHealth.collection_generation,
      collection_integrity_ok: vectorHealth.integrity_ok,
      collection_recovered_from_backup: vectorHealth.recovered_from_backup,
      collection_integrity_error: vectorHealth.integrity_error,
      collection_compatible: vectorCollectionCompatible,
      database_compatible: vectorDatabase.compatible,
      active_vector_count: vectorHealth.active_vector_count,
      active_total_count: vectorHealth.active_total_count,
      active_database_chunk_count: vectorDatabase.active_database_chunk_count,
      orphan_vector_count: vectorDatabase.orphan_vector_count,
      missing_vector_count: vectorDatabase.missing_vector_count,
      stale_content_vector_count: vectorDatabase.stale_content_vector_count,
      stale_metadata_vector_count: vectorDatabase.stale_metadata_vector_count
    },
    vector_sync: vectorSync,
    customer_kb: customerKb,
    gold_rate: goldRate,
    chat_provider: chatProvider
  };
}

async function getVectorDatabaseConsistency(activeVectors: ActiveVectorIdentity[]) {
  try {
    const result = await query<{
      id: string;
      content_hash: string;
      document_id: string;
      access_level: string;
      document_category: string;
      business_area: string;
      source_file_name: string;
      version: string;
    }>(
      `SELECT dc.id, dc.content_hash, d.id AS document_id, d.access_level, d.document_category,
              d.business_area, d.source_file_name, d.version
       FROM document_chunks dc
       JOIN documents d ON d.id = dc.document_id
       WHERE dc.is_active = true AND d.is_active = true AND d.embedding_status = 'completed'`
    );
    const databaseById = new Map(result.rows.map((row) => [row.id, row]));
    const vectorById = new Map(activeVectors.map((row) => [row.chunk_id, row]));
    const orphanVectorCount = [...vectorById.keys()].filter((id) => !databaseById.has(id)).length;
    const missingVectorCount = [...databaseById.keys()].filter((id) => !vectorById.has(id)).length;
    const staleContentVectorCount = [...vectorById.entries()].filter(
      ([id, vector]) => databaseById.has(id) && databaseById.get(id)?.content_hash !== vector.content_hash
    ).length;
    const staleMetadataVectorCount = [...vectorById.entries()].filter(([id, vector]) => {
      const database = databaseById.get(id);
      return (
        database !== undefined &&
        (database.document_id !== vector.document_id ||
          database.access_level !== vector.access_level ||
          database.document_category !== vector.document_category ||
          database.business_area !== vector.business_area ||
          database.source_file_name !== vector.source_file_name ||
          database.version !== vector.version)
      );
    }).length;
    return {
      compatible:
        orphanVectorCount === 0 &&
        missingVectorCount === 0 &&
        staleContentVectorCount === 0 &&
        staleMetadataVectorCount === 0,
      active_database_chunk_count: databaseById.size,
      orphan_vector_count: orphanVectorCount,
      missing_vector_count: missingVectorCount,
      stale_content_vector_count: staleContentVectorCount,
      stale_metadata_vector_count: staleMetadataVectorCount
    };
  } catch {
    return {
      compatible: false,
      active_database_chunk_count: 0,
      orphan_vector_count: activeVectors.length,
      missing_vector_count: 0,
      stale_content_vector_count: 0,
      stale_metadata_vector_count: 0
    };
  }
}

async function getDatabaseHealth() {
  const startedAt = Date.now();
  try {
    await query('SELECT 1 AS ok');
    return { status: 'active' as const, latency_ms: Date.now() - startedAt };
  } catch (error) {
    return {
      status: 'failed' as const,
      latency_ms: Date.now() - startedAt,
      error: (error instanceof Error ? error.message : String(error)).replace(/[\r\n]+/g, ' ').slice(0, 300)
    };
  }
}

async function getVectorCanary() {
  if (!vectorCanaryAttempt && (lastVectorCanary === null || Date.now() - lastCanaryAt >= CANARY_TTL_MS)) {
    startVectorCanary();
  }
  const inflight = vectorCanaryAttempt;
  if (!inflight) {
    return (
      lastVectorCanary ?? {
        vector_path_active: false,
        canary_l1_distance: 0,
        canary_status: 'pending',
        canary_pending: true
      }
    );
  }

  return inflight.visible;
}

function startVectorCanary() {
  const attempt = { timedOut: false } as VectorCanaryAttempt;
  const operation = runVectorCanary()
    .then((result) => {
      if (!attempt.timedOut && vectorCanaryAttempt === attempt) {
        lastVectorCanary = result;
        lastCanaryAt = Date.now();
      }
      return result;
    })
    .finally(() => {
      if (vectorCanaryAttempt === attempt) vectorCanaryAttempt = null;
    });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<VectorCanaryHealth>((resolve) => {
    timer = setTimeout(() => {
      const timedOut: VectorCanaryHealth = {
        vector_path_active: false,
        canary_l1_distance: 0,
        canary_status: 'failed',
        canary_error: `Fresh embedding canary timed out after ${CANARY_TIMEOUT_MS}ms.`,
        canary_pending: false
      };
      if (vectorCanaryAttempt === attempt) {
        attempt.timedOut = true;
        lastVectorCanary = timedOut;
        lastCanaryAt = Date.now();
      }
      resolve(timedOut);
    }, CANARY_TIMEOUT_MS);
    timer.unref?.();
  });
  attempt.visible = Promise.race([operation, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
  vectorCanaryAttempt = attempt;
}

async function runVectorCanary(): Promise<VectorCanaryHealth> {
  try {
    const text = 'semantic retrieval health check';
    const transformer = await embedText(text);
    const fallback = localEmbedding(text, transformer.length);
    const canary_l1_distance = transformer.reduce((sum, value, index) => sum + Math.abs(value - (fallback[index] ?? 0)), 0);
    return {
      vector_path_active: transformer.length > 0 && canary_l1_distance > 5,
      canary_l1_distance,
      canary_status: transformer.length > 0 && canary_l1_distance > 5 ? 'active' : 'failed'
    };
  } catch (error) {
    return {
      vector_path_active: false,
      canary_l1_distance: 0,
      canary_status: 'failed',
      canary_error: error instanceof Error ? error.message : String(error)
    };
  }
}
