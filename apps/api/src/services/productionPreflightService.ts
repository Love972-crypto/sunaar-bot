import { randomUUID } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

export type ProductionPreflightTarget = 'dry_run' | 'live';
export type ProductionPreflightStatus = 'pass' | 'warn' | 'fail';

export type ProductionPreflightCheck = {
  id: string;
  status: ProductionPreflightStatus;
  message: string;
  detail?: string;
};

export type ProductionPreflightReport = {
  generated_at: string;
  target: ProductionPreflightTarget;
  accepted: boolean;
  fail: number;
  warn: number;
  pass: number;
  checks: ProductionPreflightCheck[];
};

export type ProductionPathKind = 'file' | 'directory';

export type ProductionPathAccessInput = {
  checked: boolean;
  configuredPath: string;
  resolvedPath: string;
  kind: ProductionPathKind;
  typeValid: boolean;
  exists: boolean;
  readable: boolean;
  writable: boolean;
  error?: string | null;
};

export type ProductionRuntimeCompatibilityInput = {
  checked: boolean;
  ok?: boolean;
  error?: string | null;
  database?: {
    status?: string;
  };
  admin?: {
    checked: boolean;
    activePrivilegedUsers?: number;
    defaultAdminPresent?: boolean;
    defaultPasswordActive?: boolean;
    error?: string | null;
  };
  embedding?: {
    provider?: string;
    model?: string;
    dimensions?: number;
    revision?: string | null;
    signature?: string | null;
    artifactDigest?: string | null;
    runtimeIdentity?: string | null;
    vectorPathActive?: boolean;
    canaryStatus?: string;
    canaryError?: string | null;
    collectionIntegrityOk?: boolean;
    collectionRecoveredFromBackup?: boolean;
    collectionIntegrityError?: string | null;
    collectionCompatible?: boolean;
    collectionGeneration?: string | null;
    databaseCompatible?: boolean;
    activeVectorCount?: number;
    activeTotalCount?: number;
    activeDatabaseChunkCount?: number;
    orphanVectorCount?: number;
    missingVectorCount?: number;
    staleContentVectorCount?: number;
    staleMetadataVectorCount?: number;
  };
  customerKb?: {
    status?: string;
    expectedRecords?: number;
    activeRecords?: number;
  };
  chatProvider?: {
    answerMode?: string;
    checked?: boolean;
    status?: string;
    provider?: string;
    model?: string;
    latencyMs?: number;
    checkedAt?: string | null;
    error?: string | null;
  };
  goldRate?: {
    status?: string;
    available?: boolean;
    sane?: boolean;
    fresh?: boolean;
    stale?: boolean;
    sanityStatus?: string;
    valueSanityFail?: boolean;
    rate22ktPerGram?: number | null;
    fetchedAt?: string | null;
    ageMs?: number | null;
    freshnessLimitMs?: number;
    error?: string | null;
  };
};

export type ProductionPreflightPathAccess = {
  sqlite?: ProductionPathAccessInput | null;
  uploads?: ProductionPathAccessInput | null;
  siteMedia?: ProductionPathAccessInput | null;
  chroma?: ProductionPathAccessInput | null;
};

type BuildOptions = {
  target?: ProductionPreflightTarget;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
  nodeVersion?: string;
  now?: Date;
  sqliteIntegrity?: ProductionSqliteIntegrityInput | null;
  pathAccess?: ProductionPreflightPathAccess;
  runtimeCompatibility?: ProductionRuntimeCompatibilityInput | null;
};

type ProductionSqliteIntegrityInput = {
  checked: boolean;
  filePath?: string;
  exists?: boolean;
  ok?: boolean;
  quickCheck?: string | null;
  error?: string | null;
  rootObjects?: Array<{ type: string; name: string; table: string; rootpage: number }>;
};

const weakJwtSecrets = new Set([
  'development-secret-change-before-production',
  'replace-with-a-long-random-secret',
  'dev-secret-change-me'
]);

