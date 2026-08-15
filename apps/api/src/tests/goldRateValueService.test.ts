import { describe, expect, it } from 'vitest';
import { verifiedMetalValueForGrams } from '../services/goldRateValueService.js';
import type { LiveGoldRate } from '../services/liveGoldRateService.js';

const websiteRate: LiveGoldRate = {
  text: "Today's Gold Rate: Rs.97,400/- (10g) 22kt",
  sourceUrl: 'https://sunaarbystj.com/',
  fetchedAt: '2026-08-15T06:25:00.000Z',
  fromCache: false,
  stale: false
};

describe('gold rate value service', () => {
  it.each([
    [25, 18, 199_227],
    [100, 18, 796_909],
    [2.5, 14, 15_495],
    [100, 14, 619_818]
  ])('keeps the exact purity ratio until final rounding for %sg %skt', (grams, purityKt, expected) => {
    expect(verifiedMetalValueForGrams(websiteRate, purityKt, grams)).toBe(expected);
  });

  it('uses an owner-published purity rate when one exists', () => {
    const ownerRate: LiveGoldRate = {
      ...websiteRate,
      ratesPer10g: { '24kt': 108_000, '22kt': 99_000, '18kt': 82_000 }
    };

    expect(verifiedMetalValueForGrams(ownerRate, 18, 2.5)).toBe(20_500);
  });
});
