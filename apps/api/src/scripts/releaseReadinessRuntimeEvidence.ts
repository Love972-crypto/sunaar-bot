import { fork } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import {
  inspectProductionPath,
  type ProductionPreflightPathAccess,
  type ProductionRuntimeCompatibilityInput
} from '../services/productionPreflightService.js';
import {
  inspectSqliteIntegrity,
  type SqliteIntegrityReport
} from '../services/sqliteMaintenanceService.js';
import { resolveProjectPath } from '../utils/paths.js';

type Environment = NodeJS.ProcessEnv | Record<string, string | undefined>;

type RuntimeHealthSnapshot = {
  ok: boolean;
  database: { status: string };
  embedding: {
    vector_path_active: boolean;
    canary_status: string;
    canary_error?: string | null;
    collection_integrity_ok: boolean;
    collection_recovered_from_backup: boolean;
    collection_integrity_error?: string | null;
    collection_compatible: boolean;
    collection_generation?: string | null;
    database_compatible: boolean;
    active_vector_count: number;
    active_total_count: number;
    active_database_chunk_count: number;
    orphan_vector_count: number;
    missing_vector_count: number;
    stale_content_vector_count: number;
    stale_metadata_vector_count: number;
  };
  customer_kb: {
    status: string;
    expected_records: number;
    active_records: number;
  };
  gold_rate: {
    status: string;
    available: boolean;
    sane: boolean;
    fresh: boolean;
    stale: boolean;
    sanity_status: string;
    value_sanity_fail: boolean;
    rate_22kt_per_g: number | null;
    fetched_at: string | null;
    age_ms: number | null;
    freshness_limit_ms: number;
    error?: string | null;
  };
  chat_provider: {
    answer_mode: string;
    checked: boolean;
    status: string;
    provider: string;
    model: string;
    latency_ms: number;
    checked_at?: string | null;
    error?: string | null;
  };
};

type EmbeddingMetadataSnapshot = {
  embedding_provider: string;
  embedding_model: string;
  embedding_dimensions: number;
  embedding_revision: string | null;
  embedding_signature: string | null;
  embedding_runtime_identity?: string | null;
  embedding_artifact_digest?: string | null;
  embedding_artifact_sha256?: string | null;
  model_artifact_digest?: string | null;
};

type RuntimeEvidenceDependencies = {
  loadConfig?: () => Promise<{ config: { SQLITE_DB_PATH: string } }>;
  loadDatabase?: () => Promise<Pick<typeof import('../db.js'), 'closeDb' | 'query'>>;
  loadHealth?: () => Promise<{ getSystemHealth: () => Promise<RuntimeHealthSnapshot> }>;
  loadEmbedding?: () => Promise<{ currentEmbeddingMetadata: () => EmbeddingMetadataSnapshot }>;
};

type PreflightEvidenceDependencies = RuntimeEvidenceDependencies & {
  inspectIntegrity?: typeof inspectSqliteIntegrity;
  inspectPath?: typeof inspectProductionPath;
};

export type ReleaseReadinessPreflightEvidence = {
  sqliteIntegrity: ({ checked: true } & SqliteIntegrityReport) | { checked: false };
  pathAccess: ProductionPreflightPathAccess;
  runtimeCompatibility: ProductionRuntimeCompatibilityInput;
};

const RUNTIME_CHILD_ARGUMENT = '--release-readiness-runtime-evidence-child';
const RUNTIME_CHILD_MESSAGE = 'release-readiness-runtime-evidence';