export function buildProductionPreflightReport(options: BuildOptions = {}): ProductionPreflightReport {
  const env = options.env ?? process.env;
  const target = options.target ?? 'live';
  const checks: ProductionPreflightCheck[] = [];
  const nodeVersion = options.nodeVersion ?? process.versions.node;

  add(checks, nodeMajor(nodeVersion) >= 24, {
    id: 'node.version',
    pass: `Node ${nodeVersion} supports this build.`,
    fail: `Node ${nodeVersion} is too old. Use Node 24 or newer because the API uses node:sqlite.`
  });

  add(checks, env.NODE_ENV === 'production', {
    id: 'node.env',
    pass: 'NODE_ENV is production.',
    fail: `NODE_ENV must be production for release preflight; current value is ${display(env.NODE_ENV)}.`
  });

  const jwtSecret = env.JWT_SECRET ?? '';
  add(checks, Boolean(jwtSecret), {
    id: 'jwt.present',
    pass: 'JWT_SECRET is set.',
    fail: 'JWT_SECRET is missing.'
  });
  add(checks, jwtSecret.length >= 32 && !weakJwtSecrets.has(jwtSecret), {
    id: 'jwt.strong',
    pass: 'JWT_SECRET is not one of the known weak development secrets.',
    fail: 'JWT_SECRET must be at least 32 characters and not a known development placeholder.'
  });

  const webOrigin = env.WEB_ORIGIN ?? '';
  add(checks, Boolean(webOrigin), {
    id: 'web.origin.present',
    pass: 'WEB_ORIGIN is set.',
    fail: 'WEB_ORIGIN is missing.'
  });
  if (target === 'live') {
    add(checks, isHttpsUrl(webOrigin), {
      id: 'web.origin.https',
      pass: 'WEB_ORIGIN uses HTTPS.',
      fail: `WEB_ORIGIN must be HTTPS for live browser CORS; current value is ${display(webOrigin)}.`
    });
  } else {
    addStatus(checks, isHttpsUrl(webOrigin) ? 'pass' : 'warn', {
      id: 'web.origin.https',
      message: isHttpsUrl(webOrigin)
        ? 'WEB_ORIGIN uses HTTPS.'
        : 'WEB_ORIGIN is not HTTPS; acceptable for dry-run only.'
    });
  }

  const publicApiOrigin = env.PUBLIC_API_ORIGIN ?? '';
  add(checks, Boolean(publicApiOrigin), {
    id: 'api.public_origin.present',
    pass: 'PUBLIC_API_ORIGIN is set.',
    fail: 'PUBLIC_API_ORIGIN is missing; Meta cannot reach the webhook routes.'
  });
  if (target === 'live') {
    add(checks, isHttpsOrigin(publicApiOrigin), {
      id: 'api.public_origin.https',
      pass: 'PUBLIC_API_ORIGIN is a clean HTTPS origin for live webhooks.',
      fail: `PUBLIC_API_ORIGIN must be a clean HTTPS origin without credentials, path, query, or fragment; current value is ${display(publicApiOrigin)}.`
    });
  } else {
    addStatus(checks, isHttpsOrigin(publicApiOrigin) ? 'pass' : 'warn', {
      id: 'api.public_origin.https',
      message: isHttpsOrigin(publicApiOrigin)
        ? 'PUBLIC_API_ORIGIN is a clean HTTPS origin.'
        : 'PUBLIC_API_ORIGIN is not a clean HTTPS origin; acceptable for dry-run only.'
    });
  }

  add(checks, (env.DATABASE_PROVIDER ?? 'sqlite') === 'sqlite', {
    id: 'database.provider',
    pass: 'DATABASE_PROVIDER is sqlite, matching the current implementation.',
    fail: `DATABASE_PROVIDER must be sqlite in this build; current value is ${display(env.DATABASE_PROVIDER)}.`
  });
  add(checks, (env.VECTOR_PROVIDER ?? 'chroma') === 'chroma', {
    id: 'vector.provider',
    pass: 'VECTOR_PROVIDER is chroma, matching the current local JSON vector implementation.',
    fail: `VECTOR_PROVIDER must be chroma in this build; current value is ${display(env.VECTOR_PROVIDER)}.`
  });
  checkDurablePath(
    checks,
    target,
    'database.sqlite_path',
    'SQLITE_DB_PATH',
    env.SQLITE_DB_PATH,
    'file',
    options.pathAccess?.sqlite
  );
  checkSqliteIntegrity(checks, target, options.sqliteIntegrity);
  checkDurablePath(
    checks,
    target,
    'storage.upload_dir',
    'UPLOAD_DIR',
    env.UPLOAD_DIR,
    'directory',
    options.pathAccess?.uploads
  );
  checkDurablePath(
    checks,
    target,
    'storage.site_media_dir',
    'SITE_MEDIA_DIR',
    env.SITE_MEDIA_DIR,
    'directory',
    options.pathAccess?.siteMedia
  );
  checkDurablePath(
    checks,
    target,
    'storage.chroma_path',
    'CHROMA_PATH',
    env.CHROMA_PATH,
    'directory',
    options.pathAccess?.chroma
  );

  const trustProxyHops = numberValue(env.TRUST_PROXY_HOPS, 0);
  addStatus(checks, target === 'live' && trustProxyHops < 1 ? 'fail' : trustProxyHops >= 1 ? 'pass' : 'warn', {
    id: 'http.trust_proxy_hops',
    message:
      target === 'live' && trustProxyHops < 1
        ? 'TRUST_PROXY_HOPS must match the production reverse-proxy hop count so rate limits use the real client IP.'
        : trustProxyHops >= 1
          ? `TRUST_PROXY_HOPS is ${trustProxyHops}.`
          : 'TRUST_PROXY_HOPS is 0; acceptable for direct local dry-run only.'
  });

  const webhookLimit = numberValue(env.WEBHOOK_RATE_LIMIT_PER_MINUTE, 3000);
  add(checks, webhookLimit >= 300, {
    id: 'http.webhook_rate_limit.capacity',
    pass: `Webhook rate limit capacity is ${webhookLimit}/minute.`,
    fail: `WEBHOOK_RATE_LIMIT_PER_MINUTE=${webhookLimit} is too low for provider-shared webhook traffic; use at least 300.`
  });

  const requestTimeoutMs = numberValue(env.HTTP_REQUEST_TIMEOUT_MS, 30_000);
  const headersTimeoutMs = numberValue(env.HTTP_HEADERS_TIMEOUT_MS, 15_000);
  const keepAliveTimeoutMs = numberValue(env.HTTP_KEEP_ALIVE_TIMEOUT_MS, 5000);
  const shutdownGraceMs = numberValue(env.SHUTDOWN_GRACE_MS, 35_000);
  const channelTimeoutMs = numberValue(env.CHANNEL_SEND_TIMEOUT_MS, 5000);
  const channelAttempts = numberValue(env.CHANNEL_SEND_MAX_ATTEMPTS, 2);
  const channelRetryDelayMs = numberValue(env.CHANNEL_SEND_RETRY_DELAY_MS, 250);
  const deliveryBudgetMs = channelTimeoutMs * channelAttempts + channelRetryDelayMs * Math.max(0, channelAttempts - 1);

  add(checks, headersTimeoutMs >= keepAliveTimeoutMs && headersTimeoutMs <= requestTimeoutMs, {
    id: 'http.timeout_order',
    pass: 'HTTP header, keep-alive, and request timeouts are ordered safely.',
    fail: `Timeout order is unsafe: keepAlive=${keepAliveTimeoutMs}, headers=${headersTimeoutMs}, request=${requestTimeoutMs}.`
  });
  add(checks, requestTimeoutMs >= deliveryBudgetMs + 5000, {
    id: 'http.request_timeout.delivery_budget',
    pass: `HTTP request timeout ${requestTimeoutMs}ms covers the ${deliveryBudgetMs}ms channel delivery budget.`,
    fail: `HTTP_REQUEST_TIMEOUT_MS=${requestTimeoutMs} must exceed the channel delivery budget ${deliveryBudgetMs}ms by at least 5000ms.`
  });
  add(checks, shutdownGraceMs >= requestTimeoutMs + 5000, {
    id: 'http.shutdown_grace',
    pass: `Shutdown grace ${shutdownGraceMs}ms covers the request timeout.`,
    fail: `SHUTDOWN_GRACE_MS=${shutdownGraceMs} must be at least HTTP_REQUEST_TIMEOUT_MS + 5000ms.`
  });

  const qaOffline = env.SUNAAR_QA_OFFLINE === '1';
  addStatus(checks, target === 'live' && qaOffline ? 'fail' : qaOffline ? 'warn' : 'pass', {
    id: 'qa.offline',
    message:
      target === 'live' && qaOffline
        ? 'SUNAAR_QA_OFFLINE=1 forces dry-run sends and must be unset for live go-live.'
        : qaOffline
          ? 'SUNAAR_QA_OFFLINE=1 is set; safe for QA dry-run only.'
          : 'SUNAAR_QA_OFFLINE is not forcing offline sends.'
  });

  checkChatProvider(checks, env);
  checkEmbeddingProvider(checks, target, env);
  checkRuntimeCompatibility(checks, target, env, options.runtimeCompatibility);
  checkChannel(checks, target, {
    channel: 'whatsapp',
    sendMode: env.WHATSAPP_SEND_MODE ?? 'dry_run',
    graphVersionName: 'WHATSAPP_GRAPH_API_VERSION',
    graphVersion: env.WHATSAPP_GRAPH_API_VERSION,
    required: [
      ['WHATSAPP_VERIFY_TOKEN', env.WHATSAPP_VERIFY_TOKEN],
      ['WHATSAPP_APP_SECRET', env.WHATSAPP_APP_SECRET],
      ['WHATSAPP_ACCESS_TOKEN', env.WHATSAPP_ACCESS_TOKEN],
      ['WHATSAPP_PHONE_NUMBER_ID', env.WHATSAPP_PHONE_NUMBER_ID]
    ]
  });
  checkChannel(checks, target, {
    channel: 'meta',
    sendMode: env.META_SEND_MODE ?? 'dry_run',
    graphVersionName: 'META_GRAPH_API_VERSION',
    graphVersion: env.META_GRAPH_API_VERSION,
    required: [
      ['META_VERIFY_TOKEN', env.META_VERIFY_TOKEN],
      ['META_APP_SECRET', env.META_APP_SECRET],
      ['META_PAGE_ACCESS_TOKEN', env.META_PAGE_ACCESS_TOKEN]
    ]
  });

  const counts = checks.reduce(
    (acc, check) => {
      acc[check.status] += 1;
      return acc;
    },
    { pass: 0, warn: 0, fail: 0 }
  );

  return {
    generated_at: (options.now ?? new Date()).toISOString(),
    target,
    accepted: counts.fail === 0,
    fail: counts.fail,
    warn: counts.warn,
    pass: counts.pass,
    checks
  };
}

