import { query } from '../db.js';

const sourceUrl = 'https://sunaarbystj.com/';
const cacheKey = 'live_gold_rate_cache';
const suspiciousKey = 'live_gold_rate_suspicious_candidate';
const sanityKey = 'live_gold_rate_sanity';
const cacheTtlMs = 10 * 60 * 1000;
const maxStaleCacheMs = 24 * 60 * 60 * 1000;
const fetchTimeoutMs = 4500;
const minSaneRatePerGram = 8_000;
const maxSaneRatePerGram = 20_000;
const maxDeviationRatio = 0.1;
let pendingFetch: Promise<LiveGoldRate | null> | null = null;

export type GoldRateSanityStatus =
  | 'accepted'
  | 'cached_fresh'
  | 'cached_stale'
  | 'band_rejected'
  | 'deviation_rejected'
  | 'fetch_failed'
  | 'not_available'
  | 'purity_missing';

export interface LiveGoldRate {
  text: string;
  sourceUrl: string;
  fetchedAt: string;
  fromCache: boolean;
  stale: boolean;
  rate22ktPerGram?: number;
  sanityStatus?: GoldRateSanityStatus;
  valueSanityFail?: boolean;
}

export async function getSunaarLiveGoldRate(): Promise<LiveGoldRate | null> {
  const cached = await readCachedRate();
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < cacheTtlMs) {
    return { ...cached, fromCache: true, stale: false, sanityStatus: 'cached_fresh' };
  }

  if (pendingFetch) return pendingFetch;
  pendingFetch = fetchFreshRate(cached).finally(() => {
    pendingFetch = null;
  });
  return pendingFetch;
}

async function fetchFreshRate(cached: LiveGoldRate | null): Promise<LiveGoldRate | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), fetchTimeoutMs);
    const response = await fetch(sourceUrl, {
      signal: controller.signal,
      headers: {
        'user-agent': 'SunaarBot/0.1 public gold rate fetcher'
      }
    });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`Sunaar website returned ${response.status}`);
    const html = await response.text();
    const candidate = extractGoldRateDetails(html);
    if (!candidate) {
      await writeSanityState('band_rejected', true);
      return usableCachedAfterRejection(cached, 'band_rejected');
    }

    const assessment = assessGoldRateCandidate(candidate, cached);
    if (assessment.status === 'band_rejected') {
      await writeSanityState('band_rejected', true, candidate.rate22ktPerGram);
      return usableCachedAfterRejection(cached, 'band_rejected');
    }
    if (assessment.status === 'deviation_rejected' && !(await hasConfirmedSuspiciousCandidate(candidate))) {
      await writeSanityState('deviation_rejected', true, candidate.rate22ktPerGram);
      return usableCachedAfterRejection(cached, 'deviation_rejected');
    }

    const fresh: LiveGoldRate = { ...candidate, fromCache: false, stale: false, sanityStatus: 'accepted' };
    await writeCachedRate(fresh);
    await clearSuspiciousCandidate();
    await writeSanityState('accepted', false, fresh.rate22ktPerGram);
    return fresh;
  } catch {
    await writeSanityState('fetch_failed', false);
    if (!cached) return null;
    const ageMs = Date.now() - Date.parse(cached.fetchedAt);
    if (ageMs > maxStaleCacheMs) return null;
    return { ...cached, fromCache: true, stale: ageMs > cacheTtlMs, sanityStatus: ageMs > cacheTtlMs ? 'cached_stale' : 'fetch_failed' };
  }
}

export function extractGoldRate(html: string) {
  return extractGoldRateDetails(html)?.text ?? null;
}

export interface GoldRateCandidate {
  text: string;
  sourceUrl: string;
  fetchedAt: string;
  rate22ktPerGram: number;
}