export async function collectReleaseReadinessPreflightEvidence(
  env: Environment,
  dependencies: PreflightEvidenceDependencies = {}
): Promise<ReleaseReadinessPreflightEvidence> {
  const sqlitePathInput = env.SQLITE_DB_PATH ?? 'data/sunaar-bot.sqlite';
  const sqlitePath = resolveConfiguredPath(sqlitePathInput);
  const uploadPathInput = env.UPLOAD_DIR ?? 'uploads';
  const uploadPath = resolveConfiguredPath(uploadPathInput);
  const siteMediaPathInput = env.SITE_MEDIA_DIR ?? 'data/site-media';
  const siteMediaPath = resolveConfiguredPath(siteMediaPathInput);
  const chromaPathInput = env.CHROMA_PATH ?? 'data/chroma';
  const chromaPath = resolveConfiguredPath(chromaPathInput);
  const inspectIntegrity = dependencies.inspectIntegrity ?? inspectSqliteIntegrity;
  const inspectPath = dependencies.inspectPath ?? inspectProductionPath;

  const [sqliteIntegrity, sqliteAccess, uploadsAccess, siteMediaAccess, chromaAccess] = await Promise.all([
    (env.DATABASE_PROVIDER ?? 'sqlite') === 'sqlite'
      ? inspectIntegrity(sqlitePath).then((result) => ({ checked: true as const, ...result }))
      : Promise.resolve({ checked: false as const }),
    inspectPath({ configuredPath: sqlitePathInput, resolvedPath: sqlitePath, kind: 'file' }),
    inspectPath({ configuredPath: uploadPathInput, resolvedPath: uploadPath, kind: 'directory' }),
    inspectPath({ configuredPath: siteMediaPathInput, resolvedPath: siteMediaPath, kind: 'directory' }),
    inspectPath({ configuredPath: chromaPathInput, resolvedPath: chromaPath, kind: 'directory' })
  ]);

  const sqliteEvidenceMismatch =
    sqliteIntegrity.checked &&
    (!sameConfiguredPath(sqliteIntegrity.filePath, sqlitePath) ||
      !sameConfiguredPath(sqliteAccess.resolvedPath, sqlitePath));
  const boundSqliteIntegrity =
    sqliteIntegrity.checked && sqliteEvidenceMismatch
      ? {
          ...sqliteIntegrity,
          ok: false,
          error: `SQLite evidence path mismatch: requested ${sqlitePath}, integrity inspected ${sqliteIntegrity.filePath}, path probe inspected ${sqliteAccess.resolvedPath}.`
        }
      : sqliteIntegrity;
  const boundSqliteAccess = sqliteEvidenceMismatch
    ? {
        ...sqliteAccess,
        typeValid: false,
        error: `SQLite path evidence was collected for a different database than ${sqlitePath}.`
      }
    : sqliteAccess;

  const runtimeCompatibility =
    boundSqliteIntegrity.checked &&
    boundSqliteIntegrity.ok &&
    chromaAccess.exists &&
    chromaAccess.readable &&
    chromaAccess.writable
      ? await collectReleaseReadinessRuntimeCompatibility(env, dependencies)
      : {
          checked: true,
          error: 'Runtime compatibility probe was skipped because SQLite integrity or vector-path access failed.'
        };

  return {
    sqliteIntegrity: boundSqliteIntegrity,
    pathAccess: {
      sqlite: boundSqliteAccess,
      uploads: uploadsAccess,
      siteMedia: siteMediaAccess,
      chroma: chromaAccess
    },
    runtimeCompatibility
  };
}

export async function collectReleaseReadinessRuntimeCompatibility(
  env: Environment,
  dependencies: RuntimeEvidenceDependencies = {}
): Promise<ProductionRuntimeCompatibilityInput> {
  return hasInjectedRuntimeDependencies(dependencies)
    ? collectReleaseReadinessRuntimeCompatibilityInProcess(env, dependencies)
    : collectReleaseReadinessRuntimeCompatibilityIsolated(env);
}

