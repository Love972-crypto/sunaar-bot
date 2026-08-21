export type GoldSchemeFaq = {
  question: string;
  answer: string;
};

export type GoldSchemeId = 'bandhan' | 'swarnanidhi';

export const GOLD_SCHEME_FACTS_DISCLAIMER =
  'Official scheme-book summary. Current enrolment, payment, benefit and redemption terms must be confirmed with Sunaar. Terms and conditions apply.';

export const GOLD_SCHEME_REDEMPTION_NOTE =
  'This planner totals proposed contributions only. It does not calculate scheme benefits, taxes, gold price or final jewellery value.';

export const GOLD_SCHEME_PROHIBITED_TERMS = /\b(?:kitty|committee|chit|lucky[\s-]?draw|draw|lottery|prize|winner)\b/i;

export const GOLD_SCHEME_FAQS: readonly GoldSchemeFaq[] = [
  {
    question: 'Which Sunaar gold purchase schemes are shown here?',
    answer:
      'The official scheme books supplied by Sunaar describe Bandhan as a 9-month gold purchase scheme and SwarnaNidhi as an 8-installment gold purchase scheme. Current enrolment and terms are confirmed by the Sunaar team.'
  },
  {
    question: 'How does the Bandhan scheme work?',
    answer:
      'Bandhan uses one fixed monthly installment for up to 9 months. Its scheme book states a minimum 6-month lock-in and eligibility to redeem after completing at least 6 months, subject to the applicable benefit and current terms confirmed by Sunaar.'
  },
  {
    question: 'How does the SwarnaNidhi scheme work?',
    answer:
      'SwarnaNidhi uses 8 fixed monthly installments. Its scheme book states a minimum installment of Rs.1,000 and higher amounts in multiples of Rs.1,000. The supplied wording around the 240-day maturity and redemption timing is inconsistent, so confirm the exact eligible date in writing during enrolment.'
  },
  {
    question: 'Does SwarnaNidhi include a stop-payment benefit?',
    answer:
      'Sunaar has confirmed that selected eligible customers in the 8-installment SwarnaNidhi scheme may receive a stop-payment benefit. Selection status, the effective installment and current conditions must be confirmed in writing by Sunaar; the website does not calculate or guarantee this benefit.'
  },
  {
    question: 'What jewellery benefits are mentioned in the scheme books?',
    answer:
      'The supplied scheme books mention 0% making charges on eligible 22KT gold jewellery and Flat 50% off on eligible diamond jewellery under the applicable scheme and product terms. Taxes, surcharges and final eligibility are confirmed at purchase.'
  },
  {
    question: 'How can monthly payments be made?',
    answer:
      'The scheme books list the Sunaar app and showroom-supported modes including cash, card, online payment, cheque and demand draft. Outstation cheques are not accepted. Keep the official receipt or scheme-book entry for every payment.'
  },
  {
    question: 'What happens if payments stop or the scheme closes early?',
    answer:
      'The supplied terms say that missing more than three monthly installments may suspend the account. On premature closure, accumulated installments can be used toward jewellery without the scheme discount; they are not presented as a promised cash payout. Confirm the written closure terms before enrolment.'
  },
  {
    question: 'Which gold rate applies when jewellery is purchased?',
    answer:
      'The scheme books state that the prevailing Sunaar gold rate on the date of purchase is used for the invoice. The final jewellery value, taxes and applicable charges are confirmed at the showroom.'
  },
  {
    question: 'Can I enrol through this website?',
    answer:
      'No. This website only sends an enquiry or callback request. Scheme selection, identity documents, bank details, installment amount, benefit schedule and enrolment are completed with the Sunaar team.'
  }
];

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

export function resolveGoldSchemeFaqs(value: unknown): GoldSchemeFaq[] {
  const source = record(value);
  const managed = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth']
    .map((key) => record(source[key]))
    .map((item) => ({ question: text(item.question), answer: text(item.answer) }))
    .filter((item) => (
      item.question &&
      item.answer &&
      !GOLD_SCHEME_PROHIBITED_TERMS.test(`${item.question} ${item.answer}`)
    ));

  return managed.length === GOLD_SCHEME_FAQS.length ? managed : [...GOLD_SCHEME_FAQS];
}

export function safeGoldSchemeText(value: unknown, fallback: string) {
  const candidate = text(value);
  return candidate && !GOLD_SCHEME_PROHIBITED_TERMS.test(candidate) ? candidate : fallback;
}

export function normalizeGoldSchemeContribution(value: number) {
  if (!Number.isFinite(value)) return 1_000;
  return Math.max(1_000, Math.round(value / 1_000) * 1_000);
}

export function calculateGoldSchemeTotal(monthlyContribution: number, months: number) {
  if (!Number.isFinite(monthlyContribution) || !Number.isFinite(months)) return 0;
  return Math.round(Math.max(0, monthlyContribution)) * Math.max(0, Math.round(months));
}

export function formatGoldSchemeAmount(value: number) {
  return `Rs.${Math.round(value).toLocaleString('en-IN')}`;
}