export function renderProductionPreflightMarkdown(report: ProductionPreflightReport) {
  const lines = [
    '# Production Preflight Report',
    '',
    `Generated: ${report.generated_at}`,
    `Target: ${report.target}`,
    `Accepted: ${report.accepted}`,
    `Pass: ${report.pass}`,
    `Warn: ${report.warn}`,
    `Fail: ${report.fail}`,
    '',
    '## Checks',
    ''
  ];
  for (const check of report.checks) {
    lines.push(`- ${check.status.toUpperCase()} ${check.id}: ${check.message}`);
    if (check.detail) lines.push(`  Detail: ${check.detail}`);
  }
  return `${lines.join('\n')}\n`;
}

function checkChatProvider(checks: ProductionPreflightCheck[], env: NodeJS.ProcessEnv | Record<string, string | undefined>) {
  const mode = env.RAG_ANSWER_MODE ?? 'deterministic';
  const provider = env.AI_PROVIDER ?? 'local';
  const model = env.AI_CHAT_MODEL ?? '';
  const validMode = mode === 'deterministic' || mode === 'llm';
  const validProvider = ['local', 'openai', 'ollama', 'gemini'].includes(provider);

  add(checks, validMode, {
    id: 'chat.answer_mode.valid',
    pass: `RAG answer mode is ${mode}.`,
    fail: `RAG_ANSWER_MODE must be deterministic or llm; current value is ${display(mode)}.`
  });
  add(checks, validProvider, {
    id: 'chat.provider.valid',
    pass: `Chat provider configuration uses ${provider}.`,
    fail: `AI_PROVIDER must be local, openai, ollama, or gemini; current value is ${display(provider)}.`
  });

  if (mode !== 'llm') {
    addStatus(checks, 'pass', {
      id: 'chat.runtime_mode',
      message: 'Deterministic answer mode is active; no chat-provider network readiness is claimed or required.'
    });
    return;
  }

  add(checks, provider !== 'local' && ['openai', 'ollama', 'gemini'].includes(provider), {
    id: 'chat.provider.supported',
    pass: `${provider} has an implemented LLM chat path; runtime readiness requires a real provider/model canary.`,
    fail: 'RAG_ANSWER_MODE=llm cannot use AI_PROVIDER=local; configure openai, ollama, or gemini.'
  });
  add(checks, Boolean(model.trim()), {
    id: 'chat.model.present',
    pass: `AI_CHAT_MODEL is explicitly set to ${model}.`,
    fail: 'RAG_ANSWER_MODE=llm requires a non-empty AI_CHAT_MODEL.'
  });

  if (provider === 'openai') {
    add(checks, Boolean(env.AI_API_KEY?.trim()), {
      id: 'chat.openai.key',
      pass: 'AI_API_KEY is configured for OpenAI chat.',
      fail: 'RAG_ANSWER_MODE=llm with AI_PROVIDER=openai requires AI_API_KEY.'
    });
  }
  if (provider === 'gemini') {
    add(checks, Boolean(env.GEMINI_API_KEY?.trim()), {
      id: 'chat.gemini.key',
      pass: 'GEMINI_API_KEY is configured for Gemini chat.',
      fail: 'RAG_ANSWER_MODE=llm with AI_PROVIDER=gemini requires GEMINI_API_KEY.'
    });
    add(checks, /^gemini(?:[-.].+)?$/i.test(model.trim()), {
      id: 'chat.gemini.model',
      pass: `Gemini chat model ${model} is explicit.`,
      fail: `AI_PROVIDER=gemini requires an explicit Gemini AI_CHAT_MODEL; current value is ${display(model)}.`
    });
  }
  if (provider === 'ollama') {
    const baseUrl = env.OLLAMA_BASE_URL ?? 'http://localhost:11434';
    add(checks, isHttpUrl(baseUrl), {
      id: 'chat.ollama.base_url',
      pass: `OLLAMA_BASE_URL is ${baseUrl}; provider reachability is checked separately at runtime.`,
      fail: `AI_PROVIDER=ollama requires an HTTP(S) OLLAMA_BASE_URL; current value is ${display(baseUrl)}.`
    });
  }
}

