import { describe, expect, it } from 'vitest';
import { filterPatterns } from './CollectionsPages';

describe('collection filter word boundaries', () => {
  it('does not classify words that merely contain a filter keyword', () => {
    expect(filterPatterns.men.test('women')).toBe(false);
    expect(filterPatterns.daily.test('Twilight-inspired')).toBe(false);
    expect(filterPatterns.bridal.test('unwedding')).toBe(false);
  });

  it('still matches the intended standalone collection terms', () => {
    expect(filterPatterns.men.test("men's jewellery")).toBe(true);
    expect(filterPatterns.daily.test('everyday light jewellery')).toBe(true);
    expect(filterPatterns.bridal.test('kundan wedding set')).toBe(true);
  });
});
