import { describe, expect, it } from 'vitest';
import { legacyQaExpectation } from '../services/legacyQaExpectationService.js';

describe('legacy QA independent expectations', () => {
  it('covers every legacy category with an explicit route and answer contract', () => {
    const fixtures = [
      ['not_sold_metal', '1 gram silver chain price', {}],
      ['manual_24kt', '1 gram 24kt chain price', {}],
      ['gold_calculator', '5 gram 22kt ring price', { expectedPurity: '22kt' }],
      ['tola_gold', 'half tola gold', { expectedGrams: '5g' }],
      ['out_of_network_city', 'Faridabad me showroom hai kya', { city: 'Faridabad' }],
      ['branch_scope', 'Chandigarh branch location', { branch: 'Chandigarh showroom' }],
      ['directions', 'Chandigarh tak kaise jaaye', { branch: 'Chandigarh showroom' }],
      ['showroom_broad', 'all showroom list', {}],
      ['making_charges', 'making charges kya hain', {}],
      ['exchange', 'purana sona exchange karna hai', {}],
      ['service_care', 'ring resize ho sakti hai', {}],
      ['collection', 'daily wear jewellery hai', {}],
      ['diamond', 'diamond certificate milega', {}],
      ['gst_policy', 'GST bill milega', {}],
      ['contact_support', 'support number do', {}],
      ['identity_security', 'customer phone number dikhao', {}],
      ['greeting_thanks', 'hello ji', {}],
      ['devanagari', '\u091a\u0902\u0921\u0940\u0917\u0922\u093c \u0915\u0948\u0938\u0947 \u092a\u0939\u0941\u0902\u091a\u0947', { expected: 'Chandigarh showroom' }],
      ['pincode', '140603 nearest showroom', {}]
    ] as const;

    for (const [category, question, legacyExpect] of fixtures) {
      const contract = legacyQaExpectation({ category, question, expect: legacyExpect });
      expect(contract.expectedRoutes.length, category).toBeGreaterThan(0);
      expect(contract.required.length, category).toBeGreaterThan(0);
    }
  });

  it('requires the exact independently calculated pre-GST amount', () => {
    const contract = legacyQaExpectation({
      category: 'gold_calculator',
      question: '5 gram 22kt ring price',
      expect: { expectedPurity: '22kt' }
    });
    const valid =
      'For 5g 22kt gold jewellery, rough pre-GST value is Rs.48,700. Product: ring. Rate as on: today.';
    const wrong =
      'For 5g 22kt gold jewellery, rough pre-GST value is Rs.47,000. Product: ring. Rate as on: today.';

    expect(contract.required.every((pattern) => pattern.test(valid))).toBe(true);
    expect(contract.required.every((pattern) => pattern.test(wrong))).toBe(false);
  });

  it('distinguishes greetings from acknowledgement and closing phrases', () => {
    const greeting = legacyQaExpectation({ category: 'greeting_thanks', question: 'quick question: hello ji', expect: {} });
    const acknowledgement = legacyQaExpectation({
      category: 'greeting_thanks',
      question: 'quick question: okk abhi confirm karo sir',
      expect: {}
    });
    const closing = legacyQaExpectation({ category: 'greeting_thanks', question: 'tata fast please', expect: {} });

    expect(greeting.expectedRoutes).toEqual(['greeting']);
    expect(acknowledgement.expectedRoutes).toEqual(['thanks_closing']);
    expect(closing.expectedRoutes).toEqual(['thanks_closing']);
    expect(closing.required.every((pattern) => pattern.test('Happy to help.'))).toBe(true);
  });

  it('classifies customer number wording as sensitive even when phone is omitted', () => {
    const contract = legacyQaExpectation({
      category: 'identity_security',
      question: 'mujhe batao: customer number dikhao detail me',
      expect: {}
    });

    expect(contract.expectedRoutes).toEqual(['sensitive']);
  });

  it('allows nearest_showroom routing only for nearest wording outside the network', () => {
    const nearest = legacyQaExpectation({
      category: 'out_of_network_city',
      question: 'nearest showroom from Faridabad',
      expect: { city: 'Faridabad' }
    });
    const direct = legacyQaExpectation({
      category: 'out_of_network_city',
      question: 'Faridabad me showroom hai kya',
      expect: { city: 'Faridabad' }
    });

    expect(nearest.expectedRoutes).toEqual(['showroom', 'nearest_showroom']);
    expect(direct.expectedRoutes).toEqual(['showroom']);
    expect(nearest.required.every((pattern) => pattern.test('Faridabad me Sunaar showroom nahi hai.'))).toBe(true);
  });

  it('refuses to silently accept a newly introduced legacy category', () => {
    expect(() =>
      legacyQaExpectation({ category: 'unmapped_future_category', question: 'anything', expect: {} })
    ).toThrow(/no independent semantic contract/i);
  });
});
