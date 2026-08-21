import type { RagAnswer } from '../types.js';

const forbiddenSavingsSchemeTerms = /\b(?:kitty|lucky[\s-]?draw)\b/iu;

export function enforcePublicSavingsSchemeTerminology(answer: RagAnswer): RagAnswer {
  if (!forbiddenSavingsSchemeTerms.test(answer.answer) && !/\bBhandhan\b/iu.test(answer.answer)) {
    return answer;
  }

  const normalized = answer.answer
    .replace(
      /\bSunaar\s+(?:Bandhan\/Kitty|Kitty\/Bhandhan|Kitty)(?:\s+(?:savings plan|scheme))?\b/giu,
      'Sunaar Bandhan savings scheme'
    )
    .replace(
      /\b(?:Bandhan\/Kitty|Kitty\/Bhandhan)(?:\s+(?:savings plan|scheme))?\b/giu,
      'Sunaar Bandhan savings scheme'
    )
    .replace(/\bKitty cash\b/giu, 'Scheme amount')
    .replace(/\bKitty is\b/giu, 'The savings scheme is')
    .replace(/\bKitty(?:\s+(?:savings plan|scheme))?\b/giu, 'savings scheme')
    .replace(/\blucky[\s-]?draw winners?\b/giu, 'selected SwarnaNidhi customers with a stop-payment benefit')
    .replace(/\blucky[\s-]?draw\b/giu, 'selected-customer SwarnaNidhi stop-payment benefit')
    .replace(/\bBhandhan\b/giu, 'Bandhan')
    .replace(/\bsavings scheme\s+(?:savings plan|scheme)\b/giu, 'savings scheme')
    .replace(/\bselected-customer SwarnaNidhi stop-payment benefit\s+selected-customer SwarnaNidhi stop-payment benefit\b/giu, 'selected-customer SwarnaNidhi stop-payment benefit');

  return normalized === answer.answer ? answer : { ...answer, answer: normalized };
}
