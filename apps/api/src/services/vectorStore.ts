import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { config } from '../config.js';
import type { AccessLevel } from '../types.js';
import { resolveProjectPath } from '../utils/paths.js';
import { currentEmbeddingMetadata } from './embeddingService.js';

export interface VectorRecord {
  id: string;
  documentId: string;
  chunkId: string;
  contentHash: string;
  embedding: number[];
  embeddingProvider: string;
  embeddingModel: string;
  embeddingDimensions: number;
  embeddingSignature: string;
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

export interface VectorPublicationLease {
  readonly token: string;
  readonly lockPath: string;
  readonly collectionPath: string;
  released: boolean;
  heartbeat: ReturnType<typeof setInterval>;
}

export interface VectorLeaseOptions {
  acquireTimeoutMs?: number;
  retryMs?: number;
  staleAfterMs?: number;
}

export interface VectorMutationOptions {
  expectedGeneration?: string;
  lease?: VectorPublicationLease;
  validate?: () => Promise<void> | void;
}

export interface VectorPublicationResult {
  previousGeneration: string;
  generation: string;
  recordCount: number;
}

export interface DocumentVectorMetadataUpdateResult extends VectorPublicationResult {
  updatedChunkIds: string[];
  updatedCount: number;
}

type LockOwner = {
  token?: string;
  pid?: number;
  hostname?: string;
  epoch?: string;
};

type VectorCollectionEnvelope = {
  schemaVersion: 1;
  generation: string;
  recordsSha256: string;
  records: VectorRecord[];
};

type VectorCollectionSnapshot = {
  records: VectorRecord[];
  generation: string;
  integrityOk: boolean;
  recoveredFromBackup: boolean;
  integrityError?: string;
  unrecoverableCorruption?: boolean;
};

export class VectorPublicationConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VectorPublicationConflictError';
  }
}

const collectionPath = path.join(resolveProjectPath(config.CHROMA_PATH), `${config.CHROMA_COLLECTION}.json`);
const collectionBackupPath = `${collectionPath}.bak`;
const lockPath = `${collectionPath}.lock`;
const lockOwnerPath = path.join(lockPath, 'owner.json');
const DEFAULT_LOCK_ACQUIRE_TIMEOUT_MS = 180_000;
const DEFAULT_LOCK_RETRY_MS = 50;
const DEFAULT_LOCK_STALE_MS = 120_000;
const COLLECTION_SCHEMA_VERSION = 1;
let collectionWriteQueue: Promise<unknown> = Promise.resolve();

if (config.VECTOR_PROVIDER !== 'chroma') {
  throw new Error(`VECTOR_PROVIDER='${config.VECTOR_PROVIDER}' is not implemented; this build uses the local JSON vector store.`);
}

export async function upsertChunkVector(record: VectorRecord, options: VectorMutationOptions = {}) {
  return mutateCollection(
    (records) => {
      const index = records.findIndex((item) => item.id === record.id);
      if (index >= 0) records[index] = record;
      else records.push(record);
      return true;
    },
    options
  );
}

export async function deactivateDocumentVectors(documentId: string, options: VectorMutationOptions = {}) {
  return mutateCollection(
    (records) => {
      let changed = false;
      for (const record of records) {
        if (record.documentId === documentId && record.metadata.is_active) {
          record.metadata.is_active = false;
          changed = true;
        }
      }
      return changed;
    },
    options
  );
}

export async function replaceDocumentVectors(
  documentId: string,
  replacements: VectorRecord[],
  options: VectorMutationOptions = {}
) {
  return mutateCollection(
    (records) => {
      for (const record of records) {
        if (record.documentId === documentId) record.metadata.is_active = false;
      }
      for (const replacement of replacements) {
        const index = records.findIndex((record) => record.id === replacement.id);
        if (index >= 0) records[index] = replacement;
        else records.push(replacement);
      }
      return true;
    },
    options
  );
}

export async function replaceAllChunkVectors(replacements: VectorRecord[], options: VectorMutationOptions = {}) {
  return mutateCollection(
    (records) => {
      records.splice(0, records.length, ...replacements);
      return true;
    },
    options,
    true
  );
}

