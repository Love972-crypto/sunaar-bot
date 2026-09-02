import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReleaseReadinessPreflightEvidence } from '../scripts/releaseReadinessRuntimeEvidence.js';
import type { ReleaseReadinessQaEvidence } from '../services/releaseReadinessAuditService.js';

const readyLanguages = [
  'en', 'hi', 'hinglish', 'pa', 'gu', 'mr', 'bn', 'as', 'or', 'ne', 'mai', 'ks',
  'sd', 'mni', 'sat', 'brx', 'doi', 'kok', 'sa', 'ta', 'te', 'kn', 'ml', 'ur'
] as const;

let temporaryRoot = '';

afterEach(async () => {
  if (temporaryRoot) await fs.rm(temporaryRoot, { recursive: true, force: true });
  temporaryRoot = '';
});

describe('release readiness CLI runtime evidence', () => {
  it('selects the newest eligible QA summary even when that evidence is not accepted', async () => {
    temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-release-summary-'));
    const directory = path.join(temporaryRoot, 'output', 'self-stress');
    await fs.mkdir(directory, { recursive: true });
    const olderAccepted = path.join(directory, 'older-summary.json');
    const newestFailed = path.join(directory, 'newest-summary.json');
    await fs.writeFile(
      olderAccepted,
      JSON.stringify({ qaSchemaVersion: 7, total: 100000, accepted: true })
    );
    await fs.writeFile(
      newestFailed,
      JSON.stringify({ qaSchemaVersion: 7, total: 100000, accepted: false })
    );
    const olderTime = new Date('2026-07-26T10:00:00.000Z');
    const newerTime = new Date('2026-07-26T11:00:00.000Z');
    await fs.utimes(olderAccepted, olderTime, olderTime);
    await fs.utimes(newestFailed, newerTime, newerTime);

    const { resolveReleaseQaSummaryPath } = await import('../scripts/runReleaseReadinessAudit.js');

    await expect(resolveReleaseQaSummaryPath('latest', temporaryRoot)).resolves.toBe(newestFailed);
  });

  it('collects bounded runtime evidence and always closes the database handle', async () => {
    const closeDb = vi.fn(async () => undefined);
    const query = healthyAdminQuery();
    const { collectReleaseReadinessRuntimeCompatibility } = await import(
      '../scripts/releaseReadinessRuntimeEvidence.js'
    );
    const runtime = await collectReleaseReadinessRuntimeCompatibility(liveEnv(), {
      loadConfig: async () => ({ config: { SQLITE_DB_PATH: liveEnv().SQLITE_DB_PATH } }),
      loadDatabase: async () => ({ closeDb, query }),
      loadHealth: async () => ({ getSystemHealth: async () => healthyRuntimeHealth() }),
      loadEmbedding: async () => ({
        currentEmbeddingMetadata: () => ({
          embedding_provider: 'transformers',
          embedding_model: 'Xenova/bge-m3',
          embedding_dimensions: 1024,
          embedding_revision: 'a'.repeat(40),
          embedding_signature: 'verified-signature',
          embedding_runtime_identity: 'transformers:test-runtime',
          embedding_artifact_digest: `sha256:${'b'.repeat(64)}`
        })
      })
    });

    expect(runtime).toMatchObject({
      checked: true,
      ok: true,
      database: { status: 'active' },
      admin: {
        checked: true,
        activePrivilegedUsers: 1,
        defaultAdminPresent: false,
        defaultPasswordActive: false
      },
      embedding: {
        revision: 'a'.repeat(40),
        artifactDigest: `sha256:${'b'.repeat(64)}`,
        canaryStatus: 'active',
        databaseCompatible: true
      },
      customerKb: { status: 'active', expectedRecords: 605, activeRecords: 605 }
    });
    expect(closeDb).toHaveBeenCalledOnce();
  });

  it('rejects DB-B runtime health when release evidence explicitly requested DB-A', async () => {
    const closeDb = vi.fn(async () => undefined);
    const loadDatabase = vi.fn(async () => ({ closeDb, query: healthyAdminQuery() }));
    const loadHealth = vi.fn(async () => ({ getSystemHealth: async () => healthyRuntimeHealth() }));
    const { collectReleaseReadinessRuntimeCompatibility } = await import(
      '../scripts/releaseReadinessRuntimeEvidence.js'
    );
    const env = { ...liveEnv(), SQLITE_DB_PATH: 'C:\\data\\db-a.sqlite' };

    const runtime = await collectReleaseReadinessRuntimeCompatibility(env, {
      loadConfig: async () => ({ config: { SQLITE_DB_PATH: 'C:\\data\\db-b.sqlite' } }),
      loadDatabase,
      loadHealth,
      loadEmbedding: async () => ({
        currentEmbeddingMetadata: () => ({
          embedding_provider: 'transformers',
          embedding_model: 'Xenova/bge-m3',
          embedding_dimensions: 1024,
          embedding_revision: 'a'.repeat(40),
          embedding_signature: 'verified-signature'
        })
      })
    });

    expect(runtime).toMatchObject({
      checked: true,
      error: expect.stringContaining('Runtime database path mismatch')
    });
    expect(runtime.error).toContain('db-a.sqlite');
    expect(runtime.error).toContain('db-b.sqlite');
    expect(loadDatabase).not.toHaveBeenCalled();
    expect(loadHealth).not.toHaveBeenCalled();
    expect(closeDb).not.toHaveBeenCalled();
  });

  it('can reach live_ready only with complete runtime and provider-observed channel evidence', async () => {
    const fixtures = await writeAuditFixtures();
    const { runReleaseReadinessAudit } = await import('../scripts/runReleaseReadinessAudit.js');
    const report = await runReleaseReadinessAudit(
      cliArgs(fixtures),
      {
        env: liveEnv(),
        nodeVersion: '24.18.0',
        now: new Date('2026-07-16T12:00:00.000Z'),
        logger: { log: vi.fn() },
        verifyQaEvidence: async () => healthyQaEvidence(),
        collectPreflightEvidence: async () => healthyPreflightEvidence()
      }
    );

    expect(report.checks.filter((check) => check.status === 'fail')).toEqual([]);
    expect(report.accepted).toBe(true);
    expect(report.verdict).toBe('live_ready');
    expect(report.preflightAccepted).toBe(true);
  });

  it('fails closed on clean-looking QA and language JSON without an integrity binding', async () => {
    const fixtures = await writeAuditFixtures();
    const { runReleaseReadinessAudit } = await import('../scripts/runReleaseReadinessAudit.js');
    const report = await runReleaseReadinessAudit(cliArgs(fixtures), {
      env: liveEnv(),
      nodeVersion: '24.18.0',
      now: new Date('2026-07-16T12:00:00.000Z'),
      logger: { log: vi.fn() },
      collectPreflightEvidence: async () => healthyPreflightEvidence()
    });

    expect(report.verdict).toBe('not_ready');
    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'qa.integrity.present', status: 'fail' }),
        expect.objectContaining({ id: 'languages.audit.recomputed_clean', status: 'fail' })
      ])
    );
  });

  it('rejects live readiness when runtime compatibility cannot be proven', async () => {
    const fixtures = await writeAuditFixtures();
    const { runReleaseReadinessAudit } = await import('../scripts/runReleaseReadinessAudit.js');
    const evidence = healthyPreflightEvidence();
    evidence.runtimeCompatibility = { checked: true, error: 'embedding canary unavailable' };
    const report = await runReleaseReadinessAudit(cliArgs(fixtures), {
      env: liveEnv(),
      nodeVersion: '24.18.0',
      now: new Date('2026-07-16T12:00:00.000Z'),
      logger: { log: vi.fn() },
      verifyQaEvidence: async () => healthyQaEvidence(),
      collectPreflightEvidence: async () => evidence
    });

    expect(report.accepted).toBe(false);
    expect(report.verdict).toBe('not_ready');
    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'preflight.runtime.compatibility.probe', status: 'fail' })
      ])
    );
  });
});