async function collectReleaseReadinessRuntimeCompatibilityInProcess(
  env: Environment,
  dependencies: RuntimeEvidenceDependencies = {}
): Promise<ProductionRuntimeCompatibilityInput> {
  const timeoutMs = runtimeTimeoutMs(env.PRODUCTION_PREFLIGHT_RUNTIME_TIMEOUT_MS);
  const deadline = Date.now() + timeoutMs;
  let databaseModule: Pick<typeof import('../db.js'), 'closeDb' | 'query'> | null = null;

  try {
    const configModule = dependencies.loadConfig
      ? await dependencies.loadConfig()
      : await import('../config.js');
    const expectedSqlitePath = resolveConfiguredPath(env.SQLITE_DB_PATH ?? 'data/sunaar-bot.sqlite');
    const runtimeSqlitePath = resolveConfiguredPath(configModule.config.SQLITE_DB_PATH);
    if (!sameConfiguredPath(expectedSqlitePath, runtimeSqlitePath)) {
      throw new Error(
        `Runtime database path mismatch: release evidence requested ${expectedSqlitePath}, but the loaded runtime config selected ${runtimeSqlitePath}`
      );
    }

    databaseModule = dependencies.loadDatabase
      ? await dependencies.loadDatabase()
      : await import('../db.js');
    const [healthModule, embeddingModule] = await Promise.all([
      dependencies.loadHealth ? dependencies.loadHealth() : import('../services/healthService.js'),
      dependencies.loadEmbedding ? dependencies.loadEmbedding() : import('../services/embeddingService.js')
    ]);
    let health: RuntimeHealthSnapshot | null = null;

    do {
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) throw runtimeTimeoutError(timeoutMs);
      health = await withTimeout(healthModule.getSystemHealth(), remainingMs, timeoutMs);
      if (health.embedding.canary_status === 'active' || health.embedding.canary_status === 'failed') break;
      await delay(Math.min(250, Math.max(0, deadline - Date.now())));
    } while (Date.now() < deadline);

    if (!health || health.embedding.canary_status === 'pending') {
      throw new Error(`Embedding canary did not settle within ${timeoutMs}ms`);
    }

    const [privilegedUsers, defaultAdmin] = await Promise.all([
      databaseModule.query<{ count: number }>(
        `SELECT COUNT(*) AS count
         FROM users u JOIN roles r ON r.id = u.role_id
         WHERE u.is_active = true AND r.access_rank >= 3`
      ),
      databaseModule.query<{ password_hash: string }>(
        `SELECT u.password_hash
         FROM users u
         WHERE u.email = $1 AND u.is_active = true
         LIMIT 1`,
        ['admin@sunaar.local']
      )
    ]);
    const defaultPasswordHash = defaultAdmin.rows[0]?.password_hash;
    const defaultPasswordActive = defaultPasswordHash
      ? await bcrypt.compare('ChangeMe123!', defaultPasswordHash)
      : false;

    const metadata = embeddingModule.currentEmbeddingMetadata() as EmbeddingMetadataSnapshot;
    return {
      checked: true,
      ok: health.ok,
      database: { status: health.database.status },
      admin: {
        checked: true,
        activePrivilegedUsers: Number(privilegedUsers.rows[0]?.count ?? 0),
        defaultAdminPresent: Boolean(defaultPasswordHash),
        defaultPasswordActive
      },
      embedding: {
        provider: metadata.embedding_provider,
        model: metadata.embedding_model,
        dimensions: metadata.embedding_dimensions,
        revision: metadata.embedding_revision,
        signature: metadata.embedding_signature,
        artifactDigest:
          metadata.embedding_artifact_digest ??
          metadata.embedding_artifact_sha256 ??
          metadata.model_artifact_digest ??
          null,
        runtimeIdentity: metadata.embedding_runtime_identity ?? null,
        vectorPathActive: health.embedding.vector_path_active,
        canaryStatus: health.embedding.canary_status,
        canaryError: health.embedding.canary_error ?? null,
        collectionIntegrityOk: health.embedding.collection_integrity_ok,
        collectionRecoveredFromBackup: health.embedding.collection_recovered_from_backup,
        collectionIntegrityError: health.embedding.collection_integrity_error ?? null,
        collectionCompatible: health.embedding.collection_compatible,
        collectionGeneration: health.embedding.collection_generation,
        databaseCompatible: health.embedding.database_compatible,
        activeVectorCount: health.embedding.active_vector_count,
        activeTotalCount: health.embedding.active_total_count,
        activeDatabaseChunkCount: health.embedding.active_database_chunk_count,
        orphanVectorCount: health.embedding.orphan_vector_count,
        missingVectorCount: health.embedding.missing_vector_count,
        staleContentVectorCount: health.embedding.stale_content_vector_count,
        staleMetadataVectorCount: health.embedding.stale_metadata_vector_count
      },
      customerKb: {
        status: health.customer_kb.status,
        expectedRecords: health.customer_kb.expected_records,
        activeRecords: health.customer_kb.active_records
      },
      goldRate: {
        status: health.gold_rate.status,
        available: health.gold_rate.available,
        sane: health.gold_rate.sane,
        fresh: health.gold_rate.fresh,
        stale: health.gold_rate.stale,
        sanityStatus: health.gold_rate.sanity_status,
        valueSanityFail: health.gold_rate.value_sanity_fail,
        rate22ktPerGram: health.gold_rate.rate_22kt_per_g,
        fetchedAt: health.gold_rate.fetched_at,
        ageMs: health.gold_rate.age_ms,
        freshnessLimitMs: health.gold_rate.freshness_limit_ms,
        error: health.gold_rate.error ?? null
      },
      chatProvider: {
        answerMode: health.chat_provider.answer_mode,
        checked: health.chat_provider.checked,
        status: health.chat_provider.status,
        provider: health.chat_provider.provider,
        model: health.chat_provider.model,
        latencyMs: health.chat_provider.latency_ms,
        checkedAt: health.chat_provider.checked_at ?? null,
        error: health.chat_provider.error ?? null
      }
    };
  } catch (error) {
    return {
      checked: true,
      error: error instanceof Error ? error.message : String(error)
    };
  } finally {
    if (databaseModule) {
      try {
        await databaseModule.closeDb();
      } catch {
        // The evidence result remains authoritative even if an already-failed probe closed the handle first.
      }
    }
  }
}

