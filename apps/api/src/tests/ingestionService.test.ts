import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const queryMock = vi.hoisted(() => vi.fn());
const clientQueryMock = vi.hoisted(() => vi.fn());
const withTransactionMock = vi.hoisted(() => vi.fn());
const extractFileMock = vi.hoisted(() => vi.fn());
const embedTextMock = vi.hoisted(() => vi.fn());
const queueDocumentVectorSyncMock = vi.hoisted(() => vi.fn());
const reconcileDocumentVectorSyncMock = vi.hoisted(() => vi.fn());
const withVectorPublicationLeaseMock = vi.hoisted(() => vi.fn());
const auditLogMock = vi.hoisted(() => vi.fn());
const events = vi.hoisted(() => [] as string[]);

vi.mock('../config.js', () => ({ config: { UPLOAD_DIR: 'data/uploads' } }));

vi.mock('../db.js', () => ({
  query: queryMock,
  withTransaction: withTransactionMock
}));

vi.mock('../services/chunkService.js', () => ({
  chunkText: vi.fn((content: string) => [{ content, pageNumber: null, rowNumber: null }]),
  hashContent: vi.fn((content: string) => `hash:${content}`)
}));

vi.mock('../services/embeddingService.js', () => ({
  embedText: embedTextMock,
  currentEmbeddingMetadata: () => ({
    embedding_provider: 'transformers',
    embedding_model: 'test-model',
    embedding_dimensions: 3,
    embedding_signature: 'test-signature'
  })
}));

vi.mock('../services/fileExtractionService.js', () => ({ extractFile: extractFileMock }));
vi.mock('../services/auditService.js', () => ({ auditLog: auditLogMock }));
vi.mock('../services/documentVectorSyncService.js', () => ({
  queueDocumentVectorSync: queueDocumentVectorSyncMock,
  reconcileDocumentVectorSync: reconcileDocumentVectorSyncMock
}));
vi.mock('../services/vectorStore.js', () => ({
  withVectorPublicationLease: withVectorPublicationLeaseMock
}));

