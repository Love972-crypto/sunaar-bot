import { afterEach, describe, expect, it, vi } from 'vitest';

const baseLlmConfig = {
  AI_PROVIDER: 'local',
  AI_API_KEY: undefined,
  GEMINI_API_KEY: undefined,
  AI_CHAT_MODEL: 'test-model',
  OLLAMA_BASE_URL: 'http://localhost:11434',
  RAG_ANSWER_MODE: 'deterministic',
  RAG_LLM_TEMPERATURE: 0.1
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock('../config.js');
  vi.doUnmock('../db.js');
  vi.resetModules();
});

describe('live chat health canary', () => {
  it('keeps deterministic template mode offline', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const service = await loadLlmService({ RAG_ANSWER_MODE: 'deterministic', AI_PROVIDER: 'local' });

    await expect(service.getChatProviderHealth()).resolves.toMatchObject({
      answer_mode: 'deterministic',
      checked: false,
      status: 'offline'
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('canaries the exact configured provider and model', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'OK' } }] })
    });
    vi.stubGlobal('fetch', fetchMock);
    const service = await loadLlmService({
      RAG_ANSWER_MODE: 'llm',
      AI_PROVIDER: 'openai',
      AI_API_KEY: 'configured-key',
      AI_CHAT_MODEL: 'configured-chat-model'
    });

    await expect(service.getChatProviderHealth()).resolves.toMatchObject({
      answer_mode: 'llm',
      checked: true,
      status: 'active',
      provider: 'openai',
      model: 'configured-chat-model'
    });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ model: 'configured-chat-model', max_tokens: 8 });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('fails when the configured provider rejects the canary', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    const service = await loadLlmService({
      RAG_ANSWER_MODE: 'llm',
      AI_PROVIDER: 'openai',
      AI_API_KEY: 'invalid-key',
      AI_CHAT_MODEL: 'configured-chat-model'
    });

    await expect(service.getChatProviderHealth()).resolves.toMatchObject({
      checked: true,
      status: 'failed',
      error: expect.stringContaining('401')
    });
  });

  it('aborts and fails a provider canary at its bound', async () => {
    vi.useFakeTimers();
    let requestSignal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string | URL | Request, init?: RequestInit) => {
        requestSignal = init?.signal as AbortSignal;
        return new Promise((_resolve, reject) => {
          requestSignal?.addEventListener('abort', () => reject(requestSignal?.reason), { once: true });
        });
      })
    );
    const service = await loadLlmService({
      RAG_ANSWER_MODE: 'llm',
      AI_PROVIDER: 'openai',
      AI_API_KEY: 'configured-key',
      AI_CHAT_MODEL: 'configured-chat-model'
    });

    const pending = service.getChatProviderHealth({ timeoutMs: 25 });
    await vi.advanceTimersByTimeAsync(25);

    await expect(pending).resolves.toMatchObject({
      checked: true,
      status: 'failed',
      error: expect.stringContaining('timed out after 25ms')
    });
    expect(requestSignal?.aborted).toBe(true);
  });
});

describe('gold-rate health evidence', () => {
  it('accepts only an available, sane, fresh verified rate', async () => {
    const now = Date.parse('2026-07-16T12:00:00.000Z');
    const service = await loadGoldService(
      new Map([
        [
          'live_gold_rate_cache',
          JSON.stringify({
            text: "Today's Gold Rate: Rs.93,500/- (10g) 22kt",
            sourceUrl: 'https://sunaarbystj.com/',
            fetchedAt: new Date(now - 60_000).toISOString(),
            rate22ktPerGram: 9350
          })
        ],
        [
          'live_gold_rate_sanity',
          JSON.stringify({
            status: 'accepted',
            valueSanityFail: false,
            rate22ktPerGram: 9350,
            updatedAt: new Date(now - 60_000).toISOString()
          })
        ]
      ])
    );

    await expect(service.getGoldRateHealth({ refresh: false, now })).resolves.toMatchObject({
      status: 'active',
      available: true,
      sane: true,
      fresh: true,
      stale: false,
      rate_22kt_per_g: 9350
    });
  });

  it('marks an otherwise valid cached rate unhealthy when stale', async () => {
    const now = Date.parse('2026-07-16T12:00:00.000Z');
    const service = await loadGoldService(
      new Map([
        [
          'live_gold_rate_cache',
          JSON.stringify({
            text: "Today's Gold Rate: Rs.93,500/- (10g) 22kt",
            sourceUrl: 'https://sunaarbystj.com/',
            fetchedAt: new Date(now - 11 * 60_000).toISOString(),
            rate22ktPerGram: 9350
          })
        ],
        [
          'live_gold_rate_sanity',
          JSON.stringify({ status: 'accepted', valueSanityFail: false, updatedAt: new Date(now).toISOString() })
        ]
      ])
    );

    await expect(service.getGoldRateHealth({ refresh: false, now })).resolves.toMatchObject({
      status: 'failed',
      available: true,
      sane: true,
      fresh: false,
      stale: true
    });
  });

  it('never reports a rejected sanity candidate as an available rate', async () => {
    const now = Date.parse('2026-07-16T12:00:00.000Z');
    const service = await loadGoldService(
      new Map([
        [
          'live_gold_rate_sanity',
          JSON.stringify({
            status: 'band_rejected',
            valueSanityFail: true,
            rate22ktPerGram: 15000,
            updatedAt: new Date(now).toISOString()
          })
        ]
      ])
    );

    await expect(service.getGoldRateHealth({ refresh: false, now })).resolves.toMatchObject({
      status: 'failed',
      available: false,
      sane: false,
      rate_22kt_per_g: null,
      value_sanity_fail: true
    });
  });
});

async function loadLlmService(overrides: Record<string, unknown>) {
  vi.resetModules();
  vi.doMock('../config.js', () => ({ config: { ...baseLlmConfig, ...overrides } }));
  return import('../services/llmService.js');
}

async function loadGoldService(settings: Map<string, string>) {
  vi.resetModules();
  const query = vi.fn(async (sql: string, params: unknown[] = []) => {
    const key = String(params[0] ?? '');
    if (/^SELECT/i.test(sql.trim())) {
      const value = settings.get(key);
      return { rows: value === undefined ? [] : [{ value }], rowCount: value === undefined ? 0 : 1 };
    }
    if (/^INSERT/i.test(sql.trim())) {
      settings.set(key, String(params[1]));
    } else if (/^DELETE/i.test(sql.trim())) {
      settings.delete(key);
    }
    return { rows: [], rowCount: 0 };
  });
  vi.doMock('../db.js', () => ({
    query,
    withTransaction: async (work: (client: { query: typeof query }) => Promise<unknown>) => work({ query })
  }));
  return import('../services/liveGoldRateService.js');
}
