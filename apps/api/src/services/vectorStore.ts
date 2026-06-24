import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import type { AccessLevel } from '../types.js';
import { resolveProjectPath } from '../utils/paths.js';
import { currentEmbeddingMetadata } from './embeddingService.js';

export interface VectorRecord {
  id: string;
  documentId: string;
  chunkId: string;
  embedding: number[];
  embeddingProvider: string;
  embeddingModel: string;
  embeddingDimensions: number;
  metadata: {
    document_id: string;
    chunk_id: string;
    access_level: AccessLevel;
    document_category: string;
    business_area: string;
    source_file_name: string;
    page_number?: number | null;
    row_number?: number | null;
    is_active: boolean;
    version: string;
  };
}

export interface VectorSearchResult {
  chunkId: string;
  score: number;
}

const collectionPath = path.join(resolveProjectPath(config.CHROMA_PATH), `${config.CHROMA_COLLECTION}.json`);

export async function upsertChunkVector(record: VectorRecord) {
  const records = await readCollection();
  const index = records.findIndex((item) => item.id === record.id);
  if (index >= 0) records[index] = record;
  else records.push(record);
  await writeCollection(records);
}

export async function deactivateDocumentVectors(documentId: string) {
  const records = await readCollection();
  let changed = false;
  for (const record of records) {
    if (record.documentId === documentId && record.metadata.is_active) {
      record.metadata.is_active = false;
      changed = true;
    }
  }
  if (changed) await writeCollection(records);
}

export async function searchVectors(input: {
  embedding: number[];
  accessLevels: AccessLevel[];
  topK: number;
  filters?: {
    documentCategory?: string;
    businessArea?: string;
  };
}) {
  const records = await readCollection();
  const embeddingMetadata = currentEmbeddingMetadata();
  return records
    .filter((record) => record.metadata.is_active)
    .filter((record) => input.accessLevels.includes(record.metadata.access_level))
    .filter((record) => record.embeddingProvider === embeddingMetadata.embedding_provider)
    .filter((record) => record.embeddingModel === embeddingMetadata.embedding_model)
    .filter((record) => record.embeddingDimensions === input.embedding.length)
    .filter((record) => record.embedding.length === input.embedding.length)
    .filter((record) => !input.filters?.documentCategory || record.metadata.document_category === input.filters.documentCategory)
    .filter((record) => !input.filters?.businessArea || record.metadata.business_area === input.filters.businessArea)
    .map((record) => ({
      chunkId: record.chunkId,
      score: cosineSimilarity(input.embedding, record.embedding)
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, input.topK);
}

export async function getVectorCollectionHealth() {
  const records = await readCollection();
  const embeddingMetadata = currentEmbeddingMetadata();
  const active = records.filter((record) => record.metadata.is_active);
  const activeCurrentPath = active.filter(
    (record) =>
      record.embeddingProvider === embeddingMetadata.embedding_provider &&
      record.embeddingModel === embeddingMetadata.embedding_model &&
      record.embeddingDimensions === embeddingMetadata.embedding_dimensions &&
      record.embedding.length === embeddingMetadata.embedding_dimensions
  );
  return {
    collection_path: collectionPath,
    active_vector_count: activeCurrentPath.length,
    active_total_count: active.length
  };
}

async function readCollection(): Promise<VectorRecord[]> {
  try {
    return JSON.parse(await fs.readFile(collectionPath, 'utf8')) as VectorRecord[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

async function writeCollection(records: VectorRecord[]) {
  await fs.mkdir(path.dirname(collectionPath), { recursive: true });
  await fs.writeFile(collectionPath, JSON.stringify(records, null, 2));
}

function cosineSimilarity(a: number[], b: number[]) {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index];
    normA += a[index] * a[index];
    normB += b[index] * b[index];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