function liveEnv() {
  return {
    NODE_ENV: 'production',
    JWT_SECRET: 'this-is-a-long-production-secret-for-release-tests',
    WEB_ORIGIN: 'https://app.sunaar.example',
    PUBLIC_API_ORIGIN: 'https://api.sunaar.example',
    DATABASE_PROVIDER: 'sqlite',
    VECTOR_PROVIDER: 'chroma',
    SQLITE_DB_PATH: 'C:\\data\\sunaar-bot.sqlite',
    UPLOAD_DIR: 'C:\\data\\uploads',
    SITE_MEDIA_DIR: 'C:\\data\\site-media',
    CHROMA_PATH: 'C:\\data\\chroma',
    TRUST_PROXY_HOPS: '1',
    WEBHOOK_RATE_LIMIT_PER_MINUTE: '3000',
    HTTP_REQUEST_TIMEOUT_MS: '30000',
    HTTP_HEADERS_TIMEOUT_MS: '15000',
    HTTP_KEEP_ALIVE_TIMEOUT_MS: '5000',
    SHUTDOWN_GRACE_MS: '35000',
    CHANNEL_SEND_TIMEOUT_MS: '5000',
    CHANNEL_SEND_MAX_ATTEMPTS: '2',
    CHANNEL_SEND_RETRY_DELAY_MS: '250',
    AI_PROVIDER: 'local',
    RAG_ANSWER_MODE: 'deterministic',
    EMBEDDING_PROVIDER: 'transformers',
    AI_EMBEDDING_MODEL: 'Xenova/bge-m3',
    AI_EMBEDDING_REVISION: 'a'.repeat(40),
    AI_EMBEDDING_ARTIFACT_DIGEST: `sha256:${'b'.repeat(64)}`,
    LOCAL_EMBEDDING_DTYPE: 'q4',
    EMBEDDING_DIMENSIONS: '1024',
    WHATSAPP_GRAPH_API_VERSION: 'v20.0',
    META_GRAPH_API_VERSION: 'v20.0',
    WHATSAPP_SEND_MODE: 'cloud',
    WHATSAPP_VERIFY_TOKEN: 'wa-verify',
    WHATSAPP_APP_SECRET: 'wa-secret',
    WHATSAPP_ACCESS_TOKEN: 'wa-access',
    WHATSAPP_PHONE_NUMBER_ID: 'wa-phone',
    META_SEND_MODE: 'cloud',
    META_VERIFY_TOKEN: 'meta-verify',
    META_APP_SECRET: 'meta-secret',
    META_PAGE_ACCESS_TOKEN: 'meta-access'
  };
}

