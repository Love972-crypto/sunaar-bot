import { query, withTransaction } from '../db.js';
import type { AccessLevel } from '../types.js';
import { currentEmbeddingMetadata, embedText } from './embeddingService.js';
import {
  replaceDocumentVectors,
  updateDocumentVectorMetadata,
  withVectorPublicationLease,
  type VectorPublicationLease,
  type VectorRecord
} from './vectorStore.js';

export type DocumentVectorSyncMode = 'metadata' | 'replace';

export type DocumentVectorSyncHealth = {
  status: 'active' | 'pending' | 'failed';
  pending_documents: number;
  processing_documents: number;
  failed_documents: number;
  unsynced_documents: number;
  error?: string;
};

export type DocumentVectorSyncRecoveryReport = {
  found: number;
  reconciled: number;
  failed: number;
  failures: Array<{ document_id: string; error: string }>;
};

type QueryClient = { query: typeof query };

type SyncRow = {
  document_id: string;
  requested_revision: number;
  applied_revision: number;
  sync_mode: DocumentVectorSyncMode;
  status: 'pending' | 'processing' | 'failed' | 'synced';
};

type DocumentRow = {
  id: string;
  source_file_name: string;
  document_category: string;
  business_area: string;
  access_level: AccessLevel;
  version: string;
  is_active: number | boolean;
  embedding_status: string;
};

type ChunkRow = {
  id: string;
  content: string;
  content_hash: string;
  source_file_name: string;
  document_category: string;
  business_area: string;
  access_level: AccessLevel;
  page_number: number | null;
  row_number: number | null;
  version: string;
};

type SyncWork = {
  sync: SyncRow;
  document: DocumentRow;
  chunks: ChunkRow[];
};

type ReconcileOptions = {
  lease?: VectorPublicationLease;
  preparedRecords?: VectorRecord[];
};

export async function queueDocumentVectorSync(
  client: QueryClient,
  documentId: string,
  mode: DocumentVectorSyncMode
) {
  const result = await client.query<{ requested_revision: number }>(
    `INSERT INTO document_vector_sync(
       document_id, requested_revision, applied_revision, sync_mode, status, requested_at
     )
     VALUES ($1, 1, 0, $2, 'pending', now())
     ON CONFLICT(document_id) DO UPDATE SET
       requested_revision = document_vector_sync.requested_revision + 1,
       sync_mode = CASE
         WHEN document_vector_sync.status <> 'synced' AND document_vector_sync.sync_mode = 'replace'
           THEN 'replace'
         ELSE excluded.sync_mode
       END,
       status = 'pending',
       last_error = NULL,
       requested_at = now(),
       synced_at = NULL
     RETURNING requested_revision`,
    [documentId, mode]
  );
  return result.rows[0].requested_revision;
}

export async function reconcileDocumentVectorSync(documentId: string, options: ReconcileOptions = {}) {
  const reconcile = async (lease: VectorPublicationLease) => {
    let reconciledRevisions = 0;
    const preparedByChunk = new Map((options.preparedRecords ?? []).map((record) => [record.chunkId, record]));

    while (true) {
      const work = await loadSyncWork(documentId);
      if (!work) return { documentId, reconciledRevisions };

      try {
        if (work.sync.sync_mode === 'replace') {
          const records = await buildAuthoritativeVectorRecords(work, preparedByChunk);
          await replaceDocumentVectors(documentId, records, { lease });
        } else {
          const metadataUpdate = await updateDocumentVectorMetadata(
            documentId,
            {
              accessLevel: work.document.access_level,
              documentCategory: work.document.document_category,
              businessArea: work.document.business_area,
              deactivate: !Boolean(work.document.is_active)
            },
            { lease }
          );
          if (
            Boolean(work.document.is_active) &&
            !metadataUpdateCoversAuthoritativeChunks(metadataUpdate.updatedChunkIds, metadataUpdate.updatedCount, work.chunks)
          ) {
            const records = await buildAuthoritativeVectorRecords(work, preparedByChunk);
            await replaceDocumentVectors(documentId, records, { lease });
          }
        }
      } catch (error) {
        await markSyncFailed(documentId, work.sync.requested_revision, error);
        throw error;
      }

      const applied = await markSyncApplied(documentId, work.sync.requested_revision);
      if (applied) reconciledRevisions += 1;
      // A concurrent DB commit can advance requested_revision while vectors are being
      // published. A failed CAS loops under the same lease and publishes that newer state.
    }
  };

  return options.lease ? reconcile(options.lease) : withVectorPublicationLease(reconcile);
}