function checkEmbeddingProvider(
  checks: ProductionPreflightCheck[],
  target: ProductionPreflightTarget,
  env: NodeJS.ProcessEnv | Record<string, string | undefined>
) {
  const provider = env.EMBEDDING_PROVIDER ?? 'transformers';
  const validProvider = ['transformers', 'deterministic', 'openai', 'ollama'].includes(provider);
  add(checks, validProvider, {
    id: 'embedding.provider.valid',
    pass: `Embedding provider is ${provider}.`,
    fail: `EMBEDDING_PROVIDER must be transformers, deterministic, openai, or ollama; current value is ${display(provider)}.`
  });

  addStatus(checks, target === 'live' && provider === 'deterministic' ? 'fail' : provider === 'deterministic' ? 'warn' : 'pass', {
    id: 'embedding.provider.semantic',
    message:
      target === 'live' && provider === 'deterministic'
        ? 'Deterministic hash embeddings are QA-only; use a semantic embedding provider for live production.'
        : provider === 'deterministic'
          ? 'Deterministic hash embeddings are enabled for dry-run QA.'
          : `${provider} provides semantic embeddings.`
  });

  const model = env.AI_EMBEDDING_MODEL ?? 'Xenova/bge-m3';
  add(checks, Boolean(model.trim()), {
    id: 'embedding.model.present',
    pass: `Embedding model is ${model}.`,
    fail: 'AI_EMBEDDING_MODEL must be set.'
  });
  if (provider === 'transformers') {
    const revision = env.AI_EMBEDDING_REVISION ?? 'main';
    const artifactDigest = normalizeSha256Digest(
      env.AI_EMBEDDING_ARTIFACT_DIGEST ?? env.EMBEDDING_ARTIFACT_DIGEST
    );
    const artifactDigestConfigured = Boolean(
      (env.AI_EMBEDDING_ARTIFACT_DIGEST ?? env.EMBEDDING_ARTIFACT_DIGEST)?.trim()
    );
    add(checks, Boolean(revision.trim()), {
      id: 'embedding.revision.present',
      pass: `Embedding model revision is ${revision}.`,
      fail: 'AI_EMBEDDING_REVISION must pin the transformer model revision.'
    });
    if (artifactDigestConfigured) {
      add(checks, Boolean(artifactDigest), {
        id: 'embedding.artifact_digest.valid',
        pass: 'AI_EMBEDDING_ARTIFACT_DIGEST is a valid SHA-256 digest.',
        fail: 'AI_EMBEDDING_ARTIFACT_DIGEST must be 64 hexadecimal characters, optionally prefixed with sha256:.'
      });
    }
    const immutableRevision = isCommitLikeRevision(revision);
    addStatus(checks, target === 'live' && !immutableRevision ? 'fail' : immutableRevision ? 'pass' : 'warn', {
      id: 'embedding.revision.immutable',
      message:
        target === 'live' && !immutableRevision
          ? 'Live transformer embeddings require a 40/64-character commit revision; branch names and tags are mutable.'
          : immutableRevision
            ? `Embedding revision ${revision} is commit-like and immutable.`
            : 'Embedding revision is not immutable; acceptable for local dry-run only.'
    });
    addStatus(checks, target === 'live' && !artifactDigest ? 'fail' : artifactDigest ? 'pass' : 'warn', {
      id: 'embedding.artifact_digest.present',
      message:
        target === 'live' && !artifactDigest
          ? 'Live transformer embeddings require AI_EMBEDDING_ARTIFACT_DIGEST so changed model bytes invalidate compatibility.'
          : artifactDigest
            ? 'Embedding model bytes have an explicit SHA-256 identity.'
            : 'Embedding artifact digest is not configured; acceptable for local dry-run only.'
    });
    const dtype = env.LOCAL_EMBEDDING_DTYPE ?? 'q4';
    addStatus(checks, target === 'live' && dtype === 'auto' ? 'fail' : dtype === 'auto' ? 'warn' : 'pass', {
      id: 'embedding.transformers.dtype_explicit',
      message:
        target === 'live' && dtype === 'auto'
          ? 'Live transformer embeddings require an explicit LOCAL_EMBEDDING_DTYPE so the verified artifact is deterministic.'
          : dtype === 'auto'
            ? 'LOCAL_EMBEDDING_DTYPE=auto is acceptable for local dry-run only.'
            : `Transformer dtype is explicitly set to ${dtype}.`
    });
  }
  const dimensions = numberValue(env.EMBEDDING_DIMENSIONS, 1024);
  add(checks, Number.isInteger(dimensions) && dimensions > 0 && dimensions <= 16_384, {
    id: 'embedding.dimensions.valid',
    pass: `Embedding dimensions are ${dimensions}.`,
    fail: `EMBEDDING_DIMENSIONS must be an integer from 1 to 16384; current value is ${display(env.EMBEDDING_DIMENSIONS)}.`
  });

  if (provider === 'openai') {
    add(checks, Boolean(env.AI_API_KEY), {
      id: 'embedding.openai.key',
      pass: 'AI_API_KEY is set for OpenAI embeddings.',
      fail: 'EMBEDDING_PROVIDER=openai requires AI_API_KEY.'
    });
  }
  if (provider === 'ollama') {
    const baseUrl = env.OLLAMA_BASE_URL ?? 'http://localhost:11434';
    add(checks, isHttpUrl(baseUrl), {
      id: 'embedding.ollama.base_url',
      pass: `OLLAMA_BASE_URL is ${baseUrl}.`,
      fail: `OLLAMA_BASE_URL must be an HTTP(S) URL; current value is ${display(baseUrl)}.`
    });
    const artifactDigest = normalizeSha256Digest(
      env.AI_EMBEDDING_ARTIFACT_DIGEST ?? env.EMBEDDING_ARTIFACT_DIGEST
    );
    const runtimeIdentity = env.AI_EMBEDDING_RUNTIME_IDENTITY?.trim();
    addStatus(checks, target === 'live' && !artifactDigest ? 'fail' : artifactDigest ? 'pass' : 'warn', {
      id: 'embedding.ollama.artifact_digest',
      message:
        target === 'live' && !artifactDigest
          ? 'Live Ollama embeddings require AI_EMBEDDING_ARTIFACT_DIGEST.'
          : artifactDigest
            ? 'Ollama model artifacts have an explicit SHA-256 identity.'
            : 'Ollama artifact digest is not configured; acceptable for local dry-run only.'
    });
    addStatus(checks, target === 'live' && !runtimeIdentity ? 'fail' : runtimeIdentity ? 'pass' : 'warn', {
      id: 'embedding.ollama.runtime_identity',
      message:
        target === 'live' && !runtimeIdentity
          ? 'Live Ollama embeddings require AI_EMBEDDING_RUNTIME_IDENTITY so runtime changes invalidate vectors.'
          : runtimeIdentity
            ? `Ollama runtime identity is ${runtimeIdentity}.`
            : 'Ollama runtime identity is not configured; acceptable for local dry-run only.'
    });
  }
}

