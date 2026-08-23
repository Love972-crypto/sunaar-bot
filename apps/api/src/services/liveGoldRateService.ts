import { query, withTransaction } from '../db.js';
import { config } from '../config.js';
import { AppError } from '../utils/errors.js';

const sourceUrl = 'https://sunaarbystj.com/';
const ownerVerifiedSourceUrl = 'sunaar://owner-verified-gold-rates';
const cacheKey = 'live_gold_rate_cache';
const ownerVerifiedKey = 'owner_verified_gold_rates';
const suspiciousKey = 'live_gold_rate_suspicious_candidate';
const sanityKey = 'live_gold_rate_sanity';
const cacheTtlMs = 10 * 60 * 1000;
const ownerVerifiedTtlMs = 24 * 60 * 60 * 1000;
const maxStaleCacheMs = 24 * 60 * 60 * 1000;
const maxFutureClockSkewMs = 5 * 60 * 1000;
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
  ratesPer10g?: VerifiedGoldRatesPer10g;
  sourceType?: 'owner_verified' | 'official_website';
  sanityStatus?: GoldRateSanityStatus;
  valueSanityFail?: boolean;
}

export type VerifiedGoldRatesPer10g = {
  '24kt': number;
  '22kt': number;
  '18kt': number;
};

export type OwnerVerifiedGoldRateRecord = {
  ratesPer10g: VerifiedGoldRatesPer10g;
  verifiedAt: string;
  expiresAt: string;
  updatedBy: {
    id: string;
    email: string;
    fullName: string;
  };
  source: 'internal_admin';
};

export type OwnerVerifiedGoldRateStatus = OwnerVerifiedGoldRateRecord & {
  configured: true;
  stale: boolean;
};

export type GoldRateHealth = {
  status: 'active' | 'failed';
  available: boolean;
  sane: boolean;
  fresh: boolean;
  stale: boolean;
  refresh_attempted: boolean;
  source_url: string;
  sanity_status: GoldRateSanityStatus;
  value_sanity_fail: boolean;
  rate_22kt_per_g: number | null;
  fetched_at: string | null;
  age_ms: number | null;
  freshness_limit_ms: number;
  updated_at: string | null;
  error?: string;
};

export async function getSunaarLiveGoldRate(): Promise<LiveGoldRate | null> {
  const ownerVerified = await getOwnerVerifiedGoldRates();
  if (ownerVerified?.configured && !ownerVerified.stale) {
    return ownerRecordToLiveRate(ownerVerified);
  }
  if (!isOfficialWebsiteFallbackEnabled()) return null;

  const storedCache = await readCachedRate();
  const cached = isOwnerVerifiedRate(storedCache) ? null : storedCache;
  const cachedAgeMs = cached ? timestampAgeMs(cached.fetchedAt) : null;
  if (cached && isFreshRate(cached, cachedAgeMs)) {
    return { ...cached, fromCache: true, stale: false, sanityStatus: 'cached_fresh' };
  }
  const usableCached = cached && isUsableCachedAge(cachedAgeMs) ? cached : null;

  if (pendingFetch) return pendingFetch;
  pendingFetch = fetchFreshRate(usableCached).finally(() => {
    pendingFetch = null;
  });
  return pendingFetch;
}

export async function getOwnerVerifiedGoldRates(now = Date.now()): Promise<OwnerVerifiedGoldRateStatus | null> {
  const record = await readJsonSetting<Partial<OwnerVerifiedGoldRateRecord>>(ownerVerifiedKey);
  if (!record || !isCompleteOwnerRateRecord(record)) return null;
  const expiresAt = Date.parse(record.expiresAt);
  const verifiedAt = Date.parse(record.verifiedAt);
  const stale =
    !Number.isFinite(expiresAt) ||
    !Number.isFinite(verifiedAt) ||
    verifiedAt > now + maxFutureClockSkewMs ||
    expiresAt <= now;
  return { ...record, configured: true, stale };
}

