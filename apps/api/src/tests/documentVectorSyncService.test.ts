import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const configMock = vi.hoisted(() => ({
  DATABASE_PROVIDER: 'sqlite',
  SQLITE_DB_PATH: '',
  VECTOR_PROVIDER: 'chroma',
  CHROMA_PATH: '',
  CHROMA_COLLECTION: 'sync_vectors'
}));
const updateDocumentVectorMetadataMock = vi.hoisted(() => vi.fn());
const replaceDocumentVectorsMock = vi.hoisted(() => vi.fn());
const embedTextMock = vi.hoisted(() => vi.fn());

vi.mock('../config.js', () => ({ config: configMock }));
vi.mock('../services/embeddingService.js', () => ({
  currentEmbeddingMetadata: () => ({
    embedding_provider: 'transformers',
    embedding_model: 'test-model',
    embedding_dimensions: 3,
    embedding_signature: 'test-signature'
  }),
  embedText: embedTextMock
}));
vi.mock('../services/vectorStore.js', () => ({
  withVectorPublicationLease: async (work: (lease: object) => Promise<unknown>) =>
    work({ token: 'sync-test-lease', lockPath: 'test.lock', collectionPath: 'test.json', released: false }),
  updateDocumentVectorMetadata: updateDocumentVectorMetadataMock,
  replaceDocumentVectors: replaceDocumentVectorsMock
}));

let temporaryRoot = '';
let db: typeof import('../db.js') | null = null;

