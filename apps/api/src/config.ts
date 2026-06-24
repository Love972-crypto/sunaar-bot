import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const apiDir = path.resolve(moduleDir, '..');
const projectRoot = path.resolve(apiDir, '..', '..');
dotenv.config({ path: path.join(projectRoot, '.env') });
dotenv.config({ path: path.join(apiDir, '.env'), override: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  WEB_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_PROVIDER: z.enum(['sqlite', 'postgres']).default('sqlite'),
  DATABASE_URL: z.string().default('postgres://sunaar:sunaar@localhost:5432/sunaar_bot'),
  SQLITE_DB_PATH: z.string().default('data/sunaar-bot.sqlite'),
  VECTOR_PROVIDER: z.enum(['chroma', 'pgvector']).default('chroma'),
  CHROMA_PATH: z.string().default('data/chroma'),
  CHROMA_COLLECTION: z.string().default('sunaar_document_chunks'),
  JWT_SECRET: z.string().min(16).default('development-secret-change-before-production'),
  PUBLIC_RATE_LIMIT_PER_MINUTE: z.coerce.number().default(30),
  INTERNAL_RATE_LIMIT_PER_MINUTE: z.coerce.number().default(120),
  MAX_UPLOAD_MB: z.coerce.number().default(25),
  UPLOAD_DIR: z.string().default('uploads'),
  AI_PROVIDER: z.enum(['local', 'openai', 'ollama', 'gemini']).default('local'),
  AI_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  AI_CHAT_MODEL: z.string().default('llama3.1'),
  EMBEDDING_PROVIDER: z.enum(['transformers', 'deterministic', 'openai', 'ollama']).default('transformers'),
  AI_EMBEDDING_MODEL: z.string().default('Xenova/bge-m3'),
  LOCAL_EMBEDDING_POOLING: z.enum(['mean', 'cls']).default('cls'),
  LOCAL_EMBEDDING_DTYPE: z.enum(['auto', 'fp32', 'fp16', 'q8', 'q4', 'q4f16']).default('q4'),
  RAG_ANSWER_MODE: z.enum(['deterministic', 'llm']).default('deterministic'),
  RAG_LLM_TEMPERATURE: z.coerce.number().default(0.1),
  RAG_MAX_CONTEXT_CHUNKS: z.coerce.number().default(5),
  RAG_REQUIRE_USED_SOURCES: z.coerce.boolean().default(true),
  OLLAMA_BASE_URL: z.string().default('http://localhost:11434'),
  EMBEDDING_DIMENSIONS: z.coerce.number().default(1024),
  VECTOR_TOP_K: z.coerce.number().default(8),
  RAG_MIN_CONFIDENCE: z.coerce.number().default(0.2),
  KB_MIN_CONFIDENCE: z.coerce.number().default(0.45),
  KB_HYBRID_ALPHA: z.coerce.number().default(0.6),
  KB_TOP_K: z.coerce.number().default(5),
  WHATSAPP_HANDOFF_URL: z.string().default('https://wa.me/')
});

export const config = envSchema.parse(process.env);