function healthyPreflightEvidence(): ReleaseReadinessPreflightEvidence {
  const env = liveEnv();
  const pathEvidence = (configuredPath: string, kind: 'file' | 'directory') => ({
    checked: true,
    configuredPath,
    resolvedPath: configuredPath,
    kind,
    typeValid: true,
    exists: true,
    readable: true,
    writable: true,
    error: null
  });
  return {
    sqliteIntegrity: {
      checked: true,
      exists: true,
      ok: true,
      quickCheck: 'ok',
      filePath: env.SQLITE_DB_PATH,
      schemaObjectCount: 1,
      migrationCount: 8,
      rootPages: [],
      rootObjects: [],
      error: null
    },
    pathAccess: {
      sqlite: pathEvidence(env.SQLITE_DB_PATH, 'file'),
      uploads: pathEvidence(env.UPLOAD_DIR, 'directory'),
      siteMedia: pathEvidence(env.SITE_MEDIA_DIR, 'directory'),
      chroma: pathEvidence(env.CHROMA_PATH, 'directory')
    },
    runtimeCompatibility: {
      checked: true,
      ok: true,
      database: { status: 'active' },
      admin: {
        checked: true,
        activePrivilegedUsers: 1,
        defaultAdminPresent: false,
        defaultPasswordActive: false
      },
      embedding: {
        provider: 'transformers',
        model: 'Xenova/bge-m3',
        dimensions: 1024,
        revision: 'a'.repeat(40),
        signature: 'verified-signature',
        artifactDigest: `sha256:${'b'.repeat(64)}`,
        vectorPathActive: true,
        canaryStatus: 'active',
        collectionIntegrityOk: true,
        collectionRecoveredFromBackup: false,
        collectionCompatible: true,
        collectionGeneration: 'verified-generation',
        databaseCompatible: true,
        activeVectorCount: 1,
        activeTotalCount: 1,
        activeDatabaseChunkCount: 1,
        orphanVectorCount: 0,
        missingVectorCount: 0,
        staleContentVectorCount: 0
      },
      customerKb: { status: 'active', expectedRecords: 605, activeRecords: 605 },
      goldRate: healthyGoldRate()
    }
  };
}

function healthyQaEvidence(): ReleaseReadinessQaEvidence {
  return {
    verifiedAt: '2026-07-16T12:00:00.000Z',
    integrityPath: path.join(temporaryRoot, 'integrity.json'),
    summarySha256: 'a'.repeat(64),
    sourceFingerprint: 'b'.repeat(64),
    integrityPresent: true,
    integritySchemaValid: true,
    integrityRoundMatches: true,
    integrityQaSchemaMatches: true,
    integrityBindingsMatch: true,
    summaryPathBound: true,
    summaryArtifactValid: true,
    allArtifactsValid: true,
    qaSummaryFresh: true,
    integrityFresh: true,
    languageAuditFresh: true,
    evidenceChronologyValid: true,
    languageSummaryPathMatches: true,
    languageIntegrityPathMatches: true,
    languageRoundMatches: true,
    languageAuditExactMatch: true,
    languageAuditRecomputedAccepted: true,
    independentRegradeVerified: true,
    independentlyRegradedRows: 100_000,
    currentSourceFingerprintMatches: true,
    error: null
  };
}

