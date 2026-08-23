import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config, resolveGoldRateFallbackMode } from '../config.js';
import { query, withTransaction } from '../db.js';

const transactionQueryMock = vi.hoisted(() => vi.fn());

vi.mock('../db.js', () => ({
  query: vi.fn(),
  withTransaction: vi.fn()
}));

const cacheKey = 'live_gold_rate_cache';
const sanityKey = 'live_gold_rate_sanity';
const suspiciousKey = 'live_gold_rate_suspicious_candidate';
const ownerVerifiedKey = 'owner_verified_gold_rates';

beforeEach(() => {
  config.GOLD_RATE_FALLBACK_MODE = 'official_site';
  vi.mocked(query).mockReset();
  vi.mocked(withTransaction).mockReset();
  transactionQueryMock.mockReset();
  vi.mocked(withTransaction).mockImplementation(async (work) => work({ query: transactionQueryMock }) as never);
  vi.unstubAllGlobals();
});

function mockStaleCachedRate() {
  const staleFetchedAt = new Date(Date.now() - 11 * 60 * 1000).toISOString();
  const cachedValue = JSON.stringify({
    text: "Today's Gold Rate: Rs.93,500/- (10g) 22kt",
    sourceUrl: 'https://sunaarbystj.com/',
    fetchedAt: staleFetchedAt,
    rate22ktPerGram: 9350
  });

  vi.mocked(query).mockImplementation(async (_text, params = []) => {
    if (params[0] === cacheKey) {
      return { rows: [{ value: cachedValue }], rowCount: 1 } as never;
    }
    if (params[0] === suspiciousKey) {
      return { rows: [], rowCount: 0 } as never;
    }
    return { rows: [], rowCount: 0 } as never;
  });
}

function mockFetchHtml(html: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      text: async () => html
    })
  );
}

function lastWrittenSetting(key: string) {
  const settingWrites = vi.mocked(query).mock.calls.filter(([, params]) => Array.isArray(params) && params[0] === key);
  const lastParams = settingWrites.at(-1)?.[1] as unknown[] | undefined;
  return lastParams ? JSON.parse(String(lastParams[1])) : null;
}

