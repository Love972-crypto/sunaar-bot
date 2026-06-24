import path from 'node:path';
import { query, withTransaction } from '../db.js';
import type { AccessLevel } from '../types.js';
import { chunkText, hashContent } from './chunkService.js';
import { currentEmbeddingMetadata, embedText } from './embeddingService.js';
import { extractFile } from './fileExtractionService.js';
import { auditLog } from './auditService.js';
import { deactivateDocumentVectors, upsertChunkVector } from './vectorStore.js';

export interface IngestDocumentInput {
  filePath: string;
  originalName: string;
  uploadedBy: string;
  documentCategory: string;
  businessArea: string;
  accessLevel: AccessLevel;
  version: string;
}

export async function createAndIngestDocument(input: IngestDocumentInput) {
  const document = await withTransaction(async (client) => {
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

    await client.query('INSERT INTO ingestion_jobs(document_id, status) VALUES ($1, $2)', [docResult.rows[0].id, 'queued']);
    return docResult.rows[0];
  });

  await processDocument(document.id, input);
  return document;
}

export async function processDocument(documentId: string, input: IngestDocumentInput) {
  const startedAt = new Date();
  await query('UPDATE documents SET embedding_status = $1, updated_at = now() WHERE id = $2', ['processing', documentId]);
  await query('UPDATE ingestion_jobs SET status = $1, started_at = $2 WHERE document_id = $3', ['processing', startedAt, documentId]);

  try {
    const extracted = await extractFile(input.filePath, input.originalName);
    const sourceType = path.extname(input.originalName).replace('.', '') || 'unknown';
    const chunks = extracted.flatMap((item) =>
      item.rowNumber
        ? [{ content: item.content, rowNumber: item.rowNumber, pageNumber: item.pageNumber }]
        : chunkText(item.content).map((chunk) => ({ ...chunk, pageNumber: item.pageNumber }))
    );

    await withTransaction(async (client) => {
      await client.query('UPDATE document_chunks SET is_active = false WHERE document_id = $1', [documentId]);
      await deactivateDocumentVectors(documentId);
      for (const [index, chunk] of chunks.entries()) {
        const embedding = await embedText(chunk.content);
        const insertedChunk = await insertChunk(client, {
          documentId,
          chunkIndex: index,
          content: chunk.content,
          contentHash: hashContent(chunk.content),
          sourceFileName: input.originalName,
          sourceType,
          uploadedBy: input.uploadedBy,
          documentCategory: input.documentCategory,
          businessArea: input.businessArea,
          accessLevel: input.accessLevel,
          pageNumber: chunk.pageNumber ?? null,
          rowNumber: chunk.rowNumber ?? null,
          version: input.version
        });
        const embeddingMetadata = currentEmbeddingMetadata();
        await upsertChunkVector({
          id: insertedChunk.id,
          documentId,
          chunkId: insertedChunk.id,
          embedding,
          embeddingProvider: embeddingMetadata.embedding_provider,
          embeddingModel: embeddingMetadata.embedding_model,
          embeddingDimensions: embeddingMetadata.embedding_dimensions,
          metadata: {
            document_id: documentId,
            chunk_id: insertedChunk.id,
            access_level: input.accessLevel,
            document_category: input.documentCategory,
            business_area: input.businessArea,
            source_file_name: input.originalName,
            page_number: chunk.pageNumber ?? null,
            row_number: chunk.rowNumber ?? null,
            is_active: true,
            version: input.version
          }
        });
      }

      await client.query(
        `UPDATE documents
         SET chunk_count = $1, embedding_status = 'completed', updated_at = now()
         WHERE id = $2`,
        [chunks.length, documentId]
      );
      await client.query(
        `UPDATE ingestion_jobs SET status = 'completed', completed_at = now()
         WHERE document_id = $1 AND status = 'processing'`,
        [documentId]
      );
    });

    await auditLog({
      actorUserId: input.uploadedBy,
      action: 'document.ingested',
      resourceType: 'document',
      resourceId: documentId,
      metadata: { chunkCount: chunks.length, accessLevel: input.accessLevel }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await query('UPDATE documents SET embedding_status = $1, updated_at = now() WHERE id = $2', ['failed', documentId]);
    await query('UPDATE ingestion_jobs SET status = $1, error_message = $2, completed_at = now() WHERE document_id = $3', [
      'failed',
      message,
      documentId
    ]);
    throw error;
  }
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
      uploaded_by, document_category, business_area, access_level, page_number, row_number, version
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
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