function healthyRuntimeHealth() {
  return {
    ok: true,
    database: { status: 'active' },
    embedding: {
      vector_path_active: true,
      canary_status: 'active',
      collection_integrity_ok: true,
      collection_recovered_from_backup: false,
      collection_compatible: true,
      collection_generation: 'verified-generation',
      database_compatible: true,
      active_vector_count: 1,
      active_total_count: 1,
      active_database_chunk_count: 1,
      orphan_vector_count: 0,
      missing_vector_count: 0,
      stale_content_vector_count: 0,
      stale_metadata_vector_count: 0
    },
    customer_kb: { status: 'active', expected_records: 605, active_records: 605 },
    gold_rate: {
      status: 'active',
      available: true,
      sane: true,
      fresh: true,
      stale: false,
      sanity_status: 'cached_fresh',
      value_sanity_fail: false,
      rate_22kt_per_g: 6800,
      fetched_at: '2026-07-16T11:59:00.000Z',
      age_ms: 60_000,
      freshness_limit_ms: 900_000
    },
    chat_provider: {
      answer_mode: 'deterministic',
      checked: false,
      status: 'offline',
      provider: 'local',
      model: 'llama3.1',
      latency_ms: 0
    }
  };
}

function healthyAdminQuery() {
  return vi.fn(async (sql: string) => ({
    rows: /COUNT\(\*\)/i.test(sql) ? [{ count: 1 }] : [],
    rowCount: 1
  })) as unknown as typeof import('../db.js').query;
}

function healthyGoldRate() {
  return {
    status: 'active',
    available: true,
    sane: true,
    fresh: true,
    stale: false,
    sanityStatus: 'cached_fresh',
    valueSanityFail: false,
    rate22ktPerGram: 6800,
    fetchedAt: '2026-07-16T11:59:00.000Z',
    ageMs: 60_000,
    freshnessLimitMs: 900_000,
    error: null
  };
}

async function writeAuditFixtures() {
  temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-release-cli-'));
  const qaSummary = path.join(temporaryRoot, 'qa-summary.json');
  const languageAudit = path.join(temporaryRoot, 'language-audit.json');
  const liveEvidence = path.join(temporaryRoot, 'live-evidence.json');
  await fs.writeFile(
    qaSummary,
    JSON.stringify({
      qaSchemaVersion: 7,
      generated_at: '2026-07-16T12:00:00.000Z',
      round: 'release-cli-100k',
      total: 100000,
      completed: 100000,
      pass: 100000,
      bug: 0,
      review: 0,
      accepted: true,
      semanticContracts: { planned: 100000, pass: 100000, missing: 0 },
      independentAudit: {
        accepted: true,
        total: 100000,
        pass: 100000,
        fail: 0,
        violations: 0,
        semanticContractViolations: 0,
        silentAgreementViolations: 0,
        discrimination: { passed: true, known_bad_fixtures: { passed: true } }
      },
      goldEstimateContracts: { planned: 1500, pass: 1500, bug: 0, review: 0 },
      bySuite: Object.fromEntries(
        ['broad_public', 'typo_public', 'multilingual', 'channel_lead', 'regression'].map((name) => [
          name,
          { total: 1, bug: 0, review: 0 }
        ])
      ),
      byCategory: {},
      byLanguage: Object.fromEntries(readyLanguages.map((code) => [code, 1000]))
    })
  );
  await fs.writeFile(
    languageAudit,
    JSON.stringify({
      generatedAt: '2026-07-16T12:00:00.000Z',
      summaryPath: qaSummary,
      answersPath: path.join(temporaryRoot, 'answers.json'),
      integrityPath: path.join(temporaryRoot, 'integrity.json'),
      qaRound: 'release-cli-100k',
      accepted: true,
      minTotalRows: 100000,
      minRowsPerLanguage: 500,
      readyLanguages,
      total: 100000,
      pass: 100000,
      bug: 0,
      review: 0,
      independentlyRegradedRows: 100000,
      checks: [],
      languageEvidence: []
    })
  );
  const channel = {
    webhookVerification: true,
    syntheticInboundProcessed: false,
    providerInboundObserved: true,
    inboundEventId: 'provider-inbound',
    outboundApiAccepted: true,
    providerMessageId: 'provider-outbound',
    deliveryReceiptObserved: true,
    deliveryStatus: 'delivered',
    recipientConfirmed: true,
    detail: 'Provider-observed delivery.'
  };
  await fs.writeFile(
    liveEvidence,
    JSON.stringify({
      schemaVersion: 2,
      provenance: 'provider_observed',
      generatedAt: '2026-07-16T12:00:00.000Z',
      publicApiOrigin: 'https://api.sunaar.example',
      accepted: true,
      channels: { whatsapp: channel, facebook: channel, instagram: channel }
    })
  );
  return { qaSummary, languageAudit, liveEvidence };
}

function cliArgs(fixtures: Awaited<ReturnType<typeof writeAuditFixtures>>) {
  return [
    '--target=live',
    `--qa-summary=${fixtures.qaSummary}`,
    `--language-audit=${fixtures.languageAudit}`,
    `--live-evidence=${fixtures.liveEvidence}`,
    `--out=${path.join(temporaryRoot, 'release.md')}`,
    `--json-out=${path.join(temporaryRoot, 'release.json')}`
  ];
}
