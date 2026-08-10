import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  computeEmbeddingArtifactDigest,
  currentEmbeddingMetadata,
  embedText,
  embedTexts,
  localEmbedding,
  transformerArtifactPath
} from '../services/embeddingService.js';
import { resolveProjectPath } from '../utils/paths.js';

describe('local embedding configuration', () => {
  it('uses local multilingual transformer metadata instead of deterministic hash metadata', () => {
    const metadata = currentEmbeddingMetadata();

    expect(metadata.embedding_provider).toBe('transformers');
    expect(metadata.embedding_model).toBe('Xenova/bge-m3');
    expect(metadata.embedding_model).not.toContain('deterministic-hash');
    expect(metadata.embedding_runtime_identity).toContain('@huggingface/transformers@');
  });

  it('matches the audited SHA-256 of the cached q4 model bytes', async () => {
    await expect(computeEmbeddingArtifactDigest(transformerArtifactPath())).resolves.toBe(
      'sha256:4f6d9786712f8dbf00efbb08ffd819395ef05d860249e852b4efc16022f753a6'
    );
  }, 60_000);

  it('loads the transformer runtime instead of silently using hash fallback', async () => {
    const text = 'semantic retrieval health check';
    const transformer = await embedText(text);
    const fallback = localEmbedding(text);
    const l1Distance = transformer.reduce((sum, value, index) => sum + Math.abs(value - (fallback[index] ?? 0)), 0);

    expect(transformer).toHaveLength(1024);
    expect(l1Distance).toBeGreaterThan(5);
  }, 180_000);

  it('returns one validated transformer vector per batch input', async () => {
    const vectors = await embedTexts(['gold rate kya hai', 'old gold exchange karna hai']);

    expect(vectors).toHaveLength(2);
    expect(vectors.every((vector) => vector.length === 1024)).toBe(true);
    expect(vectors.every((vector) => vector.every(Number.isFinite))).toBe(true);
    expect(vectors[0]).not.toEqual(vectors[1]);
  }, 180_000);

  it('has no active vector records with stale BGE-M3 metadata', () => {
    type StoredRecord = {
      embeddingProvider: string;
      embeddingModel: string;
      embeddingDimensions: number;
      embedding: number[];
      metadata: { is_active: boolean };
    };
    const artifact = JSON.parse(
      fs.readFileSync(resolveProjectPath('data/chroma/sunaar_document_chunks.json'), 'utf8')
    ) as { schemaVersion: number; recordsSha256: string; records: StoredRecord[] };
    expect(artifact.schemaVersion).toBe(1);
    expect(artifact.recordsSha256).toMatch(/^[a-f0-9]{64}$/);

    const records = artifact.records;
    const active = records.filter((record) => record.metadata.is_active);

    expect(active.every((record) => record.embeddingProvider === 'transformers')).toBe(true);
    expect(active.every((record) => record.embeddingModel === 'Xenova/bge-m3')).toBe(true);
    expect(active.every((record) => record.embeddingDimensions === 1024)).toBe(true);
    expect(active.every((record) => record.embedding.length === 1024)).toBe(true);
  });
});