export async function reconcilePendingDocumentVectorSyncs(): Promise<DocumentVectorSyncRecoveryReport> {
  const candidates = await query<{ document_id: string }>(
    `SELECT document_id
     FROM document_vector_sync
     WHERE requested_revision > applied_revision OR status <> 'synced'
     ORDER BY requested_at ASC, document_id ASC`
  );
  const report: DocumentVectorSyncRecoveryReport = {
    found: candidates.rowCount,
    reconciled: 0,
    failed: 0,
    failures: []
  };
  if (!candidates.rowCount) return report;

  await withVectorPublicationLease(async (lease) => {
    for (const candidate of candidates.rows) {
      try {
        await reconcileDocumentVectorSync(candidate.document_id, { lease });
        report.reconciled += 1;
      } catch (error) {
        const message = singleLine(error);
        report.failed += 1;
        report.failures.push({ document_id: candidate.document_id, error: message });
      }
    }
  });
  return report;
}

export async function getDocumentVectorSyncHealth(): Promise<DocumentVectorSyncHealth> {
  try {
    const result = await query<{
      pending_documents: number;
      processing_documents: number;
      failed_documents: number;
      unsynced_documents: number;
    }>(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_documents,
         COALESCE(SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END), 0) AS processing_documents,
         COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed_documents,
         COALESCE(SUM(CASE WHEN requested_revision > applied_revision OR status <> 'synced' THEN 1 ELSE 0 END), 0)
           AS unsynced_documents
       FROM document_vector_sync`
    );
    const row = result.rows[0] ?? {
      pending_documents: 0,
      processing_documents: 0,
      failed_documents: 0,
      unsynced_documents: 0
    };
    const pending = Number(row.pending_documents ?? 0);
    const processing = Number(row.processing_documents ?? 0);
    const failed = Number(row.failed_documents ?? 0);
    const unsynced = Number(row.unsynced_documents ?? 0);
    return {
      status: failed > 0 ? 'failed' : unsynced > 0 || pending > 0 || processing > 0 ? 'pending' : 'active',
      pending_documents: pending,
      processing_documents: processing,
      failed_documents: failed,
      unsynced_documents: unsynced
    };
  } catch (error) {
    return {
      status: 'failed',
      pending_documents: 0,
      processing_documents: 0,
      failed_documents: 0,
      unsynced_documents: 0,
      error: singleLine(error)
    };
  }
}

async function loadSyncWork(documentId: string): Promise<SyncWork | null> {
  return withTransaction(async (client) => {
    const syncResult = await client.query<SyncRow>(
      `SELECT document_id, requested_revision, applied_revision, sync_mode, status
       FROM document_vector_sync
       WHERE document_id = $1`,
      [documentId]
    );
    const sync = syncResult.rows[0];
    if (!sync || (sync.status === 'synced' && sync.requested_revision <= sync.applied_revision)) return null;

    const documentResult = await client.query<DocumentRow>(
      `SELECT id, source_file_name, document_category, business_area, access_level, version, is_active, embedding_status
       FROM documents
       WHERE id = $1`,
      [documentId]
    );
    const document = documentResult.rows[0];
    if (!document) {
      await client.query('DELETE FROM document_vector_sync WHERE document_id = $1', [documentId]);
      return null;
    }

    await client.query(
      `UPDATE document_vector_sync
       SET status = 'processing', attempted_at = now(), last_error = NULL
       WHERE document_id = $1 AND requested_revision = $2`,
      [documentId, sync.requested_revision]
    );

    let chunks: ChunkRow[] = [];
    const shouldLoadAuthoritativeChunks =
      Boolean(document.is_active) && (sync.sync_mode === 'metadata' || document.embedding_status === 'completed');
    if (shouldLoadAuthoritativeChunks) {
      const chunkResult = await client.query<ChunkRow>(
        `SELECT id, content, content_hash, source_file_name, document_category, business_area, access_level,
                page_number, row_number, version
         FROM document_chunks
         WHERE document_id = $1 AND is_active = true
         ORDER BY chunk_index ASC, id ASC`,
        [documentId]
      );
      chunks = chunkResult.rows;
    }
    return { sync, document, chunks };
  });
}

async function buildAuthoritativeVectorRecords(work: SyncWork, preparedByChunk: Map<string, VectorRecord>) {
  const embeddingMetadata = currentEmbeddingMetadata();
  const records: VectorRecord[] = [];
  for (const chunk of work.chunks) {
    const prepared = preparedByChunk.get(chunk.id);
    const reusable =
      prepared?.contentHash === chunk.content_hash &&
      prepared.embeddingProvider === embeddingMetadata.embedding_provider &&
      prepared.embeddingModel === embeddingMetadata.embedding_model &&
      prepared.embeddingDimensions === embeddingMetadata.embedding_dimensions &&
      prepared.embeddingSignature === embeddingMetadata.embedding_signature &&
      prepared.embedding.length === embeddingMetadata.embedding_dimensions;
    const embedding = reusable ? prepared.embedding : await embedText(chunk.content);
    records.push({
      id: chunk.id,
      documentId: work.document.id,
      chunkId: chunk.id,
      contentHash: chunk.content_hash,
      embedding,
      embeddingProvider: embeddingMetadata.embedding_provider,
      embeddingModel: embeddingMetadata.embedding_model,
      embeddingDimensions: embeddingMetadata.embedding_dimensions,
      embeddingSignature: embeddingMetadata.embedding_signature,
      metadata: {
        document_id: work.document.id,
        chunk_id: chunk.id,
        access_level: work.document.access_level,
        document_category: work.document.document_category,
        business_area: work.document.business_area,
        source_file_name: chunk.source_file_name,
        page_number: chunk.page_number,
        row_number: chunk.row_number,
        is_active: true,
        version: chunk.version
      }
    });
  }
  return records;
}

function metadataUpdateCoversAuthoritativeChunks(
  updatedChunkIds: string[],
  updatedCount: number,
  chunks: ChunkRow[]
) {
  if (!Array.isArray(updatedChunkIds) || !Number.isInteger(updatedCount) || updatedCount < 0) return false;
  const expectedChunkIds = new Set(chunks.map((chunk) => chunk.id));
  const uniqueUpdatedChunkIds = new Set(updatedChunkIds);
  if (expectedChunkIds.size !== chunks.length || uniqueUpdatedChunkIds.size !== updatedChunkIds.length) return false;
  if (updatedCount !== updatedChunkIds.length || updatedCount !== expectedChunkIds.size) return false;
  return updatedChunkIds.every((chunkId) => expectedChunkIds.has(chunkId));
}

async function markSyncApplied(documentId: string, revision: number) {
  const result = await query(
    `UPDATE document_vector_sync
     SET applied_revision = $2, status = 'synced', last_error = NULL, synced_at = now()
     WHERE document_id = $1 AND requested_revision = $2`,
    [documentId, revision]
  );
  return result.rowCount === 1;
}

async function markSyncFailed(documentId: string, revision: number, error: unknown) {
  await query(
    `UPDATE document_vector_sync
     SET status = 'failed', last_error = $3, attempted_at = now()
     WHERE document_id = $1 AND requested_revision = $2`,
    [documentId, revision, singleLine(error).slice(0, 2000)]
  );
}

function singleLine(error: unknown) {
  return (error instanceof Error ? error.message : String(error)).replace(/[\r\n]+/g, ' ');
}
