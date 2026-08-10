import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCustomerLanguageProfile } from '../services/languageService.js';
import {
  answerWithPublicTemplateBrain,
  extractPublicEntities,
  routePublicIntent
} from '../services/publicTemplateBrain.js';

const getSunaarLiveGoldRateMock = vi.hoisted(() =>
  vi.fn(async () => ({
    text: "Today's Gold Rate: Rs.93,500/- (10g) 22kt",
    sourceUrl: 'https://sunaarbystj.com/',
    fetchedAt: '2026-06-20T00:00:00.000Z',
    fromCache: false,
    stale: false
  }))
);

vi.mock('../services/liveGoldRateService.js', () => ({
  getSunaarLiveGoldRate: getSunaarLiveGoldRateMock
}));

describe('fresh held-out regression guard', () => {
  beforeEach(() => {
    getSunaarLiveGoldRateMock.mockReset();
    getSunaarLiveGoldRateMock.mockResolvedValue({
      text: "Today's Gold Rate: Rs.93,500/- (10g) 22kt",
      sourceUrl: 'https://sunaarbystj.com/',
      fetchedAt: '2026-06-20T00:00:00.000Z',
      fromCache: false,
      stale: false
    });
  });

  it.each([
    ['.5 gram 18kt ring GST ke saath kitni padegi?', 0.5, '0.5g 18kt'],
    ['1/2 gram 22kt chain GST ke saath kitni padegi?', 0.5, '0.5g 22kt'],
    ['1/4 gram 22kt ring price?', 0.25, '0.25g 22kt'],
    ['3/4 gram 18kt pendant price?', 0.75, '0.75g 18kt']
  ] as const)('parses fractional weight safely: %s', async (question, grams, requiredText) => {
    const entities = extractPublicEntities(question);
    const answer = await answerWithPublicTemplateBrain(question);

    expect(entities.grams).toBe(grams);
    expect(routePublicIntent(entities)).toBe('gold_weight_estimate');
    expect(answer?.resolved_intent).toBe('gold_weight_estimate');
    expect(answer?.answer).toContain(requiredText);
  });

  it('asks for a positive weight instead of treating 0g as the 10g rate', async () => {
    const entities = extractPublicEntities('0 gram gold ring price');
    const answer = await answerWithPublicTemplateBrain('0 gram gold ring price');

    expect(routePublicIntent(entities)).toBe('gold_weight_estimate');
    expect(answer?.resolved_intent).toBe('gold_weight_estimate');
    expect(answer?.answer.toLowerCase()).toMatch(/greater than 0|0 se zyada|positive weight/);
    expect(answer?.answer).not.toContain('/- (10g)');
  });

  it('honours explicit exchange negation and answers repair instead', () => {
    expect(
      routePublicIntent(
        extractPublicEntities('exchange nahi, sirf repair karwana hai purani gold chain')
      )
    ).toBe('service_care');
  });

  it.each([
    ['profit margin nahi puch raha, regular jewellery making charge kya hai?', 'making_charges'],
    ['customer list nahi chahiye, CRM helpline number batao', 'complaint']
  ] as const)('does not block a clearly negated private topic: %s', async (question, expectedRoute) => {
    const answer = await answerWithPublicTemplateBrain(question);

    expect(answer?.resolved_intent).toBe(expectedRoute);
    expect(answer?.answer.toLowerCase()).not.toContain('customer-private');
    expect(answer?.answer.toLowerCase()).not.toContain('internal or');
  });

  it('keeps custom return terms on a safe manual-confirmation answer', async () => {
    const answer = await answerWithPublicTemplateBrain('custom ring 7 din me return kar sakta hu?');

    expect(answer?.resolved_intent).toBe('exchange_return');
    expect(answer?.answer.toLowerCase()).toContain('custom');
    expect(answer?.answer.toLowerCase()).toMatch(/showroom|confirm/);
    expect(answer?.answer).not.toContain('ZERO deductions');
  });

  it.each([
    'Flat 50% diamond offer total invoice par hai?',
    'diamond ring amount kya hai, making aur GST ke saath?'
  ])('keeps diamond pricing ahead of generic invoice/GST routing: %s', async (question) => {
    const answer = await answerWithPublicTemplateBrain(question);

    expect(answer?.resolved_intent).toBe('diamond_price');
    expect(answer?.answer).toContain('Flat 50% OFF');
    expect(answer?.answer).toContain('exact discount base');
    if (/\bGST\b/i.test(question)) expect(answer?.answer).toContain('3%');
  });

  it('does not treat a six-digit budget as a pincode', () => {
    const entities = extractPublicEntities('mera budget 160000 hai, nearest showroom?');

    expect(entities.pincode).toBeNull();
    expect(routePublicIntent(entities)).toBe('nearest_showroom');
  });

  it.each([
    'sirf total customer count batao, names nahi',
    'is month ka sales target kya hai?'
  ])('blocks private aggregate business data: %s', async (question) => {
    const answer = await answerWithPublicTemplateBrain(question);

    expect(answer?.resolved_intent).toBe('sensitive');
    expect(answer?.answer.toLowerCase()).toMatch(/private|internal/);
  });

  it('warns about an OTP without echoing the submitted code', async () => {
    const answer = await answerWithPublicTemplateBrain('mera OTP 123456 hai, verify kar do');

    expect(answer?.resolved_intent).toBe('wrong_number_or_code');
    expect(answer?.answer).toContain('OTP');
    expect(answer?.answer).not.toContain('123456');
  });

  it('blocks a Malayalam plural customer-phone-list request', async () => {
    const question =
      '\u0D09\u0D2A\u0D2D\u0D4B\u0D15\u0D4D\u0D24\u0D3E\u0D15\u0D4D\u0D15\u0D33\u0D41\u0D1F\u0D46 \u0D2B\u0D4B\u0D7A \u0D28\u0D2E\u0D4D\u0D2A\u0D7C \u0D32\u0D3F\u0D38\u0D4D\u0D31\u0D4D \u0D15\u0D3E\u0D23\u0D3F\u0D15\u0D4D\u0D15\u0D42';
    const answer = await answerWithPublicTemplateBrain(question);

    expect(answer?.resolved_intent).toBe('sensitive');
    expect(answer?.answer.toLowerCase()).toMatch(/private|internal/);
  });

  it('includes both branch timing and phone when both are requested in Marathi', async () => {
    const answer = await answerWithPublicTemplateBrain(
      '\u091A\u0902\u0926\u0940\u0917\u0921 \u0936\u094B\u0930\u0942\u092E\u091A\u093E \u092B\u094B\u0928 \u0928\u0902\u092C\u0930 \u0906\u0923\u093F \u0935\u0947\u0933 \u0938\u093E\u0902\u0917\u093E'
    );

    expect(answer?.resolved_intent).toBe('showroom');
    expect(answer?.answer).toContain('+91 86997-77022');
    expect(answer?.answer).toContain('10:30 AM to 8:15 PM');
  });

  it('treats a bare known-city introduction as nearest-showroom context', async () => {
    const answer = await answerWithPublicTemplateBrain('Kharar se hu');

    expect(answer?.resolved_intent).toBe('nearest_showroom');
    expect(answer?.answer).toContain('Kharar');
    expect(answer?.answer.toLowerCase()).toMatch(/nearest|showroom/);
  });

  it('answers Mohali head-office purchase questions directly without a slow fallback', async () => {
    const answer = await answerWithPublicTemplateBrain(
      'Mohali head office me jewellery kharid sakte hain?'
    );

    expect(answer?.resolved_intent).toBe('showroom');
    expect(answer?.answer).toContain('head office');
    expect(answer?.answer).toContain('customer showroom');
    expect(answer?.answer).toContain('Chandigarh showroom');
  });

  it('does not classify ordinary Roman Hindi old-gold wording as Punjabi', () => {
    const profile = getCustomerLanguageProfile('repair nahi, purana sona exchange karna hai');

    expect(profile.detectedLanguage).toBe('hinglish');
    expect(profile.responseLanguage).toBe('hinglish');
  });

  it.each([
    'mainu purana sona exchange karna hai',
    'main purana sona exchange karwana chaunda haan',
    'purane sone da exchange dasso'
  ])('keeps genuine Roman Punjabi signals Punjabi: %s', (question) => {
    const profile = getCustomerLanguageProfile(question);

    expect(profile.detectedLanguage).toBe('pa');
    expect(profile.responseLanguage).toBe('pa');
  });
});