export function extractGoldRateDetails(html: string, fetchedAt = new Date().toISOString()): GoldRateCandidate | null {
  const text = decodeHtml(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const match = text.match(
    /Today(?:'|’|â€™)?s\s+Gold\s+Rate\s*:?\s*Rs\.?\s*([0-9,]+(?:\/-)?)\s*(?:\(?\s*10\s*g\s*\)?)?\s*(22\s*kt|22k|22\s*karat)?/i
  );
  const fallback = !match && /gold\s+rate/i.test(text) ? text.match(/Rs\.?\s*([0-9,]+)(?:\/-)?[\s\S]{0,40}?(22\s*kt|22k|22\s*karat)?/i) : null;
  const rateMatch = match ?? fallback;
  if (!rateMatch) return null;
  if (!rateMatch[2]) return null;
  const numericAmount = Number(rateMatch[1].replace(/[^0-9]/g, ''));
  const rate22ktPerGram = numericAmount / 10;
  if (
    !Number.isFinite(numericAmount) ||
    !Number.isFinite(rate22ktPerGram) ||
    rate22ktPerGram < minSaneRatePerGram ||
    rate22ktPerGram > maxSaneRatePerGram
  ) {
    return null;
  }
  const amount = rateMatch[1].endsWith('/-') ? rateMatch[1] : `${rateMatch[1]}/-`;
  const purity = (rateMatch[2] ?? '22kt').replace(/\s+/g, '');
  return {
    text: `Today's Gold Rate: Rs.${amount} (10g) ${purity}`,
    sourceUrl,
    fetchedAt,
    rate22ktPerGram
  };
}

function usableCachedAfterRejection(cached: LiveGoldRate | null, status: GoldRateSanityStatus): LiveGoldRate | null {
  if (!cached) return null;
  const ageMs = Date.now() - Date.parse(cached.fetchedAt);
  if (ageMs > maxStaleCacheMs) return null;
  return {
    ...cached,
    fromCache: true,
    stale: ageMs > cacheTtlMs,
    sanityStatus: status,
    valueSanityFail: true
  };
}

export function assessGoldRateCandidate(candidate: GoldRateCandidate, lastKnownGood: Pick<LiveGoldRate, 'rate22ktPerGram'> | null) {
  if (candidate.rate22ktPerGram < minSaneRatePerGram || candidate.rate22ktPerGram > maxSaneRatePerGram) {
    return { status: 'band_rejected' as const, valueSanityFail: true };
  }
  const lkg = lastKnownGood?.rate22ktPerGram;
  if (!lkg || lkg <= 0) return { status: 'accepted' as const, valueSanityFail: false };
  const deviation = Math.abs(candidate.rate22ktPerGram - lkg) / lkg;
  if (deviation > maxDeviationRatio) return { status: 'deviation_rejected' as const, valueSanityFail: true };
  return { status: 'accepted' as const, valueSanityFail: false };
}

export async function getGoldRateHealth() {
  const cached = await readCachedRate();
  const sanity = await readJsonSetting<{ status: GoldRateSanityStatus; valueSanityFail: boolean; rate22ktPerGram?: number; updatedAt: string }>(
    sanityKey
  );
  return {
    source_url: sourceUrl,
    sanity_status: sanity?.status ?? (cached ? 'cached_stale' : 'not_available'),
    value_sanity_fail: Boolean(sanity?.valueSanityFail),
    rate_22kt_per_g: cached?.rate22ktPerGram ?? sanity?.rate22ktPerGram ?? null,
    fetched_at: cached?.fetchedAt ?? null,
    updated_at: sanity?.updatedAt ?? null
  };
}

function decodeHtml(value: string) {
  return value
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8217;|&rsquo;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x2F;/g, '/');
}

async function readCachedRate(): Promise<LiveGoldRate | null> {
  const parsed = await readJsonSetting<Partial<LiveGoldRate>>(cacheKey);
  if (parsed?.text && parsed?.sourceUrl && parsed?.fetchedAt) {
    const rate22ktPerGram = parsed.rate22ktPerGram ?? parseRatePerGram(parsed.text);
    return { ...parsed, rate22ktPerGram, fromCache: true, stale: true } as LiveGoldRate;
  }
  return null;
}

async function writeCachedRate(rate: LiveGoldRate) {
  await query(
    `INSERT INTO bot_settings(key, value, updated_at)
     VALUES ($1, $2, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    [
      cacheKey,
      JSON.stringify({
        text: rate.text,
        sourceUrl: rate.sourceUrl,
        fetchedAt: rate.fetchedAt,
        rate22ktPerGram: rate.rate22ktPerGram
      })
    ]
  );
}

async function hasConfirmedSuspiciousCandidate(candidate: GoldRateCandidate) {
  const previous = await readJsonSetting<{ rate22ktPerGram: number; count: number }>(suspiciousKey);
  const count = previous && Math.abs(previous.rate22ktPerGram - candidate.rate22ktPerGram) / candidate.rate22ktPerGram <= 0.01
    ? previous.count + 1
    : 1;
  await query(
    `INSERT INTO bot_settings(key, value, updated_at)
     VALUES ($1, $2, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    [suspiciousKey, JSON.stringify({ rate22ktPerGram: candidate.rate22ktPerGram, count })]
  );
  return count >= 2;
}

async function clearSuspiciousCandidate() {
  await query('DELETE FROM bot_settings WHERE key = $1', [suspiciousKey]);
}

async function writeSanityState(status: GoldRateSanityStatus, valueSanityFail: boolean, rate22ktPerGram?: number) {
  await query(
    `INSERT INTO bot_settings(key, value, updated_at)
     VALUES ($1, $2, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    [sanityKey, JSON.stringify({ status, valueSanityFail, rate22ktPerGram, updatedAt: new Date().toISOString() })]
  );
}

async function readJsonSetting<T>(key: string): Promise<T | null> {
  const result = await query<{ value: string }>('SELECT value FROM bot_settings WHERE key = $1', [key]);
  const raw = result.rows[0]?.value;
  if (!raw) return null;
  try {
    return (typeof raw === 'string' ? JSON.parse(raw) : raw) as T;
  } catch {
    return null;
  }
}

function parseRatePerGram(text: string | undefined) {
  if (!text) return undefined;
  const match = text.match(/Rs\.?\s*([0-9,]+)(?:\/-)?\s*\(10g\)/i);
  if (!match) return undefined;
  const value = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(value) ? value / 10 : undefined;
}
