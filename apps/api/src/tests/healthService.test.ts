import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const embedTextMock = vi.hoisted(() => vi.fn());
const localEmbeddingMock = vi.hoisted(() => vi.fn());
const getVectorCollectionHealthMock = vi.hoisted(() => vi.fn());
const getCustomerKbIndexHealthMock = vi.hoisted(() => vi.fn());
const getGoldRateHealthMock = vi.hoisted(() => vi.fn());
const getChatProviderHealthMock = vi.hoisted(() => vi.fn());
const queryMock = vi.hoisted(() => vi.fn());

vi.mock('../config.js', () => ({ config: { EMBEDDING_CANARY_TIMEOUT_MS: 10_000 } }));

vi.mock('../db.js', () => ({ query: queryMock }));

vi.mock('../services/embeddingService.js', () => ({
  currentEmbeddingMetadata: () => ({
    embedding_provider: 'transformers',
    embedding_model: 'test-model',
    embedding_dimensions: 3
  }),
  embedText: embedTextMock,
  localEmbedding: localEmbeddingMock
}));

vi.mock('../services/vectorStore.js', () => ({
  getVectorCollectionHealth: getVectorCollectionHealthMock
}));

vi.mock('../services/customerKbService.js', () => ({
  getCustomerKbIndexHealth: getCustomerKbIndexHealthMock
}));

vi.mock('../services/liveGoldRateService.js', () => ({
  getGoldRateHealth: getGoldRateHealthMock
}));

vi.mock('../services/llmService.js', () => ({
  getChatProviderHealth: getChatProviderHealthMock
}));

