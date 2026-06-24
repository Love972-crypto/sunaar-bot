import { beforeAll, describe, expect, it } from 'vitest';
import { buildCustomerKbIndex, loadCustomerKbEntries, answerWithCustomerKb } from '../services/customerKbService.js';

describe('customer KB service', () => {
  beforeAll(async () => {
    await buildCustomerKbIndex();
  }, 120000);

  it('loads customer-only KB entries without staff code leakage', async () => {
    const entries = await loadCustomerKbEntries();
    const payload = JSON.stringify(entries);

    expect(entries.length).toBeGreaterThan(15);
    for (const code of ['CHK', 'MMK', 'DLK', 'PRA', 'DRG']) {
      expect(payload).not.toContain(code);
    }
  });

  it('answers manual payment facts from the customer KB', async () => {
    const answer = await answerWithCustomerKb('Can I pay with PhonePe or bank transfer?');

    expect(answer?.answer).toContain('PhonePe');
    expect(answer?.answer).toContain('NEFT/RTGS');
    expect(answer?.answer).toContain('EMI is not available');
    expect(answer?.source_documents[0]?.document_id).toBe('sunaar-kb:payment.modes');
  }, 30000);

  it('mirrors Hinglish for loyalty mobile-number guardrail answers', async () => {
    const answer = await answerWithCustomerKb('Mobile number change karne par loyalty points ka kya hoga?');

    expect(answer?.answer).toContain('ALL points ZERO');
    expect(answer?.answer).toContain('irreversible');
    expect(answer?.answer).not.toContain('Sunaar loyalty points are calculated');
    expect(answer?.source_documents[0]?.document_id).toBe('sunaar-kb:loyalty.program');
  }, 30000);

  it('returns not-sold product scope without availability leakage', async () => {
    const answer = await answerWithCustomerKb('White gold engagement ring milegi?');
    const text = answer?.answer ?? '';

    expect(text).toContain('white gold Sunaar mein available nahi');
    expect(text).not.toContain('stock');
    expect(text).not.toContain('showroom-wise');
    expect(answer?.source_documents[0]?.document_id).toBe('sunaar-kb:products.scope_not_sold');
  }, 30000);

  it('does not answer random out-of-scope prompts from KB', async () => {
    const answer = await answerWithCustomerKb('python code kaise likhte hain');

    expect(answer).toBeNull();
  }, 30000);
});
