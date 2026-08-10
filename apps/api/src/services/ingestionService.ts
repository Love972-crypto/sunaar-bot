import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { query, withTransaction } from '../db.js';
import type { AccessLevel } from '../types.js';
import { AppError } from '../utils/errors.js';
import { resolveProjectPath } from '../utils/paths.js';
import { auditLog } from './auditService.js';
import { chunkText, hashContent } from './chunkService.js';
import { queueDocumentVectorSync, reconcileDocumentVectorSync } from './documentVectorSyncService.js';
import { currentEmbeddingMetadata, embedText } from './embeddingService.js';
import { extractFile } from './fileExtractionService.js';
import {
  withVectorPublicationLease,
  type VectorPublicationLease,
  type VectorRecord
} from './vectorStore.js';

export interface IngestDocumentInput {
  filePath: string;
  originalName: string;
  uploadedBy: string;
  documentCategory: string;
  businessArea: string;
  accessLevel: AccessLevel;
  version: string;
}

export interface IngestionRecoveryReport {
  found: number;
  resumed: number;
  completed: number;
  failed: number;
  skipped: number;
  failures: Array<{ job_id: string; document_id: string; error: string }>;
}

type ProcessOptions = {
  jobId?: string;
  resumeExistingJob?: boolean;
};

type RecoveryRow = {
  job_id: string;
  document_id: string;
  status: 'queued' | 'processing';
  storage_path: string | null;
  source_file_name: string;
  uploaded_by: string | null;
  document_category: string;
  business_area: string;
  access_level: AccessLevel;
  version: string;
  is_active: number | boolean;
};

