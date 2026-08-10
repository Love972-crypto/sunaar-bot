import crypto from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertProductionEmbeddingIdentity } from '../config.js';
import { resolveProjectPath } from '../utils/paths.js';

const pinnedRevision = '4de13258303883538bd53b696b452bf8099f0858';
const digestA = `sha256:${'a'.repeat(64)}`;
const digestB = `sha256:${'b'.repeat(64)}`;

const baseConfig = {
  AI_PROVIDER: 'local',
  AI_API_KEY: undefined,
  NODE_ENV: 'test',
  EMBEDDING_PROVIDER: 'deterministic',
  AI_EMBEDDING_MODEL: 'test-model',
  AI_EMBEDDING_REVISION: pinnedRevision,
  AI_EMBEDDING_ARTIFACT_DIGEST: undefined,
  AI_EMBEDDING_RUNTIME_IDENTITY: undefined,
  EMBEDDING_REQUEST_TIMEOUT_MS: 25,
  EMBEDDING_DIMENSIONS: 4,
  OLLAMA_BASE_URL: 'http://localhost:11434',
  LOCAL_EMBEDDING_POOLING: 'cls',
  LOCAL_EMBEDDING_DTYPE: 'q4'
};

afterEach(() => {
  vi.useRealTimers();
  vi.doUnmock('../config.js');
  vi.doUnmock('@huggingface/transformers');
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('embedding provider selection', () => {
  it('requires an immutable transformer commit and a real artifact digest in production', () => {
    const valid = {
      NODE_ENV: 'production' as const,
      EMBEDDING_PROVIDER: 'transformers' as const,
      AI_EMBEDDING_REVISION: pinnedRevision,
      AI_EMBEDDING_ARTIFACT_DIGEST: digestA,
      AI_EMBEDDING_RUNTIME_IDENTITY: undefined,
      LOCAL_EMBEDDING_DTYPE: 'q4' as const
    };

    expect(() => assertProductionEmbeddingIdentity(valid)).not.toThrow();
    expect(() => assertProductionEmbeddingIdentity({ ...valid, AI_EMBEDDING_REVISION: 'main' })).toThrow(
      'immutable 40-64 character commit SHA'
    );
    expect(() => assertProductionEmbeddingIdentity({ ...valid, AI_EMBEDDING_ARTIFACT_DIGEST: undefined })).toThrow(
      'AI_EMBEDDING_ARTIFACT_DIGEST'
    );
    expect(() => assertProductionEmbeddingIdentity({ ...valid, AI_EMBEDDING_ARTIFACT_DIGEST: 'release-label' })).toThrow(
      'AI_EMBEDDING_ARTIFACT_DIGEST'
    );
    expect(() => assertProductionEmbeddingIdentity({ ...valid, LOCAL_EMBEDDING_DTYPE: 'auto' })).toThrow(
      'explicit LOCAL_EMBEDDING_DTYPE'
    );
    expect(() =>
      assertProductionEmbeddingIdentity({
        ...valid,
        EMBEDDING_PROVIDER: 'ollama',
        AI_EMBEDDING_RUNTIME_IDENTITY: 'ollama@0.12.6'
      })
    ).not.toThrow();
    expect(() =>
      assertProductionEmbeddingIdentity({
        ...valid,
        EMBEDDING_PROVIDER: 'ollama',
        AI_EMBEDDING_RUNTIME_IDENTITY: 'release-label'
      })
    ).toThrow('AI_EMBEDDING_RUNTIME_IDENTITY');
  });

  it('honors the explicit deterministic provider even when the chat provider is OpenAI', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const service = await loadService({ AI_PROVIDER: 'openai', EMBEDDING_PROVIDER: 'deterministic' });

    const vector = await service.embedText('gold rate');

    expect(vector).toHaveLength(4);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails instead of silently falling back when OpenAI embeddings have no key', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const service = await loadService({ EMBEDDING_PROVIDER: 'openai', AI_API_KEY: undefined });

    await expect(service.embedText('gold rate')).rejects.toThrow('requires AI_API_KEY');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a provider vector whose dimensions do not match the configured model contract', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ data: [{ embedding: [0.5, 0.5] }] }), { status: 200 }))
    );
    const service = await loadService({ EMBEDDING_PROVIDER: 'openai', AI_API_KEY: 'test-key' });

    await expect(service.embedText('gold rate')).rejects.toThrow('expected 4, received 2');
  });

  it('bounds both OpenAI and Ollama requests and aborts a stalled fetch', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_input: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    for (const provider of ['openai', 'ollama'] as const) {
      const service = await loadService({
        EMBEDDING_PROVIDER: provider,
        AI_API_KEY: provider === 'openai' ? 'test-key' : undefined,
        EMBEDDING_REQUEST_TIMEOUT_MS: 25
      });
      const pending = service.embedText('gold rate');
      const rejection = expect(pending).rejects.toThrow(`${provider === 'openai' ? 'OpenAI' : 'Ollama'} embedding request timed out`);
      await vi.advanceTimersByTimeAsync(26);
      await rejection;
    }

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.every(([, init]) => (init as RequestInit | undefined)?.signal?.aborted)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('retries transformer initialization after a transient rejected singleton', async () => {
    const extractor = vi.fn(async () => ({ tolist: () => [[1, 0, 0, 0]] }));
    const pipeline = vi.fn()
      .mockRejectedValueOnce(new Error('temporary model-cache failure'))
      .mockResolvedValueOnce(extractor);
    vi.doMock('@huggingface/transformers', () => ({
      pipeline,
      env: { allowRemoteModels: true, allowLocalModels: false, useFS: false }
    }));
    const service = await loadService({ EMBEDDING_PROVIDER: 'transformers' });

    await expect(service.embedText('first attempt')).rejects.toThrow('temporary model-cache failure');
    await expect(service.embedText('second attempt')).resolves.toEqual([1, 0, 0, 0]);

    expect(pipeline).toHaveBeenCalledTimes(2);
    expect(pipeline.mock.calls[1]?.[2]).toEqual(expect.objectContaining({ revision: pinnedRevision, dtype: 'q4' }));
  });

  it('hashes actual model bytes and blocks a configured digest mismatch', async () => {
    const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'sunaar-embedding-artifact-'));
    const temporaryArtifact = path.join(temporaryDirectory, 'model_q4.onnx');
    await writeFile(temporaryArtifact, 'artifact-version-a');
    const serviceForDigest = await loadService({});
    const actualDigest = await serviceForDigest.computeEmbeddingArtifactDigest(temporaryArtifact);

    expect(actualDigest).toBe(
      `sha256:${crypto.createHash('sha256').update('artifact-version-a').digest('hex')}`
    );
    await writeFile(temporaryArtifact, 'artifact-version-b');
    expect(await serviceForDigest.computeEmbeddingArtifactDigest(temporaryArtifact)).not.toBe(actualDigest);
    await rm(temporaryDirectory, { recursive: true, force: true });

    const fixtureModel = `qa-fixtures/embedding-${process.pid}-${Date.now()}`;
    const fixtureRoot = path.join(resolveProjectPath('data/model-cache'), ...fixtureModel.split('/'));
    const fixtureArtifact = path.join(fixtureRoot, 'onnx', 'model_q4.onnx');
    await mkdir(path.dirname(fixtureArtifact), { recursive: true });
    await writeFile(fixtureArtifact, 'actual-model-bytes');
    const extractor = vi.fn(async () => ({ tolist: () => [[1, 0, 0, 0]] }));
    const pipeline = vi.fn(async () => extractor);
    vi.doMock('@huggingface/transformers', () => ({
      pipeline,
      env: { allowRemoteModels: true, allowLocalModels: false, useFS: false }
    }));

    try {
      const service = await loadService({
        EMBEDDING_PROVIDER: 'transformers',
        AI_EMBEDDING_MODEL: fixtureModel,
        AI_EMBEDDING_ARTIFACT_DIGEST: digestA
      });
      await expect(service.embedText('must verify bytes')).rejects.toThrow('Transformer artifact digest mismatch');
    } finally {
      await rm(fixtureRoot, { recursive: true, force: true });
    }
  });

  it('verifies Ollama model digest and runtime version before embedding', async () => {
    const rawDigest = 'c'.repeat(64);
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith('/api/tags')) {
        return new Response(
          JSON.stringify({ models: [{ name: 'test-model:latest', digest: rawDigest }] }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/version')) return new Response(JSON.stringify({ version: '0.12.6' }), { status: 200 });
      return new Response(JSON.stringify({ embedding: [1, 0, 0, 0] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const service = await loadService({
      EMBEDDING_PROVIDER: 'ollama',
      AI_EMBEDDING_ARTIFACT_DIGEST: `sha256:${rawDigest}`,
      AI_EMBEDDING_RUNTIME_IDENTITY: 'ollama@0.12.6'
    });

    await expect(service.embedText('verified request')).resolves.toEqual([1, 0, 0, 0]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('changes the embedding signature for revision, pooling, dtype, artifact, or runtime identity changes', async () => {
    const baseline = (
      await loadService({
        EMBEDDING_PROVIDER: 'transformers',
        AI_EMBEDDING_REVISION: 'a'.repeat(40),
        LOCAL_EMBEDDING_POOLING: 'cls',
        LOCAL_EMBEDDING_DTYPE: 'q4'
      })
    ).currentEmbeddingMetadata();
    const changedRevision = (
      await loadService({ EMBEDDING_PROVIDER: 'transformers', AI_EMBEDDING_REVISION: 'b'.repeat(40) })
    ).currentEmbeddingMetadata();
    const changedPooling = (
      await loadService({ EMBEDDING_PROVIDER: 'transformers', LOCAL_EMBEDDING_POOLING: 'mean' })
    ).currentEmbeddingMetadata();
    const changedDtype = (
      await loadService({ EMBEDDING_PROVIDER: 'transformers', LOCAL_EMBEDDING_DTYPE: 'fp32' })
    ).currentEmbeddingMetadata();
    const changedArtifact = (
      await loadService({ EMBEDDING_PROVIDER: 'transformers', AI_EMBEDDING_ARTIFACT_DIGEST: digestA })
    ).currentEmbeddingMetadata();
    const changedRuntime = (
      await loadService({ EMBEDDING_PROVIDER: 'transformers', AI_EMBEDDING_RUNTIME_IDENTITY: 'deployment-a' })
    ).currentEmbeddingMetadata();

    expect(
      new Set([
        baseline.embedding_signature,
        changedRevision.embedding_signature,
        changedPooling.embedding_signature,
        changedDtype.embedding_signature,
        changedArtifact.embedding_signature,
        changedRuntime.embedding_signature
      ]).size
    ).toBe(6);
    expect(baseline.embedding_runtime_identity).toContain('@huggingface/transformers@');
    expect(changedArtifact.embedding_artifact_digest).toBe(digestA);
  });
});

async function loadService(overrides: Record<string, unknown>) {
  vi.resetModules();
  vi.doMock('../config.js', () => ({ config: { ...baseConfig, ...overrides } }));
  return import('../services/embeddingService.js');
}