describe('document vector sync outbox', () => {
  beforeAll(async () => {
    temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sunaar-vector-sync-'));
    configMock.SQLITE_DB_PATH = path.join(temporaryRoot, 'sync.sqlite');
    configMock.CHROMA_PATH = path.join(temporaryRoot, 'vectors');
    const { runMigrations } = await import('../services/migrationService.js');
    await runMigrations();
    db = await import('../db.js');
  }, 60_000);

  beforeEach(async () => {
    updateDocumentVectorMetadataMock.mockReset();
    replaceDocumentVectorsMock.mockReset();
    embedTextMock.mockReset();
    embedTextMock.mockResolvedValue([1, 0, 0]);
    await db!.query('DELETE FROM document_vector_sync');
    await db!.query('DELETE FROM document_chunks');
    await db!.query('DELETE FROM documents');
    await seedDocument();
    updateDocumentVectorMetadataMock.mockResolvedValue({
      previousGeneration: 'test-generation',
      generation: 'test-generation',
      recordCount: 1,
      updatedChunkIds: ['chunk-1'],
      updatedCount: 1
    });
    replaceDocumentVectorsMock.mockResolvedValue({ generation: 'test-generation' });
  });

  afterAll(async () => {
    await db?.closeDb().catch(() => undefined);
    db = null;
    fs.rmSync(temporaryRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }, 30_000);

  it('republishes the newest authoritative revision when an older writer finishes last', async () => {
    const service = await import('../services/documentVectorSyncService.js');
    await queueMetadataRevision(service, 'staff', 'policy-a');
    let advanced = false;
    updateDocumentVectorMetadataMock.mockImplementation(async (_documentId: string, updates: object) => {
      if (!advanced) {
        advanced = true;
        expect(updates).toMatchObject({ accessLevel: 'staff', documentCategory: 'policy-a' });
        await queueMetadataRevision(service, 'owner', 'policy-b');
      }
      return {
        previousGeneration: 'test-generation',
        generation: 'test-generation',
        recordCount: 1,
        updatedChunkIds: ['chunk-1'],
        updatedCount: 1
      };
    });

    const result = await service.reconcileDocumentVectorSync('document-1');

    expect(result.reconciledRevisions).toBe(1);
    expect(updateDocumentVectorMetadataMock).toHaveBeenCalledTimes(2);
    expect(updateDocumentVectorMetadataMock.mock.calls[1][1]).toMatchObject({
      accessLevel: 'owner',
      documentCategory: 'policy-b'
    });
    await expect(syncRow()).resolves.toMatchObject({
      requested_revision: 2,
      applied_revision: 2,
      status: 'synced'
    });
  });

  it('keeps a failed publication durable and startup reconciliation converges it', async () => {
    const service = await import('../services/documentVectorSyncService.js');
    await queueMetadataRevision(service, 'manager', 'recovery-policy');
    updateDocumentVectorMetadataMock.mockRejectedValueOnce(new Error('simulated vector write failure'));

    await expect(service.reconcileDocumentVectorSync('document-1')).rejects.toThrow('simulated vector write failure');
    await expect(syncRow()).resolves.toMatchObject({
      requested_revision: 1,
      applied_revision: 0,
      status: 'failed',
      last_error: 'simulated vector write failure'
    });

    const recovery = await service.reconcilePendingDocumentVectorSyncs();

    expect(recovery).toMatchObject({ found: 1, reconciled: 1, failed: 0 });
    expect(updateDocumentVectorMetadataMock).toHaveBeenCalledTimes(2);
    await expect(syncRow()).resolves.toMatchObject({
      requested_revision: 1,
      applied_revision: 1,
      status: 'synced',
      last_error: null
    });
  });

  it('does not mark metadata synced until missing authoritative vectors are replaced', async () => {
    const service = await import('../services/documentVectorSyncService.js');
    await queueMetadataRevision(service, 'manager', 'repaired-policy');
    updateDocumentVectorMetadataMock.mockResolvedValue({
      previousGeneration: 'test-generation',
      generation: 'test-generation',
      recordCount: 1,
      updatedChunkIds: ['wrong-chunk'],
      updatedCount: 1
    });
    replaceDocumentVectorsMock.mockRejectedValueOnce(new Error('authoritative replacement unavailable'));

    await expect(service.reconcileDocumentVectorSync('document-1')).rejects.toThrow(
      'authoritative replacement unavailable'
    );

    expect(embedTextMock).toHaveBeenCalledWith('verified content');
    expect(replaceDocumentVectorsMock).toHaveBeenCalledWith(
      'document-1',
      [
        expect.objectContaining({
          id: 'chunk-1',
          chunkId: 'chunk-1',
          contentHash: 'content-hash-1',
          embedding: [1, 0, 0],
          metadata: expect.objectContaining({
            access_level: 'manager',
            document_category: 'repaired-policy',
            is_active: true
          })
        })
      ],
      { lease: expect.objectContaining({ token: 'sync-test-lease' }) }
    );
    await expect(syncRow()).resolves.toMatchObject({
      requested_revision: 1,
      applied_revision: 0,
      status: 'failed',
      last_error: 'authoritative replacement unavailable'
    });

    await expect(service.reconcilePendingDocumentVectorSyncs()).resolves.toMatchObject({
      found: 1,
      reconciled: 1,
      failed: 0
    });
    expect(updateDocumentVectorMetadataMock).toHaveBeenCalledTimes(2);
    expect(replaceDocumentVectorsMock).toHaveBeenCalledTimes(2);
    expect(embedTextMock).toHaveBeenCalledTimes(2);
    await expect(syncRow()).resolves.toMatchObject({
      requested_revision: 1,
      applied_revision: 1,
      status: 'synced',
      last_error: null
    });
  });

  it('makes pending and failed outbox rows fail readiness health', async () => {
    const service = await import('../services/documentVectorSyncService.js');
    await queueMetadataRevision(service, 'staff', 'pending-policy');

    await expect(service.getDocumentVectorSyncHealth()).resolves.toMatchObject({
      status: 'pending',
      pending_documents: 1,
      unsynced_documents: 1
    });

    updateDocumentVectorMetadataMock.mockRejectedValueOnce(new Error('still unavailable'));
    await expect(service.reconcileDocumentVectorSync('document-1')).rejects.toThrow('still unavailable');
    await expect(service.getDocumentVectorSyncHealth()).resolves.toMatchObject({
      status: 'failed',
      failed_documents: 1,
      unsynced_documents: 1
    });
  });
});

async function seedDocument() {
  await db!.query(
    `INSERT INTO documents(
       id, source_file_name, source_type, document_category, business_area, access_level,
       version, is_active, chunk_count, embedding_status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, true, 1, 'completed')`,
    ['document-1', 'facts.txt', 'txt', 'initial', 'support', 'public', '1']
  );
  await db!.query(
    `INSERT INTO document_chunks(
       id, document_id, chunk_index, content, content_hash, source_file_name, source_type,
       document_category, business_area, access_level, version, is_active
     ) VALUES ($1, $2, 0, $3, $4, $5, 'txt', $6, $7, $8, '1', true)`,
    ['chunk-1', 'document-1', 'verified content', 'content-hash-1', 'facts.txt', 'initial', 'support', 'public']
  );
}

async function queueMetadataRevision(
  service: typeof import('../services/documentVectorSyncService.js'),
  accessLevel: 'public' | 'staff' | 'manager' | 'owner' | 'admin_only',
  category: string
) {
  await db!.withTransaction(async (client) => {
    await client.query(
      'UPDATE documents SET access_level = $2, document_category = $3 WHERE id = $1',
      ['document-1', accessLevel, category]
    );
    await client.query(
      'UPDATE document_chunks SET access_level = $2, document_category = $3 WHERE document_id = $1',
      ['document-1', accessLevel, category]
    );
    await service.queueDocumentVectorSync(client, 'document-1', 'metadata');
  });
}

async function syncRow() {
  const result = await db!.query<{
    requested_revision: number;
    applied_revision: number;
    status: string;
    last_error: string | null;
  }>('SELECT requested_revision, applied_revision, status, last_error FROM document_vector_sync WHERE document_id = $1', [
    'document-1'
  ]);
  return result.rows[0];
}