function checkChannel(
  checks: ProductionPreflightCheck[],
  target: ProductionPreflightTarget,
  input: {
    channel: 'whatsapp' | 'meta';
    sendMode: string;
    graphVersionName: string;
    graphVersion: string | undefined;
    required: Array<[string, string | undefined]>;
  }
) {
  const validMode = ['dry_run', 'cloud', 'disabled'].includes(input.sendMode);
  add(checks, validMode, {
    id: `${input.channel}.send_mode.valid`,
    pass: `${input.channel} send mode is ${input.sendMode}.`,
    fail: `${input.channel} send mode must be dry_run, cloud, or disabled; current value is ${display(input.sendMode)}.`
  });

  if (target === 'live') {
    add(checks, Boolean(input.graphVersion), {
      id: `${input.channel}.graph_api_version.present`,
      pass: `${input.graphVersionName} is explicitly set.`,
      fail: `${input.graphVersionName} must be explicitly set to a currently supported Meta Graph API version for live go-live.`
    });
    add(checks, isGraphApiVersion(input.graphVersion), {
      id: `${input.channel}.graph_api_version.valid`,
      pass: `${input.graphVersionName} has a valid version format.`,
      fail: `${input.graphVersionName} must use a version such as v20.0; current value is ${display(input.graphVersion)}.`
    });
    add(checks, input.sendMode === 'cloud', {
      id: `${input.channel}.send_mode.cloud`,
      pass: `${input.channel} send mode is cloud for live go-live.`,
      fail: `${input.channel} send mode must be cloud for live go-live; current value is ${display(input.sendMode)}.`
    });
    for (const [name, value] of input.required) {
      add(checks, Boolean(value), {
        id: `${input.channel}.${name.toLowerCase()}.present`,
        pass: `${name} is set.`,
        fail: `${name} is missing for live ${input.channel} go-live.`
      });
    }
  } else {
    addStatus(checks, input.sendMode === 'dry_run' ? 'pass' : 'warn', {
      id: `${input.channel}.send_mode.dry_run`,
      message:
        input.sendMode === 'dry_run'
          ? `${input.channel} stays in dry_run for safe QA.`
          : `${input.channel} send mode is ${input.sendMode}; dry_run is recommended for offline QA.`
    });
  }
}

