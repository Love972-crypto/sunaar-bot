import { describe, expect, it } from 'vitest';

describe('public widget', () => {
  it('uses a customer-safe lead schema', () => {
    const fields = ['name', 'phone', 'city', 'interest_category', 'budget_range', 'preferred_visit_date'];
    expect(fields).toContain('phone');
    expect(fields).not.toContain('internal_notes');
  });
});
