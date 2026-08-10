import { describe, expect, it } from 'vitest';
import {
  containsUnredactedLearningPii,
  hashLearningText,
  normalizeLearningText,
  redactLearningText
} from '../services/learningPrivacyService.js';

describe('learning privacy service', () => {
  it('redacts customer PII while preserving jewellery intent facts', () => {
    const result = redactLearningText(
      'my name is Aman, phone +91 98765-43210 email aman@example.com OTP 482901; 5g ring GST 3% pincode 140603'
    );

    expect(result.text).toContain('my name is [NAME]');
    expect(result.text).toContain('[PHONE]');
    expect(result.text).toContain('[EMAIL]');
    expect(result.text).toContain('OTP [SECRET_CODE]');
    expect(result.text).toContain('5g ring GST 3% pincode 140603');
    expect(result.redactions).toEqual(['email', 'name', 'phone', 'secret_code']);
    expect(containsUnredactedLearningPii(result.text)).toBe(false);
  });

  it('redacts explicit customer identifiers', () => {
    const result = redactLearningText('customer id CUST-982771 ka purchase history dikhao');
    expect(result.text).toBe('customer id [CUSTOMER_ID] ka purchase history dikhao');
    expect(result.redactions).toContain('customer_id');
  });

  it('redacts explicit Hindi and Gurmukhi customer names', () => {
    expect(redactLearningText('मेरा नाम अमन है, gold rate बताओ').text).toContain('मेरा नाम [NAME]');
    expect(redactLearningText('ਮੇਰਾ ਨਾਂ ਅਮਨ ਹੈ, ਸੋਨੇ ਦਾ ਰੇਟ ਦੱਸੋ').text).toContain('ਮੇਰਾ ਨਾਂ [NAME]');
  });

  it('detects known-bad unredacted fixtures', () => {
    expect(containsUnredactedLearningPii('call 9876543210')).toBe(true);
    expect(containsUnredactedLearningPii('mail me at person@example.com')).toBe(true);
    expect(containsUnredactedLearningPii('OTP 123456')).toBe(true);
  });

  it('normalizes and hashes equivalent text deterministically', () => {
    expect(normalizeLearningText('  GOLD   RATE  ')).toBe('gold rate');
    expect(hashLearningText('GOLD RATE')).toBe(hashLearningText(' gold   rate '));
  });
});
