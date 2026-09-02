import { z } from 'zod';
import { loadProjectEnv } from './utils/projectEnv.js';

loadProjectEnv();

const envBool = (fallback: boolean) =>
  z.preprocess((value) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
    return fallback;
  }, z.boolean()).default(fallback);

const optionalTrimmedString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional()
);

const optionalSha256Digest = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .string()
    .trim()
    .regex(/^sha256:[0-9a-f]{64}$/i, 'must use sha256:<64 lowercase or uppercase hex characters>')
    .transform((value) => value.toLowerCase())
    .optional()
);

const graphApiVersion = z.string().regex(/^v\d+\.\d+$/).or(z.literal('')).default('');

export type GoldRateFallbackMode = 'disabled' | 'official_site';

export function resolveGoldRateFallbackMode(
  nodeEnv: 'development' | 'test' | 'production',
  configured?: GoldRateFallbackMode
): GoldRateFallbackMode {
  return configured ?? (nodeEnv === 'production' ? 'disabled' : 'official_site');
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  WEB_ORIGIN: z.string().default('http://localhost:5173'),
  PUBLIC_API_ORIGIN: z.string().default('http://localhost:4000'),
  DATABASE_PROVIDER: z.enum(['sqlite', 'postgres']).default('sqlite'),
  DATABASE_URL: z.string().default('postgres://sunaar:sunaar@localhost:5432/sunaar_bot'),
  SQLITE_DB_PATH: z.string().default('data/sunaar-bot.sqlite'),
  VECTOR_PROVIDER: z.enum(['chroma', 'pgvector']).default('chroma'),
  CHROMA_PATH: z.string().default('data/chroma'),
  CHROMA_COLLECTION: z.string().default('sunaar_document_chunks'),
  JWT_SECRET: z.string().min(16).default('development-secret-change-before-production'),
  PUBLIC_RATE_LIMIT_PER_MINUTE: z.coerce.number().default(30),
  PUBLIC_READ_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(60).max(100_000).default(3000),
  WEBHOOK_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(60).max(100_000).default(3000),
  INTERNAL_RATE_LIMIT_PER_MINUTE: z.coerce.number().default(120),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  HTTP_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(5000).max(120_000).default(30_000),
  HTTP_HEADERS_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(15_000),
  HTTP_KEEP_ALIVE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30_000).default(5000),
  SHUTDOWN_GRACE_MS: z.coerce.number().int().min(1000).max(180_000).default(35_000),
  MAX_UPLOAD_MB: z.coerce.number().default(25),
  UPLOAD_DIR: z.string().default('uploads'),
  SITE_MEDIA_DIR: z.string().default('data/site-media'),
  GOLD_RATE_FALLBACK_MODE: z.enum(['disabled', 'official_site']).optional(),
  AI_PROVIDER: z.enum(['local', 'openai', 'ollama', 'gemini']).default('local'),
  AI_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  AI_CHAT_MODEL: z.string().default('llama3.1'),
  EMBEDDING_PROVIDER: z.enum(['transformers', 'deterministic', 'openai', 'ollama']).default('transformers'),
  AI_EMBEDDING_MODEL: z.string().default('Xenova/bge-m3'),
  AI_EMBEDDING_REVISION: z.string().trim().min(1).default('main'),
  AI_EMBEDDING_ARTIFACT_DIGEST: optionalSha256Digest,
  AI_EMBEDDING_RUNTIME_IDENTITY: optionalTrimmedString,
  EMBEDDING_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(15_000),
  EMBEDDING_CANARY_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(90_000),
  LOCAL_EMBEDDING_POOLING: z.enum(['mean', 'cls']).default('cls'),
  LOCAL_EMBEDDING_DTYPE: z.enum(['auto', 'fp32', 'fp16', 'q8', 'q4', 'q4f16']).default('q4'),
  RAG_ANSWER_MODE: z.enum(['deterministic', 'llm']).default('deterministic'),
  RAG_LLM_TEMPERATURE: z.coerce.number().default(0.1),
  RAG_MAX_CONTEXT_CHUNKS: z.coerce.number().default(5),
  RAG_REQUIRE_USED_SOURCES: envBool(true),
  OLLAMA_BASE_URL: z.string().default('http://localhost:11434'),
  EMBEDDING_DIMENSIONS: z.coerce.number().default(1024),
  VECTOR_TOP_K: z.coerce.number().default(8),
  RAG_MIN_CONFIDENCE: z.coerce.number().default(0.2),
  KB_MIN_CONFIDENCE: z.coerce.number().default(0.45),
  KB_HYBRID_ALPHA: z.coerce.number().default(0.6),
  KB_TOP_K: z.coerce.number().default(5),
  LEARNING_SHADOW_ENABLED: envBool(false),
  LEARNING_SHADOW_QUEUE_MAX: z.coerce.number().int().min(10).max(5000).default(250),
  LEARNING_MODEL_CACHE_TTL_MS: z.coerce.number().int().min(1000).max(300_000).default(30_000),
  LEARNING_PSEUDO_LABEL_MAX_PER_ROUTE: z.coerce.number().int().min(0).max(20).default(5),
  LEARNING_QA_MAX_PER_ROUTE: z.coerce.number().int().min(40).max(500).default(120),
  LEARNING_AUTOMATION_ENABLED: envBool(false),
  LEARNING_AUTOMATION_RUN_ON_START: envBool(false),
  LEARNING_AUTOMATION_START_DELAY_MS: z.coerce.number().int().min(10_000).max(600_000).default(60_000),
  LEARNING_AUTOMATION_INTERVAL_MINUTES: z.coerce.number().int().min(60).max(10_080).default(1440),
  LEARNING_AUTOMATION_TIMEOUT_MS: z.coerce.number().int().min(60_000).max(7_200_000).default(1_800_000),
  WHATSAPP_HANDOFF_URL: z.string().default('https://wa.me/'),
  WHATSAPP_VERIFY_TOKEN: z.string().optional(),
  WHATSAPP_APP_SECRET: z.string().optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_GRAPH_API_VERSION: graphApiVersion,
  WHATSAPP_SEND_MODE: z.enum(['dry_run', 'cloud', 'disabled']).default('dry_run'),
  META_VERIFY_TOKEN: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  META_PAGE_ACCESS_TOKEN: z.string().optional(),
  META_GRAPH_API_VERSION: graphApiVersion,
  META_SEND_MODE: z.enum(['dry_run', 'cloud', 'disabled']).default('dry_run'),
  CHANNEL_SEND_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(5000),
  CHANNEL_SEND_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(2),
  CHANNEL_SEND_RETRY_DELAY_MS: z.coerce.number().int().min(0).max(5000).default(250),
  CHANNEL_EVENT_STALE_AFTER_SECONDS: z.coerce.number().int().min(30).max(3600).default(300)
});

