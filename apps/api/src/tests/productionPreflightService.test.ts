import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildProductionPreflightReport,
  inspectProductionPath,
  type ProductionPreflightPathAccess,
  type ProductionRuntimeCompatibilityInput
} from '../services/productionPreflightService.js';

const baseEnv = {
  NODE_ENV: 'production',
  JWT_SECRET: 'this-is-a-long-production-secret-for-tests',
  WEB_ORIGIN: 'https://sunaar.example',
  PUBLIC_API_ORIGIN: 'https://api.sunaar.example',
  DATABASE_PROVIDER: 'sqlite',
  VECTOR_PROVIDER: 'chroma',
  SQLITE_DB_PATH: '/data/sunaar-bot.sqlite',
  UPLOAD_DIR: '/data/uploads',
  SITE_MEDIA_DIR: '/data/site-media',
  CHROMA_PATH: '/data/chroma',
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
  AI_CHAT_MODEL: 'llama3.1',
  EMBEDDING_PROVIDER: 'transformers',
  AI_EMBEDDING_MODEL: 'Xenova/bge-m3',
  AI_EMBEDDING_REVISION: 'main',
  EMBEDDING_DIMENSIONS: '1024',
  WHATSAPP_GRAPH_API_VERSION: 'v20.0',
  META_GRAPH_API_VERSION: 'v20.0',
  WHATSAPP_SEND_MODE: 'dry_run',
  META_SEND_MODE: 'dry_run'
};

function healthyPathAccess(env: typeof baseEnv = baseEnv): ProductionPreflightPathAccess {
  const evidence = (configuredPath: string, resolvedPath: string, kind: 'file' | 'directory') => ({
    checked: true,
    configuredPath,
    resolvedPath,
    kind,
    typeValid: true,
    exists: true,
    readable: true,
    writable: true,
    error: null
  });
  return {
    sqlite: evidence(env.SQLITE_DB_PATH, env.SQLITE_DB_PATH, 'file'),
    uploads: evidence(env.UPLOAD_DIR, env.UPLOAD_DIR, 'directory'),
    siteMedia: evidence(env.SITE_MEDIA_DIR, env.SITE_MEDIA_DIR, 'directory'),
    chroma: evidence(env.CHROMA_PATH, env.CHROMA_PATH, 'directory')
  };
}

function healthyRuntime(
  revision = baseEnv.AI_EMBEDDING_REVISION,
  artifactDigest: string | null = null
): ProductionRuntimeCompatibilityInput {
  return {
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
      revision,
      signature: 'runtime-signature',
      artifactDigest,
      vectorPathActive: true,
      canaryStatus: 'active',
      collectionIntegrityOk: true,
      collectionRecoveredFromBackup: false,
      collectionCompatible: true,
      collectionGeneration: 'test-generation',
      databaseCompatible: true,
      activeVectorCount: 2,
      activeTotalCount: 2,
      activeDatabaseChunkCount: 2,
      orphanVectorCount: 0,
      missingVectorCount: 0,
      staleContentVectorCount: 0
    },
    customerKb: { status: 'active', expectedRecords: 100, activeRecords: 100 },
    goldRate: {
      status: 'active',
      available: true,
      sane: true,
      fresh: true,
      stale: false,
      sanityStatus: 'accepted',
      valueSanityFail: false,
      rate22ktPerGram: 9350,
      fetchedAt: '2026-07-16T00:00:00.000Z',
      ageMs: 1000,
      freshnessLimitMs: 600_000
    }
  };
}