async function collectReleaseReadinessRuntimeCompatibilityIsolated(
  env: Environment
): Promise<ProductionRuntimeCompatibilityInput> {
  const timeoutMs = runtimeTimeoutMs(env.PRODUCTION_PREFLIGHT_RUNTIME_TIMEOUT_MS) + 5_000;
  return new Promise((resolve) => {
    const child = fork(fileURLToPath(import.meta.url), [RUNTIME_CHILD_ARGUMENT], {
      env: childEnvironment(env),
      execArgv: process.execArgv,
      silent: true
    });
    let settled = false;
    let stderr = '';
    const timer = setTimeout(() => {
      finish({
        checked: true,
        error: `Isolated runtime compatibility probe timed out after ${timeoutMs}ms`
      });
    }, timeoutMs);

    child.stderr?.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.on('message', (message: unknown) => {
      if (!isRuntimeChildMessage(message)) return;
      finish(message.result);
    });
    child.on('error', (error) => {
      finish({ checked: true, error: `Isolated runtime compatibility probe failed: ${error.message}` });
    });
    child.on('exit', (code, signal) => {
      if (settled) return;
      const detail = stderr.trim().replace(/\s+/g, ' ');
      finish({
        checked: true,
        error: `Isolated runtime compatibility probe exited before returning evidence (code=${code}, signal=${signal ?? 'none'})${
          detail ? `: ${detail}` : ''
        }`
      });
    });

    function finish(result: ProductionRuntimeCompatibilityInput) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      resolve(result);
    }
  });
}

async function withTimeout<T>(promise: Promise<T>, remainingMs: number, configuredTimeoutMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(runtimeTimeoutError(configuredTimeoutMs)), remainingMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function runtimeTimeoutMs(value: string | undefined) {
  const configured = Number(value ?? 60_000);
  return Number.isFinite(configured) ? Math.min(Math.max(configured, 15_000), 300_000) : 60_000;
}

function runtimeTimeoutError(timeoutMs: number) {
  return new Error(`Runtime compatibility probe timed out after ${timeoutMs}ms`);
}

function resolveConfiguredPath(value: string) {
  return path.isAbsolute(value) ? value : resolveProjectPath(value);
}

function hasInjectedRuntimeDependencies(dependencies: RuntimeEvidenceDependencies) {
  return Boolean(
    dependencies.loadConfig ||
      dependencies.loadDatabase ||
      dependencies.loadHealth ||
      dependencies.loadEmbedding
  );
}

function sameConfiguredPath(left: string, right: string) {
  const leftPath = path.resolve(left);
  const rightPath = path.resolve(right);
  return process.platform === 'win32'
    ? leftPath.toLowerCase() === rightPath.toLowerCase()
    : leftPath === rightPath;
}

function childEnvironment(env: Environment) {
  const childEnv: NodeJS.ProcessEnv = { ...process.env };
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) delete childEnv[name];
    else childEnv[name] = value;
  }
  return childEnv;
}

function isRuntimeChildMessage(
  message: unknown
): message is { type: typeof RUNTIME_CHILD_MESSAGE; result: ProductionRuntimeCompatibilityInput } {
  return Boolean(
    message &&
      typeof message === 'object' &&
      (message as { type?: unknown }).type === RUNTIME_CHILD_MESSAGE &&
      (message as { result?: unknown }).result &&
      typeof (message as { result?: unknown }).result === 'object'
  );
}

async function runRuntimeEvidenceChild() {
  const result = await collectReleaseReadinessRuntimeCompatibilityInProcess(process.env);
  if (process.send) {
    await new Promise<void>((resolve) => {
      process.send!({ type: RUNTIME_CHILD_MESSAGE, result }, () => resolve());
    });
  }
}

if (process.argv[2] === RUNTIME_CHILD_ARGUMENT) {
  await runRuntimeEvidenceChild();
}
