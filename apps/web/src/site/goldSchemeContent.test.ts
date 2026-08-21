import { describe, expect, it } from 'vitest';
import {
  calculateGoldSchemeTotal,
  formatGoldSchemeAmount,
  GOLD_SCHEME_FAQS,
  GOLD_SCHEME_PROHIBITED_TERMS,
  normalizeGoldSchemeContribution,
  resolveGoldSchemeFaqs,
  safeGoldSchemeText
} from './goldSchemeContent';

describe('Sunaar official gold scheme content', () => {
  it('calculates contribution-only totals for either official schedule', () => {
    expect(calculateGoldSchemeTotal(1_000, 8)).toBe(8_000);
    expect(calculateGoldSchemeTotal(10_000, 9)).toBe(90_000);
    expect(calculateGoldSchemeTotal(-1_000, 9)).toBe(0);
    expect(calculateGoldSchemeTotal(Number.NaN, 9)).toBe(0);
    expect(calculateGoldSchemeTotal(10_000, Number.NaN)).toBe(0);
    expect(formatGoldSchemeAmount(90_000)).toBe('Rs.90,000');
  });

  it('normalizes proposed installments to safe Rs.1,000 steps', () => {
    expect(normalizeGoldSchemeContribution(1)).toBe(1_000);
    expect(normalizeGoldSchemeContribution(1_499)).toBe(1_000);
    expect(normalizeGoldSchemeContribution(1_500)).toBe(2_000);
    expect(normalizeGoldSchemeContribution(12_400)).toBe(12_000);
    expect(normalizeGoldSchemeContribution(Number.NaN)).toBe(1_000);
  });

  it('keeps every official fallback free of prohibited scheme terminology', () => {
    expect(GOLD_SCHEME_FAQS).toHaveLength(9);
    const renderedCopy = GOLD_SCHEME_FAQS
      .flatMap((faq) => [faq.question, faq.answer])
      .join(' ');
    expect(renderedCopy).not.toMatch(GOLD_SCHEME_PROHIBITED_TERMS);
    expect(renderedCopy).toMatch(/selected eligible customers[\s\S]*stop-payment benefit/i);
    expect(renderedCopy).not.toMatch(/200 accounts|Rs\.2,000-Rs\.6,000/i);
  });

  it.each([
    'kitty plan',
    'committee benefit',
    'chit scheme',
    'lucky draw',
    'lucky-draw',
    'draw benefit',
    'lottery reward',
    'prize customer',
    'winner account'
  ])('rejects prohibited managed copy: %s', (unsafeCopy) => {
    expect(safeGoldSchemeText(unsafeCopy, 'Verified fallback')).toBe('Verified fallback');
  });

  it('rejects an unsafe managed FAQ pack instead of publishing partial risky copy', () => {
    const managed = {
      first: { question: 'Safe one?', answer: 'Safe answer.' },
      second: { question: 'Safe two?', answer: 'Safe answer.' },
      third: { question: 'Safe three?', answer: 'Safe answer.' },
      fourth: { question: 'Is there a lucky draw?', answer: 'Unsafe.' }
    };

    expect(resolveGoldSchemeFaqs(managed)).toEqual(GOLD_SCHEME_FAQS);
  });

  it('rejects an incomplete managed FAQ pack so page and SEO facts stay aligned', () => {
    const managed = {
      first: { question: 'Safe one?', answer: 'Safe answer.' },
      second: { question: 'Safe two?', answer: 'Safe answer.' },
      third: { question: 'Safe three?', answer: 'Safe answer.' },
      fourth: { question: 'Safe four?', answer: 'Safe answer.' }
    };

    expect(resolveGoldSchemeFaqs(managed)).toEqual(GOLD_SCHEME_FAQS);
  });
});
