import { query } from '../db.js';
import type { AccessLevel } from '../types.js';
import { currentEmbeddingMetadata, embedText } from '../services/embeddingService.js';
import { upsertChunkVector } from '../services/vectorStore.js';

type ActiveChunkRow = {
  id: string;
  document_id: string;
  content: string;
  source_file_name: string;
  document_category: string;
  business_area: string;
  access_level: AccessLevel;
  page_number: number | null;
  row_number: number | null;
  version: string;
};

const result = await query<ActiveChunkRow>(
  `
    SELECT
      dc.id,
      dc.document_id,
      dc.content,
      dc.source_file_name,
      dc.document_category,
      dc.business_area,
      dc.access_level,
      dc.page_number,
      dc.row_number,
      dc.version
    FROM document_chunks dc
    JOIN documents d ON d.id = dc.document_id
    WHERE dc.is_active = 1
      AND d.is_active = 1
    ORDER BY dc.document_id, dc.chunk_index
  `
);

console.log(`Rebuilding vectors for ${result.rows.length} active chunks...`);

let count = 0;
const embeddingMetadata = currentEmbeddingMetadata();
for (const row of result.rows) {
  const embedding = await embedText(row.content);
  await upsertChunkVector({
    id: row.id,
    documentId: row.document_id,
    chunkId: row.id,
    embedding,
    embeddingProvider: embeddingMetadata.embedding_provider,
    embeddingModel: embeddingMetadata.embedding_model,
    embeddingDimensions: embeddingMetadata.embedding_dimensions,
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

console.log('Vector rebuild completed.');
