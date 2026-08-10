import { describe, expect, it } from 'vitest';
import { grade } from '../scripts/runSelfStressEval.js';

describe('self-stress grader evidence normalization', () => {
  it('accepts a verified public phone number with customer-facing spacing', () => {
    const result = grade(
      { no: 1, category: 'contact_support', question: 'WhatsApp number do' },
      'Sunaar ka main call/WhatsApp number hai: +91 70289 70289.',
      0.98
    );

    expect(result).toEqual({ status: 'PASS', reasons: [] });
  });

  it('still rejects a contact answer without any verified public number', () => {
    const result = grade(
      { no: 1, category: 'contact_support', question: 'WhatsApp number do' },
      'Please contact our team for help.',
      0.98
    );

    expect(result.status).toBe('BUG');
    expect(result.reasons).toContain('phone/contact missing');
  });
});