describe('live gold rate parser', () => {
  it('defaults legacy homepage fallback off in production and on outside production', () => {
    expect(resolveGoldRateFallbackMode('production')).toBe('disabled');
    expect(resolveGoldRateFallbackMode('development')).toBe('official_site');
    expect(resolveGoldRateFallbackMode('test')).toBe('official_site');
    expect(resolveGoldRateFallbackMode('production', 'official_site')).toBe('official_site');
  });

  it('extracts a valid Sunaar gold rate from page text', async () => {
    const { extractGoldRate, extractGoldRateDetails } = await import('../services/liveGoldRateService.js');
    const html = `<main>Today's Gold Rate: Rs.93,500/- (10g) 22kt</main>`;

    expect(extractGoldRate(html)).toBe("Today's Gold Rate: Rs.93,500/- (10g) 22kt");
    expect(extractGoldRateDetails(html)?.rate22ktPerGram).toBe(9350);
  });

  it('rejects values outside the sane 10g gold-rate range', async () => {
    const { extractGoldRate } = await import('../services/liveGoldRateService.js');
    expect(extractGoldRate(`Today's Gold Rate: Rs.7028970289/- (10g) 22kt`)).toBeNull();
    expect(extractGoldRate(`Today's Gold Rate: Rs.2024/- (10g) 22kt`)).toBeNull();
  });

  it('requires explicit 22kt purity before labeling the scrape as 22kt', async () => {
    const { extractGoldRate } = await import('../services/liveGoldRateService.js');

    expect(extractGoldRate(`Today's Gold Rate: Rs.93,500/- (10g)`)).toBeNull();
  });

  it('does not parse a generic phone number as gold rate', async () => {
    const { extractGoldRate } = await import('../services/liveGoldRateService.js');
    const html = `<body>Call +91 7028970289 for gold rate and showroom details.</body>`;

    expect(extractGoldRate(html)).toBeNull();
  });

  it('rejects too-low sanity candidates', async () => {
    const { assessGoldRateCandidate } = await import('../services/liveGoldRateService.js');

    expect(
      assessGoldRateCandidate(
        {
          text: "Today's Gold Rate: Rs.79,990/- (10g) 22kt",
          sourceUrl: 'https://sunaarbystj.com/',
          fetchedAt: '2026-06-20T00:00:00.000Z',
          rate22ktPerGram: 7999
        },
        null
      )
    ).toEqual({ status: 'band_rejected', valueSanityFail: true });
  });

  it('falls back to cache and records a band rejection for a too-low scrape', async () => {
    mockStaleCachedRate();
    mockFetchHtml(`<main>Today's Gold Rate: Rs.79,990/- (10g) 22kt</main>`);

    const { getSunaarLiveGoldRate } = await import('../services/liveGoldRateService.js');
    const rate = await getSunaarLiveGoldRate();

    expect(rate).toMatchObject({
      fromCache: true,
      stale: true,
      rate22ktPerGram: 9350,
      sanityStatus: 'band_rejected',
      valueSanityFail: true
    });
    expect(lastWrittenSetting(sanityKey)).toMatchObject({
      status: 'band_rejected',
      valueSanityFail: true
    });
  });

  it('rejects too-high sanity candidates', async () => {
    const { assessGoldRateCandidate } = await import('../services/liveGoldRateService.js');

    expect(
      assessGoldRateCandidate(
        {
          text: "Today's Gold Rate: Rs.2,00,010/- (10g) 22kt",
          sourceUrl: 'https://sunaarbystj.com/',
          fetchedAt: '2026-06-20T00:00:00.000Z',
          rate22ktPerGram: 20001
        },
        null
      )
    ).toEqual({ status: 'band_rejected', valueSanityFail: true });
  });

  it('falls back to cache and records a band rejection for a too-high scrape', async () => {
    mockStaleCachedRate();
    mockFetchHtml(`<main>Today's Gold Rate: Rs.2,00,010/- (10g) 22kt</main>`);

    const { getSunaarLiveGoldRate } = await import('../services/liveGoldRateService.js');
    const rate = await getSunaarLiveGoldRate();

    expect(rate).toMatchObject({
      fromCache: true,
      stale: true,
      rate22ktPerGram: 9350,
      sanityStatus: 'band_rejected',
      valueSanityFail: true
    });
    expect(lastWrittenSetting(sanityKey)).toMatchObject({
      status: 'band_rejected',
      valueSanityFail: true
    });
  });

  it('rejects suspicious deviation from last-known-good until confirmed twice', async () => {
    const { assessGoldRateCandidate } = await import('../services/liveGoldRateService.js');

    expect(
      assessGoldRateCandidate(
        {
          text: "Today's Gold Rate: Rs.1,12,500/- (10g) 22kt",
          sourceUrl: 'https://sunaarbystj.com/',
          fetchedAt: '2026-06-20T00:00:00.000Z',
          rate22ktPerGram: 11250
        },
        { rate22ktPerGram: 9350 }
      )
    ).toEqual({ status: 'deviation_rejected', valueSanityFail: true });

    expect(
      assessGoldRateCandidate(
        {
          text: "Today's Gold Rate: Rs.98,000/- (10g) 22kt",
          sourceUrl: 'https://sunaarbystj.com/',
          fetchedAt: '2026-06-20T00:00:00.000Z',
          rate22ktPerGram: 9800
        },
        { rate22ktPerGram: 9350 }
      )
    ).toEqual({ status: 'accepted', valueSanityFail: false });
  });

  it('falls back to cache and records a deviation rejection for the first >10% jump', async () => {
    mockStaleCachedRate();
    mockFetchHtml(`<main>Today's Gold Rate: Rs.1,12,500/- (10g) 22kt</main>`);

    const { getSunaarLiveGoldRate } = await import('../services/liveGoldRateService.js');
    const rate = await getSunaarLiveGoldRate();

    expect(rate).toMatchObject({
      fromCache: true,
      stale: true,
      rate22ktPerGram: 9350,
      sanityStatus: 'deviation_rejected',
      valueSanityFail: true
    });
    expect(lastWrittenSetting(suspiciousKey)).toMatchObject({
      rate22ktPerGram: 11250,
      count: 1
    });
    expect(lastWrittenSetting(sanityKey)).toMatchObject({
      status: 'deviation_rejected',
      valueSanityFail: true,
      rate22ktPerGram: 11250
    });
  });

  it('marks a fresh cached website rate as non-stale', async () => {
    vi.mocked(query).mockImplementation(async (_text, params = []) => {
      if (params[0] === cacheKey) {
        return {
          rows: [
            {
              value: JSON.stringify({
                text: "Today's Gold Rate: Rs.93,500/- (10g) 22kt",
                sourceUrl: 'https://sunaarbystj.com/',
                fetchedAt: new Date().toISOString()
              })
            }
          ]
        } as never;
      }
      return { rows: [] } as never;
    });

    const { getSunaarLiveGoldRate } = await import('../services/liveGoldRateService.js');
    const rate = await getSunaarLiveGoldRate();

    expect(rate?.fromCache).toBe(true);
    expect(rate?.stale).toBe(false);
    expect(rate?.rate22ktPerGram).toBe(9350);
    expect(rate?.sanityStatus).toBe('cached_fresh');
  });

  it('validates owner-entered purity order, rate band, and relative purity ratios', async () => {
    const { validateOwnerVerifiedGoldRates } = await import('../services/liveGoldRateService.js');

    expect(validateOwnerVerifiedGoldRates({ '24kt': 150000, '22kt': 137500, '18kt': 112500 })).toEqual({
      '24kt': 150000,
      '22kt': 137500,
      '18kt': 112500
    });
    expect(() => validateOwnerVerifiedGoldRates({ '24kt': 140000, '22kt': 145000, '18kt': 110000 })).toThrow(
      '24kt > 22kt > 18kt'
    );
    expect(() => validateOwnerVerifiedGoldRates({ '24kt': 150000, '22kt': 79000, '18kt': 60000 })).toThrow(
      'verified safety band'
    );
    expect(() => validateOwnerVerifiedGoldRates({ '24kt': 150000, '22kt': 130000, '18kt': 60000 })).toThrow(
      'purity-rate difference'
    );
  });

  it('atomically saves all three owner rates, public cache, sanity state, and audit evidence', async () => {
    transactionQueryMock.mockResolvedValue({ rows: [], rowCount: 0 });
    const { saveOwnerVerifiedGoldRates } = await import('../services/liveGoldRateService.js');
    const now = new Date('2026-08-12T06:00:00.000Z');

    const result = await saveOwnerVerifiedGoldRates(
      { '24kt': 150000, '22kt': 137500, '18kt': 112500 },
      { id: 'owner-1', email: 'owner@sunaar.test', fullName: 'Sunaar Owner' },
      now
    );

    expect(result).toMatchObject({
      configured: true,
      stale: false,
      ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500 },
      verifiedAt: '2026-08-12T06:00:00.000Z',
      expiresAt: '2026-08-13T06:00:00.000Z'
    });
    expect(transactionQueryMock).toHaveBeenCalledWith(expect.stringContaining('SELECT value FROM bot_settings'), [ownerVerifiedKey]);
    const ownerWrite = transactionQueryMock.mock.calls.find(
      ([sql, params]) => String(sql).includes('INSERT INTO bot_settings') && params?.[0] === ownerVerifiedKey
    );
    expect(JSON.parse(String(ownerWrite?.[1]?.[1]))).toMatchObject({
      ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500 },
      updatedBy: { id: 'owner-1', email: 'owner@sunaar.test' }
    });
    const auditWrite = transactionQueryMock.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO audit_logs'));
    expect(auditWrite?.[1]?.slice(0, 4)).toEqual(['owner-1', 'gold_rates.updated', 'gold_rates', 'current']);
    expect(JSON.parse(String(auditWrite?.[1]?.[4]))).toMatchObject({
      previousRatesPer10g: null,
      ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500 }
    });
  });

  it('serves a fresh owner record before a conflicting fresh website cache', async () => {
    config.GOLD_RATE_FALLBACK_MODE = 'disabled';
    const ownerRecord = {
      ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500 },
      verifiedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      updatedBy: { id: 'owner-1', email: 'owner@sunaar.test', fullName: 'Sunaar Owner' },
      source: 'internal_admin'
    };
    vi.mocked(query).mockImplementation(async (_text, params = []) => {
      if (params[0] === ownerVerifiedKey) return { rows: [{ value: JSON.stringify(ownerRecord) }] } as never;
      if (params[0] === cacheKey) {
        return {
          rows: [{
            value: JSON.stringify({
              text: "Today's Gold Rate: Rs.99,999/- (10g) 22kt",
              sourceUrl: 'https://sunaarbystj.com/',
              fetchedAt: new Date().toISOString(),
              rate22ktPerGram: 9999
            })
          }]
        } as never;
      }
      return { rows: [] } as never;
    });

    const { getSunaarLiveGoldRate } = await import('../services/liveGoldRateService.js');
    const rate = await getSunaarLiveGoldRate();

    expect(rate).toMatchObject({
      sourceType: 'owner_verified',
      rate22ktPerGram: 13750,
      ratesPer10g: ownerRecord.ratesPer10g
    });
    expect(vi.mocked(query).mock.calls.some(([, params]) => params?.[0] === cacheKey)).toBe(false);
  });

  it('ignores legacy cache and makes no homepage request when production fallback is disabled', async () => {
    config.GOLD_RATE_FALLBACK_MODE = 'disabled';
    const websiteCache = {
      text: "Today's Gold Rate: Rs.99,999/- (10g) 22kt",
      sourceUrl: 'https://sunaarbystj.com/',
      fetchedAt: new Date().toISOString(),
      rate22ktPerGram: 9999
    };
    vi.mocked(query).mockImplementation(async (_text, params = []) => {
      if (params[0] === cacheKey) return { rows: [{ value: JSON.stringify(websiteCache) }] } as never;
      return { rows: [] } as never;
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { getGoldRateHealth, getSunaarLiveGoldRate } = await import('../services/liveGoldRateService.js');

    await expect(getSunaarLiveGoldRate()).resolves.toBeNull();
    await expect(getGoldRateHealth({ refresh: false })).resolves.toMatchObject({
      status: 'failed',
      available: false,
      fresh: false,
      stale: true,
      source_url: 'sunaar://owner-verified-gold-rates',
      sanity_status: 'not_available'
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.mocked(query).mock.calls.some(([, params]) => params?.[0] === cacheKey)).toBe(false);
  });

  it('fails closed when the owner record is expired even if its cached copy looks recent', async () => {
    config.GOLD_RATE_FALLBACK_MODE = 'disabled';
    const now = Date.now();
    const expiredOwnerRecord = {
      ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500 },
      verifiedAt: new Date(now - 60 * 60 * 1000).toISOString(),
      expiresAt: new Date(now - 1000).toISOString(),
      updatedBy: { id: 'owner-1', email: 'owner@sunaar.test', fullName: 'Sunaar Owner' },
      source: 'internal_admin'
    };
    const cachedOwnerRate = {
      text: "Today's Gold Rate: Rs.1,37,500/- (10g) 22kt",
      sourceUrl: 'sunaar://owner-verified-gold-rates',
      sourceType: 'owner_verified',
      fetchedAt: new Date(now - 60 * 1000).toISOString(),
      rate22ktPerGram: 13750,
      ratesPer10g: expiredOwnerRecord.ratesPer10g
    };
    vi.mocked(query).mockImplementation(async (_text, params = []) => {
      if (params[0] === ownerVerifiedKey) return { rows: [{ value: JSON.stringify(expiredOwnerRecord) }] } as never;
      if (params[0] === cacheKey) return { rows: [{ value: JSON.stringify(cachedOwnerRate) }] } as never;
      return { rows: [], rowCount: 0 } as never;
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { getGoldRateHealth, getSunaarLiveGoldRate } = await import('../services/liveGoldRateService.js');

    await expect(getSunaarLiveGoldRate()).resolves.toBeNull();
    await expect(getGoldRateHealth({ refresh: false, now })).resolves.toMatchObject({
      status: 'failed',
      available: false,
      fresh: false,
      stale: true,
      source_url: 'sunaar://owner-verified-gold-rates',
      sanity_status: 'not_available'
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not serve a far-future cached rate when refresh fails', async () => {
    const futureFetchedAt = new Date(Date.now() + 6 * 60 * 1000).toISOString();
    vi.mocked(query).mockImplementation(async (_text, params = []) => {
      if (params[0] === cacheKey) {
        return {
          rows: [
            {
              value: JSON.stringify({
                text: "Today's Gold Rate: Rs.1,34,610/- (10g) 22kt",
                sourceUrl: 'https://sunaarbystj.com/',
                fetchedAt: futureFetchedAt,
                rate22ktPerGram: 13461
              })
            }
          ]
        } as never;
      }
      return { rows: [] } as never;
    });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const { getSunaarLiveGoldRate } = await import('../services/liveGoldRateService.js');

    await expect(getSunaarLiveGoldRate()).resolves.toBeNull();
  });

  it('accepts and clamps a fresh timestamp within normal clock skew', async () => {
    const now = Date.parse('2026-07-19T08:00:00.000Z');
    vi.mocked(query).mockImplementation(async (_text, params = []) => {
      if (params[0] === cacheKey) {
        return {
          rows: [
            {
              value: JSON.stringify({
                text: "Today's Gold Rate: Rs.1,34,610/- (10g) 22kt",
                sourceUrl: 'https://sunaarbystj.com/',
                fetchedAt: new Date(now + 2_000).toISOString(),
                rate22ktPerGram: 13461
              })
            }
          ]
        } as never;
      }
      if (params[0] === sanityKey) {
        return {
          rows: [
            {
              value: JSON.stringify({
                status: 'accepted',
                valueSanityFail: false,
                rate22ktPerGram: 13461,
                updatedAt: new Date(now).toISOString()
              })
            }
          ]
        } as never;
      }
      return { rows: [] } as never;
    });

    const { getGoldRateHealth } = await import('../services/liveGoldRateService.js');
    const health = await getGoldRateHealth({ refresh: false, now });

    expect(health).toMatchObject({ status: 'active', available: true, sane: true, fresh: true, age_ms: 0 });
  });

  it('rejects a rate timestamp beyond the allowed future clock skew', async () => {
    const now = Date.parse('2026-07-19T08:00:00.000Z');
    vi.mocked(query).mockImplementation(async (_text, params = []) => {
      if (params[0] === cacheKey) {
        return {
          rows: [
            {
              value: JSON.stringify({
                text: "Today's Gold Rate: Rs.1,34,610/- (10g) 22kt",
                sourceUrl: 'https://sunaarbystj.com/',
                fetchedAt: new Date(now + 6 * 60 * 1000).toISOString(),
                rate22ktPerGram: 13461
              })
            }
          ]
        } as never;
      }
      if (params[0] === sanityKey) {
        return {
          rows: [
            {
              value: JSON.stringify({
                status: 'accepted',
                valueSanityFail: false,
                rate22ktPerGram: 13461,
                updatedAt: new Date(now).toISOString()
              })
            }
          ]
        } as never;
      }
      return { rows: [] } as never;
    });

    const { getGoldRateHealth } = await import('../services/liveGoldRateService.js');
    const health = await getGoldRateHealth({ refresh: false, now });

    expect(health).toMatchObject({ status: 'failed', available: true, sane: true, fresh: false });
    expect(health.age_ms).toBe(-6 * 60 * 1000);
  });
});