function checkRuntimeCompatibility(
  checks: ProductionPreflightCheck[],
  target: ProductionPreflightTarget,
  env: NodeJS.ProcessEnv | Record<string, string | undefined>,
  runtime: ProductionRuntimeCompatibilityInput | null | undefined
) {
  if (!runtime?.checked) {
    addStatus(checks, target === 'live' ? 'fail' : 'warn', {
      id: 'runtime.compatibility.checked',
      message:
        target === 'live'
          ? 'Live preflight requires a fresh database, vector, embedding-model, and customer-KB compatibility probe.'
          : 'Runtime compatibility was not probed; run the preflight CLI for real database/vector/model evidence.'
    });
    return;
  }

  if (runtime.error) {
    addStatus(checks, 'fail', {
      id: 'runtime.compatibility.probe',
      message: `Runtime compatibility probe failed: ${singleLine(runtime.error)}.`
    });
    return;
  }

  addStatus(checks, runtime.ok === true ? 'pass' : target === 'live' ? 'fail' : 'warn', {
    id: 'runtime.compatibility.overall',
    message:
      runtime.ok === true
        ? 'Runtime database, vector, embedding-model, customer-KB, chat, and gold-rate checks are healthy.'
        : target === 'live'
          ? 'Runtime health did not accept every configured production dependency.'
          : 'Runtime aggregate health is not green; dry-run acceptance is determined by the granular offline-safe checks below.'
  });
  add(checks, runtime.database?.status === 'active', {
    id: 'runtime.database.active',
    pass: 'Runtime database query succeeded.',
    fail: `Runtime database status is ${display(runtime.database?.status)}.`
  });
  checkRuntimeAdmin(checks, runtime.admin);

  checkRuntimeChatProvider(checks, env, runtime.chatProvider);
  checkRuntimeGoldRate(checks, target, runtime.goldRate);

  const embedding = runtime.embedding;
  const expectedProvider = env.EMBEDDING_PROVIDER ?? 'transformers';
  const expectedModel = env.AI_EMBEDDING_MODEL ?? 'Xenova/bge-m3';
  const expectedDimensions = numberValue(env.EMBEDDING_DIMENSIONS, 1024);
  add(checks, embedding?.provider === expectedProvider, {
    id: 'runtime.embedding.provider_match',
    pass: `Runtime embedding provider matches ${expectedProvider}.`,
    fail: `Runtime embedding provider ${display(embedding?.provider)} does not match configured ${display(expectedProvider)}.`
  });
  add(checks, embedding?.model === expectedModel, {
    id: 'runtime.embedding.model_match',
    pass: `Runtime embedding model matches ${expectedModel}.`,
    fail: `Runtime embedding model ${display(embedding?.model)} does not match configured ${display(expectedModel)}.`
  });
  add(checks, embedding?.dimensions === expectedDimensions, {
    id: 'runtime.embedding.dimensions_match',
    pass: `Runtime embedding dimensions match ${expectedDimensions}.`,
    fail: `Runtime embedding dimensions ${embedding?.dimensions ?? '<missing>'} do not match configured ${expectedDimensions}.`
  });
  add(checks, Boolean(embedding?.signature?.trim()), {
    id: 'runtime.embedding.signature_present',
    pass: 'Runtime embedding compatibility signature is present.',
    fail: 'Runtime embedding compatibility signature is missing.'
  });

  if (expectedProvider === 'transformers') {
    const expectedRevision = env.AI_EMBEDDING_REVISION ?? 'main';
    add(checks, embedding?.revision === expectedRevision, {
      id: 'runtime.embedding.revision_match',
      pass: `Runtime embedding revision matches ${expectedRevision}.`,
      fail: `Runtime embedding revision ${display(embedding?.revision ?? undefined)} does not match configured ${display(expectedRevision)}.`
    });
  }
  const expectedArtifactDigest = normalizeSha256Digest(
    env.AI_EMBEDDING_ARTIFACT_DIGEST ?? env.EMBEDDING_ARTIFACT_DIGEST
  );
  if (expectedArtifactDigest) {
    add(checks, normalizeSha256Digest(embedding?.artifactDigest ?? undefined) === expectedArtifactDigest, {
      id: 'runtime.embedding.artifact_digest_match',
      pass: 'Runtime embedding artifact digest matches the configured production digest.',
      fail: 'Runtime embedding metadata does not expose the configured artifact digest; vector compatibility is not proven.'
    });
  }
  const expectedRuntimeIdentity = env.AI_EMBEDDING_RUNTIME_IDENTITY?.trim();
  if (expectedRuntimeIdentity) {
    add(checks, embedding?.runtimeIdentity === expectedRuntimeIdentity, {
      id: 'runtime.embedding.runtime_identity_match',
      pass: 'Runtime embedding implementation identity matches the configured production identity.',
      fail: `Runtime embedding identity ${display(embedding?.runtimeIdentity ?? undefined)} does not match configured ${display(expectedRuntimeIdentity)}.`
    });
  }

  add(checks, embedding?.canaryStatus === 'active' && embedding.vectorPathActive === true, {
    id: 'runtime.embedding.canary_active',
    pass: 'A fresh embedding-model canary completed successfully.',
    fail: `Embedding canary is ${display(embedding?.canaryStatus)} and vector_path_active=${String(embedding?.vectorPathActive)}${
      embedding?.canaryError ? `: ${singleLine(embedding.canaryError)}` : '.'
    }`
  });
  add(checks, embedding?.collectionIntegrityOk === true && embedding.collectionRecoveredFromBackup !== true, {
    id: 'runtime.vector.collection_integrity',
    pass: 'The active vector collection passed its checksum and did not require backup fallback.',
    fail: `Vector collection integrity is not release-safe: recovered_from_backup=${String(
      embedding?.collectionRecoveredFromBackup
    )}${embedding?.collectionIntegrityError ? `: ${singleLine(embedding.collectionIntegrityError)}` : '.'}`
  });
  add(checks, embedding?.collectionCompatible === true, {
    id: 'runtime.vector.collection_compatible',
    pass: `Vector collection metadata is compatible (${embedding?.activeVectorCount ?? 0}/${embedding?.activeTotalCount ?? 0} active vectors, generation ${embedding?.collectionGeneration ?? '<none>'}).`,
    fail: `Vector collection metadata is incompatible (${embedding?.activeVectorCount ?? 0}/${embedding?.activeTotalCount ?? 0} active vectors).`
  });
  add(checks, embedding?.databaseCompatible === true, {
    id: 'runtime.vector.database_compatible',
    pass: `Vector/database IDs are consistent (${embedding?.activeDatabaseChunkCount ?? 0} active database chunks).`,
    fail: `Vector/database content is inconsistent: orphan=${embedding?.orphanVectorCount ?? '<missing>'}, missing=${embedding?.missingVectorCount ?? '<missing>'}, stale_content=${embedding?.staleContentVectorCount ?? '<missing>'}, stale_metadata=${embedding?.staleMetadataVectorCount ?? '<missing>'}.`
  });
  add(checks, runtime.customerKb?.status === 'active', {
    id: 'runtime.customer_kb.active',
    pass: `Customer KB index is active (${runtime.customerKb?.activeRecords ?? 0}/${runtime.customerKb?.expectedRecords ?? 0} records).`,
    fail: `Customer KB index status is ${display(runtime.customerKb?.status)} (${runtime.customerKb?.activeRecords ?? 0}/${runtime.customerKb?.expectedRecords ?? 0} records).`
  });
}

function checkRuntimeAdmin(
  checks: ProductionPreflightCheck[],
  admin: ProductionRuntimeCompatibilityInput['admin']
) {
  if (!admin?.checked || admin.error) {
    addStatus(checks, 'fail', {
      id: 'runtime.admin.checked',
      message: admin?.error
        ? `Admin readiness probe failed: ${singleLine(admin.error)}.`
        : 'Admin readiness was not checked against the release database.'
    });
    return;
  }

  add(checks, (admin.activePrivilegedUsers ?? 0) > 0, {
    id: 'runtime.admin.active_privileged_user',
    pass: `${admin.activePrivilegedUsers} active owner/super-admin account(s) are available.`,
    fail: 'No active owner or super-admin account exists; the internal console has no privileged recovery user.'
  });
  add(checks, admin.defaultPasswordActive === false, {
    id: 'runtime.admin.default_password_disabled',
    pass: admin.defaultAdminPresent
      ? 'The historical default admin address does not use the historical default password.'
      : 'The historical default admin account is not active.',
    fail: 'The historical default admin password is active and must be rotated before release.'
  });
}