const parsedConfig = envSchema.parse(process.env);

export const config = {
  ...parsedConfig,
  GOLD_RATE_FALLBACK_MODE: resolveGoldRateFallbackMode(
    parsedConfig.NODE_ENV,
    parsedConfig.GOLD_RATE_FALLBACK_MODE
  )
};

const weakJwtSecrets = new Set([
  'development-secret-change-before-production',
  'replace-with-a-long-random-secret',
  'dev-secret-change-me'
]);

if (config.NODE_ENV === 'production' && weakJwtSecrets.has(config.JWT_SECRET)) {
  throw new Error('JWT_SECRET must be set to a strong value in production.');
}

assertProductionEmbeddingIdentity(config);

if (config.NODE_ENV === 'production' && config.WHATSAPP_SEND_MODE === 'cloud') {
  assertConfigured('WhatsApp cloud mode', {
    WHATSAPP_VERIFY_TOKEN: config.WHATSAPP_VERIFY_TOKEN,
    WHATSAPP_APP_SECRET: config.WHATSAPP_APP_SECRET,
    WHATSAPP_ACCESS_TOKEN: config.WHATSAPP_ACCESS_TOKEN,
    WHATSAPP_PHONE_NUMBER_ID: config.WHATSAPP_PHONE_NUMBER_ID,
    WHATSAPP_GRAPH_API_VERSION: config.WHATSAPP_GRAPH_API_VERSION
  });
}

if (config.NODE_ENV === 'production' && config.META_SEND_MODE === 'cloud') {
  assertConfigured('Meta cloud mode', {
    META_VERIFY_TOKEN: config.META_VERIFY_TOKEN,
    META_APP_SECRET: config.META_APP_SECRET,
    META_PAGE_ACCESS_TOKEN: config.META_PAGE_ACCESS_TOKEN,
    META_GRAPH_API_VERSION: config.META_GRAPH_API_VERSION
  });
}

function assertConfigured(label: string, values: Record<string, string | undefined>) {
  const missing = Object.entries(values)
    .filter(([, value]) => !value?.trim())
    .map(([name]) => name);
  if (missing.length) throw new Error(`${label} requires: ${missing.join(', ')}.`);
}

type ProductionEmbeddingIdentity = Pick<
  z.infer<typeof envSchema>,
  | 'NODE_ENV'
  | 'EMBEDDING_PROVIDER'
  | 'AI_EMBEDDING_REVISION'
  | 'AI_EMBEDDING_ARTIFACT_DIGEST'
  | 'AI_EMBEDDING_RUNTIME_IDENTITY'
  | 'LOCAL_EMBEDDING_DTYPE'
>;

export function assertProductionEmbeddingIdentity(identity: ProductionEmbeddingIdentity) {
  if (identity.NODE_ENV !== 'production' || identity.EMBEDDING_PROVIDER === 'deterministic') return;

  if (identity.EMBEDDING_PROVIDER === 'transformers' && !/^[0-9a-f]{40,64}$/i.test(identity.AI_EMBEDDING_REVISION)) {
    throw new Error(
      'Production transformer embeddings require AI_EMBEDDING_REVISION to be an immutable 40-64 character commit SHA.'
    );
  }

  if (identity.EMBEDDING_PROVIDER === 'transformers' && identity.LOCAL_EMBEDDING_DTYPE === 'auto') {
    throw new Error(
      'Production transformer embeddings require an explicit LOCAL_EMBEDDING_DTYPE so the verified model artifact is deterministic.'
    );
  }

  if (
    ['transformers', 'ollama'].includes(identity.EMBEDDING_PROVIDER) &&
    !/^sha256:[0-9a-f]{64}$/i.test(identity.AI_EMBEDDING_ARTIFACT_DIGEST ?? '')
  ) {
    throw new Error(
      `Production ${identity.EMBEDDING_PROVIDER} embeddings require AI_EMBEDDING_ARTIFACT_DIGEST=sha256:<64 hex characters>.`
    );
  }

  if (
    identity.EMBEDDING_PROVIDER === 'ollama' &&
    !/^ollama@\S+$/i.test(identity.AI_EMBEDDING_RUNTIME_IDENTITY ?? '')
  ) {
    throw new Error(
      'Production Ollama embeddings require AI_EMBEDDING_RUNTIME_IDENTITY (for example ollama@0.6.8) so runtime changes invalidate vectors.'
    );
  }
}