export async function updateDocumentVectorMetadata(
  documentId: string,
  updates: {
    accessLevel?: AccessLevel;
    documentCategory?: string;
    businessArea?: string;
    deactivate?: boolean;
  },
  options: VectorMutationOptions = {}
): Promise<DocumentVectorMetadataUpdateResult> {
  const updatedChunkIds: string[] = [];
  const publication = await mutateCollection(
    (records) => {
      let changed = false;
      for (const record of records) {
        if (record.documentId !== documentId) continue;
        if (record.metadata.is_active) updatedChunkIds.push(record.chunkId);
        if (updates.accessLevel !== undefined && record.metadata.access_level !== updates.accessLevel) {
          record.metadata.access_level = updates.accessLevel;
          changed = true;
        }
        if (updates.documentCategory !== undefined && record.metadata.document_category !== updates.documentCategory) {
          record.metadata.document_category = updates.documentCategory;
          changed = true;
        }
        if (updates.businessArea !== undefined && record.metadata.business_area !== updates.businessArea) {
          record.metadata.business_area = updates.businessArea;
          changed = true;
        }
        if (updates.deactivate && record.metadata.is_active) {
          record.metadata.is_active = false;
          changed = true;
        }
      }
      return changed;
    },
    options
  );
  return {
    ...publication,
    updatedChunkIds,
    updatedCount: updatedChunkIds.length
  };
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
  const { records } = await readCollectionSnapshot();
  const embeddingMetadata = currentEmbeddingMetadata();
  return records
    .filter((record) => record.metadata.is_active)
    .filter((record) => typeof record.contentHash === 'string' && record.contentHash.length > 0)
    .filter((record) => input.accessLevels.includes(record.metadata.access_level))
    .filter((record) => record.embeddingProvider === embeddingMetadata.embedding_provider)
    .filter((record) => record.embeddingModel === embeddingMetadata.embedding_model)
    .filter((record) => record.embeddingSignature === embeddingMetadata.embedding_signature)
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
  const snapshot = await readCollectionSnapshot();
  const embeddingMetadata = currentEmbeddingMetadata();
  const active = snapshot.records.filter((record) => record.metadata.is_active);
  const activeCurrentPath = active.filter(
    (record) =>
      typeof record.contentHash === 'string' &&
      record.contentHash.length > 0 &&
      record.embeddingProvider === embeddingMetadata.embedding_provider &&
      record.embeddingModel === embeddingMetadata.embedding_model &&
      record.embeddingSignature === embeddingMetadata.embedding_signature &&
      record.embeddingDimensions === embeddingMetadata.embedding_dimensions &&
      record.embedding.length === embeddingMetadata.embedding_dimensions
  );
  return {
    collection_path: collectionPath,
    collection_generation: snapshot.generation,
    integrity_ok: snapshot.integrityOk,
    recovered_from_backup: snapshot.recoveredFromBackup,
    integrity_error: snapshot.integrityError,
    active_vector_count: activeCurrentPath.length,
    active_total_count: active.length,
    active_chunk_ids: activeCurrentPath.map((record) => record.chunkId),
    active_chunk_hashes: activeCurrentPath.map((record) => ({
      chunk_id: record.chunkId,
      content_hash: record.contentHash,
      document_id: record.documentId,
      access_level: record.metadata.access_level,
      document_category: record.metadata.document_category,
      business_area: record.metadata.business_area,
      source_file_name: record.metadata.source_file_name,
      version: record.metadata.version
    }))
  };
}

export async function getVectorCollectionGeneration() {
  return (await readCollectionSnapshot()).generation;
}

export async function withVectorPublicationLease<T>(
  work: (lease: VectorPublicationLease) => Promise<T>,
  options: VectorLeaseOptions = {}
): Promise<T> {
  const lease = await acquirePublicationLease(options);
  try {
    return await work(lease);
  } finally {
    await releasePublicationLease(lease);
  }
}