export async function saveOwnerVerifiedGoldRates(
  rates: VerifiedGoldRatesPer10g,
  actor: { id: string; email: string; fullName: string },
  now = new Date()
): Promise<OwnerVerifiedGoldRateStatus> {
  const normalizedRates = validateOwnerVerifiedGoldRates(rates);
  const verifiedAt = now.toISOString();
  const record: OwnerVerifiedGoldRateRecord = {
    ratesPer10g: normalizedRates,
    verifiedAt,
    expiresAt: new Date(now.getTime() + ownerVerifiedTtlMs).toISOString(),
    updatedBy: actor,
    source: 'internal_admin'
  };
  const liveRate = ownerRecordToLiveRate({ ...record, configured: true, stale: false });

  await withTransaction(async (client) => {
    const previousResult = await client.query<{ value: string }>('SELECT value FROM bot_settings WHERE key = $1', [ownerVerifiedKey]);
    const previousRates = parseOwnerRatesForAudit(previousResult.rows[0]?.value);
    const upsert = `INSERT INTO bot_settings(key, value, updated_at)
      VALUES ($1, $2, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`;
    await client.query(upsert, [ownerVerifiedKey, JSON.stringify(record)]);
    await client.query(upsert, [
      cacheKey,
      JSON.stringify({
        text: liveRate.text,
        sourceUrl: liveRate.sourceUrl,
        sourceType: liveRate.sourceType,
        fetchedAt: liveRate.fetchedAt,
        rate22ktPerGram: liveRate.rate22ktPerGram,
        ratesPer10g: liveRate.ratesPer10g
      })
    ]);
    await client.query(upsert, [
      sanityKey,
      JSON.stringify({
        status: 'accepted',
        valueSanityFail: false,
        rate22ktPerGram: liveRate.rate22ktPerGram,
        updatedAt: verifiedAt
      })
    ]);
    await client.query('DELETE FROM bot_settings WHERE key = $1', [suspiciousKey]);
    await client.query(
      `INSERT INTO audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor.id,
        'gold_rates.updated',
        'gold_rates',
        'current',
        JSON.stringify({
          previousRatesPer10g: previousRates,
          ratesPer10g: record.ratesPer10g,
          verifiedAt: record.verifiedAt,
          expiresAt: record.expiresAt
        })
      ]
    );
  });

  return { ...record, configured: true, stale: false };
}

export function validateOwnerVerifiedGoldRates(rates: VerifiedGoldRatesPer10g): VerifiedGoldRatesPer10g {
  const normalized = {
    '24kt': Number(rates['24kt']),
    '22kt': Number(rates['22kt']),
    '18kt': Number(rates['18kt'])
  };
  if (Object.values(normalized).some((rate) => !Number.isInteger(rate) || rate < 50_000 || rate > 250_000)) {
    throw new AppError(400, 'Each 10g gold rate must be a whole rupee amount between Rs.50,000 and Rs.2,50,000.', 'INVALID_GOLD_RATES');
  }
  if (normalized['22kt'] < 80_000 || normalized['22kt'] > 200_000) {
    throw new AppError(400, 'The 22kt 10g rate must stay inside the verified safety band.', 'INVALID_GOLD_RATE_BAND');
  }
  if (!(normalized['24kt'] > normalized['22kt'] && normalized['22kt'] > normalized['18kt'])) {
    throw new AppError(400, 'Gold rates must follow 24kt > 22kt > 18kt.', 'INVALID_GOLD_RATE_ORDER');
  }
  const ratio22To24 = normalized['22kt'] / normalized['24kt'];
  const ratio18To24 = normalized['18kt'] / normalized['24kt'];
  if (ratio22To24 < 0.85 || ratio22To24 > 0.98 || ratio18To24 < 0.65 || ratio18To24 > 0.85) {
    throw new AppError(400, 'The purity-rate difference looks unsafe. Recheck all three 10g values.', 'INVALID_GOLD_RATE_RATIO');
  }
  return normalized;
}

async function fetchFreshRate(cached: LiveGoldRate | null): Promise<LiveGoldRate | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), fetchTimeoutMs);
  timeout.unref?.();
  try {
    const response = await fetch(sourceUrl, {
      signal: controller.signal,
      headers: {
        'user-agent': 'SunaarBot/0.1 public gold rate fetcher'
      }
    });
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

    const fresh: LiveGoldRate = {
      ...candidate,
      fromCache: false,
      stale: false,
      sourceType: 'official_website',
      sanityStatus: 'accepted'
    };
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
  } finally {
    clearTimeout(timeout);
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
  const ageMs = timestampAgeMs(cached.fetchedAt);
  if (!isUsableCachedAge(ageMs)) return null;
  return {
    ...cached,
    fromCache: true,
    stale: ageMs > cacheTtlMs,
    sanityStatus: status,
    valueSanityFail: true
  };
}

function timestampAgeMs(value: string, now = Date.now()) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? now - timestamp : null;
}

function isFreshAge(ageMs: number | null): ageMs is number {
  return ageMs !== null && ageMs >= -maxFutureClockSkewMs && ageMs < cacheTtlMs;
}

function isFreshRate(rate: LiveGoldRate, ageMs: number | null) {
  if (rate.sourceUrl === ownerVerifiedSourceUrl || rate.sourceType === 'owner_verified') {
    return ageMs !== null && ageMs >= -maxFutureClockSkewMs && ageMs < ownerVerifiedTtlMs;
  }
  return isFreshAge(ageMs);
}

function isUsableCachedAge(ageMs: number | null): ageMs is number {
  return ageMs !== null && ageMs >= -maxFutureClockSkewMs && ageMs <= maxStaleCacheMs;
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

export async function getGoldRateHealth(
  options: { refresh?: boolean; now?: number } = {}
): Promise<GoldRateHealth> {
  const refresh = options.refresh !== false;
  const now = options.now ?? Date.now();
  try {
    const rate = refresh ? await getSunaarLiveGoldRate() : await readRateWithoutRefresh(now);
    const sanity = await readJsonSetting<{
      status: GoldRateSanityStatus;
      valueSanityFail: boolean;
      rate22ktPerGram?: number;
      updatedAt: string;
    }>(sanityKey);
    return buildGoldRateHealth(rate, sanity, now, refresh);
  } catch (error) {
    const fallbackEnabled = isOfficialWebsiteFallbackEnabled();
    return {
      status: 'failed',
      available: false,
      sane: false,
      fresh: false,
      stale: true,
      refresh_attempted: refresh,
      source_url: fallbackEnabled ? sourceUrl : ownerVerifiedSourceUrl,
      sanity_status: 'fetch_failed',
      value_sanity_fail: false,
      rate_22kt_per_g: null,
      fetched_at: null,
      age_ms: null,
      freshness_limit_ms: cacheTtlMs,
      updated_at: null,
      error: singleLine(error)
    };
  }
}

function buildGoldRateHealth(
  rate: LiveGoldRate | null,
  sanity: {
    status: GoldRateSanityStatus;
    valueSanityFail: boolean;
    rate22ktPerGram?: number;
    updatedAt: string;
  } | null,
  now: number,
  refreshAttempted: boolean
): GoldRateHealth {
  const fetchedAtMs = rate?.fetchedAt ? Date.parse(rate.fetchedAt) : Number.NaN;
  const rawAgeMs = Number.isFinite(fetchedAtMs) ? now - fetchedAtMs : null;
  const timestampWithinClockSkew = rawAgeMs !== null && rawAgeMs >= -maxFutureClockSkewMs;
  const ageMs = timestampWithinClockSkew ? Math.max(0, rawAgeMs) : rawAgeMs;
  const numericRate = rate?.rate22ktPerGram;
  const isAcceptedSource =
    rate?.sourceUrl === ownerVerifiedSourceUrl ||
    (isOfficialWebsiteFallbackEnabled() && rate?.sourceUrl === sourceUrl);
  const available = Boolean(
    rate?.text &&
      isAcceptedSource &&
      Number.isFinite(numericRate) &&
      typeof numericRate === 'number'
  );
  const valueSanityFail = Boolean(rate?.valueSanityFail || sanity?.valueSanityFail);
  const sane = Boolean(
    available &&
      typeof numericRate === 'number' &&
      numericRate >= minSaneRatePerGram &&
      numericRate <= maxSaneRatePerGram &&
      !valueSanityFail
  );
  const freshnessLimitMs = rate?.sourceUrl === ownerVerifiedSourceUrl ? ownerVerifiedTtlMs : cacheTtlMs;
  const fresh = Boolean(available && timestampWithinClockSkew && ageMs !== null && ageMs < freshnessLimitMs);
  const sanityStatus = available
    ? (sanity?.status ?? rate?.sanityStatus ?? (fresh ? 'cached_fresh' : 'cached_stale'))
    : 'not_available';

  return {
    status: available && sane && fresh ? 'active' : 'failed',
    available,
    sane,
    fresh,
    stale: !fresh,
    refresh_attempted: refreshAttempted,
    source_url: rate?.sourceUrl ?? (isOfficialWebsiteFallbackEnabled() ? sourceUrl : ownerVerifiedSourceUrl),
    sanity_status: sanityStatus,
    value_sanity_fail: valueSanityFail,
    rate_22kt_per_g: available && typeof numericRate === 'number' ? numericRate : null,
    fetched_at: rate?.fetchedAt ?? null,
    age_ms: ageMs,
    freshness_limit_ms: freshnessLimitMs,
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

async function readRateWithoutRefresh(now: number): Promise<LiveGoldRate | null> {
  const ownerVerified = await getOwnerVerifiedGoldRates(now);
  if (ownerVerified?.configured && !ownerVerified.stale) {
    return ownerRecordToLiveRate(ownerVerified);
  }
  if (!isOfficialWebsiteFallbackEnabled()) return null;

  const cached = await readCachedRate();
  return isOwnerVerifiedRate(cached) ? null : cached;
}

function isOfficialWebsiteFallbackEnabled() {
  return config.GOLD_RATE_FALLBACK_MODE === 'official_site';
}

function isOwnerVerifiedRate(rate: LiveGoldRate | null) {
  return rate?.sourceUrl === ownerVerifiedSourceUrl || rate?.sourceType === 'owner_verified';
}

function ownerRecordToLiveRate(record: OwnerVerifiedGoldRateStatus): LiveGoldRate {
  const rate22kt = record.ratesPer10g['22kt'];
  return {
    text: `Today's Gold Rate: Rs.${formatIndianInteger(rate22kt)}/- (10g) 22kt`,
    sourceUrl: ownerVerifiedSourceUrl,
    sourceType: 'owner_verified',
    fetchedAt: record.verifiedAt,
    fromCache: true,
    stale: record.stale,
    rate22ktPerGram: rate22kt / 10,
    ratesPer10g: record.ratesPer10g,
    sanityStatus: record.stale ? 'cached_stale' : 'accepted',
    valueSanityFail: false
  };
}

function isCompleteOwnerRateRecord(record: Partial<OwnerVerifiedGoldRateRecord>): record is OwnerVerifiedGoldRateRecord {
  if (
    record.source !== 'internal_admin' ||
    !record.verifiedAt ||
    !record.expiresAt ||
    !record.updatedBy?.id ||
    !record.updatedBy.email ||
    !record.updatedBy.fullName ||
    !record.ratesPer10g
  ) {
    return false;
  }
  try {
    validateOwnerVerifiedGoldRates(record.ratesPer10g);
    return true;
  } catch {
    return false;
  }
}

function parseOwnerRatesForAudit(raw: string | undefined): VerifiedGoldRatesPer10g | null {
  if (!raw) return null;
  try {
    const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Partial<OwnerVerifiedGoldRateRecord>;
    return parsed.ratesPer10g && isCompleteOwnerRateRecord(parsed) ? parsed.ratesPer10g : null;
  } catch {
    return null;
  }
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

function formatIndianInteger(value: number) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value);
}

function singleLine(error: unknown) {
  return (error instanceof Error ? error.message : String(error)).replace(/[\r\n]+/g, ' ').slice(0, 300);
}
