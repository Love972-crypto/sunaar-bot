import { describe, expect, it } from 'vitest';
import type { LanguageReadinessAuditReport, TodayQaSummary } from '../services/languageReadinessAuditService.js';
import { buildProductionPreflightReport } from '../services/productionPreflightService.js';
import {
  buildReleaseReadinessAuditReport,
  renderReleaseReadinessAuditMarkdown,
  type ReleaseReadinessQaEvidence
} from '../services/releaseReadinessAuditService.js';

const readyLanguages = [
  'en',
  'hi',
  'hinglish',
  'pa',
  'gu',
  'mr',
  'bn',
  'as',
  'or',
  'ne',
  'mai',
  'ks',
  'sd',
  'mni',
  'sat',
  'brx',
  'doi',
  'kok',
  'sa',
  'ta',
  'te',
  'kn',
  'ml',
  'ur'
] as const;

describe('release readiness audit service', () => {
  it('accepts clean dry-run evidence and marks live go-live as not claimed', () => {
    const report = buildReleaseReadinessAuditReport({
      target: 'dry_run',
      qaSummaryPath: '/tmp/qa-summary.json',
      languageAuditPath: '/tmp/language-audit.json',
      qaSummary: cleanQaSummary(),
      languageAudit: cleanLanguageAudit(),
      qaEvidence: cleanQaEvidence(),
      preflight: cleanPreflight('dry_run'),
      now: new Date('2026-07-15T00:00:00.000Z')
    });

    expect(report.checks.filter((check) => check.status === 'fail')).toEqual([]);
    expect(report.accepted).toBe(true);
    expect(report.verdict).toBe('code_ready_dry_run');
    expect(report.checks).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'live_channels.not_claimed', status: 'warn' })]));
    expect(renderReleaseReadinessAuditMarkdown(report)).toContain('Verdict: code_ready_dry_run');
  });

  it('rejects an older QA schema even when its synthetic count says 100k pass', () => {
    const qaSummary = cleanQaSummary();
    qaSummary.qaSchemaVersion = 5;

    const report = buildReleaseReadinessAuditReport({
      target: 'dry_run',
      qaSummaryPath: '/tmp/qa-summary.json',
      languageAuditPath: '/tmp/language-audit.json',
      qaSummary,
      languageAudit: cleanLanguageAudit(),
      qaEvidence: cleanQaEvidence(),
      preflight: cleanPreflight('dry_run')
    });

    expect(report.accepted).toBe(false);
    expect(report.checks).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'qa.schema', status: 'fail' })]));
  });

  it('rejects 100k evidence that has no independent gold-estimate contracts', () => {
    const qaSummary = cleanQaSummary();
    qaSummary.goldEstimateContracts = undefined;

    const report = buildReleaseReadinessAuditReport({
      target: 'dry_run',
      qaSummaryPath: '/tmp/qa-summary.json',
      languageAuditPath: '/tmp/language-audit.json',
      qaSummary,
      languageAudit: cleanLanguageAudit(),
      qaEvidence: cleanQaEvidence(),
      preflight: cleanPreflight('dry_run')
    });

    expect(report.accepted).toBe(false);
    expect(report.checks).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'qa.answer_contracts.gold_estimate', status: 'fail' })])
    );
  });

  it('fails when language audit is not accepted', () => {
    const languageAudit = cleanLanguageAudit();
    languageAudit.accepted = false;
    languageAudit.review = 1;

    const report = buildReleaseReadinessAuditReport({
      target: 'dry_run',
      qaSummaryPath: '/tmp/qa-summary.json',
      languageAuditPath: '/tmp/language-audit.json',
      qaSummary: cleanQaSummary(),
      languageAudit,
      qaEvidence: cleanQaEvidence(),
      preflight: cleanPreflight('dry_run')
    });

    expect(report.accepted).toBe(false);
    expect(report.verdict).toBe('not_ready');
    expect(report.checks).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'languages.audit.clean', status: 'fail' })]));
  });

  it('fails when preflight rejects the configured database', () => {
    const preflight = buildProductionPreflightReport({
      target: 'dry_run',
      nodeVersion: '24.18.0',
      env: cleanEnv(),
      sqliteIntegrity: {
        checked: true,
        exists: true,
        ok: false,
        quickCheck: 'Tree 25 page 12375 cell 89: Offset 96 out of range',
        rootObjects: [{ type: 'index', name: 'sqlite_autoindex_chat_messages_1', table: 'chat_messages', rootpage: 25 }]
      }
    });

    const report = buildReleaseReadinessAuditReport({
      target: 'dry_run',
      qaSummaryPath: '/tmp/qa-summary.json',
      languageAuditPath: '/tmp/language-audit.json',
      qaSummary: cleanQaSummary(),
      languageAudit: cleanLanguageAudit(),
      qaEvidence: cleanQaEvidence(),
      preflight
    });

    expect(report.accepted).toBe(false);
    expect(report.verdict).toBe('not_ready');
    expect(report.checks).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'preflight.accepted', status: 'fail' })]));
    expect(report.checks).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'preflight.database.sqlite_integrity.quick_check', status: 'fail' })])
    );
  });

  it('does not claim live readiness without fresh live channel E2E evidence', () => {
    const now = new Date('2026-07-15T08:00:00.000Z');
    const report = buildReleaseReadinessAuditReport({
      target: 'live',
      qaSummaryPath: '/tmp/qa-summary.json',
      languageAuditPath: '/tmp/language-audit.json',
      qaSummary: cleanQaSummary(),
      languageAudit: cleanLanguageAudit(),
      qaEvidence: cleanQaEvidence(),
      preflight: cleanPreflight('live'),
      publicApiOrigin: 'https://api.sunaar.example',
      liveEvidence: null,
      now
    });

    expect(report.accepted).toBe(false);
    expect(report.checks).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'live_channels.evidence.present', status: 'fail' })])
    );
  });

  it('accepts live readiness only with current origin-matched evidence for all three channels', () => {
    const now = new Date('2026-07-15T08:00:00.000Z');
    const report = buildReleaseReadinessAuditReport({
      target: 'live',
      qaSummaryPath: '/tmp/qa-summary.json',
      languageAuditPath: '/tmp/language-audit.json',
      qaSummary: cleanQaSummary(),
      languageAudit: cleanLanguageAudit(),
      qaEvidence: cleanQaEvidence(),
      preflight: cleanPreflight('live'),
      publicApiOrigin: 'https://api.sunaar.example',
      liveEvidencePath: '/tmp/live-evidence.json',
      liveEvidence: cleanLiveEvidence(),
      now
    });

    expect(report.accepted).toBe(true);
    expect(report.verdict).toBe('live_ready');
  });

  it('rejects synthetic channel probes even when endpoint and provider API calls succeeded', () => {
    const now = new Date('2026-07-15T08:00:00.000Z');
    const liveEvidence = cleanLiveEvidence();
    liveEvidence.provenance = 'synthetic_probe';
    liveEvidence.accepted = false;
    for (const channel of Object.values(liveEvidence.channels)) {
      channel.syntheticInboundProcessed = true;
      channel.providerInboundObserved = false;
      channel.deliveryReceiptObserved = false;
      channel.recipientConfirmed = false;
    }

    const report = buildReleaseReadinessAuditReport({
      target: 'live',
      qaSummaryPath: '/tmp/qa-summary.json',
      languageAuditPath: '/tmp/language-audit.json',
      qaSummary: cleanQaSummary(),
      languageAudit: cleanLanguageAudit(),
      qaEvidence: cleanQaEvidence(),
      preflight: cleanPreflight('live'),
      publicApiOrigin: 'https://api.sunaar.example',
      liveEvidence,
      now
    });

    expect(report.accepted).toBe(false);
    expect(report.checks).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'live_channels.evidence.provenance', status: 'fail' })])
    );
  });

  it('rejects stale or unbound QA and language evidence despite clean claimed totals', () => {
    const qaEvidence = cleanQaEvidence();
    qaEvidence.qaSummaryFresh = false;
    qaEvidence.languageAuditFresh = false;
    qaEvidence.languageSummaryPathMatches = false;
    qaEvidence.languageAuditExactMatch = false;

    const report = buildReleaseReadinessAuditReport({
      target: 'dry_run',
      qaSummaryPath: '/tmp/qa-summary.json',
      languageAuditPath: '/tmp/language-audit.json',
      qaSummary: cleanQaSummary(),
      languageAudit: cleanLanguageAudit(),
      qaEvidence,
      preflight: cleanPreflight('dry_run')
    });

    expect(report.verdict).toBe('not_ready');
    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'qa.evidence.fresh', status: 'fail' }),
        expect.objectContaining({ id: 'languages.audit.qa_summary_binding', status: 'fail' }),
        expect.objectContaining({ id: 'languages.audit.recomputed_match', status: 'fail' })
      ])
    );
  });

  it('rejects incomplete independent regrade evidence', () => {
    const qaEvidence = cleanQaEvidence();
    qaEvidence.independentRegradeVerified = false;
    qaEvidence.independentlyRegradedRows = 99_999;

    const report = buildReleaseReadinessAuditReport({
      target: 'dry_run',
      qaSummaryPath: '/tmp/qa-summary.json',
      languageAuditPath: '/tmp/language-audit.json',
      qaSummary: cleanQaSummary(),
      languageAudit: cleanLanguageAudit(),
      qaEvidence,
      preflight: cleanPreflight('dry_run')
    });

    expect(report.verdict).toBe('not_ready');
    expect(report.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'languages.audit.independent_regrade', status: 'fail' })
      ])
    );
  });
});

