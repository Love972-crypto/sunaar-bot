import { afterEach, describe, expect, it, vi } from 'vitest';

const baseConfig = {
  AI_PROVIDER: 'local',
  AI_API_KEY: undefined,
  GEMINI_API_KEY: undefined,
  AI_CHAT_MODEL: 'test-model',
  OLLAMA_BASE_URL: 'http://localhost:11434',
  RAG_ANSWER_MODE: 'deterministic',
  RAG_LLM_TEMPERATURE: 0.1
};

const messages = [
  { role: 'system' as const, content: 'Source 1: test\nVerified answer.' },
  { role: 'user' as const, content: 'What is verified?' }
];

async function loadService(overrides: Record<string, unknown>) {
  vi.resetModules();
  vi.doMock('../config.js', () => ({ config: { ...baseConfig, ...overrides } }));
  return import('../services/llmService.js');
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock('../config.js');
  vi.resetModules();
});

describe('LLM provider failure handling', () => {
  it('rejects local provider when true LLM mode is requested', async () => {
    const service = await loadService({ AI_PROVIDER: 'local', RAG_ANSWER_MODE: 'llm' });

    await expect(service.generateChatCompletion(messages)).rejects.toThrow('does not provide an LLM');
  });

  it('does not disguise an Ollama outage as deterministic LLM success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('connection refused')));
    const service = await loadService({ AI_PROVIDER: 'ollama', RAG_ANSWER_MODE: 'llm' });

    await expect(service.generateChatCompletion(messages)).rejects.toThrow('connection refused');
  });

  it('requires provider credentials instead of silently falling back', async () => {
    const openai = await loadService({ AI_PROVIDER: 'openai', RAG_ANSWER_MODE: 'llm', AI_API_KEY: undefined });
    await expect(openai.generateChatCompletion(messages)).rejects.toThrow('AI_API_KEY');

    const gemini = await loadService({ AI_PROVIDER: 'gemini', RAG_ANSWER_MODE: 'llm', GEMINI_API_KEY: undefined });
    await expect(gemini.generateChatCompletion(messages)).rejects.toThrow('GEMINI_API_KEY');
  });

  it('keeps deterministic mode explicit for the local provider', async () => {
    const service = await loadService({ AI_PROVIDER: 'local', RAG_ANSWER_MODE: 'deterministic' });

    await expect(service.generateChatCompletion(messages)).resolves.toContain('Verified answer');
  });
});
