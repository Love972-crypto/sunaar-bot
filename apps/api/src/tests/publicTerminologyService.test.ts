import { describe, expect, it } from 'vitest';
import type { RagAnswer } from '../types.js';
import { enforcePublicSavingsSchemeTerminology } from '../services/publicTerminologyService.js';

function answer(text: string): RagAnswer {
  return {
    answer: text,
    confidence: 0.95,
    source_documents: [],
    assumptions: [],
    lead_capture_required: false
  };
}

describe('public savings-scheme terminology guard', () => {
  it('removes legacy scheme and draw wording from a public answer', () => {
    const result = enforcePublicSavingsSchemeTerminology(
      answer(
        'Sunaar Bandhan/Kitty savings plan has a lucky-draw winner. Kitty cash is not refundable. Bhandhan terms apply.'
      )
    );

    expect(result.answer).toContain('Sunaar Bandhan savings scheme');
    expect(result.answer).toContain('stop-payment benefit');
    expect(result.answer).toContain('SwarnaNidhi');
    expect(result.answer).toContain('Scheme amount');
    expect(result.answer).not.toMatch(/\bkitty\b/i);
    expect(result.answer).not.toMatch(/\blucky[\s-]?draw\b/i);
    expect(result.answer).not.toContain('Bhandhan');
  });

  it('leaves already compliant public copy unchanged', () => {
    const input = answer('Sunaar Bandhan is a 9-month gold purchase scheme with a minimum 6-month lock-in.');

    expect(enforcePublicSavingsSchemeTerminology(input)).toBe(input);
  });
});