function cleanQaSummary(): TodayQaSummary {
  return {
    qaSchemaVersion: 7,
    generated_at: '2026-07-15T00:00:00.000Z',
    round: 'unit-100k',
    total: 100_000,
    completed: 100_000,
    pass: 100_000,
    bug: 0,
    review: 0,
    accepted: true,
    semanticContracts: { planned: 100_000, pass: 100_000, missing: 0 },
    independentAudit: {
      accepted: true,
      total: 100_000,
      pass: 100_000,
      fail: 0,
      violations: 0,
      semanticContractViolations: 0,
      silentAgreementViolations: 0,
      discrimination: { passed: true, known_bad_fixtures: { passed: true } }
    },
    goldEstimateContracts: { planned: 1_500, pass: 1_500, bug: 0, review: 0 },
    bySuite: {
      broad_public: { total: 50_000, bug: 0, review: 0 },
      typo_public: { total: 20_000, bug: 0, review: 0 },
      multilingual: { total: 15_000, bug: 0, review: 0 },
      channel_lead: { total: 10_000, bug: 0, review: 0 },
      regression: { total: 5_000, bug: 0, review: 0 }
    },
    byCategory: {},
    byLanguage: Object.fromEntries(readyLanguages.map((code) => [code, 1000]))
  };
}

