import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VectorRecord } from '../services/vectorStore.js';

const configMock = vi.hoisted(
  (): { VECTOR_PROVIDER: string; CHROMA_PATH: string; CHROMA_COLLECTION: string } => ({
    VECTOR_PROVIDER: 'chroma',
    CHROMA_PATH: '',
    CHROMA_COLLECTION: 'test_vectors'
  })
);

vi.mock('../config.js', () => ({ config: configMock }));
vi.mock('../services/embeddingService.js', () => ({
  currentEmbeddingMetadata: () => ({
    embedding_provider: 'transformers',
    embedding_model: 'test-model',
    embedding_dimensions: 3,
    embedding_signature: 'test-signature'
  })
}));

let temporaryRoot = '';

beforeEach(() => {
  temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sunaar-vector-store-'));
  configMock.VECTOR_PROVIDER = 'chroma';
  configMock.CHROMA_PATH = temporaryRoot;
  vi.resetModules();
});

afterEach(() => {
  fs.rmSync(temporaryRoot, { recursive: true, force: true });
});

describe('local vector store durability', () => {
  it('serializes concurrent upserts and leaves one complete atomic collection file', async () => {
    const { getVectorCollectionHealth, upsertChunkVector } = await import('../services/vectorStore.js');
    await Promise.all(Array.from({ length: 25 }, (_, index) => upsertChunkVector(record(index))));

    const stored = readStoredRecords();
    const temporaryFiles = fs.readdirSync(temporaryRoot).filter((name) => name.endsWith('.tmp'));

    expect(stored).toHaveLength(25);
    expect(new Set(stored.map((item) => item.id)).size).toBe(25);
    expect(stored.every((item) => item.contentHash === `hash:${item.id}`)).toBe(true);
    expect(temporaryFiles).toEqual([]);
    await expect(getVectorCollectionHealth()).resolves.toMatchObject({
      active_vector_count: 25,
      active_total_count: 25,
      active_chunk_hashes: expect.arrayContaining([
        expect.objectContaining({ chunk_id: 'chunk-0', content_hash: 'hash:chunk-0' }),
        expect.objectContaining({ chunk_id: 'chunk-24', content_hash: 'hash:chunk-24' })
      ])
    });
  });

  it('rejects a stale collection generation instead of overwriting newer vectors', async () => {
    const { getVectorCollectionGeneration, replaceAllChunkVectors, upsertChunkVector } = await import(
      '../services/vectorStore.js'
    );
    await upsertChunkVector(record(1));
    const staleGeneration = await getVectorCollectionGeneration();
    await upsertChunkVector(record(2));

    await expect(
      replaceAllChunkVectors([record(3)], { expectedGeneration: staleGeneration })
    ).rejects.toMatchObject({ name: 'VectorPublicationConflictError' });

    expect(readStoredRecords().map((item) => item.id).sort()).toEqual(['chunk-1', 'chunk-2']);
  });

  it('serializes independent module instances through the filesystem publication lease', async () => {
    const firstStore = await import('../services/vectorStore.js');
    let releaseFirst!: () => void;
    let signalAcquired!: () => void;
    const acquired = new Promise<void>((resolve) => {
      signalAcquired = resolve;
    });
    const hold = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const firstOperation = firstStore.withVectorPublicationLease(async () => {
      signalAcquired();
      await hold;
    });
    await acquired;

    vi.resetModules();
    const independentStore = await import('../services/vectorStore.js');
    let secondFinished = false;
    const secondOperation = independentStore.upsertChunkVector(record(4)).then(() => {
      secondFinished = true;
    });

    await delay(75);
    expect(secondFinished).toBe(false);
    releaseFirst();
    await firstOperation;
    await secondOperation;

    expect(readStoredRecords().map((item) => item.id)).toEqual(['chunk-4']);
  });

  it('recovers a stale filesystem lease left by a dead process', async () => {
    const collectionPath = path.join(temporaryRoot, 'test_vectors.json');
    const lockPath = `${collectionPath}.lock`;
    const deadToken = 'dead-owner-token';
    fs.mkdirSync(lockPath);
    fs.writeFileSync(
      path.join(lockPath, 'owner.json'),
      JSON.stringify({ token: deadToken, pid: 2_147_483_647, hostname: os.hostname() })
    );
    const leaseFile = path.join(lockPath, `${deadToken}.lease`);
    fs.writeFileSync(leaseFile, deadToken);
    const staleAt = new Date(Date.now() - 10 * 60_000);
    fs.utimesSync(leaseFile, staleAt, staleAt);

    const { upsertChunkVector } = await import('../services/vectorStore.js');
    await upsertChunkVector(record(5));

    expect(readStoredRecords().map((item) => item.id)).toEqual(['chunk-5']);
    expect(fs.existsSync(lockPath)).toBe(false);
  });

  it('recovers a stale publication lease owned by another host', async () => {
    const collectionPath = path.join(temporaryRoot, 'test_vectors.json');
    const lockPath = `${collectionPath}.lock`;
    const deadToken = 'dead-foreign-owner-token';
    fs.mkdirSync(lockPath);
    fs.writeFileSync(
      path.join(lockPath, 'owner.json'),
      JSON.stringify({ token: deadToken, pid: process.pid, hostname: 'retired-vector-host.example' })
    );
    const leaseFile = path.join(lockPath, `${deadToken}.lease`);
    fs.writeFileSync(leaseFile, deadToken);
    const staleAt = new Date(Date.now() - 10 * 60_000);
    fs.utimesSync(leaseFile, staleAt, staleAt);

    const { upsertChunkVector } = await import('../services/vectorStore.js');
    await upsertChunkVector(record(6));

    expect(readStoredRecords().map((item) => item.id)).toEqual(['chunk-6']);
    expect(fs.existsSync(lockPath)).toBe(false);
  });

  it('writes a checksummed envelope and retains the previous flushed generation', async () => {
    const { upsertChunkVector } = await import('../services/vectorStore.js');
    await upsertChunkVector(record(1));
    await upsertChunkVector(record(2));

    const current = readStoredEnvelope('test_vectors.json');
    const backup = readStoredEnvelope('test_vectors.json.bak');
    const expectedHash = createHash('sha256').update(JSON.stringify(current.records)).digest('hex');

    expect(current).toMatchObject({ schemaVersion: 1, generation: expectedHash, recordsSha256: expectedHash });
    expect(current.records.map((item) => item.id).sort()).toEqual(['chunk-1', 'chunk-2']);
    expect(backup.records.map((item) => item.id)).toEqual(['chunk-1']);
  });

  it('fails closed on a tampered primary and repairs only through an authoritative full rebuild', async () => {
    const { getVectorCollectionHealth, replaceAllChunkVectors, upsertChunkVector } = await import(
      '../services/vectorStore.js'
    );
    await upsertChunkVector(record(1));
    await upsertChunkVector(record(2));
    const currentPath = path.join(temporaryRoot, 'test_vectors.json');
    const tampered = readStoredEnvelope('test_vectors.json');
    tampered.records[1].embedding[0] += 0.25;
    fs.writeFileSync(currentPath, JSON.stringify(tampered));

    await expect(getVectorCollectionHealth()).resolves.toMatchObject({
      integrity_ok: false,
      recovered_from_backup: true,
      active_vector_count: 1
    });
    await expect(upsertChunkVector(record(3))).rejects.toThrow('requires an authoritative full rebuild');

    await replaceAllChunkVectors([record(1), record(2), record(3)]);
    await expect(getVectorCollectionHealth()).resolves.toMatchObject({
      integrity_ok: true,
      recovered_from_backup: false,
      active_vector_count: 3
    });
    expect(readStoredRecords().map((item) => item.id).sort()).toEqual(['chunk-1', 'chunk-2', 'chunk-3']);
  });

  it('authoritatively repairs both corrupt artifacts while incremental mutations fail closed', async () => {
    const { getVectorCollectionHealth, replaceAllChunkVectors, upsertChunkVector } = await import(
      '../services/vectorStore.js'
    );
    await upsertChunkVector(record(1));
    await upsertChunkVector(record(2));
    const currentPath = path.join(temporaryRoot, 'test_vectors.json');
    const backupPath = path.join(temporaryRoot, 'test_vectors.json.bak');
    fs.writeFileSync(currentPath, '{"corrupt-primary":');
    fs.writeFileSync(backupPath, '{"corrupt-backup":');

    await expect(upsertChunkVector(record(3))).rejects.toThrow('Vector collection integrity check failed');
    expect(fs.readFileSync(currentPath, 'utf8')).toBe('{"corrupt-primary":');
    expect(fs.readFileSync(backupPath, 'utf8')).toBe('{"corrupt-backup":');

    await replaceAllChunkVectors([record(1), record(2), record(3)]);

    const current = readStoredEnvelope('test_vectors.json');
    const backup = readStoredEnvelope('test_vectors.json.bak');
    expect(current.records.map((item) => item.id).sort()).toEqual(['chunk-1', 'chunk-2', 'chunk-3']);
    expect(backup).toEqual(current);
    await expect(getVectorCollectionHealth()).resolves.toMatchObject({
      integrity_ok: true,
      recovered_from_backup: false,
      active_vector_count: 3
    });
  });

  it('rejects invalid vectors, duplicate identities, and mismatched metadata', async () => {
    const { replaceAllChunkVectors } = await import('../services/vectorStore.js');
    const zeroVector = { ...record(1), embedding: [0, 0, 0] };
    const nonFiniteVector = { ...record(2), embedding: [1, Number.NaN, 0.5] };
    const mismatchedIdentity = {
      ...record(3),
      metadata: { ...record(3).metadata, chunk_id: 'different-chunk' }
    };
    const duplicate = [record(4), { ...record(4), documentId: 'another-document' }];

    await expect(replaceAllChunkVectors([zeroVector])).rejects.toThrow('non-zero norm');
    await expect(replaceAllChunkVectors([nonFiniteVector])).rejects.toThrow('non-finite');
    await expect(replaceAllChunkVectors([mismatchedIdentity])).rejects.toThrow('does not match chunkId');
    await expect(replaceAllChunkVectors(duplicate)).rejects.toThrow('duplicate id');
  });

  it('reports the active chunk IDs covered by a document metadata update', async () => {
    const { replaceAllChunkVectors, updateDocumentVectorMetadata } = await import('../services/vectorStore.js');
    const second = record(2);
    const inactive = record(3);
    await replaceAllChunkVectors([
      record(1),
      {
        ...second,
        documentId: 'document-1',
        metadata: { ...second.metadata, document_id: 'document-1' }
      },
      {
        ...inactive,
        documentId: 'document-1',
        metadata: { ...inactive.metadata, document_id: 'document-1', is_active: false }
      }
    ]);

    const result = await updateDocumentVectorMetadata('document-1', { accessLevel: 'staff' });

    expect(result).toMatchObject({
      updatedChunkIds: ['chunk-1', 'chunk-2'],
      updatedCount: 2
    });
  });

  it('never steals a stale heartbeat from a confirmed-live local owner', async () => {
    const collectionPath = path.join(temporaryRoot, 'test_vectors.json');
    const lockPath = `${collectionPath}.lock`;
    const token = 'live-owner-token';
    fs.mkdirSync(lockPath);
    fs.writeFileSync(path.join(lockPath, 'owner.json'), JSON.stringify({ token, pid: process.pid, hostname: os.hostname() }));
    const leaseFile = path.join(lockPath, `${token}.lease`);
    fs.writeFileSync(leaseFile, token);
    const staleAt = new Date(Date.now() - 10 * 60_000);
    fs.utimesSync(leaseFile, staleAt, staleAt);

    const { withVectorPublicationLease } = await import('../services/vectorStore.js');
    await expect(
      withVectorPublicationLease(async () => undefined, {
        acquireTimeoutMs: 30,
        retryMs: 5,
        staleAfterMs: 1
      })
    ).rejects.toThrow('Timed out waiting for vector publication lease');
    expect(fs.existsSync(lockPath)).toBe(true);
  });

  it('protects a fresh publication lease owned by another host', async () => {
    const collectionPath = path.join(temporaryRoot, 'test_vectors.json');
    const lockPath = `${collectionPath}.lock`;
    const token = 'fresh-foreign-owner-token';
    fs.mkdirSync(lockPath);
    fs.writeFileSync(
      path.join(lockPath, 'owner.json'),
      JSON.stringify({ token, pid: process.pid, hostname: 'active-vector-host.example' })
    );
    const leaseFile = path.join(lockPath, `${token}.lease`);
    fs.writeFileSync(leaseFile, token);

    const { withVectorPublicationLease } = await import('../services/vectorStore.js');
    await expect(
      withVectorPublicationLease(async () => undefined, {
        acquireTimeoutMs: 30,
        retryMs: 5,
        staleAfterMs: 60_000
      })
    ).rejects.toThrow('Timed out waiting for vector publication lease');
    expect(fs.existsSync(lockPath)).toBe(true);
  });

  it('a fenced owner cannot publish or remove a successor lease', async () => {
    const collectionPath = path.join(temporaryRoot, 'test_vectors.json');
    const lockPath = `${collectionPath}.lock`;
    const ownerPath = path.join(lockPath, 'owner.json');
    const { upsertChunkVector, withVectorPublicationLease } = await import('../services/vectorStore.js');

    await expect(
      withVectorPublicationLease(async (lease) => {
        fs.writeFileSync(
          ownerPath,
          JSON.stringify({ token: 'successor-token', pid: process.pid, hostname: os.hostname(), epoch: 'successor' })
        );
        await upsertChunkVector(record(8), { lease });
      })
    ).rejects.toThrow('ownership was lost');

    expect(JSON.parse(fs.readFileSync(ownerPath, 'utf8'))).toMatchObject({ token: 'successor-token' });
    expect(fs.existsSync(lockPath)).toBe(true);
    expect(fs.existsSync(collectionPath)).toBe(false);
  });

  it('fails fast when an unimplemented vector provider is configured', async () => {
    configMock.VECTOR_PROVIDER = 'pgvector';
    vi.resetModules();

    await expect(import('../services/vectorStore.js')).rejects.toThrow("VECTOR_PROVIDER='pgvector' is not implemented");
  });
});

