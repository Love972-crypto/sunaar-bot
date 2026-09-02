import fs from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import {
  buildProductionPreflightReport,
  inspectProductionPath,
  renderProductionPreflightMarkdown,
  type ProductionRuntimeCompatibilityInput,
  type ProductionPreflightTarget
} from '../services/productionPreflightService.js';
import { inspectSqliteIntegrity } from '../services/sqliteMaintenanceService.js';
import { resolveProjectPath } from '../utils/paths.js';
import { loadProjectEnv } from '../utils/projectEnv.js';

type Args = {
  target: ProductionPreflightTarget;
  out: string;
  json: boolean;
};

const args = parseArgs(process.argv.slice(2));
const env = loadProjectEnv();
const sqlitePathInput = env.SQLITE_DB_PATH ?? 'data/sunaar-bot.sqlite';
const sqlitePath = path.isAbsolute(sqlitePathInput) ? sqlitePathInput : resolveProjectPath(sqlitePathInput);
const uploadPathInput = env.UPLOAD_DIR ?? 'uploads';
const uploadPath = path.isAbsolute(uploadPathInput) ? uploadPathInput : resolveProjectPath(uploadPathInput);
const siteMediaPathInput = env.SITE_MEDIA_DIR ?? 'data/site-media';
const siteMediaPath = path.isAbsolute(siteMediaPathInput) ? siteMediaPathInput : resolveProjectPath(siteMediaPathInput);
const chromaPathInput = env.CHROMA_PATH ?? 'data/chroma';
const chromaPath = path.isAbsolute(chromaPathInput) ? chromaPathInput : resolveProjectPath(chromaPathInput);
const [sqliteIntegrity, sqliteAccess, uploadsAccess, siteMediaAccess, chromaAccess] = await Promise.all([
  (env.DATABASE_PROVIDER ?? 'sqlite') === 'sqlite'
    ? inspectSqliteIntegrity(sqlitePath).then((result) => ({ checked: true, ...result }))
    : Promise.resolve({ checked: false }),
  inspectProductionPath({ configuredPath: sqlitePathInput, resolvedPath: sqlitePath, kind: 'file' }),
  inspectProductionPath({ configuredPath: uploadPathInput, resolvedPath: uploadPath, kind: 'directory' }),
  inspectProductionPath({ configuredPath: siteMediaPathInput, resolvedPath: siteMediaPath, kind: 'directory' }),
  inspectProductionPath({ configuredPath: chromaPathInput, resolvedPath: chromaPath, kind: 'directory' })
]);
const runtimeCompatibility =
  sqliteIntegrity.checked &&
  'ok' in sqliteIntegrity &&
  sqliteIntegrity.ok &&
  chromaAccess.exists &&
  chromaAccess.readable &&
  chromaAccess.writable
    ? await collectRuntimeCompatibilityEvidence(env)
    : {
        checked: true,
        error: 'Runtime compatibility probe was skipped because SQLite integrity or vector-path access failed.'
      };
const report = buildProductionPreflightReport({
  target: args.target,
  env,
  sqliteIntegrity,
  pathAccess: { sqlite: sqliteAccess, uploads: uploadsAccess, siteMedia: siteMediaAccess, chroma: chromaAccess },
  runtimeCompatibility
});
const markdown = renderProductionPreflightMarkdown(report);
const outPath = resolveProjectPath(args.out);

await fs.mkdir(path.dirname(outPath), { recursive: true });
await fs.writeFile(outPath, markdown);

if (args.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(markdown);
}
console.log(`Production preflight report written: ${outPath}`);

if (!report.accepted) {
  process.exitCode = 1;
}

async function collectRuntimeCompatibilityEvidence(
  env: NodeJS.ProcessEnv | Record<string, string | undefined>
): Promise<ProductionRuntimeCompatibilityInput> {
  const configuredTimeout = Number(env.PRODUCTION_PREFLIGHT_RUNTIME_TIMEOUT_MS ?? 60_000);
  const timeoutMs = Number.isFinite(configuredTimeout) ? Math.min(Math.max(configuredTimeout, 15_000), 300_000) : 60_000;
  const deadline = Date.now() + timeoutMs;
  let dbModule: typeof import('../db.js') | null = null;

  try {
    const [{ getSystemHealth }, embeddingModule] = await Promise.all([
      import('../services/healthService.js'),
      import('../services/embeddingService.js')
    ]);
    dbModule = await import('../db.js');
    let health: Awaited<ReturnType<typeof getSystemHealth>> | null = null;

    do {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error(`Runtime compatibility probe timed out after ${timeoutMs}ms`);
      health = await withTimeout(getSystemHealth(), remaining, timeoutMs);
      if (health.embedding.canary_status === 'active' || health.embedding.canary_status === 'failed') break;
      await delay(Math.min(250, Math.max(0, deadline - Date.now())));
    } while (Date.now() < deadline);

    if (!health || health.embedding.canary_status === 'pending') {
      throw new Error(`Embedding canary did not settle within ${timeoutMs}ms`);
    }

    const [privilegedUsers, defaultAdmin] = await Promise.all([
      dbModule.query<{ count: number }>(
        `SELECT COUNT(*) AS count
         FROM users u JOIN roles r ON r.id = u.role_id
         WHERE u.is_active = true AND r.access_rank >= 3`
      ),
      dbModule.query<{ password_hash: string }>(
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

    const metadata = embeddingModule.currentEmbeddingMetadata() as ReturnType<
      typeof embeddingModule.currentEmbeddingMetadata
    > & {
      embedding_artifact_digest?: string | null;
      embedding_artifact_sha256?: string | null;
      model_artifact_digest?: string | null;
    };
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
          metadata.embedding_artifact_digest ?? metadata.embedding_artifact_sha256 ?? metadata.model_artifact_digest ?? null,
        runtimeIdentity: metadata.embedding_runtime_identity,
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
      chatProvider: {
        answerMode: health.chat_provider.answer_mode,
        checked: health.chat_provider.checked,
        status: health.chat_provider.status,
        provider: health.chat_provider.provider,
        model: health.chat_provider.model,
        latencyMs: health.chat_provider.latency_ms,
        checkedAt: health.chat_provider.checked_at ?? null,
        error: health.chat_provider.error ?? null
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
      }
    };
  } catch (error) {
    return {
      checked: true,
      error: error instanceof Error ? error.message : String(error)
    };
  } finally {
    await dbModule?.closeDb().catch(() => undefined);
  }
}

async function withTimeout<T>(promise: Promise<T>, remainingMs: number, configuredTimeoutMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Runtime compatibility probe timed out after ${configuredTimeoutMs}ms`)),
      remainingMs
    );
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

function parseArgs(argv: string[]): Args {
  const args: Args = {
    target: 'live',
    out: 'output/production-preflight-report.md',
    json: false
  };
  for (const arg of argv) {
    if (arg === '--json') {
      args.json = true;
      continue;
    }
    if (arg.startsWith('--target=')) {
      const target = arg.slice('--target='.length);
      if (target !== 'dry_run' && target !== 'live') {
        throw new Error(`Invalid --target value '${target}'. Expected dry_run or live.`);
      }
      args.target = target;
      continue;
    }
    if (arg.startsWith('--out=')) {
      args.out = arg.slice('--out='.length);
      continue;
    }
  }
  return args;
}
