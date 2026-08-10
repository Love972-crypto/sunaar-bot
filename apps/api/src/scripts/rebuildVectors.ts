import { createHash } from 'node:crypto';
import { closeDb, query, withTransaction } from '../db.js';
import { currentEmbeddingMetadata, embedText } from '../services/embeddingService.js';
import {
  getVectorCollectionGeneration,
  replaceAllChunkVectors,
  VectorPublicationConflictError,
  withVectorPublicationLease,
  type VectorRecord
} from '../services/vectorStore.js';
import type { AccessLevel } from '../types.js';

type ActiveChunkRow = {
  id: string;
  document_id: string;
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

const ACTIVE_CHUNKS_SQL = `
  SELECT
    dc.id,
    dc.document_id,
    dc.content,
    dc.content_hash,
    dc.source_file_name,
    d.document_category,
    d.business_area,
    d.access_level,
    dc.page_number,
    dc.row_number,
    dc.version
  FROM document_chunks dc
  JOIN documents d ON d.id = dc.document_id
  WHERE dc.is_active = 1
    AND d.is_active = 1
    AND d.embedding_status = 'completed'
  ORDER BY dc.document_id, dc.chunk_index
`;

async function main() {
  const initialCollectionGeneration = await getVectorCollectionGeneration();
  const result = await query<ActiveChunkRow>(ACTIVE_CHUNKS_SQL);
  const initialSourceGeneration = sourceGeneration(result.rows);

  console.log(`Rebuilding vectors for ${result.rows.length} active chunks...`);

  let count = 0;
  const embeddingMetadata = currentEmbeddingMetadata();
  const replacements: VectorRecord[] = [];
  for (const row of result.rows) {
    const embedding = await embedText(row.content);
    replacements.push({
      id: row.id,
      documentId: row.document_id,
      chunkId: row.id,
      contentHash: row.content_hash,
      embedding,
      embeddingProvider: embeddingMetadata.embedding_provider,
      embeddingModel: embeddingMetadata.embedding_model,
      embeddingDimensions: embeddingMetadata.embedding_dimensions,
      embeddingSignature: embeddingMetadata.embedding_signature,
      metadata: {
        document_id: row.document_id,
        chunk_id: row.id,
        access_level: row.access_level,
        document_category: row.document_category,
        business_area: row.business_area,
        source_file_name: row.source_file_name,
        page_number: row.page_number,
        row_number: row.row_number,
        is_active: true,
        version: row.version
      }
    });
    count += 1;
    if (count % 10 === 0 || count === result.rows.length) {
      console.log(`Rebuilt ${count}/${result.rows.length}`);
    }
  }

  await withVectorPublicationLease(async (lease) => {
    await withTransaction(async (client) => {
      // Obtain a SQLite writer reservation while the filesystem lease is held. This
      // closes the DB-check/JSON-rename race even for writers outside this process.
      await client.query(
        `UPDATE documents
         SET updated_at = updated_at
         WHERE id IN (SELECT DISTINCT document_id FROM document_chunks WHERE is_active = true)`
      );
      const current = await client.query<ActiveChunkRow>(ACTIVE_CHUNKS_SQL);
      const currentSourceGeneration = sourceGeneration(current.rows);
      if (currentSourceGeneration !== initialSourceGeneration) {
        throw new VectorPublicationConflictError(
          'Active chunk content or metadata changed while vectors were being rebuilt; rerun the rebuild.'
        );
      }
      await replaceAllChunkVectors(replacements, {
        lease,
        expectedGeneration: initialCollectionGeneration
      });
    });
  });

  console.log('Vector rebuild completed with DB content-hash and collection-generation CAS checks.');
}

function sourceGeneration(rows: ActiveChunkRow[]) {
  return createHash('sha256')
    .update(
      JSON.stringify(
        rows.map((row) => ({
          id: row.id,
          document_id: row.document_id,
          content_hash: row.content_hash,
          source_file_name: row.source_file_name,
          document_category: row.document_category,
          business_area: row.business_area,
          access_level: row.access_level,
          page_number: row.page_number,
          row_number: row.row_number,
          version: row.version
        }))
      )
    )
    .digest('hex');
}

try {
  await main();
} finally {
  await closeDb();
}