async function readCollectionSnapshot(
  options: { allowUnrecoverableCorruption?: boolean } = {}
): Promise<VectorCollectionSnapshot> {
  let primaryError: unknown;
  try {
    return await readCollectionFile(collectionPath);
  } catch (error) {
    primaryError = error;
  }

  try {
    const backup = await readCollectionFile(collectionBackupPath);
    return {
      ...backup,
      integrityOk: false,
      recoveredFromBackup: true,
      integrityError: `Primary vector collection is unavailable or corrupt: ${singleLine(primaryError)}`
    };
  } catch (backupError) {
    if (isMissing(primaryError) && isMissing(backupError)) {
      return {
        records: [],
        generation: hashRecords([]),
        integrityOk: true,
        recoveredFromBackup: false
      };
    }
    const integrityError =
      `Vector collection integrity check failed. primary=${singleLine(primaryError)} ` +
      `backup=${singleLine(backupError)}`;
    if (options.allowUnrecoverableCorruption) {
      return {
        records: [],
        generation: hashRecords([]),
        integrityOk: false,
        recoveredFromBackup: false,
        integrityError,
        unrecoverableCorruption: true
      };
    }
    throw new Error(integrityError);
  }
}

async function readCollectionFile(filePath: string): Promise<VectorCollectionSnapshot> {
  const raw = await fs.readFile(filePath, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    throw new Error(`Vector collection ${filePath} is not valid JSON: ${singleLine(error)}`);
  }

  if (Array.isArray(parsed)) {
    const records = validateVectorRecords(parsed, filePath);
    return {
      records,
      generation: hashRecords(records),
      integrityOk: false,
      recoveredFromBackup: false,
      integrityError: 'Legacy vector collection has no payload checksum; publish or rebuild it before release.'
    };
  }

  if (!isPlainObject(parsed) || parsed.schemaVersion !== COLLECTION_SCHEMA_VERSION) {
    throw new Error(`Vector collection ${filePath} does not use schema ${COLLECTION_SCHEMA_VERSION}.`);
  }
  const records = validateVectorRecords(parsed.records, filePath);
  const expectedHash = hashRecords(records);
  if (typeof parsed.recordsSha256 !== 'string' || parsed.recordsSha256 !== expectedHash) {
    throw new Error(`Vector collection ${filePath} payload checksum does not match its records.`);
  }
  if (typeof parsed.generation !== 'string' || parsed.generation !== expectedHash) {
    throw new Error(`Vector collection ${filePath} generation does not match its verified payload.`);
  }
  return {
    records,
    generation: expectedHash,
    integrityOk: true,
    recoveredFromBackup: false
  };
}

async function writeCollection(
  records: VectorRecord[],
  lease: VectorPublicationLease,
  options: { seedBackup?: boolean } = {}
) {
  await assertLeaseOwnership(lease);
  await fs.mkdir(path.dirname(collectionPath), { recursive: true });
  const verifiedRecords = validateVectorRecords(records, 'in-memory publication');
  const generation = hashRecords(verifiedRecords);
  const envelope: VectorCollectionEnvelope = {
    schemaVersion: COLLECTION_SCHEMA_VERSION,
    generation,
    recordsSha256: generation,
    records: verifiedRecords
  };
  const serialized = `${JSON.stringify(envelope, null, 2)}\n`;
  const temporaryPath = `${collectionPath}.${process.pid}.${randomUUID()}.tmp`;
  const backupTemporaryPath = options.seedBackup
    ? `${collectionBackupPath}.${process.pid}.${randomUUID()}.tmp`
    : null;
  const corruptPath = `${collectionPath}.corrupt.${process.pid}.${randomUUID()}`;
  const corruptBackupPath = `${collectionBackupPath}.corrupt.${process.pid}.${randomUUID()}`;
  let quarantinedCorrupt = false;
  let quarantinedCorruptBackup = false;
  try {
    await writeDurableTemporaryFile(temporaryPath, serialized);
    if (backupTemporaryPath) await writeDurableTemporaryFile(backupTemporaryPath, serialized);

    await assertLeaseOwnership(lease);
    try {
      await readCollectionFile(collectionPath);
      await fs.rm(collectionBackupPath, { force: true });
      await assertLeaseOwnership(lease);
      await fs.rename(collectionPath, collectionBackupPath);
      await syncParentDirectory();
    } catch (error) {
      if (!isMissing(error)) {
        await assertLeaseOwnership(lease);
        try {
          await fs.rename(collectionPath, corruptPath);
          quarantinedCorrupt = true;
          await syncParentDirectory();
        } catch (renameError) {
          if (!isMissing(renameError)) throw renameError;
        }
      }
    }

    if (backupTemporaryPath) {
      await assertLeaseOwnership(lease);
      try {
        await fs.rename(collectionBackupPath, corruptBackupPath);
        quarantinedCorruptBackup = true;
        await syncParentDirectory();
      } catch (error) {
        if (!isMissing(error)) throw error;
      }
      await assertLeaseOwnership(lease);
      await fs.rename(backupTemporaryPath, collectionBackupPath);
      await syncParentDirectory();
      const publishedBackup = await readCollectionFile(collectionBackupPath);
      if (!publishedBackup.integrityOk || publishedBackup.generation !== generation) {
        throw new Error('Repaired vector collection backup could not be verified after durable rename.');
      }
    }

    await assertLeaseOwnership(lease);
    await fs.rename(temporaryPath, collectionPath);
    await syncParentDirectory();
    const published = await readCollectionFile(collectionPath);
    if (!published.integrityOk || published.generation !== generation) {
      throw new Error('Published vector collection could not be verified after durable rename.');
    }
    return generation;
  } finally {
    await fs.rm(temporaryPath, { force: true });
    if (backupTemporaryPath) await fs.rm(backupTemporaryPath, { force: true });
    if (quarantinedCorrupt) await fs.rm(corruptPath, { force: true });
    if (quarantinedCorruptBackup) await fs.rm(corruptBackupPath, { force: true });
  }
}