export async function createAndIngestDocument(input: IngestDocumentInput) {
  let created: { id: string; jobId: string };
  try {
    created = await withTransaction(async (client) => {
      const docResult = await client.query<{ id: string }>(
        `INSERT INTO documents(source_file_name, storage_path, source_type, uploaded_by, document_category, business_area, access_level, version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          input.originalName,
          input.filePath,
          path.extname(input.originalName).replace('.', '') || 'unknown',
          input.uploadedBy,
          input.documentCategory,
          input.businessArea,
          input.accessLevel,
          input.version
        ]
      );
      const documentId = docResult.rows[0].id;
      const jobResult = await client.query<{ id: string }>(
        'INSERT INTO ingestion_jobs(document_id, status) VALUES ($1, $2) RETURNING id',
        [documentId, 'queued']
      );
      return { id: documentId, jobId: jobResult.rows[0].id };
    });
  } catch (error) {
    await fs.unlink(input.filePath).catch(() => undefined);
    throw error;
  }

  await processDocument(created.id, input, { jobId: created.jobId });
  return { id: created.id };
}

export async function processDocument(documentId: string, input: IngestDocumentInput, options: ProcessOptions = {}) {
  return withVectorPublicationLease((lease) => processDocumentWithLease(documentId, input, options, lease));
}

export async function reconcileInterruptedIngestions(input: {
  now?: Date;
  staleAfterMs?: number;
} = {}): Promise<IngestionRecoveryReport> {
  const now = input.now ?? new Date();
  const staleBefore = new Date(now.getTime() - (input.staleAfterMs ?? 0)).toISOString();

  return withVectorPublicationLease(async (lease) => {
    // Every ingestion holds this same cross-process lease for its full lifecycle. Once
    // acquired here, any unresolved qualifying job has no live owner and is safe to resume.
    const candidates = await query<RecoveryRow>(
      `SELECT
         ij.id AS job_id,
         ij.document_id,
         ij.status,
         d.storage_path,
         d.source_file_name,
         d.uploaded_by,
         d.document_category,
         d.business_area,
         d.access_level,
         d.version,
         d.is_active
       FROM ingestion_jobs ij
       JOIN documents d ON d.id = ij.document_id
       WHERE ij.status IN ('queued', 'processing')
         AND datetime(COALESCE(ij.started_at, ij.created_at)) <= datetime($1)
       ORDER BY ij.created_at DESC, ij.id DESC`,
      [staleBefore]
    );
    const report: IngestionRecoveryReport = {
      found: candidates.rowCount,
      resumed: 0,
      completed: 0,
      failed: 0,
      skipped: 0,
      failures: []
    };
    const handledDocuments = new Set<string>();

    for (const candidate of candidates.rows) {
      if (handledDocuments.has(candidate.document_id)) {
        await query(
          `UPDATE ingestion_jobs
           SET status = 'failed', error_message = $1, completed_at = now()
           WHERE id = $2 AND status IN ('queued', 'processing')`,
          ['Superseded by a newer interrupted ingestion job during startup recovery.', candidate.job_id]
        );
        report.skipped += 1;
        continue;
      }
      handledDocuments.add(candidate.document_id);

      if (!Boolean(candidate.is_active)) {
        const message = 'Interrupted ingestion cannot resume because the document is inactive.';
        await failIngestion(candidate.document_id, candidate.job_id, message, lease);
        report.failed += 1;
        report.failures.push({ job_id: candidate.job_id, document_id: candidate.document_id, error: message });
        continue;
      }

      if (!candidate.uploaded_by) {
        const message = 'Interrupted ingestion cannot resume because its uploader identity is missing.';
        await failIngestion(candidate.document_id, candidate.job_id, message, lease);
        report.failed += 1;
        report.failures.push({ job_id: candidate.job_id, document_id: candidate.document_id, error: message });
        continue;
      }

      report.resumed += 1;
      try {
        const outcome = await processDocumentWithLease(
          candidate.document_id,
          {
            filePath:
              candidate.storage_path ?? path.join(resolveProjectPath(config.UPLOAD_DIR), candidate.source_file_name),
            originalName: candidate.source_file_name,
            uploadedBy: candidate.uploaded_by,
            documentCategory: candidate.document_category,
            businessArea: candidate.business_area,
            accessLevel: candidate.access_level,
            version: candidate.version
          },
          { jobId: candidate.job_id, resumeExistingJob: true },
          lease
        );
        if (outcome === 'completed') report.completed += 1;
        else report.skipped += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        report.failed += 1;
        report.failures.push({ job_id: candidate.job_id, document_id: candidate.document_id, error: message });
      }
    }

    return report;
  });
}

async function processDocumentWithLease(
  documentId: string,
  input: IngestDocumentInput,
  options: ProcessOptions,
  lease: VectorPublicationLease
): Promise<'completed' | 'already_completed'> {
  let jobId = options.jobId;
  let pipelineStarted = false;
  let completedChunkCount = 0;
  let authoritativeInput = input;
  try {
    const claim = await beginIngestionJob(documentId, options);
    if (claim.alreadyCompleted) return 'already_completed';
    jobId = claim.jobId;
    pipelineStarted = true;
    authoritativeInput = {
      ...input,
      originalName: claim.document.source_file_name,
      documentCategory: claim.document.document_category,
      businessArea: claim.document.business_area,
      accessLevel: claim.document.access_level,
      version: claim.document.version
    };

    const extracted = await extractFile(authoritativeInput.filePath, authoritativeInput.originalName);
    const sourceType = path.extname(authoritativeInput.originalName).replace('.', '') || 'unknown';
    const chunks = extracted.flatMap((item) =>
      item.rowNumber
        ? [{ content: item.content, rowNumber: item.rowNumber, pageNumber: item.pageNumber }]
        : chunkText(item.content).map((chunk) => ({ ...chunk, pageNumber: item.pageNumber }))
    );
    completedChunkCount = chunks.length;

    const embeddings: number[][] = [];
    for (const chunk of chunks) embeddings.push(await embedText(chunk.content));
    const embeddingMetadata = currentEmbeddingMetadata();

    const preparedRecords = await withTransaction(async (client) => {
      const documentLock = await client.query(
        `UPDATE documents
         SET updated_at = updated_at
         WHERE id = $1 AND embedding_status = 'processing' AND is_active = true`,
        [documentId]
      );
      if (documentLock.rowCount !== 1) throw new Error(`Document ${documentId} lost its processing claim.`);

      await client.query('UPDATE document_chunks SET is_active = false WHERE document_id = $1', [documentId]);
      await client.query(
        'DELETE FROM document_chunks_fts WHERE chunk_id IN (SELECT id FROM document_chunks WHERE document_id = $1)',
        [documentId]
      );

      const insertedChunks: Array<{ id: string; index: number; contentHash: string }> = [];
      for (const [index, chunk] of chunks.entries()) {
        const contentHash = hashContent(chunk.content);
        const insertedChunk = await insertChunk(client, {
          documentId,
          chunkIndex: index,
          content: chunk.content,
          contentHash,
          sourceFileName: authoritativeInput.originalName,
          sourceType,
          uploadedBy: authoritativeInput.uploadedBy,
          documentCategory: authoritativeInput.documentCategory,
          businessArea: authoritativeInput.businessArea,
          accessLevel: authoritativeInput.accessLevel,
          pageNumber: chunk.pageNumber ?? null,
          rowNumber: chunk.rowNumber ?? null,
          version: authoritativeInput.version
        });
        insertedChunks.push({ id: insertedChunk.id, index, contentHash });
      }

      const vectorRecords: VectorRecord[] = insertedChunks.map(({ id, index, contentHash }) => {
        const chunk = chunks[index];
        return {
          id,
          documentId,
          chunkId: id,
          contentHash,
          embedding: embeddings[index],
          embeddingProvider: embeddingMetadata.embedding_provider,
          embeddingModel: embeddingMetadata.embedding_model,
          embeddingDimensions: embeddingMetadata.embedding_dimensions,
          embeddingSignature: embeddingMetadata.embedding_signature,
          metadata: {
            document_id: documentId,
            chunk_id: id,
            access_level: authoritativeInput.accessLevel,
            document_category: authoritativeInput.documentCategory,
            business_area: authoritativeInput.businessArea,
            source_file_name: authoritativeInput.originalName,
            page_number: chunk.pageNumber ?? null,
            row_number: chunk.rowNumber ?? null,
            is_active: true,
            version: authoritativeInput.version
          }
        };
      });

      if (insertedChunks.length) {
        const placeholders = insertedChunks.map((_, index) => `$${index + 1}`).join(',');
        const activated = await client.query(
          `UPDATE document_chunks SET is_active = true WHERE id IN (${placeholders}) AND is_active = false`,
          insertedChunks.map(({ id }) => id)
        );
        if (activated.rowCount !== insertedChunks.length) {
          throw new Error(
            `Chunk activation CAS failed for ${documentId}: expected ${insertedChunks.length}, activated ${activated.rowCount}.`
          );
        }
      }
      const completedDocument = await client.query(
        `UPDATE documents
         SET chunk_count = $1, embedding_status = 'completed', updated_at = now()
         WHERE id = $2 AND embedding_status = 'processing'`,
        [chunks.length, documentId]
      );
      if (completedDocument.rowCount !== 1) throw new Error(`Document ${documentId} completion CAS failed.`);
      await queueDocumentVectorSync(client, documentId, 'replace');
      return vectorRecords;
    });

    await reconcileDocumentVectorSync(documentId, { lease, preparedRecords });

    const completedJob = await query(
      `UPDATE ingestion_jobs SET status = 'completed', completed_at = now(), error_message = NULL
       WHERE id = $1 AND status = 'processing'`,
      [jobId]
    );
    if (completedJob.rowCount !== 1) throw new Error(`Ingestion job ${jobId} completion CAS failed.`);
  } catch (error) {
    if (pipelineStarted && jobId) {
      try {
        await failIngestion(documentId, jobId, error instanceof Error ? error.message : String(error), lease);
      } catch (cleanupError) {
        throw new AggregateError([error, cleanupError], `Ingestion failed and cleanup could not be completed for ${documentId}.`);
      }
    }
    throw error;
  }

  await auditLog({
    actorUserId: authoritativeInput.uploadedBy,
    action: 'document.ingested',
    resourceType: 'document',
    resourceId: documentId,
    metadata: { chunkCount: completedChunkCount, accessLevel: authoritativeInput.accessLevel }
  });
  return 'completed';
}

async function beginIngestionJob(documentId: string, options: ProcessOptions) {
  return withTransaction(async (client) => {
    const documentState = await client.query<{
      id: string;
      is_active: number | boolean;
      source_file_name: string;
      document_category: string;
      business_area: string;
      access_level: AccessLevel;
      version: string;
    }>(
      `SELECT id, is_active, source_file_name, document_category, business_area, access_level, version
       FROM documents WHERE id = $1`,
      [documentId]
    );
    if (!documentState.rows[0]) throw new AppError(404, 'Document not found', 'DOCUMENT_NOT_FOUND');
    if (!Boolean(documentState.rows[0].is_active)) {
      throw new AppError(409, 'Inactive documents cannot be reprocessed', 'DOCUMENT_INACTIVE');
    }

    let jobId = options.jobId;
    if (jobId) {
      const existing = await client.query<{ id: string; document_id: string; status: string }>(
        'SELECT id, document_id, status FROM ingestion_jobs WHERE id = $1',
        [jobId]
      );
      const job = existing.rows[0];
      if (!job) throw new Error(`Ingestion job ${jobId} does not exist.`);
      if (job.document_id !== documentId) throw new Error(`Ingestion job ${jobId} does not belong to document ${documentId}.`);
      if (job.status === 'completed') return { jobId, alreadyCompleted: true as const };
      if (job.status === 'failed' && !options.resumeExistingJob) {
        throw new Error(`Ingestion job ${jobId} is already failed.`);
      }
      const claimed = await client.query(
        `UPDATE ingestion_jobs
         SET status = 'processing', started_at = now(), completed_at = NULL, error_message = NULL
         WHERE id = $1 AND status IN ('queued', 'processing', 'failed')`,
        [jobId]
      );
      if (claimed.rowCount !== 1) throw new Error(`Ingestion job ${jobId} could not be claimed.`);
    } else {
      const queued = await client.query<{ id: string }>(
        `SELECT id FROM ingestion_jobs
         WHERE document_id = $1 AND status = 'queued'
         ORDER BY created_at DESC, id DESC LIMIT 1`,
        [documentId]
      );
      if (queued.rows[0]) {
        jobId = queued.rows[0].id;
        const claimed = await client.query(
          `UPDATE ingestion_jobs
           SET status = 'processing', started_at = now(), completed_at = NULL, error_message = NULL
           WHERE id = $1 AND status = 'queued'`,
          [jobId]
        );
        if (claimed.rowCount !== 1) throw new Error(`Ingestion job ${jobId} could not be claimed.`);
      } else {
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO ingestion_jobs(document_id, status, started_at)
           VALUES ($1, 'processing', now()) RETURNING id`,
          [documentId]
        );
        jobId = inserted.rows[0].id;
      }
    }

    if (!jobId) throw new Error(`No ingestion job could be assigned to document ${documentId}.`);

    const document = await client.query(
      `UPDATE documents SET embedding_status = 'processing', updated_at = now() WHERE id = $1 AND is_active = true`,
      [documentId]
    );
    if (document.rowCount !== 1) throw new Error(`Document ${documentId} lost its active ingestion claim.`);
    return { jobId, alreadyCompleted: false as const, document: documentState.rows[0] };
  });
}

