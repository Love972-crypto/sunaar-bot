import { describe, expect, it } from 'vitest';
import { isValidPublicPhone } from './leadValidation';

describe('public phone validation', () => {
  it.each([
    '9876543210',
    '+91 98765 43210',
    '987-654-3210',
    '1234567890123'
  ])('accepts %s', (phone) => {
    expect(isValidPublicPhone(phone)).toBe(true);
  });

  it.each([
    '',
    'phone please',
    '123456789',
    '12345678901234'
  ])('rejects %s', (phone) => {
    expect(isValidPublicPhone(phone)).toBe(false);
  });
});