async function writeDurableTemporaryFile(filePath: string, contents: string) {
  const handle = await fs.open(filePath, 'wx');
  try {
    await handle.writeFile(contents, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function mutateCollection(
  mutator: (records: VectorRecord[]) => boolean,
  options: VectorMutationOptions,
  authoritativeReplacement = false
): Promise<VectorPublicationResult> {
  const operation = async (lease: VectorPublicationLease) => {
    await assertLeaseOwnership(lease);
    const snapshot = await readCollectionSnapshot({ allowUnrecoverableCorruption: authoritativeReplacement });
    if (!snapshot.integrityOk && !authoritativeReplacement) {
      throw new Error(
        `Vector collection integrity is degraded and requires an authoritative full rebuild: ${snapshot.integrityError ?? 'unknown integrity error'}`
      );
    }
    if (options.expectedGeneration !== undefined && options.expectedGeneration !== snapshot.generation) {
      throw new VectorPublicationConflictError(
        `Vector collection changed during publication (expected ${options.expectedGeneration}, found ${snapshot.generation}).`
      );
    }
    await options.validate?.();
    if (!mutator(snapshot.records)) {
      return {
        previousGeneration: snapshot.generation,
        generation: snapshot.generation,
        recordCount: snapshot.records.length
      };
    }
    const generation = await writeCollection(snapshot.records, lease, {
      seedBackup: snapshot.unrecoverableCorruption === true
    });
    return {
      previousGeneration: snapshot.generation,
      generation,
      recordCount: snapshot.records.length
    };
  };

  if (options.lease) return operation(options.lease);

  const queued = collectionWriteQueue.then(
    () => withVectorPublicationLease(operation),
    () => withVectorPublicationLease(operation)
  );
  collectionWriteQueue = queued.catch(() => undefined);
  return queued;
}

async function acquirePublicationLease(options: VectorLeaseOptions): Promise<VectorPublicationLease> {
  const acquireTimeoutMs = options.acquireTimeoutMs ?? DEFAULT_LOCK_ACQUIRE_TIMEOUT_MS;
  const retryMs = options.retryMs ?? DEFAULT_LOCK_RETRY_MS;
  const staleAfterMs = options.staleAfterMs ?? DEFAULT_LOCK_STALE_MS;
  const deadline = Date.now() + acquireTimeoutMs;
  await fs.mkdir(path.dirname(collectionPath), { recursive: true });

  while (true) {
    const token = randomUUID();
    try {
      await fs.mkdir(lockPath);
      const leaseFile = path.join(lockPath, `${token}.lease`);
      try {
        const owner = {
          token,
          pid: process.pid,
          hostname: os.hostname(),
          epoch: `${Date.now()}-${token}`,
          acquired_at: new Date().toISOString()
        };
        await fs.writeFile(leaseFile, token, { flag: 'wx' });
        await fs.writeFile(lockOwnerPath, JSON.stringify(owner), { flag: 'wx' });
        const heartbeat = setInterval(() => {
          const now = new Date();
          void fs.utimes(leaseFile, now, now).catch(() => undefined);
        }, Math.max(10, Math.floor(staleAfterMs / 3)));
        heartbeat.unref?.();
        return { token, lockPath, collectionPath, released: false, heartbeat };
      } catch (error) {
        await fs.rm(lockPath, { recursive: true, force: true });
        throw error;
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      if (await recoverStaleLock(staleAfterMs)) continue;
      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for vector publication lease at ${lockPath}.`);
      }
      await delay(Math.min(retryMs, Math.max(1, deadline - Date.now())));
    }
  }
}

async function recoverStaleLock(staleAfterMs: number) {
  const owner = await readPublicationLockOwner();
  const heartbeatAt = await publicationLockHeartbeatAt(owner);
  if (heartbeatAt === null) return true;

  const heartbeatIsStale = Date.now() - heartbeatAt > staleAfterMs;
  if (!heartbeatIsStale) return false;

  const ownerIsLocalOrUnknown = !owner?.hostname || owner.hostname === os.hostname();
  if (ownerIsLocalOrUnknown && typeof owner?.pid === 'number' && processAppearsAlive(owner.pid)) return false;

  // Re-read both the fencing identity and heartbeat immediately before the
  // atomic rename. A fresh foreign owner is protected, while a stale foreign
  // owner is fenced from future commits by the canonical owner-path checks.
  const confirmedOwner = await readPublicationLockOwner();
  if (!sameLockOwner(owner, confirmedOwner)) return false;
  const confirmedHeartbeatAt = await publicationLockHeartbeatAt(confirmedOwner);
  if (confirmedHeartbeatAt === null) return true;
  if (Date.now() - confirmedHeartbeatAt <= staleAfterMs) return false;

  const quarantinePath = `${lockPath}.stale.${process.pid}.${randomUUID()}`;
  try {
    await fs.rename(lockPath, quarantinePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT' || (error as NodeJS.ErrnoException).code === 'EEXIST') {
      return false;
    }
    throw error;
  }
  await fs.rm(quarantinePath, { recursive: true, force: true });
  return true;
}

async function readPublicationLockOwner(): Promise<LockOwner | null> {
  try {
    return JSON.parse(await fs.readFile(lockOwnerPath, 'utf8')) as LockOwner;
  } catch {
    return null;
  }
}

async function publicationLockHeartbeatAt(owner: LockOwner | null): Promise<number | null> {
  try {
    const heartbeatPath = owner?.token ? path.join(lockPath, `${owner.token}.lease`) : lockPath;
    return (await fs.stat(heartbeatPath)).mtimeMs;
  } catch (error) {
    if (!isMissing(error)) throw error;
    try {
      return (await fs.stat(lockPath)).mtimeMs;
    } catch (fallbackError) {
      if (isMissing(fallbackError)) return null;
      throw fallbackError;
    }
  }
}

function sameLockOwner(left: LockOwner | null, right: LockOwner | null) {
  if (!left || !right) return left === right;
  return (
    left.token === right.token &&
    left.pid === right.pid &&
    left.hostname === right.hostname &&
    left.epoch === right.epoch
  );
}

async function assertLeaseOwnership(lease: VectorPublicationLease) {
  if (lease.released || lease.lockPath !== lockPath || lease.collectionPath !== collectionPath) {
    throw new Error('Vector publication lease is not active for this collection.');
  }
  let owner: { token?: string; pid?: number; hostname?: string };
  try {
    owner = JSON.parse(await fs.readFile(lockOwnerPath, 'utf8')) as { token?: string; pid?: number; hostname?: string };
  } catch {
    throw new Error('Vector publication lease ownership could not be verified.');
  }
  if (owner.token !== lease.token || owner.pid !== process.pid || owner.hostname !== os.hostname()) {
    throw new Error('Vector publication lease ownership was lost before commit.');
  }
}

async function releasePublicationLease(lease: VectorPublicationLease) {
  if (lease.released) return;
  lease.released = true;
  clearInterval(lease.heartbeat);
  try {
    const owner = JSON.parse(await fs.readFile(lockOwnerPath, 'utf8')) as { token?: string };
    if (owner.token === lease.token) await fs.rm(lockPath, { recursive: true, force: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

function processAppearsAlive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function validateVectorRecords(value: unknown, source: string): VectorRecord[] {
  if (!Array.isArray(value)) throw new Error(`Vector collection ${source} records are not an array.`);
  const ids = new Set<string>();
  const chunkIds = new Set<string>();
  for (const [index, candidate] of value.entries()) {
    const label = `${source} record ${index}`;
    if (!isPlainObject(candidate)) throw new Error(`${label} is not an object.`);
    const metadata = candidate.metadata;
    if (!isPlainObject(metadata)) throw new Error(`${label} metadata is not an object.`);

    const id = requiredString(candidate.id, `${label}.id`);
    const documentId = requiredString(candidate.documentId, `${label}.documentId`);
    const chunkId = requiredString(candidate.chunkId, `${label}.chunkId`);
    requiredString(candidate.contentHash, `${label}.contentHash`);
    requiredString(candidate.embeddingProvider, `${label}.embeddingProvider`);
    requiredString(candidate.embeddingModel, `${label}.embeddingModel`);
    requiredString(candidate.embeddingSignature, `${label}.embeddingSignature`);
    if (!Number.isInteger(candidate.embeddingDimensions) || Number(candidate.embeddingDimensions) <= 0) {
      throw new Error(`${label}.embeddingDimensions must be a positive integer.`);
    }
    if (!Array.isArray(candidate.embedding) || candidate.embedding.length !== candidate.embeddingDimensions) {
      throw new Error(`${label}.embedding length does not match embeddingDimensions.`);
    }
    if (!candidate.embedding.every((item) => typeof item === 'number' && Number.isFinite(item))) {
      throw new Error(`${label}.embedding contains a non-finite number.`);
    }
    const squaredNorm = candidate.embedding.reduce((sum, item) => sum + item * item, 0);
    if (!Number.isFinite(squaredNorm) || squaredNorm <= 0) {
      throw new Error(`${label}.embedding must have a finite non-zero norm.`);
    }

    if (ids.has(id)) throw new Error(`Vector collection ${source} contains duplicate id ${id}.`);
    if (chunkIds.has(chunkId)) throw new Error(`Vector collection ${source} contains duplicate chunkId ${chunkId}.`);
    ids.add(id);
    chunkIds.add(chunkId);
    if (id !== chunkId) throw new Error(`${label}.id must equal chunkId.`);
    if (metadata.chunk_id !== chunkId) throw new Error(`${label}.metadata.chunk_id does not match chunkId.`);
    if (metadata.document_id !== documentId) {
      throw new Error(`${label}.metadata.document_id does not match documentId.`);
    }
    if (!['public', 'staff', 'manager', 'owner', 'admin_only'].includes(String(metadata.access_level))) {
      throw new Error(`${label}.metadata.access_level is invalid.`);
    }
    requiredString(metadata.document_category, `${label}.metadata.document_category`);
    requiredString(metadata.business_area, `${label}.metadata.business_area`);
    requiredString(metadata.source_file_name, `${label}.metadata.source_file_name`);
    requiredString(metadata.version, `${label}.metadata.version`);
    if (typeof metadata.is_active !== 'boolean') throw new Error(`${label}.metadata.is_active must be boolean.`);
    for (const field of ['page_number', 'row_number'] as const) {
      const item = metadata[field];
      if (item !== undefined && item !== null && (!Number.isInteger(item) || Number(item) < 0)) {
        throw new Error(`${label}.metadata.${field} must be a non-negative integer or null.`);
      }
    }
  }
  return value as VectorRecord[];
}

function requiredString(value: unknown, label: string) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} must be a non-empty string.`);
  return value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hashRecords(records: VectorRecord[]) {
  return createHash('sha256').update(JSON.stringify(records)).digest('hex');
}

async function syncParentDirectory() {
  let handle: Awaited<ReturnType<typeof fs.open>> | null = null;
  try {
    handle = await fs.open(path.dirname(collectionPath), 'r');
    await handle.sync();
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (process.platform !== 'win32' || !['EACCES', 'EBADF', 'EINVAL', 'EISDIR', 'ENOTSUP', 'EPERM'].includes(code ?? '')) {
      throw error;
    }
    // Windows does not expose portable directory fsync in Node. Both the new
    // file and the retained previous generation are individually flushed.
  } finally {
    await handle?.close().catch(() => undefined);
  }
}

function isMissing(error: unknown) {
  return (error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
}

function singleLine(value: unknown) {
  return (value instanceof Error ? value.message : String(value)).replace(/[\r\n]+/g, ' ');
}

function delay(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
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