describe('production preflight service', () => {
  it('accepts a safe dry-run production configuration', () => {
    const report = buildProductionPreflightReport({
      target: 'dry_run',
      nodeVersion: '24.18.0',
      env: baseEnv,
      now: new Date('2026-07-14T00:00:00.000Z'),
      sqliteIntegrity: {
        checked: true,
        exists: true,
        ok: true,
        quickCheck: 'ok',
        filePath: '/data/sunaar-bot.sqlite'
      },
      pathAccess: healthyPathAccess(),
      runtimeCompatibility: healthyRuntime()
    });

    expect(report.accepted).toBe(true);
    expect(report.fail).toBe(0);
    expect(report.checks.some((check) => check.id === 'whatsapp.send_mode.dry_run' && check.status === 'pass')).toBe(true);
  });

  it('blocks live go-live when channels are still dry-run and credentials are missing', () => {
    const report = buildProductionPreflightReport({
      target: 'live',
      nodeVersion: '24.18.0',
      env: baseEnv,
      sqliteIntegrity: {
        checked: true,
        exists: true,
        ok: true,
        quickCheck: 'ok',
        filePath: '/data/sunaar-bot.sqlite'
      }
    });

    expect(report.accepted).toBe(false);
    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'whatsapp.send_mode.cloud', status: 'fail' }),
        expect.objectContaining({ id: 'meta.send_mode.cloud', status: 'fail' }),
        expect.objectContaining({ id: 'whatsapp.whatsapp_app_secret.present', status: 'fail' }),
        expect.objectContaining({ id: 'meta.meta_app_secret.present', status: 'fail' })
      ])
    );
  });

  it('blocks release when no privileged admin exists or the historical default password is active', () => {
    const runtime = healthyRuntime();
    runtime.admin = {
      checked: true,
      activePrivilegedUsers: 0,
      defaultAdminPresent: true,
      defaultPasswordActive: true
    };
    const report = buildProductionPreflightReport({
      target: 'dry_run',
      nodeVersion: '24.18.0',
      env: baseEnv,
      sqliteIntegrity: {
        checked: true,
        exists: true,
        ok: true,
        quickCheck: 'ok',
        filePath: '/data/sunaar-bot.sqlite'
      },
      pathAccess: healthyPathAccess(),
      runtimeCompatibility: runtime
    });

    expect(report.accepted).toBe(false);
    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'runtime.admin.active_privileged_user', status: 'fail' }),
        expect.objectContaining({ id: 'runtime.admin.default_password_disabled', status: 'fail' })
      ])
    );
  });

  it('blocks weak Node and JWT production settings', () => {
    const report = buildProductionPreflightReport({
      target: 'live',
      nodeVersion: '20.18.0',
      sqliteIntegrity: {
        checked: true,
        exists: true,
        ok: true,
        quickCheck: 'ok',
        filePath: '/data/sunaar-bot.sqlite'
      },
      env: {
        ...baseEnv,
        JWT_SECRET: 'replace-with-a-long-random-secret',
        WHATSAPP_SEND_MODE: 'cloud',
        META_SEND_MODE: 'cloud'
      }
    });

    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'node.version', status: 'fail' }),
        expect.objectContaining({ id: 'jwt.strong', status: 'fail' })
      ])
    );
  });

  it('blocks a live webhook origin that contains a path or is not HTTPS', () => {
    const report = buildProductionPreflightReport({
      target: 'live',
      nodeVersion: '24.18.0',
      env: { ...baseEnv, PUBLIC_API_ORIGIN: 'http://api.sunaar.example/webhooks' },
      sqliteIntegrity: {
        checked: true,
        exists: true,
        ok: true,
        quickCheck: 'ok',
        filePath: '/data/sunaar-bot.sqlite'
      }
    });

    expect(report.checks).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'api.public_origin.https', status: 'fail' })])
    );
  });

  it('blocks live go-live when Graph API versions are missing or malformed', () => {
    const report = buildProductionPreflightReport({
      target: 'live',
      nodeVersion: '24.18.0',
      env: { ...baseEnv, WHATSAPP_GRAPH_API_VERSION: '', META_GRAPH_API_VERSION: 'latest' },
      sqliteIntegrity: {
        checked: true,
        exists: true,
        ok: true,
        quickCheck: 'ok',
        filePath: '/data/sunaar-bot.sqlite'
      }
    });

    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'whatsapp.graph_api_version.present', status: 'fail' }),
        expect.objectContaining({ id: 'whatsapp.graph_api_version.valid', status: 'fail' }),
        expect.objectContaining({ id: 'meta.graph_api_version.valid', status: 'fail' })
      ])
    );
  });

  it('blocks production when SQLite integrity check fails', () => {
    const report = buildProductionPreflightReport({
      target: 'dry_run',
      nodeVersion: '24.18.0',
      env: baseEnv,
      sqliteIntegrity: {
        checked: true,
        exists: true,
        ok: false,
        quickCheck: 'Tree 25 page 12375 cell 89: Offset 96 out of range',
        filePath: '/data/sunaar-bot.sqlite',
        rootObjects: [{ type: 'index', name: 'sqlite_autoindex_chat_messages_1', table: 'chat_messages', rootpage: 25 }]
      }
    });

    expect(report.accepted).toBe(false);
    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'database.sqlite_integrity.quick_check',
          status: 'fail',
          message: expect.stringContaining('sqlite_autoindex_chat_messages_1')
        })
      ])
    );
  });

  it('blocks unsafe reverse-proxy, webhook-capacity, and timeout settings', () => {
    const report = buildProductionPreflightReport({
      target: 'live',
      nodeVersion: '24.18.0',
      env: {
        ...baseEnv,
        TRUST_PROXY_HOPS: '0',
        WEBHOOK_RATE_LIMIT_PER_MINUTE: '30',
        HTTP_REQUEST_TIMEOUT_MS: '10000',
        HTTP_HEADERS_TIMEOUT_MS: '4000',
        HTTP_KEEP_ALIVE_TIMEOUT_MS: '5000',
        SHUTDOWN_GRACE_MS: '10000'
      },
      sqliteIntegrity: {
        checked: true,
        exists: true,
        ok: true,
        quickCheck: 'ok',
        filePath: '/data/sunaar-bot.sqlite'
      }
    });

    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'http.trust_proxy_hops', status: 'fail' }),
        expect.objectContaining({ id: 'http.webhook_rate_limit.capacity', status: 'fail' }),
        expect.objectContaining({ id: 'http.timeout_order', status: 'fail' }),
        expect.objectContaining({ id: 'http.request_timeout.delivery_budget', status: 'fail' }),
        expect.objectContaining({ id: 'http.shutdown_grace', status: 'fail' })
      ])
    );
  });

  it('blocks unsupported vector providers and QA-only deterministic embeddings in live mode', () => {
    const report = buildProductionPreflightReport({
      target: 'live',
      nodeVersion: '24.18.0',
      env: { ...baseEnv, VECTOR_PROVIDER: 'pgvector', EMBEDDING_PROVIDER: 'deterministic' },
      sqliteIntegrity: {
        checked: true,
        exists: true,
        ok: true,
        quickCheck: 'ok',
        filePath: '/data/sunaar-bot.sqlite'
      }
    });

    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'vector.provider', status: 'fail' }),
        expect.objectContaining({ id: 'embedding.provider.semantic', status: 'fail' })
      ])
    );
  });

  it('requires a key when OpenAI is selected specifically for embeddings', () => {
    const report = buildProductionPreflightReport({
      target: 'dry_run',
      nodeVersion: '24.18.0',
      env: { ...baseEnv, EMBEDDING_PROVIDER: 'openai', AI_API_KEY: '' },
      sqliteIntegrity: {
        checked: true,
        exists: true,
        ok: true,
        quickCheck: 'ok',
        filePath: '/data/sunaar-bot.sqlite'
      }
    });

    expect(report.accepted).toBe(false);
    expect(report.checks).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'embedding.openai.key', status: 'fail' })])
    );
  });

  it('rejects a missing, unreadable, or unwritable vector directory', () => {
    const cases = [
      {
        failedCheck: 'storage.chroma_path.exists',
        chroma: {
          checked: true,
          configuredPath: baseEnv.CHROMA_PATH,
          resolvedPath: baseEnv.CHROMA_PATH,
          kind: 'directory' as const,
          typeValid: false,
          exists: false,
          readable: false,
          writable: false,
          error: 'ENOENT: directory does not exist'
        }
      },
      {
        failedCheck: 'storage.chroma_path.readable',
        chroma: {
          checked: true,
          configuredPath: baseEnv.CHROMA_PATH,
          resolvedPath: baseEnv.CHROMA_PATH,
          kind: 'directory' as const,
          typeValid: true,
          exists: true,
          readable: false,
          writable: true,
          error: 'EACCES: read denied'
        }
      },
      {
        failedCheck: 'storage.chroma_path.writable',
        chroma: {
          checked: true,
          configuredPath: baseEnv.CHROMA_PATH,
          resolvedPath: baseEnv.CHROMA_PATH,
          kind: 'directory' as const,
          typeValid: true,
          exists: true,
          readable: true,
          writable: false,
          error: 'EACCES: write denied'
        }
      }
    ];
    for (const testCase of cases) {
      const report = buildProductionPreflightReport({
        target: 'dry_run',
        nodeVersion: '24.18.0',
        env: baseEnv,
        sqliteIntegrity: { checked: true, exists: true, ok: true, quickCheck: 'ok' },
        pathAccess: { ...healthyPathAccess(), chroma: testCase.chroma },
        runtimeCompatibility: healthyRuntime()
      });

      expect(report.accepted).toBe(false);
      expect(report.checks).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: testCase.failedCheck, status: 'fail' })
        ])
      );
    }
  });

  it('blocks release when Website Admin media is not on readable, writable storage', () => {
    const siteMedia = {
      checked: true,
      configuredPath: baseEnv.SITE_MEDIA_DIR,
      resolvedPath: baseEnv.SITE_MEDIA_DIR,
      kind: 'directory' as const,
      typeValid: true,
      exists: true,
      readable: true,
      writable: false,
      error: 'EACCES: write denied'
    };
    const report = buildProductionPreflightReport({
      target: 'live',
      nodeVersion: '24.18.0',
      env: baseEnv,
      sqliteIntegrity: { checked: true, exists: true, ok: true, quickCheck: 'ok' },
      pathAccess: { ...healthyPathAccess(), siteMedia },
      runtimeCompatibility: healthyRuntime()
    });

    expect(report.accepted).toBe(false);
    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'storage.site_media_dir.writable', status: 'fail' })
      ])
    );
  });

  it('reports a genuinely missing path from the filesystem probe', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-preflight-'));
    try {
      const evidence = await inspectProductionPath({
        configuredPath: '/data/missing-chroma',
        resolvedPath: path.join(root, 'missing-chroma'),
        kind: 'directory'
      });
      expect(evidence).toMatchObject({ checked: true, exists: false, readable: false, writable: false });
      expect(evidence.error).toContain('ENOENT');
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('does not treat a named transformer branch or tag as immutable', () => {
    for (const revision of ['main', 'production', 'v1.2.3']) {
      const report = buildProductionPreflightReport({
        target: 'live',
        nodeVersion: '24.18.0',
        env: { ...baseEnv, AI_EMBEDDING_REVISION: revision },
        sqliteIntegrity: { checked: true, exists: true, ok: true, quickCheck: 'ok' },
        pathAccess: healthyPathAccess(),
        runtimeCompatibility: healthyRuntime(revision)
      });
      expect(report.checks).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: 'embedding.revision.immutable', status: 'fail' })
        ])
      );
    }
  });

  it('accepts complete live runtime evidence with a commit-pinned transformer revision', () => {
    const revision = 'a'.repeat(40);
    const artifactDigest = `sha256:${'b'.repeat(64)}`;
    const env = {
      ...baseEnv,
      AI_EMBEDDING_REVISION: revision,
      AI_EMBEDDING_ARTIFACT_DIGEST: artifactDigest,
      WHATSAPP_SEND_MODE: 'cloud',
      META_SEND_MODE: 'cloud',
      WHATSAPP_VERIFY_TOKEN: 'wa-verify',
      WHATSAPP_APP_SECRET: 'wa-secret',
      WHATSAPP_ACCESS_TOKEN: 'wa-access',
      WHATSAPP_PHONE_NUMBER_ID: 'wa-phone-id',
      META_VERIFY_TOKEN: 'meta-verify',
      META_APP_SECRET: 'meta-secret',
      META_PAGE_ACCESS_TOKEN: 'meta-page-access'
    };
    const report = buildProductionPreflightReport({
      target: 'live',
      nodeVersion: '24.18.0',
      env,
      sqliteIntegrity: { checked: true, exists: true, ok: true, quickCheck: 'ok' },
      pathAccess: healthyPathAccess(),
      runtimeCompatibility: healthyRuntime(revision, artifactDigest)
    });

    expect(report.accepted).toBe(true);
    expect(report.fail).toBe(0);
  });

  it('rejects llm mode with local or credential-incomplete chat providers', () => {
    const cases = [
      {
        env: { ...baseEnv, RAG_ANSWER_MODE: 'llm', AI_PROVIDER: 'local' },
        id: 'chat.provider.supported'
      },
      {
        env: { ...baseEnv, RAG_ANSWER_MODE: 'llm', AI_PROVIDER: 'openai', AI_API_KEY: '' },
        id: 'chat.openai.key'
      },
      {
        env: {
          ...baseEnv,
          RAG_ANSWER_MODE: 'llm',
          AI_PROVIDER: 'gemini',
          AI_CHAT_MODEL: 'gemini-2.5-flash',
          GEMINI_API_KEY: ''
        },
        id: 'chat.gemini.key'
      }
    ];

    for (const testCase of cases) {
      const report = buildProductionPreflightReport({
        target: 'dry_run',
        nodeVersion: '24.18.0',
        env: testCase.env,
        sqliteIntegrity: { checked: true, exists: true, ok: true, quickCheck: 'ok' },
        pathAccess: healthyPathAccess(),
        runtimeCompatibility: healthyRuntime()
      });
      expect(report.accepted).toBe(false);
      expect(report.checks).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: testCase.id, status: 'fail' })])
      );
    }
  });

  it('keeps deterministic local mode valid without claiming LLM network readiness', () => {
    const report = buildProductionPreflightReport({
      target: 'dry_run',
      nodeVersion: '24.18.0',
      env: baseEnv,
      sqliteIntegrity: { checked: true, exists: true, ok: true, quickCheck: 'ok' },
      pathAccess: healthyPathAccess(),
      runtimeCompatibility: healthyRuntime()
    });

    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'chat.runtime_mode', status: 'pass' }),
        expect.objectContaining({ id: 'runtime.chat.offline_mode', status: 'pass' })
      ])
    );
    expect(report.accepted).toBe(true);
  });

  it('requires a real matching chat-provider canary for LLM runtime preflight', () => {
    const env = {
      ...baseEnv,
      RAG_ANSWER_MODE: 'llm',
      AI_PROVIDER: 'openai',
      AI_CHAT_MODEL: 'gpt-test',
      AI_API_KEY: 'configured-key'
    };
    const missing = buildProductionPreflightReport({
      target: 'live',
      nodeVersion: '24.18.0',
      env,
      sqliteIntegrity: { checked: true, exists: true, ok: true, quickCheck: 'ok' },
      pathAccess: healthyPathAccess(),
      runtimeCompatibility: healthyRuntime()
    });

    expect(missing.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'runtime.chat.canary_checked', status: 'fail' }),
        expect.objectContaining({ id: 'runtime.chat.canary_active', status: 'fail' })
      ])
    );

    const active = buildProductionPreflightReport({
      target: 'live',
      nodeVersion: '24.18.0',
      env,
      sqliteIntegrity: { checked: true, exists: true, ok: true, quickCheck: 'ok' },
      pathAccess: healthyPathAccess(),
      runtimeCompatibility: {
        ...healthyRuntime(),
        chatProvider: {
          answerMode: 'llm',
          checked: true,
          status: 'active',
          provider: 'openai',
          model: 'gpt-test',
          latencyMs: 42
        }
      }
    });

    expect(active.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'runtime.chat.canary_checked', status: 'pass' }),
        expect.objectContaining({ id: 'runtime.chat.provider_match', status: 'pass' }),
        expect.objectContaining({ id: 'runtime.chat.model_match', status: 'pass' }),
        expect.objectContaining({ id: 'runtime.chat.canary_active', status: 'pass' })
      ])
    );
  });

  it('fails runtime preflight when the configured chat provider is unreachable', () => {
    const runtime = healthyRuntime();
    runtime.ok = false;
    runtime.chatProvider = {
      answerMode: 'llm',
      checked: true,
      status: 'failed',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      latencyMs: 10_000,
      error: 'Gemini chat provider timed out after 10000ms'
    };
    const report = buildProductionPreflightReport({
      target: 'live',
      nodeVersion: '24.18.0',
      env: {
        ...baseEnv,
        RAG_ANSWER_MODE: 'llm',
        AI_PROVIDER: 'gemini',
        AI_CHAT_MODEL: 'gemini-2.5-flash',
        GEMINI_API_KEY: 'configured-key'
      },
      sqliteIntegrity: { checked: true, exists: true, ok: true, quickCheck: 'ok' },
      pathAccess: healthyPathAccess(),
      runtimeCompatibility: runtime
    });

    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'runtime.chat.canary_active',
          status: 'fail',
          message: expect.stringContaining('timed out')
        })
      ])
    );
  });

  it.each([
    ['available', { available: false }],
    ['sane', { sane: false, valueSanityFail: true, sanityStatus: 'band_rejected' }],
    ['fresh', { fresh: false, stale: true, ageMs: 700_000 }]
  ])('blocks live preflight when gold-rate %s evidence fails', (check, override) => {
    const runtime = healthyRuntime();
    runtime.ok = false;
    runtime.goldRate = { ...runtime.goldRate, ...override };
    const report = buildProductionPreflightReport({
      target: 'live',
      nodeVersion: '24.18.0',
      env: baseEnv,
      sqliteIntegrity: { checked: true, exists: true, ok: true, quickCheck: 'ok' },
      pathAccess: healthyPathAccess(),
      runtimeCompatibility: runtime
    });

    expect(report.checks).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: `runtime.gold_rate.${check}`, status: 'fail' })])
    );
  });

  it('keeps missing gold rate explicit but non-fabricated in dry-run', () => {
    const runtime = healthyRuntime();
    runtime.ok = false;
    runtime.goldRate = {
      status: 'failed',
      available: false,
      sane: false,
      fresh: false,
      stale: true,
      sanityStatus: 'not_available',
      valueSanityFail: false,
      rate22ktPerGram: null,
      fetchedAt: null,
      ageMs: null,
      freshnessLimitMs: 600_000
    };
    const report = buildProductionPreflightReport({
      target: 'dry_run',
      nodeVersion: '24.18.0',
      env: baseEnv,
      sqliteIntegrity: { checked: true, exists: true, ok: true, quickCheck: 'ok' },
      pathAccess: healthyPathAccess(),
      runtimeCompatibility: runtime
    });

    expect(report.accepted).toBe(true);
    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'runtime.compatibility.overall', status: 'warn' }),
        expect.objectContaining({
          id: 'runtime.gold_rate.available',
          status: 'warn',
          message: expect.stringContaining('does not inject a fake rate')
        }),
        expect.objectContaining({ id: 'runtime.gold_rate.sane', status: 'warn' }),
        expect.objectContaining({ id: 'runtime.gold_rate.fresh', status: 'warn' })
      ])
    );
  });
});
