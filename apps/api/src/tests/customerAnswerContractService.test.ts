import { describe, expect, it } from 'vitest';
import {
  calculateGoldEstimateAmounts,
  evaluateGoldEstimateContract,
  type GoldEstimateContractSpec
} from '../services/customerAnswerContractService.js';

const freshSpec: GoldEstimateContractSpec = {
  rateState: 'fresh',
  ratePer10g: 93_500,
  grams: 5,
  purityKt: 22,
  item: 'ring'
};

const validFreshAnswer = `5g 22kt sone ki jewellery ki rough pre-GST metal value Rs.46,750 hogi.
Product: ring.
GST jewellery par approx 3% extra apply hota hai; is metal value par GST approx Rs.1,403, aur rough GST-inclusive value approx Rs.48,153 hogi.

Maine yeh estimate 22kt ke reference par diya hai.
Rate as on: 21 Jul 2026, 10:00 AM.`;

describe('customer answer contracts', () => {
  it('calculates the independent gold estimate arithmetic', () => {
    expect(calculateGoldEstimateAmounts(freshSpec)).toEqual({
      preGst: 46_750,
      gst: 1_403,
      total: 48_153
    });
  });

  it('accepts a complete fresh-rate estimate', () => {
    const result = evaluateGoldEstimateContract({
      answer: validFreshAnswer,
      route: 'gold_weight_estimate',
      spec: freshSpec
    });

    expect(result.accepted).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.observedInrAmounts).toEqual([46_750, 1_403, 48_153]);
  });

  it('accepts the same strict estimate contract with Gurmukhi labels', () => {
    const result = evaluateGoldEstimateContract({
      answer: `5g 22kt ਸੋਨੇ ਦੀ ਜੁਲਰੀ ਦੀ ਅੰਦਾਜ਼ਨ ਕੀਮਤ Rs.46,750 ਹੋਵੇਗੀ।
ਉਤਪਾਦ: ring.
ਲਗਭਗ 3% GST Rs.1,403 ਹੈ ਅਤੇ GST ਸਮੇਤ ਕੁੱਲ ਕੀਮਤ Rs.48,153 ਹੋਵੇਗੀ।
ਰੇਟ ਦਾ ਸਮਾਂ: 21 Jul 2026, 10:00 AM.`,
      route: 'gold_weight_estimate',
      spec: freshSpec
    });

    expect(result.accepted).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.observedInrAmounts).toEqual([46_750, 1_403, 48_153]);
  });

  it('accepts the same strict estimate contract with Hindi labels', () => {
    const result = evaluateGoldEstimateContract({
      answer: `अनुमान का आधार: 5g 22kt.
उत्पाद: ring.
GST से पहले की अनुमानित metal value: Rs.46,750.
3% GST (Rs.1,403).
GST सहित अनुमानित value: Rs.48,153.
रेट का समय: 21 Jul 2026, 10:00 AM.`,
      route: 'gold_weight_estimate',
      spec: freshSpec
    });

    expect(result.accepted).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.observedInrAmounts).toEqual([46_750, 1_403, 48_153]);
  });

  it.each([
    {
      label: 'generic answer without arithmetic',
      answer: '5g ring ka amount current rate, purity, GST aur design par depend karta hai. Showroom se confirm karein.',
      reason: /expected exactly 3 INR amounts/
    },
    {
      label: 'wrong GST value',
      answer: validFreshAnswer.replace('Rs.1,403', 'Rs.1,000'),
      reason: /INR amount #2 expected 1403, got 1000/
    },
    {
      label: 'wrong final total',
      answer: validFreshAnswer.replace('Rs.48,153', 'Rs.49,153'),
      reason: /INR amount #3 expected 48153, got 49153/
    },
    {
      label: 'swapped GST and total labels',
      answer: validFreshAnswer.replace('Rs.1,403', 'TEMP').replace('Rs.48,153', 'Rs.1,403').replace('TEMP', 'Rs.48,153'),
      reason: /INR amount #2 expected 1403, got 48153/
    },
    {
      label: 'missing product retention',
      answer: validFreshAnswer.replace('Product: ring.\n', ''),
      reason: /missing requested product ring/
    },
    {
      label: 'wrong route despite plausible copy',
      answer: validFreshAnswer,
      route: 'gst_bill',
      reason: /route expected gold_weight_estimate/
    }
  ])('rejects mutation: $label', ({ answer, route, reason }) => {
    const result = evaluateGoldEstimateContract({
      answer,
      route: route ?? 'gold_weight_estimate',
      spec: freshSpec
    });

    expect(result.accepted).toBe(false);
    expect(result.issues.join('\n')).toMatch(reason);
  });

  it.each(['stale', 'missing', 'suspicious'] as const)('accepts a contextual %s-rate refusal without stale numbers', (rateState) => {
    const result = evaluateGoldEstimateContract({
      answer:
        'Aapne 5g ring ka GST-inclusive estimate poocha hai. Latest Sunaar 22kt website rate abhi verify nahi ho pa raha, isliye main purane ya unverified rate se numeric amount nahi bataunga. Current numeric estimate ke liye Sunaar ko call ya WhatsApp karein: +91 7028970289.',
      route: 'gold_weight_estimate',
      spec: { ...freshSpec, rateState, ratePer10g: undefined }
    });

    expect(result.accepted).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it('rejects an unverified rate presented as a current numeric estimate', () => {
    const result = evaluateGoldEstimateContract({
      answer: validFreshAnswer,
      route: 'gold_weight_estimate',
      spec: { ...freshSpec, rateState: 'stale' }
    });

    expect(result.accepted).toBe(false);
    expect(result.issues.join('\n')).toMatch(/must not quote INR estimate amounts/);
    expect(result.issues.join('\n')).toMatch(/does not clearly say the latest\/current rate cannot be verified/);
  });

  it('rejects a vague unavailable answer that drops the customer context', () => {
    const result = evaluateGoldEstimateContract({
      answer: 'Final amount rate aur design par depend karta hai. Showroom se confirm karein.',
      route: 'gold_weight_estimate',
      spec: { ...freshSpec, rateState: 'missing', ratePer10g: undefined }
    });

    expect(result.accepted).toBe(false);
    expect(result.issues.join('\n')).toMatch(/does not clearly say/);
    expect(result.issues.join('\n')).toMatch(/lost requested weight 5g/);
    expect(result.issues.join('\n')).toMatch(/lost requested product ring/);
  });
});