async function failIngestion(
  documentId: string,
  jobId: string,
  errorMessage: string,
  lease: VectorPublicationLease
) {
  const message = errorMessage.replace(/[\r\n]+/g, ' ').slice(0, 2000);
  await withTransaction(async (client) => {
    await client.query(
      'DELETE FROM document_chunks_fts WHERE chunk_id IN (SELECT id FROM document_chunks WHERE document_id = $1)',
      [documentId]
    );
    await client.query('UPDATE document_chunks SET is_active = false WHERE document_id = $1', [documentId]);
    await client.query(
      `UPDATE documents SET chunk_count = 0, embedding_status = 'processing', updated_at = now() WHERE id = $1`,
      [documentId]
    );
    await queueDocumentVectorSync(client, documentId, 'replace');
  });

  await reconcileDocumentVectorSync(documentId, { lease });

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE documents SET chunk_count = 0, embedding_status = 'failed', updated_at = now()
       WHERE id = $1 AND embedding_status = 'processing'`,
      [documentId]
    );
    await client.query(
      `UPDATE ingestion_jobs
       SET status = 'failed', error_message = $1, completed_at = now()
       WHERE id = $2 AND status IN ('queued', 'processing', 'failed')`,
      [message, jobId]
    );
  });
}

async function insertChunk(
  client: { query: typeof query },
  chunk: {
    documentId: string;
    chunkIndex: number;
    content: string;
    contentHash: string;
    sourceFileName: string;
    sourceType: string;
    uploadedBy: string;
    documentCategory: string;
    businessArea: string;
    accessLevel: AccessLevel;
    pageNumber: number | null;
    rowNumber: number | null;
    version: string;
  }
) {
  const result = await client.query<{ id: string }>(
    `INSERT INTO document_chunks(
      document_id, chunk_index, content, content_hash, source_file_name, source_type,
      uploaded_by, document_category, business_area, access_level, page_number, row_number, version, is_active
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,false)
    ON CONFLICT(document_id, chunk_index) DO UPDATE SET
      content = excluded.content,
      content_hash = excluded.content_hash,
      source_file_name = excluded.source_file_name,
      source_type = excluded.source_type,
      uploaded_by = excluded.uploaded_by,
      uploaded_at = datetime('now'),
      document_category = excluded.document_category,
      business_area = excluded.business_area,
      access_level = excluded.access_level,
      page_number = excluded.page_number,
      row_number = excluded.row_number,
      version = excluded.version,
      is_active = false
    RETURNING id`,
    [
      chunk.documentId,
      chunk.chunkIndex,
      chunk.content,
      chunk.contentHash,
      chunk.sourceFileName,
      chunk.sourceType,
      chunk.uploadedBy,
      chunk.documentCategory,
      chunk.businessArea,
      chunk.accessLevel,
      chunk.pageNumber,
      chunk.rowNumber,
      chunk.version
    ]
  );
  await client.query(
    `INSERT INTO document_chunks_fts(chunk_id, content, source_file_name, document_category, business_area, access_level)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [result.rows[0].id, chunk.content, chunk.sourceFileName, chunk.documentCategory, chunk.businessArea, chunk.accessLevel]
  );
  return result.rows[0];
}