function checkRuntimeChatProvider(
  checks: ProductionPreflightCheck[],
  env: NodeJS.ProcessEnv | Record<string, string | undefined>,
  chat: ProductionRuntimeCompatibilityInput['chatProvider']
) {
  const answerMode = env.RAG_ANSWER_MODE ?? 'deterministic';
  if (answerMode !== 'llm') {
    addStatus(checks, 'pass', {
      id: 'runtime.chat.offline_mode',
      message: 'Deterministic template mode remains offline; no chat-provider request was required.'
    });
    return;
  }

  const expectedProvider = env.AI_PROVIDER ?? 'local';
  const expectedModel = env.AI_CHAT_MODEL ?? '';
  add(checks, chat?.checked === true && chat.answerMode === 'llm', {
    id: 'runtime.chat.canary_checked',
    pass: 'A real chat-provider canary was executed for LLM mode.',
    fail: 'RAG_ANSWER_MODE=llm requires fresh runtime evidence from a real chat-provider canary.'
  });
  add(checks, chat?.provider === expectedProvider, {
    id: 'runtime.chat.provider_match',
    pass: `Runtime chat canary used configured provider ${expectedProvider}.`,
    fail: `Runtime chat provider ${display(chat?.provider)} does not match configured ${display(expectedProvider)}.`
  });
  add(checks, chat?.model === expectedModel, {
    id: 'runtime.chat.model_match',
    pass: `Runtime chat canary used configured model ${expectedModel}.`,
    fail: `Runtime chat model ${display(chat?.model)} does not match configured ${display(expectedModel)}.`
  });
  add(checks, chat?.status === 'active', {
    id: 'runtime.chat.canary_active',
    pass: `Configured chat provider/model responded successfully in ${chat?.latencyMs ?? '<unknown>'}ms.`,
    fail: `Configured chat provider/model canary is ${display(chat?.status)}${
      chat?.error ? `: ${singleLine(chat.error)}` : '.'
    }`
  });
}

function checkRuntimeGoldRate(
  checks: ProductionPreflightCheck[],
  target: ProductionPreflightTarget,
  goldRate: ProductionRuntimeCompatibilityInput['goldRate']
) {
  addRuntimeTargetCheck(checks, target, goldRate?.available === true, {
    id: 'runtime.gold_rate.available',
    pass: `A verified 22kt gold rate is available${
      typeof goldRate?.rate22ktPerGram === 'number' ? ` at Rs.${goldRate.rate22ktPerGram}/g` : ''
    }.`,
    fail: `No verified gold rate is available${goldRate?.error ? `: ${singleLine(goldRate.error)}` : '.'}`,
    dryRun: 'No verified gold rate is available; dry-run remains offline and does not inject a fake rate.'
  });
  addRuntimeTargetCheck(
    checks,
    target,
    goldRate?.sane === true && goldRate.valueSanityFail !== true,
    {
      id: 'runtime.gold_rate.sane',
      pass: `Gold-rate sanity is accepted (${goldRate?.sanityStatus ?? 'healthy'}).`,
      fail: `Gold-rate sanity failed (${goldRate?.sanityStatus ?? 'missing'}).`,
      dryRun: `Gold-rate sanity is not accepted (${goldRate?.sanityStatus ?? 'missing'}); no rate is asserted in dry-run.`
    }
  );
  addRuntimeTargetCheck(checks, target, goldRate?.fresh === true && goldRate.stale !== true, {
    id: 'runtime.gold_rate.fresh',
    pass: `Gold rate is fresh (age ${goldRate?.ageMs ?? '<unknown>'}ms).`,
    fail: `Gold rate is stale or has no valid timestamp (age ${goldRate?.ageMs ?? '<unknown>'}ms, limit ${
      goldRate?.freshnessLimitMs ?? '<unknown>'
    }ms).`,
    dryRun: 'Gold rate is stale or unavailable; live answers stay disabled rather than using a fabricated rate.'
  });
}

function addRuntimeTargetCheck(
  checks: ProductionPreflightCheck[],
  target: ProductionPreflightTarget,
  condition: boolean,
  messages: { id: string; pass: string; fail: string; dryRun: string }
) {
  addStatus(checks, condition ? 'pass' : target === 'live' ? 'fail' : 'warn', {
    id: messages.id,
    message: condition ? messages.pass : target === 'live' ? messages.fail : messages.dryRun
  });
}

function checkDurablePath(
  checks: ProductionPreflightCheck[],
  target: ProductionPreflightTarget,
  id: string,
  name: string,
  value: string | undefined,
  expectedKind: ProductionPathKind,
  access: ProductionPathAccessInput | null | undefined
) {
  add(checks, Boolean(value), {
    id: `${id}.present`,
    pass: `${name} is set.`,
    fail: `${name} is missing.`
  });
  if (!value) return;
  const absolute = path.isAbsolute(value);
  addStatus(checks, target === 'live' && !absolute ? 'fail' : absolute ? 'pass' : 'warn', {
    id: `${id}.absolute`,
    message:
      target === 'live' && !absolute
        ? `${name} should be an absolute durable path in live production; current value is ${value}.`
        : absolute
          ? `${name} is absolute.`
          : `${name} is relative; acceptable for dry-run only.`
  });

  if (!access?.checked) {
    addStatus(checks, target === 'live' ? 'fail' : 'warn', {
      id: `${id}.access_checked`,
      message:
        target === 'live'
          ? `${name} access was not probed; live preflight requires real filesystem evidence.`
          : `${name} access was not probed; run the preflight CLI for real filesystem evidence.`
    });
    return;
  }

  add(checks, access.configuredPath === value, {
    id: `${id}.evidence_path_match`,
    pass: `${name} access evidence matches the configured path.`,
    fail: `${name} access evidence was collected for a different path.`
  });
  add(checks, access.kind === expectedKind && access.typeValid, {
    id: `${id}.type`,
    pass: `${name} is the expected ${expectedKind} path.`,
    fail: `${name} must resolve to a ${expectedKind}; probe reported ${access.kind}.`
  });
  add(checks, access.exists, {
    id: `${id}.exists`,
    pass: `${name} exists at ${access.resolvedPath}.`,
    fail: `${name} is missing at ${access.resolvedPath}${formatProbeError(access.error)}.`
  });
  add(checks, access.readable, {
    id: `${id}.readable`,
    pass: `${name} is readable by the current process.`,
    fail: `${name} is not readable by the current process${formatProbeError(access.error)}.`
  });
  add(checks, access.writable, {
    id: `${id}.writable`,
    pass: `${name} passed a non-destructive write probe.`,
    fail: `${name} is not writable by the current process${formatProbeError(access.error)}.`
  });
}