function cleanQaEvidence(): ReleaseReadinessQaEvidence {
  return {
    verifiedAt: '2026-07-15T00:00:00.000Z',
    integrityPath: '/tmp/qa-integrity.json',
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

function cleanLanguageAudit(): LanguageReadinessAuditReport {
  return {
    generatedAt: '2026-07-15T00:00:00.000Z',
    summaryPath: '/tmp/qa-summary.json',
    answersPath: '/tmp/qa-answers.json',
    integrityPath: '/tmp/qa-integrity.json',
    qaRound: 'unit-100k',
    accepted: true,
    minTotalRows: 100_000,
    minRowsPerLanguage: 500,
    readyLanguages: [...readyLanguages],
    total: 100_000,
    pass: 100_000,
    bug: 0,
    review: 0,
    independentlyRegradedRows: 100_000,
    checks: [],
    languageEvidence: []
  };
}

function cleanPreflight(target: 'dry_run' | 'live') {
  const env = target === 'live' ? cleanLiveEnv() : cleanEnv();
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
  return buildProductionPreflightReport({
    target,
    nodeVersion: '24.18.0',
    env,
    sqliteIntegrity: {
      checked: true,
      exists: true,
      ok: true,
      quickCheck: 'ok',
      filePath: '/data/sunaar-bot.sqlite'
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
        provider: env.EMBEDDING_PROVIDER,
        model: env.AI_EMBEDDING_MODEL,
        dimensions: Number(env.EMBEDDING_DIMENSIONS),
        revision: env.AI_EMBEDDING_REVISION,
        signature: 'runtime-signature',
        artifactDigest: env.AI_EMBEDDING_ARTIFACT_DIGEST,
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
      customerKb: { status: 'active', expectedRecords: 605, activeRecords: 605 },
      goldRate: healthyGoldRate()
    }
  });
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
    fetchedAt: '2026-07-15T07:59:00.000Z',
    ageMs: 60_000,
    freshnessLimitMs: 900_000,
    error: null
  };
}

function cleanLiveEnv() {
  return {
    ...cleanEnv(),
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

function cleanLiveEvidence() {
  const cleanChannel = {
    webhookVerification: true,
    syntheticInboundProcessed: false,
    providerInboundObserved: true,
    inboundEventId: 'provider-inbound-1',
    outboundApiAccepted: true,
    providerMessageId: 'provider-outbound-1',
    deliveryReceiptObserved: true,
    deliveryStatus: 'delivered' as const,
    recipientConfirmed: true,
    detail: 'Provider-observed delivered event.'
  };
  return {
    schemaVersion: 2 as const,
    provenance: 'provider_observed' as 'provider_observed' | 'synthetic_probe',
    generatedAt: '2026-07-15T08:00:00.000Z',
    publicApiOrigin: 'https://api.sunaar.example',
    accepted: true,
    channels: {
      whatsapp: { ...cleanChannel },
      facebook: { ...cleanChannel },
      instagram: { ...cleanChannel }
    }
  };
}

function cleanEnv() {
  return {
    NODE_ENV: 'production',
    JWT_SECRET: 'this-is-a-long-production-secret-for-tests',
    WEB_ORIGIN: 'https://sunaar.example',
    PUBLIC_API_ORIGIN: 'https://api.sunaar.example',
    DATABASE_PROVIDER: 'sqlite',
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
    VECTOR_PROVIDER: 'chroma',
    EMBEDDING_PROVIDER: 'transformers',
    AI_EMBEDDING_MODEL: 'Xenova/bge-m3',
    AI_EMBEDDING_REVISION: 'a'.repeat(40),
    AI_EMBEDDING_ARTIFACT_DIGEST: `sha256:${'b'.repeat(64)}`,
    EMBEDDING_DIMENSIONS: '1024',
    WHATSAPP_GRAPH_API_VERSION: 'v20.0',
    META_GRAPH_API_VERSION: 'v20.0',
    WHATSAPP_SEND_MODE: 'dry_run',
    META_SEND_MODE: 'dry_run'
  };
}
