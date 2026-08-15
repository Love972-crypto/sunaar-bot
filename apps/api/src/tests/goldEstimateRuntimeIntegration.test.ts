import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { evaluateGoldEstimateContract } from '../services/customerAnswerContractService.js';

const queryMock = vi.hoisted(() => vi.fn());

vi.mock('../db.js', () => ({
  query: queryMock,
  withTransaction: vi.fn(async (work) => work({ query: queryMock }))
}));

const sourceUrl = 'https://sunaarbystj.com/';
const cacheKey = 'live_gold_rate_cache';
const suspiciousKey = 'live_gold_rate_suspicious_candidate';
let settings: Map<string, string>;

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  settings = new Map();
  queryMock.mockReset();
  queryMock.mockImplementation(async (sql: string, params: unknown[] = []) => {
    const key = String(params[0] ?? '');
    if (/^SELECT/i.test(sql.trim())) {
      const value = settings.get(key);
      return { rows: value === undefined ? [] : [{ value }], rowCount: value === undefined ? 0 : 1 };
    }
    if (/^INSERT/i.test(sql.trim())) settings.set(key, String(params[1]));
    if (/^DELETE/i.test(sql.trim())) settings.delete(key);
    return { rows: [], rowCount: 0 };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('gold estimate runtime integration', () => {
  it('uses an actual fresh cached rate and returns exact arithmetic', async () => {
    seedCachedRate(93_500, new Date().toISOString());
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const answer = await answerExactQuestion();
    const contract = evaluateGoldEstimateContract({
      answer: answer.text,
      route: answer.route,
      spec: freshSpec(93_500)
    });

    expect(contract.accepted, contract.issues.join('\n')).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not turn a stale cached rate into a current numeric estimate when refresh fails', async () => {
    seedCachedRate(93_500, new Date(Date.now() - 11 * 60 * 1000).toISOString());
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const answer = await answerExactQuestion();
    const contract = evaluateGoldEstimateContract({
      answer: answer.text,
      route: answer.route,
      spec: unavailableSpec('stale')
    });

    expect(contract.accepted, contract.issues.join('\n')).toBe(true);
    expect(contract.observedInrAmounts).toEqual([]);
  });

  it('returns a contextual non-numeric answer when no verified rate exists', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const answer = await answerExactQuestion();
    const contract = evaluateGoldEstimateContract({
      answer: answer.text,
      route: answer.route,
      spec: unavailableSpec('missing')
    });

    expect(contract.accepted, contract.issues.join('\n')).toBe(true);
    expect(contract.observedInrAmounts).toEqual([]);
  });

  it('blocks the first suspicious rate jump, then accepts the same verified candidate on confirmation', async () => {
    seedCachedRate(93_500, new Date(Date.now() - 11 * 60 * 1000).toISOString());
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => `<main>Today's Gold Rate: Rs.1,12,500/- (10g) 22kt</main>`
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await answerExactQuestion();
    const firstContract = evaluateGoldEstimateContract({
      answer: first.text,
      route: first.route,
      spec: unavailableSpec('suspicious')
    });
    expect(firstContract.accepted, firstContract.issues.join('\n')).toBe(true);
    expect(JSON.parse(settings.get(suspiciousKey) ?? '{}')).toMatchObject({ rate22ktPerGram: 11_250, count: 1 });

    const second = await answerExactQuestion();
    const secondContract = evaluateGoldEstimateContract({
      answer: second.text,
      route: second.route,
      spec: freshSpec(112_500)
    });
    expect(secondContract.accepted, secondContract.issues.join('\n')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(settings.has(suspiciousKey)).toBe(false);
  });
});

async function answerExactQuestion() {
  const brain = await import('../services/publicTemplateBrain.js');
  const question = '5 gram gold ring GST ke saath kitne ki padegi?';
  const entities = brain.extractPublicEntities(question);
  const answer = await brain.answerWithPublicTemplateBrain(question);
  if (!answer) throw new Error('public template brain returned no answer');
  return { text: answer.answer, route: brain.routePublicIntent(entities) ?? 'unknown' };
}

function seedCachedRate(ratePer10g: number, fetchedAt: string) {
  settings.set(
    cacheKey,
    JSON.stringify({
      text: `Today's Gold Rate: Rs.${formatIndian(ratePer10g)}/- (10g) 22kt`,
      sourceUrl,
      fetchedAt,
      rate22ktPerGram: ratePer10g / 10
    })
  );
}

function freshSpec(ratePer10g: number) {
  return {
    rateState: 'fresh' as const,
    ratePer10g,
    grams: 5,
    purityKt: 22,
    item: 'ring'
  };
}

function unavailableSpec(rateState: 'stale' | 'missing' | 'suspicious') {
  return {
    rateState,
    grams: 5,
    purityKt: 22,
    item: 'ring'
  };
}

function formatIndian(value: number) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value);
}
