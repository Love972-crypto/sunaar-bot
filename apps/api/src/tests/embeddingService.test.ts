import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { currentEmbeddingMetadata, embedText, localEmbedding } from '../services/embeddingService.js';
import { resolveProjectPath } from '../utils/paths.js';

describe('local embedding configuration', () => {
  it('uses local multilingual transformer metadata instead of deterministic hash metadata', () => {
    const metadata = currentEmbeddingMetadata();

    expect(metadata.embedding_provider).toBe('transformers');
    expect(metadata.embedding_model).toBe('Xenova/bge-m3');
    expect(metadata.embedding_model).not.toContain('deterministic-hash');
  });

  it('loads the transformer runtime instead of silently using hash fallback', async () => {
    const text = 'semantic retrieval health check';
    const transformer = await embedText(text);
    const fallback = localEmbedding(text);
    const l1Distance = transformer.reduce((sum, value, index) => sum + Math.abs(value - (fallback[index] ?? 0)), 0);

    expect(transformer).toHaveLength(1024);
    expect(l1Distance).toBeGreaterThan(5);
  }, 180_000);

  it('has active vector records rebuilt with BGE-M3 metadata', () => {
    const records = JSON.parse(
      fs.readFileSync(resolveProjectPath('data/chroma/sunaar_document_chunks.json'), 'utf8')
    ) as Array<{
      embeddingProvider: string;
      embeddingModel: string;
      embeddingDimensions: number;
      embedding: number[];
      metadata: { is_active: boolean };
    }>;
    const active = records.filter((record) => record.metadata.is_active);

    expect(active.length).toBeGreaterThan(0);
    expect(active.every((record) => record.embeddingProvider === 'transformers')).toBe(true);
    expect(active.every((record) => record.embeddingModel === 'Xenova/bge-m3')).toBe(true);
    expect(active.every((record) => record.embeddingDimensions === 1024)).toBe(true);
    expect(active.every((record) => record.embedding.length === 1024)).toBe(true);
  });
});
