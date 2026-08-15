import type { LiveGoldRate } from './liveGoldRateService.js';

export function verifiedRatePer10g(liveRate: LiveGoldRate, purityKt: number): number | null {
  if (purityKt === 24) return liveRate.ratesPer10g?.['24kt'] ?? null;
  if (purityKt === 22) return liveRate.ratesPer10g?.['22kt'] ?? parseRatePer10g(liveRate.text);
  if (purityKt === 18 && liveRate.ratesPer10g?.['18kt']) return liveRate.ratesPer10g['18kt'];
  const rate22kt = liveRate.ratesPer10g?.['22kt'] ?? parseRatePer10g(liveRate.text);
  return rate22kt ? Math.round(rate22kt * (purityKt / 22)) : null;
}

export function verifiedMetalValueForGrams(
  liveRate: LiveGoldRate,
  purityKt: number,
  grams: number
): number | null {
  if (!Number.isFinite(grams) || grams <= 0 || !Number.isFinite(purityKt) || purityKt <= 0) return null;

  const exactPublishedRate = liveRate.ratesPer10g?.[`${purityKt}kt` as keyof NonNullable<LiveGoldRate['ratesPer10g']>];
  if (exactPublishedRate) return Math.round((exactPublishedRate / 10) * grams);

  const rate22kt = liveRate.ratesPer10g?.['22kt'] ?? parseRatePer10g(liveRate.text);
  if (!rate22kt) return null;

  // Preserve the full purity ratio and round only the final customer value.
  return Math.round((rate22kt / 10) * grams * (purityKt / 22));
}

function parseRatePer10g(text: string | undefined) {
  if (!text) return null;
  const match = text.match(/Rs\.?\s*([0-9,]+)(?:\/-)?\s*\(10g\)/i);
  if (!match) return null;
  const value = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(value) ? value : null;
}
