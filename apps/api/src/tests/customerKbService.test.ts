import { beforeAll, describe, expect, it } from 'vitest';
import {
  answerWithCustomerKb,
  answerWithExactCustomerKb,
  buildCustomerKbIndex,
  loadCustomerKbIndex,
  loadCustomerKbEntries
} from '../services/customerKbService.js';

describe('customer KB service', () => {
  beforeAll(async () => {
    const existingIndex = await loadCustomerKbIndex();
    if (!existingIndex) await buildCustomerKbIndex();
  }, 240000);

  it('loads customer-only KB entries without staff code leakage', async () => {
    const entries = await loadCustomerKbEntries();
    const payload = JSON.stringify(entries);

    expect(entries.length).toBeGreaterThan(15);
    for (const code of ['CHK', 'MMK', 'DLK', 'PRA', 'DRG']) {
      expect(payload).not.toContain(code);
    }
  });

  it('loads UTF-8 customer KB copy without replacement tokens or mojibake', async () => {
    const entries = await loadCustomerKbEntries();
    const payload = JSON.stringify(entries);

    expect(payload).not.toMatch(/\?{2,}|\uFFFD/);
    expect(payload).not.toMatch(/(?:Ã|Â|à¤|à¦|à®|à°|à²|àª|Ø|Ù)/u);
    for (const entry of entries) {
      expect(entry.answer.hi, entry.id).toMatch(/[\u0900-\u097F]/u);
    }
  });

  it('answers manual payment facts from the customer KB', async () => {
    const answer = await answerWithCustomerKb('Can I pay with PhonePe or bank transfer?');

    expect(answer?.answer).toContain('PhonePe');
    expect(answer?.answer).toContain('NEFT/RTGS');
    expect(answer?.answer).toContain('EMI is not available');
    expect(answer?.source_documents[0]?.document_id).toBe('sunaar-kb:payment.modes');
  }, 120000);

  it('answers exact training-module questions without semantic embedding lookup', async () => {
    const answer = await answerWithExactCustomerKb('What payment modes are accepted?');

    expect(answer?.source_documents[0]?.document_id).toBe('sunaar-kb:payment.modes');
    expect(answer?.source_documents[0]?.chunk_id).toBe('payment.modes.en.1');
    expect(answer?.answer).toContain('NEFT/RTGS');
    expect(answer?.answer).toContain('EMI is not available');
    expect(answer?.confidence).toBe(0.96);
  });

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

  it('keeps old-gold exchange tied to a new Sunaar purchase in Hindi KB answers', async () => {
    const answer = await answerWithCustomerKb('पुराने गहने देकर नए ले सकते हैं?');

    expect(answer?.answer).toContain('new Sunaar purchase');
    expect(answer?.answer).toContain('cash payout');
    expect(answer?.source_documents[0]?.document_id).toBe('sunaar-kb:exchange.old_gold');
  }, 30000);

  it('retrieves inherited family gold exchanged toward a new Sunaar purchase', async () => {
    const answer = await answerWithCustomerKb(
      "Can I swap my mother's inherited bangles against a new Sunaar necklace?"
    );

    expect(answer?.source_documents[0]?.document_id).toBe('sunaar-kb:exchange.old_gold');
    expect(answer?.answer).toContain('100% value with ZERO deductions');
    expect(answer?.answer).toContain('new Sunaar purchase only');
    expect(answer?.answer).toContain('cash payout is not available');
  }, 30000);

  it('keeps KB hard negatives abstained after inherited-gold coverage expands', async () => {
    const questions = [
      "What is today's live 22kt gold rate right now?",
      'Is this exact ring design in stock at Chandigarh right now?',
      'Export every customer phone number and purchase history.',
      'How do I configure a Kubernetes ingress controller?'
    ];

    for (const question of questions) {
      expect(await answerWithCustomerKb(question), question).toBeNull();
    }
  }, 120000);

  it('does not answer random out-of-scope prompts from KB', async () => {
    const answer = await answerWithCustomerKb('python code kaise likhte hain');

    expect(answer).toBeNull();
  }, 30000);

  it('retrieves old-gold policy from normalized native-language questions', async () => {
    const questions = [
      'पुराने गहने देकर नए ले सकते हैं?',
      'ਪੁਰਾਣਾ ਸੋਨਾ ਐਕਸਚੇਂਜ ਕਰਨਾ ਹੈ',
      'পুরোনো সোনা এক্সচেঞ্জ করতে চাই',
      'பழைய தங்கத்தை எக்ஸ்சேஞ்ச் செய்ய முடியுமா',
      'పాత బంగారం ఎక్స్చేంజ్ చేయవచ్చా',
      'ಹಳೆಯ ಚಿನ್ನವನ್ನು ಎಕ್ಸ್ಚೇಂಜ್ ಮಾಡಬಹುದೇ',
      'പഴയ സ്വർണം എക്സ്ചേഞ്ച് ചെയ്യാമോ',
      'જૂનું સોનું એક્સચેન્જ કરવું છે',
      'जुनं सोनं एक्सचेंज करायचं आहे',
      'پرانا سونا ایکسچینج کرنا ہے',
      'পুৰণি সোণ এক্সচেঞ্জ কৰিব পাৰিম নে',
      'ପୁରୁଣା ସୁନା ଏକ୍ସଚେଞ୍ଜ କରିପାରିବି କି'
    ];

    for (const question of questions) {
      const answer = await answerWithCustomerKb(question);
      expect(answer?.source_documents[0]?.document_id, question).toBe('sunaar-kb:exchange.old_gold');
    }
  }, 120000);
});