function readStoredRecords() {
  const collectionPath = path.join(temporaryRoot, 'test_vectors.json');
  const parsed = JSON.parse(fs.readFileSync(collectionPath, 'utf8')) as
    | VectorRecord[]
    | { schemaVersion: number; records: VectorRecord[] };
  return Array.isArray(parsed) ? parsed : parsed.records;
}

function readStoredEnvelope(fileName: string) {
  return JSON.parse(fs.readFileSync(path.join(temporaryRoot, fileName), 'utf8')) as {
    schemaVersion: number;
    generation: string;
    recordsSha256: string;
    records: VectorRecord[];
  };
}

function record(index: number): VectorRecord {
  const id = `chunk-${index}`;
  return {
    id,
    documentId: `document-${index}`,
    chunkId: id,
    contentHash: `hash:${id}`,
    embedding: [1, index + 1, 0.5],
    embeddingProvider: 'transformers',
    embeddingModel: 'test-model',
    embeddingDimensions: 3,
    embeddingSignature: 'test-signature',
    metadata: {
      document_id: `document-${index}`,
      chunk_id: id,
      access_level: 'public',
      document_category: 'test',
      business_area: 'qa',
      source_file_name: `${id}.txt`,
      is_active: true,
      version: '1'
    }
  };
}

function delay(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}