describe('system health', () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.resetModules();
    vi.clearAllMocks();
    queryMock.mockImplementation(async (sql: string) =>
      sql.includes('FROM document_chunks')
        ? {
            rows: Array.from({ length: 10 }, (_, index) => ({
              id: `chunk-${index}`,
              content_hash: `db-hash-${index}`,
              document_id: `document-${index}`,
              access_level: 'public',
              document_category: 'test',
              business_area: 'qa',
              source_file_name: `chunk-${index}.txt`,
              version: '1'
            })),
            rowCount: 10
          }
        : { rows: [{ ok: 1 }], rowCount: 1 }
    );
    embedTextMock.mockResolvedValue([10, 10, 10]);
    localEmbeddingMock.mockReturnValue([0, 0, 0]);
    getVectorCollectionHealthMock.mockResolvedValue(healthyVectorCollection());
    getCustomerKbIndexHealthMock.mockResolvedValue({ status: 'active', expected_records: 10, active_records: 10 });
    getGoldRateHealthMock.mockResolvedValue(healthyGoldRateHealth());
    getChatProviderHealthMock.mockResolvedValue({
      answer_mode: 'deterministic',
      checked: false,
      status: 'offline',
      provider: 'local',
      model: 'test-model',
      latency_ms: 0,
      checked_at: '2026-07-16T00:00:00.000Z'
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports ok=false when the vector canary fails', async () => {
    embedTextMock.mockResolvedValue([1, 2, 3]);
    localEmbeddingMock.mockReturnValue([1, 2, 3]);

    const { getSystemHealth } = await import('../services/healthService.js');
    const health = await getSystemHealth();

    expect(health.ok).toBe(false);
    expect(health.embedding.canary_status).toBe('failed');
    expect(health.embedding.vector_path_active).toBe(false);
  });

  it('reports ok=false when the database canary fails', async () => {
    queryMock.mockRejectedValue(new Error('database unavailable'));

    const { getSystemHealth } = await import('../services/healthService.js');
    const health = await getSystemHealth();

    expect(health.ok).toBe(false);
    expect(health.database.status).toBe('failed');
    expect(health.database.error).toContain('database unavailable');
  });

  it('reports ok=false when stored vectors or the customer KB index use stale embedding metadata', async () => {
    getVectorCollectionHealthMock.mockResolvedValue({
      ...healthyVectorCollection(4),
      active_total_count: 10
    });
    getCustomerKbIndexHealthMock.mockResolvedValue({
      status: 'missing_or_stale',
      expected_records: 20,
      active_records: 0
    });

    const { getSystemHealth } = await import('../services/healthService.js');
    const health = await getSystemHealth();

    expect(health.ok).toBe(false);
    expect(health.embedding.collection_compatible).toBe(false);
    expect(health.customer_kb.status).toBe('missing_or_stale');
  });

  it('reports orphan vectors that no longer have an active database chunk', async () => {
    const vectorHealth = healthyVectorCollection();
    vectorHealth.active_chunk_hashes.push({
      ...vectorHealth.active_chunk_hashes[0],
      chunk_id: 'orphan-vector',
      content_hash: 'orphan-hash',
      document_id: 'orphan-document'
    });
    vectorHealth.active_chunk_ids.push('orphan-vector');
    vectorHealth.active_vector_count += 1;
    vectorHealth.active_total_count += 1;
    getVectorCollectionHealthMock.mockResolvedValue(vectorHealth);

    const { getSystemHealth } = await import('../services/healthService.js');
    const health = await getSystemHealth();

    expect(health.ok).toBe(false);
    expect(health.embedding.database_compatible).toBe(false);
    expect(health.embedding.orphan_vector_count).toBe(1);
    expect(health.embedding.missing_vector_count).toBe(0);
  });

  it('reports active database chunks that are missing a vector', async () => {
    getVectorCollectionHealthMock.mockResolvedValue(healthyVectorCollection(9));

    const { getSystemHealth } = await import('../services/healthService.js');
    const health = await getSystemHealth();

    expect(health.ok).toBe(false);
    expect(health.embedding.database_compatible).toBe(false);
    expect(health.embedding.orphan_vector_count).toBe(0);
    expect(health.embedding.missing_vector_count).toBe(1);
  });

  it('detects stale vector content when the chunk ID is unchanged', async () => {
    const vectorHealth = healthyVectorCollection();
    vectorHealth.active_chunk_hashes[4] = {
      ...vectorHealth.active_chunk_hashes[4],
      content_hash: 'old-content-hash'
    };
    getVectorCollectionHealthMock.mockResolvedValue(vectorHealth);

    const { getSystemHealth } = await import('../services/healthService.js');
    const health = await getSystemHealth();

    expect(health.ok).toBe(false);
    expect(health.embedding.database_compatible).toBe(false);
    expect(health.embedding.orphan_vector_count).toBe(0);
    expect(health.embedding.missing_vector_count).toBe(0);
    expect(health.embedding.stale_content_vector_count).toBe(1);
  });

  it('rejects a recovered backup until the authoritative collection is rebuilt', async () => {
    getVectorCollectionHealthMock.mockResolvedValue({
      ...healthyVectorCollection(),
      integrity_ok: false,
      recovered_from_backup: true,
      integrity_error: 'primary checksum mismatch'
    });

    const { getSystemHealth } = await import('../services/healthService.js');
    const health = await getSystemHealth();

    expect(health.ok).toBe(false);
    expect(health.embedding.collection_integrity_ok).toBe(false);
    expect(health.embedding.collection_recovered_from_backup).toBe(true);
    expect(health.embedding.collection_compatible).toBe(false);
  });

  it('detects stale access and routing metadata even when chunk content is unchanged', async () => {
    const vectorHealth = healthyVectorCollection();
    vectorHealth.active_chunk_hashes[6] = {
      ...vectorHealth.active_chunk_hashes[6],
      access_level: 'owner',
      document_category: 'stale-category'
    };
    getVectorCollectionHealthMock.mockResolvedValue(vectorHealth);

    const { getSystemHealth } = await import('../services/healthService.js');
    const health = await getSystemHealth();

    expect(health.ok).toBe(false);
    expect(health.embedding.database_compatible).toBe(false);
    expect(health.embedding.stale_content_vector_count).toBe(0);
    expect(health.embedding.stale_metadata_vector_count).toBe(1);
  });

  it.each([
    ['unavailable', { available: false, status: 'failed' }],
    ['insane', { sane: false, value_sanity_fail: true, status: 'failed' }],
    ['stale', { fresh: false, stale: true, status: 'failed' }]
  ])('reports ok=false when the gold rate is %s', async (_label, override) => {
    getGoldRateHealthMock.mockResolvedValue({ ...healthyGoldRateHealth(), ...override });

    const { getSystemHealth } = await import('../services/healthService.js');
    const health = await getSystemHealth();

    expect(health.ok).toBe(false);
    expect(health.gold_rate).toMatchObject(override);
  });

  it('reports ok=false when LLM mode has a failed provider canary', async () => {
    getChatProviderHealthMock.mockResolvedValue({
      answer_mode: 'llm',
      checked: true,
      status: 'failed',
      provider: 'openai',
      model: 'configured-model',
      latency_ms: 10_000,
      checked_at: '2026-07-16T00:00:00.000Z',
      error: 'provider unreachable'
    });

    const { getSystemHealth } = await import('../services/healthService.js');
    const health = await getSystemHealth();

    expect(health.ok).toBe(false);
    expect(health.chat_provider).toMatchObject({ status: 'failed', error: 'provider unreachable' });
  });

  it('does not reuse an old green result when a fresh embedding probe hangs', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-16T12:00:00.000Z'));
    const { getSystemHealth } = await import('../services/healthService.js');

    const first = await getSystemHealth();
    expect(first.ok).toBe(true);
    expect(first.embedding.canary_status).toBe('active');

    embedTextMock.mockImplementation(() => new Promise<number[]>(() => undefined));
    await vi.advanceTimersByTimeAsync(30_000);
    const pending = getSystemHealth();
    await vi.advanceTimersByTimeAsync(10_000);
    const timedOut = await pending;

    expect(timedOut.ok).toBe(false);
    expect(timedOut.embedding.vector_path_active).toBe(false);
    expect(timedOut.embedding.canary_status).toBe('failed');
    expect(timedOut.embedding.canary_error).toContain('timed out');
    expect(embedTextMock).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(31_000);
    const stillTimedOut = await getSystemHealth();

    expect(stillTimedOut.embedding.canary_status).toBe('failed');
    expect(embedTextMock).toHaveBeenCalledTimes(2);
  });
});

function healthyGoldRateHealth() {
  return {
    status: 'active',
    available: true,
    sane: true,
    fresh: true,
    stale: false,
    refresh_attempted: true,
    source_url: 'https://sunaarbystj.com/',
    sanity_status: 'accepted',
    value_sanity_fail: false,
    rate_22kt_per_g: 9350,
    fetched_at: '2026-07-16T00:00:00.000Z',
    age_ms: 1000,
    freshness_limit_ms: 600_000,
    updated_at: '2026-07-16T00:00:00.000Z'
  };
}

function healthyVectorCollection(count = 10) {
  return {
    collection_path: 'test-vectors.json',
    collection_generation: 'generation-1',
    integrity_ok: true,
    recovered_from_backup: false,
    integrity_error: undefined,
    active_vector_count: count,
    active_total_count: count,
    active_chunk_ids: Array.from({ length: count }, (_, index) => `chunk-${index}`),
    active_chunk_hashes: Array.from({ length: count }, (_, index) => ({
      chunk_id: `chunk-${index}`,
      content_hash: `db-hash-${index}`,
      document_id: `document-${index}`,
      access_level: 'public',
      document_category: 'test',
      business_area: 'qa',
      source_file_name: `chunk-${index}.txt`,
      version: '1'
    }))
  };
}