export async function inspectProductionPath(input: {
  configuredPath: string;
  resolvedPath: string;
  kind: ProductionPathKind;
}): Promise<ProductionPathAccessInput> {
  const base: ProductionPathAccessInput = {
    checked: true,
    configuredPath: input.configuredPath,
    resolvedPath: path.resolve(input.resolvedPath),
    kind: input.kind,
    typeValid: false,
    exists: false,
    readable: false,
    writable: false,
    error: null
  };

  try {
    const stat = await fs.stat(base.resolvedPath);
    const correctType = input.kind === 'directory' ? stat.isDirectory() : stat.isFile();
    if (!correctType) {
      return {
        ...base,
        exists: true,
        error: `Expected a ${input.kind}, but the path has a different filesystem type`
      };
    }
    base.exists = true;
    base.typeValid = true;
  } catch (error) {
    return { ...base, error: filesystemError(error) };
  }

  const errors: string[] = [];
  try {
    if (input.kind === 'directory') {
      await fs.readdir(base.resolvedPath);
    } else {
      await fs.access(base.resolvedPath, fsConstants.R_OK);
      const handle = await fs.open(base.resolvedPath, 'r');
      await handle.close();
    }
    base.readable = true;
  } catch (error) {
    errors.push(`read: ${filesystemError(error)}`);
  }

  try {
    if (input.kind === 'file') {
      await fs.access(base.resolvedPath, fsConstants.W_OK);
      const handle = await fs.open(base.resolvedPath, 'r+');
      await handle.close();
    }
    const probeDirectory = input.kind === 'directory' ? base.resolvedPath : path.dirname(base.resolvedPath);
    await runDirectoryWriteProbe(probeDirectory);
    base.writable = true;
  } catch (error) {
    errors.push(`write: ${filesystemError(error)}`);
  }

  return { ...base, error: errors.length ? errors.join('; ') : null };
}

function checkSqliteIntegrity(
  checks: ProductionPreflightCheck[],
  target: ProductionPreflightTarget,
  integrity: ProductionSqliteIntegrityInput | null | undefined
) {
  if (!integrity?.checked) {
    addStatus(checks, target === 'live' ? 'fail' : 'warn', {
      id: 'database.sqlite_integrity.checked',
      message:
        target === 'live'
          ? 'SQLite integrity was not checked; live preflight must verify the database file.'
          : 'SQLite integrity was not checked; run the preflight CLI for database evidence.'
    });
    return;
  }

  add(checks, Boolean(integrity.exists), {
    id: 'database.sqlite_integrity.exists',
    pass: `SQLite database exists at ${integrity.filePath ?? '<unknown>'}.`,
    fail: `SQLite database file is missing at ${integrity.filePath ?? '<unknown>'}.`
  });

  add(checks, Boolean(integrity.ok), {
    id: 'database.sqlite_integrity.quick_check',
    pass: 'SQLite PRAGMA quick_check returned ok.',
    fail: sqliteIntegrityFailureMessage(integrity)
  });
}

function sqliteIntegrityFailureMessage(integrity: ProductionSqliteIntegrityInput) {
  if (integrity.error) return `SQLite integrity check failed: ${integrity.error}`;
  if (integrity.quickCheck) {
    const rootObjects = integrity.rootObjects?.length
      ? ` Affected objects: ${integrity.rootObjects
          .map((object) => `${object.type}:${object.name}(${object.table}) rootpage ${object.rootpage}`)
          .join(', ')}.`
      : '';
    return `SQLite PRAGMA quick_check failed: ${integrity.quickCheck}.${rootObjects}`;
  }
  return 'SQLite PRAGMA quick_check did not return ok.';
}

function add(
  checks: ProductionPreflightCheck[],
  condition: boolean,
  messages: { id: string; pass: string; fail: string; detail?: string }
) {
  checks.push({
    id: messages.id,
    status: condition ? 'pass' : 'fail',
    message: condition ? messages.pass : messages.fail,
    detail: messages.detail
  });
}

function addStatus(checks: ProductionPreflightCheck[], status: ProductionPreflightStatus, input: { id: string; message: string }) {
  checks.push({ id: input.id, status, message: input.message });
}

function display(value: string | undefined) {
  return value ? `'${value}'` : '<empty>';
}

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function isHttpUrl(value: string) {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function isHttpsOrigin(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      (url.pathname === '/' || url.pathname === '') &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

function nodeMajor(value: string) {
  return Number(value.split('.')[0] ?? 0);
}

function numberValue(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function isGraphApiVersion(value: string | undefined) {
  return Boolean(value && /^v\d{1,2}\.\d+$/.test(value));
}

function isCommitLikeRevision(value: string) {
  return /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(value.trim());
}

function normalizeSha256Digest(value: string | null | undefined) {
  if (!value) return null;
  const normalized = value.trim().toLowerCase().replace(/^sha256:/, '');
  return /^[a-f0-9]{64}$/.test(normalized) ? normalized : null;
}

async function runDirectoryWriteProbe(directory: string) {
  const probePath = path.join(directory, `.sunaar-preflight-${process.pid}-${randomUUID()}.tmp`);
  let handle: fs.FileHandle | null = null;
  try {
    handle = await fs.open(probePath, 'wx', 0o600);
    await handle.writeFile('sunaar-production-preflight\n');
  } finally {
    await handle?.close();
    await fs.rm(probePath, { force: true });
  }
}

function filesystemError(error: unknown) {
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code;
    return singleLine(code ? `${code}: ${error.message}` : error.message);
  }
  return singleLine(String(error));
}

function formatProbeError(error: string | null | undefined) {
  return error ? ` (${singleLine(error)})` : '';
}

function singleLine(value: string) {
  return value.replace(/[\r\n]+/g, ' ').slice(0, 400);
}
