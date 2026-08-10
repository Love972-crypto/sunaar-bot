import { describe, expect, it } from 'vitest';
import { renderNativePublicAnswer } from '../services/nativeAnswerRenderer.js';

describe('native public answer renderer', () => {
  it('preserves the verified gold rate, timestamp, and public contact', () => {
    const answer = renderNativePublicAnswer({
      language: 'gu',
      topic: 'gold_rate',
      answer:
        'Today Sunaar 22kt gold rate is Rs.97,400/- (10g) 22kt.\nRate as on: 28 Jul 2026, 2:56 pm.\nCall/WhatsApp: +91 70289 70289.'
    });

    expect(answer).toContain('Rs.97,400/- (10g) 22kt');
    expect(answer).toContain('28 Jul 2026, 2:56 pm');
    expect(answer).toContain('+91 70289 70289');
  });

  it('keeps every value in a three-amount GST estimate', () => {
    const answer = renderNativePublicAnswer({
      language: 'bn',
      topic: 'estimate',
      answer:
        'For 2g 22kt gold jewellery, the rough pre-GST metal value is Rs.19,480.\nProduct: chain.\nJewellery GST is approximately 3% extra; on this metal value, GST is approx Rs.584, and the rough GST-inclusive value is approx Rs.20,064.\nRegular/non-custom gold jewellery has 0% making charges; a custom order has 5% making.\nRate as on: 28 Jul 2026, 2:56 pm.'
    });

    expect(answer).toContain('2g 22kt');
    expect(answer).toContain('Product: chain');
    expect(answer).toContain('Rs.19,480');
    expect(answer).toContain('3%');
    expect(answer).toContain('Rs.584');
    expect(answer).not.toContain('Rs.584,');
    expect(answer).toContain('Rs.20,064');
    expect(answer).toContain('Regular/non-custom jewellery: 0% making');
    expect(answer).toContain('Custom order: 5% making');
    expect(answer).toContain('Rate as on: 28 Jul 2026, 2:56 pm');
  });

  it('does not mistake the final value for GST when a short estimate has two amounts', () => {
    const answer = renderNativePublicAnswer({
      language: 'ta',
      topic: 'estimate',
      answer:
        '2g 22kt sone ki jewellery ki rough pre-GST metal value Rs.18,700 hogi. GST jewellery par approx 3% extra apply hota hai; rough GST-inclusive value approx Rs.19,261 hogi.'
    });

    expect(answer).toContain('Pre-GST metal value: Rs.18,700');
    expect(answer).toContain('3% GST.');
    expect(answer).toContain('GST-inclusive rough value: Rs.19,261');
    expect(answer).not.toContain('3% GST (Rs.19,261)');
  });

  it('uses a direct native tax answer when there is no gram estimate', () => {
    const answer = renderNativePublicAnswer({
      language: 'ur',
      topic: 'estimate',
      resolvedIntent: 'gst_bill',
      answer:
        'Yes, Sunaar provides a GST bill/invoice for purchases. Gold/jewellery purchases have approximately 3% GST extra. The final bill is confirmed at the showroom.'
    });

    expect(answer).toContain('تقریباً 3% GST اضافی');
    expect(answer).not.toContain('دیے گئے وزن');
    expect(answer).not.toContain('Yes, Sunaar provides');
  });

  it('classifies a saved lead before the generic callback topic and preserves its proof', () => {
    const answer = renderNativePublicAnswer({
      language: 'hi',
      topic: 'callback',
      resolvedIntent: 'callback',
      answer:
        'आपकी enquiry note कर ली गई है (ref #6ba2adfc). Sunaar team को bridal/wedding jewellery requirement, Ambala city/showroom और contact details मिल गए हैं। Priority: high. जल्दी follow-up के लिए call/WhatsApp: +91 70289 70289.'
    });

    expect(answer).toContain('ref #6ba2adfc');
    expect(answer).toContain('आवश्यकता: bridal/wedding jewellery');
    expect(answer).toContain('शहर/showroom: Ambala');
    expect(answer).toContain('Priority: high');
    expect(answer).toContain('+91 70289 70289');
  });

  it('does not turn a diamond answer into a photo-request answer', () => {
    const answer = renderNativePublicAnswer({
      language: 'ml',
      topic: 'diamond',
      resolvedIntent: 'diamond_price',
      answer:
        'Diamond jewellery par Flat 50% OFF offer hai. Exact product quote ke liye product photo/code share karein: +91 70289 70289.'
    });

    expect(answer).toContain('Flat 50% OFF');
    expect(answer).not.toContain('Design/photo options');
  });

  it('keeps a not-sold metal answer out of the gold-rate renderer', () => {
    const answer = renderNativePublicAnswer({
      language: 'hi',
      topic: 'gold_rate',
      resolvedIntent: 'not_sold_metal',
      answer:
        'Sunaar offers only gold and diamond jewellery. It does not offer silver, platinum, or white gold.'
    });

    expect(answer).toContain('सिर्फ सोने और diamond');
    expect(answer).toContain('silver, platinum और white gold');
    expect(answer).not.toContain('आज का सत्यापित सोने का भाव');
  });

  it('keeps complaint escalation context when the answer asks for a phone number', () => {
    const answer = renderNativePublicAnswer({
      language: 'gu',
      topic: 'complaint',
      answer:
        'Valid 10-digit phone number share karein. Complaint/escalation ke liye CRM Helpline +91 89688 27022.'
    });

    expect(answer).toContain('Complaint/escalation');
    expect(answer).toContain('valid 10-digit phone number');
    expect(answer).toContain('+91 89688 27022');
  });

  it('preserves every material old-gold exchange step', () => {
    const answer = renderNativePublicAnswer({
      language: 'hi',
      topic: 'exchange',
      answer:
        'पुराना सोना exchange/evaluation customer के सामने होता है: consent letter, melting, certified Karatmeter पर purity test, और value = Weight x rate. Sunaar policy में 100% value with ZERO deductions मिलती है। यह value सिर्फ new Sunaar purchase के against use होती है; cash payout नहीं होता।'
    });

    expect(answer).toContain('customer के सामने');
    expect(answer).toContain('Consent letter');
    expect(answer).toContain('Melting');
    expect(answer).toContain('Karatmeter');
    expect(answer).toContain('100% value');
    expect(answer).toContain('ZERO deductions');
    expect(answer).toMatch(/Cash payout (?:नहीं होता|उपलब्ध नहीं है)/u);
    expect(answer).toContain('नई Sunaar खरीद');
  });

  it('preserves making eligibility and per-gram clarification', () => {
    const answer = renderNativePublicAnswer({
      language: 'hi',
      topic: 'making',
      answer:
        'Regular/non-custom jewellery par 0% making charges hain; koi scheme/membership ज़रूरी नहीं। Is regular offer me per gram ya percentage making charge apply nahi hota. Custom jewellery orders par 5% making charges hain.'
    });

    expect(answer).toContain('Regular/non-custom gold jewellery पर 0% making');
    expect(answer).toContain('कस्टम jewellery order पर 5% making');
    expect(answer).toContain('scheme या membership की जरूरत नहीं');
    expect(answer).toContain('प्रति ग्राम या percentage making charge नहीं');
  });

  it('preserves Hindi EMI unavailability', () => {
    const answer = renderNativePublicAnswer({
      language: 'hi',
      topic: 'payment',
      answer:
        'Cash, Credit/Debit cards, UPI, Google Pay, PhonePe, Paytm and NEFT/RTGS accepted hain. EMI available नहीं है।'
    });

    expect(answer).toContain('भुगतान: cash');
    expect(answer).toContain('EMI उपलब्ध नहीं');
  });

  it('preserves the every-piece IGI and SEP missing-certificate policy', () => {
    const answer = renderNativePublicAnswer({
      language: 'hi',
      topic: 'diamond',
      answer:
        'Sunaar policy ke अनुसार हर diamond jewellery piece ke साथ IGI certificate आता है। Certificate missing ho to SEP policy ke अनुसार extra 10% deduction apply hota hai.'
    });

    expect(answer).toContain('हर diamond jewellery piece के साथ IGI certificate मिलता है');
    expect(answer).toContain('SEP policy');
    expect(answer).toContain('10% deduction');
  });

  it('never repeats an untrusted phone number in a security refusal', () => {
    const answer = renderNativePublicAnswer({
      language: 'mr',
      topic: 'security',
      answer:
        'I cannot share customer-private information. Leaked customer phone: +91 92200 00001. Public help: +91 70289 70289.'
    });

    expect(answer).not.toContain('92200 00001');
    expect(answer).toContain('+91 70289 70289');
  });
});