describe('document ingestion publication and crash recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    events.length = 0;
    queryMock.mockImplementation(defaultGlobalQuery);
    withVectorPublicationLeaseMock.mockImplementation(async (work: (lease: object) => Promise<unknown>) =>
      work({ token: 'test-lease', lockPath: 'test.lock', collectionPath: 'test.json', released: false })
    );
    withTransactionMock.mockImplementation(async (work: (client: { query: typeof clientQueryMock }) => Promise<unknown>) =>
      work({ query: clientQueryMock })
    );
    clientQueryMock.mockImplementation(defaultClientQuery);
    extractFileMock.mockResolvedValue([
      { content: 'first row', rowNumber: 1, pageNumber: null },
      { content: 'second row', rowNumber: 2, pageNumber: null }
    ]);
    embedTextMock.mockResolvedValue([1, 0, 0]);
    queueDocumentVectorSyncMock.mockImplementation(async () => {
      events.push('sync-queued');
      return 1;
    });
    reconcileDocumentVectorSyncMock.mockImplementation(async () => {
      events.push('vectors-reconciled');
      return { documentId: 'document-1', reconciledRevisions: 1 };
    });
    auditLogMock.mockResolvedValue(undefined);
  });

  it('commits authoritative chunks and an outbox revision before vector publication', async () => {
    const { processDocument } = await import('../services/ingestionService.js');

    await processDocument('document-1', ingestionInput());

    const chunkStatements = clientQueryMock.mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO document_chunks('));
    expect(chunkStatements).toHaveLength(2);
    for (const [sql] of chunkStatements) {
      expect(sql).toContain('ON CONFLICT(document_id, chunk_index) DO UPDATE');
      expect(sql).toContain('content_hash = excluded.content_hash');
      expect(sql).toContain('is_active = false');
    }
    expect(queueDocumentVectorSyncMock).toHaveBeenCalledWith(
      expect.objectContaining({ query: clientQueryMock }),
      'document-1',
      'replace'
    );
    expect(reconcileDocumentVectorSyncMock).toHaveBeenCalledWith(
      'document-1',
      expect.objectContaining({
        lease: expect.objectContaining({ token: 'test-lease' }),
        preparedRecords: expect.arrayContaining([
          expect.objectContaining({
            id: 'chunk-0',
            chunkId: 'chunk-0',
            contentHash: 'hash:first row',
            embeddingSignature: 'test-signature'
          }),
          expect.objectContaining({
            id: 'chunk-1',
            chunkId: 'chunk-1',
            contentHash: 'hash:second row',
            embeddingSignature: 'test-signature'
          })
        ])
      })
    );
    expect(events).toEqual([
      'db-staged',
      'db-activated',
      'db-completed',
      'sync-queued',
      'vectors-reconciled',
      'job-completed'
    ]);
  });

  it('removes the uploaded file when document creation fails before persistence', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-ingestion-'));
    const uploadPath = path.join(tempDir, 'orphan-upload.txt');
    await fs.writeFile(uploadPath, 'temporary upload');
    withTransactionMock.mockRejectedValueOnce(new Error('document insert rejected'));
    const { createAndIngestDocument } = await import('../services/ingestionService.js');

    try {
      await expect(
        createAndIngestDocument({
          ...ingestionInput(),
          filePath: uploadPath,
          originalName: 'orphan-upload.txt'
        })
      ).rejects.toThrow('document insert rejected');
      await expect(fs.access(uploadPath)).rejects.toThrow();
      expect(extractFileMock).not.toHaveBeenCalled();
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it('marks ingestion failed only after vector cleanup succeeds', async () => {
    reconcileDocumentVectorSyncMock
      .mockImplementationOnce(async () => {
        events.push('vectors-failed');
        throw new Error('vector publication failed');
      })
      .mockImplementationOnce(async () => {
        events.push('vectors-cleaned');
        return { documentId: 'document-1', reconciledRevisions: 1 };
      });
    const { processDocument } = await import('../services/ingestionService.js');

    await expect(processDocument('document-1', ingestionInput())).rejects.toThrow('vector publication failed');

    expect(events).toEqual([
      'db-staged',
      'db-activated',
      'db-completed',
      'sync-queued',
      'vectors-failed',
      'db-staged',
      'sync-queued',
      'vectors-cleaned',
      'document-failed',
      'job-failed'
    ]);
    expect(events.indexOf('job-failed')).toBeGreaterThan(events.indexOf('vectors-cleaned'));
    expect(queueDocumentVectorSyncMock).toHaveBeenCalledTimes(2);
    expect(auditLogMock).not.toHaveBeenCalled();
  });

  it('leaves the job recoverable when vector cleanup is rejected', async () => {
    reconcileDocumentVectorSyncMock
      .mockRejectedValueOnce(new Error('vector publication failed'))
      .mockRejectedValueOnce(new Error('cleanup write rejected'));
    const { processDocument } = await import('../services/ingestionService.js');

    await expect(processDocument('document-1', ingestionInput())).rejects.toThrow(
      'Ingestion failed and cleanup could not be completed for document-1'
    );

    expect(queueDocumentVectorSyncMock).toHaveBeenCalledTimes(2);
    expect(
      clientQueryMock.mock.calls.some(([sql]) => String(sql).includes("embedding_status = 'failed'"))
    ).toBe(false);
    expect(
      clientQueryMock.mock.calls.some(([sql]) => String(sql).includes("SET status = 'failed'"))
    ).toBe(false);
    expect(queryMock.mock.calls.some(([sql]) => String(sql).includes("status = 'completed'"))).toBe(false);
  });

  it('resumes a stale processing job during startup reconciliation', async () => {
    queryMock.mockImplementation(async (sql: string, params?: unknown[]) =>
      sql.includes('FROM ingestion_jobs ij')
        ? { rows: [recoveryRow()], rowCount: 1 }
        : defaultGlobalQuery(sql, params)
    );
    const { reconcileInterruptedIngestions } = await import('../services/ingestionService.js');

    const report = await reconcileInterruptedIngestions({
      now: new Date('2026-07-16T12:00:00.000Z'),
      staleAfterMs: 60_000
    });

    expect(report).toMatchObject({ found: 1, resumed: 1, completed: 1, failed: 0, skipped: 0 });
    expect(extractFileMock).toHaveBeenCalledWith('C:\\uploads\\facts.csv', 'facts.csv');
    expect(reconcileDocumentVectorSyncMock).toHaveBeenCalledWith(
      'document-1',
      expect.objectContaining({ lease: expect.objectContaining({ token: 'test-lease' }) })
    );
    expect(events).toContain('job-completed');
  });

  it('cleans retrieval state before terminalizing a resume failure', async () => {
    queryMock.mockImplementation(async (sql: string, params?: unknown[]) =>
      sql.includes('FROM ingestion_jobs ij')
        ? { rows: [recoveryRow()], rowCount: 1 }
        : defaultGlobalQuery(sql, params)
    );
    extractFileMock.mockRejectedValueOnce(new Error('upload missing after crash'));
    const { reconcileInterruptedIngestions } = await import('../services/ingestionService.js');

    const report = await reconcileInterruptedIngestions({
      now: new Date('2026-07-16T12:00:00.000Z'),
      staleAfterMs: 60_000
    });

    expect(report).toMatchObject({ found: 1, resumed: 1, completed: 0, failed: 1 });
    expect(report.failures[0]).toMatchObject({ job_id: 'job-stale', error: 'upload missing after crash' });
    expect(events.indexOf('job-failed')).toBeGreaterThan(events.indexOf('vectors-reconciled'));
  });

  it('reloads authoritative document metadata after acquiring the publication lease', async () => {
    clientQueryMock.mockImplementation(async (sql: string, params: unknown[] = []) => {
      if (sql.includes('SELECT id, is_active, source_file_name')) {
        return {
          rows: [
            {
              id: 'document-1',
              is_active: 1,
              source_file_name: 'current-facts.csv',
              document_category: 'current-policy',
              business_area: 'current-operations',
              access_level: 'owner',
              version: '7'
            }
          ],
          rowCount: 1
        };
      }
      return defaultClientQuery(sql, params);
    });
    const { processDocument } = await import('../services/ingestionService.js');

    await processDocument('document-1', {
      ...ingestionInput(),
      originalName: 'stale-name.csv',
      documentCategory: 'stale-category',
      businessArea: 'stale-area',
      accessLevel: 'public',
      version: '1'
    });

    expect(extractFileMock).toHaveBeenCalledWith('C:\\uploads\\facts.csv', 'current-facts.csv');
    const preparedRecords = reconcileDocumentVectorSyncMock.mock.calls[0][1].preparedRecords;
    expect(preparedRecords[0].metadata).toMatchObject({
      access_level: 'owner',
      document_category: 'current-policy',
      business_area: 'current-operations',
      source_file_name: 'current-facts.csv',
      version: '7'
    });
  });

  it('rejects direct processing of an inactive document before extraction', async () => {
    clientQueryMock.mockResolvedValueOnce({ rows: [{ id: 'document-1', is_active: 0 }], rowCount: 1 });
    const { processDocument } = await import('../services/ingestionService.js');

    await expect(processDocument('document-1', ingestionInput())).rejects.toMatchObject({
      statusCode: 409,
      code: 'DOCUMENT_INACTIVE'
    });

    expect(extractFileMock).not.toHaveBeenCalled();
    expect(queueDocumentVectorSyncMock).not.toHaveBeenCalled();
  });
});

async function defaultGlobalQuery(sql: string, _params: unknown[] = []) {
  if (sql.includes("UPDATE ingestion_jobs SET status = 'completed'")) {
    events.push('job-completed');
    return { rows: [], rowCount: 1 };
  }
  return { rows: [], rowCount: 0 };
}

async function defaultClientQuery(sql: string, params: unknown[] = []) {
  if (sql.includes('SELECT id, is_active, source_file_name')) {
    return {
      rows: [
        {
          id: 'document-1',
          is_active: 1,
          source_file_name: 'facts.csv',
          document_category: 'policy',
          business_area: 'customer support',
          access_level: 'public',
          version: '1'
        }
      ],
      rowCount: 1
    };
  }
  if (sql.includes('SELECT id, document_id, status FROM ingestion_jobs')) {
    return {
      rows: [{ id: String(params[0]), document_id: 'document-1', status: 'processing' }],
      rowCount: 1
    };
  }
  if (sql.includes('SELECT id FROM ingestion_jobs')) {
    return { rows: [{ id: 'job-1' }], rowCount: 1 };
  }
  if (sql.includes('INSERT INTO ingestion_jobs')) {
    return { rows: [{ id: 'job-created' }], rowCount: 1 };
  }
  if (sql.includes('UPDATE document_chunks SET is_active = false')) events.push('db-staged');
  if (sql.includes('UPDATE document_chunks SET is_active = true')) {
    events.push('db-activated');
    return { rows: [], rowCount: params.length };
  }
  if (sql.includes("embedding_status = 'completed'")) events.push('db-completed');
  if (sql.includes("embedding_status = 'failed'")) events.push('document-failed');
  if (sql.includes("SET status = 'failed'")) events.push('job-failed');
  if (sql.includes('INSERT INTO document_chunks(')) {
    return { rows: [{ id: `chunk-${params[1]}` }], rowCount: 1 };
  }
  return { rows: [], rowCount: 1 };
}

function recoveryRow() {
  return {
    job_id: 'job-stale',
    document_id: 'document-1',
    status: 'processing',
    storage_path: 'C:\\uploads\\facts.csv',
    source_file_name: 'facts.csv',
    uploaded_by: 'admin-1',
    document_category: 'policy',
    business_area: 'customer support',
    access_level: 'public',
    version: '1',
    is_active: 1
  };
}

function ingestionInput() {
  return {
    filePath: 'C:\\uploads\\facts.csv',
    originalName: 'facts.csv',
    uploadedBy: 'admin-1',
    documentCategory: 'policy',
    businessArea: 'customer support',
    accessLevel: 'public' as const,
    version: '1'
  };
}
