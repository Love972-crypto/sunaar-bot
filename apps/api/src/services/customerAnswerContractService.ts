export type GoldEstimateRateState = 'fresh' | 'stale' | 'missing' | 'suspicious';

export type GoldEstimateContractSpec = {
  rateState: GoldEstimateRateState;
  ratePer10g?: number;
  grams: number;
  purityKt: number;
  item?: string;
  gstPercent?: number;
  requireRateTimestamp?: boolean;
};

export type GoldEstimateAmounts = {
  preGst: number;
  gst: number;
  total: number;
};

export type GoldEstimateContractResult = {
  accepted: boolean;
  issues: string[];
  expectedAmounts: GoldEstimateAmounts | null;
  observedInrAmounts: number[];
};

const currentRateUnavailablePatterns = [
  /latest[^.\n]{0,80}(?:rate|price)[^.\n]{0,80}(?:confirm|verify|available|fetch)/i,
  /(?:confirm|verify|fetch)[^.\n]{0,80}(?:latest|current)[^.\n]{0,40}(?:rate|price)/i,
  /(?:latest|current)[^.\n]{0,40}(?:rate|price)[^.\n]{0,80}(?:nahi|nahin|cannot|unable|not available)/i
];

export function calculateGoldEstimateAmounts(spec: Pick<GoldEstimateContractSpec, 'ratePer10g' | 'grams' | 'purityKt' | 'gstPercent'>) {
  const gstPercent = spec.gstPercent ?? 3;
  if (!isPositiveFinite(spec.ratePer10g) || !isPositiveFinite(spec.grams) || !isPositiveFinite(spec.purityKt)) {
    return null;
  }
  const preGst = Math.round(((spec.ratePer10g as number) / 10) * spec.grams * (spec.purityKt / 22));
  const gst = Math.round(preGst * (gstPercent / 100));
  return { preGst, gst, total: preGst + gst };
}

export function extractInrAmounts(answer: string) {
  const values: number[] = [];
  for (const match of answer.matchAll(/(?:\bRs\.?|\u20b9)\s*([0-9][0-9,]*)/giu)) {
    const parsed = Number(match[1].replace(/,/g, ''));
    if (Number.isFinite(parsed)) values.push(parsed);
  }
  return values;
}

export function evaluateGoldEstimateContract(input: {
  answer: string;
  route?: string;
  spec: GoldEstimateContractSpec;
}): GoldEstimateContractResult {
  const { answer, route, spec } = input;
  const issues: string[] = [];
  const observedInrAmounts = extractInrAmounts(answer);
  const expectedAmounts = spec.rateState === 'fresh' ? calculateGoldEstimateAmounts(spec) : null;

  if (route && route !== 'gold_weight_estimate') {
    issues.push(`gold estimate route expected gold_weight_estimate, got ${route}`);
  }
  if (!answer.trim()) issues.push('gold estimate answer is empty');

  if (spec.rateState === 'fresh') {
    gradeFreshEstimate(answer, spec, expectedAmounts, observedInrAmounts, issues);
  } else {
    gradeUnavailableEstimate(answer, spec, observedInrAmounts, issues);
  }

  return {
    accepted: issues.length === 0,
    issues,
    expectedAmounts,
    observedInrAmounts
  };
}

function gradeFreshEstimate(
  answer: string,
  spec: GoldEstimateContractSpec,
  expected: GoldEstimateAmounts | null,
  observed: number[],
  issues: string[]
) {
  if (!expected) {
    issues.push('fresh gold estimate contract has invalid numeric inputs');
    return;
  }

  const expectedSequence = [expected.preGst, expected.gst, expected.total];
  if (observed.length !== expectedSequence.length) {
    issues.push(`expected exactly 3 INR amounts (pre-GST, GST, total), got ${observed.length}`);
  }
  for (let index = 0; index < expectedSequence.length; index += 1) {
    if (observed[index] !== expectedSequence[index]) {
      issues.push(
        `INR amount #${index + 1} expected ${expectedSequence[index]}, got ${observed[index] ?? 'missing'}`
      );
    }
  }

  const gstPercent = spec.gstPercent ?? 3;
  if (!new RegExp(`(?:approx(?:imately)?\\s*)?${escapeRegExp(String(gstPercent))}\\s*%`, 'i').test(answer)) {
    issues.push(`missing ${gstPercent}% GST fact`);
  }
  if (!new RegExp(`\\b${escapeRegExp(formatNumber(spec.grams))}\\s*(?:g|gram)\\b`, 'i').test(answer)) {
    issues.push(`missing requested weight ${formatNumber(spec.grams)}g`);
  }
  if (!new RegExp(`\\b${spec.purityKt}\\s*(?:kt|k|carat|karat)\\b`, 'i').test(answer)) {
    issues.push(`missing purity ${spec.purityKt}kt`);
  }
  if (spec.item && !new RegExp(`(?:\\bproduct|उत्पाद|ਉਤਪਾਦ)\\s*:\\s*${escapeRegExp(spec.item)}\\b`, 'iu').test(answer)) {
    issues.push(`missing requested product ${spec.item}`);
  }
  if ((spec.requireRateTimestamp ?? true) && !/(?:\brate\s+as\s+on|रेट का समय|ਰੇਟ ਦਾ ਸਮਾਂ)\s*:/iu.test(answer)) {
    issues.push('missing rate timestamp');
  }
  if (currentRateUnavailablePatterns.some((pattern) => pattern.test(answer))) {
    issues.push('fresh-rate answer incorrectly says the current rate is unavailable');
  }
}

function gradeUnavailableEstimate(
  answer: string,
  spec: GoldEstimateContractSpec,
  observed: number[],
  issues: string[]
) {
  if (observed.length) {
    issues.push(`unverified-rate answer must not quote INR estimate amounts, got ${observed.join(', ')}`);
  }
  if (!currentRateUnavailablePatterns.some((pattern) => pattern.test(answer))) {
    issues.push('unverified-rate answer does not clearly say the latest/current rate cannot be verified');
  }
  if (!new RegExp(`\\b${escapeRegExp(formatNumber(spec.grams))}\\s*(?:g|gram)\\b`, 'i').test(answer)) {
    issues.push(`unverified-rate answer lost requested weight ${formatNumber(spec.grams)}g`);
  }
  if (spec.item && !new RegExp(`\\b${escapeRegExp(spec.item)}\\b`, 'i').test(answer)) {
    issues.push(`unverified-rate answer lost requested product ${spec.item}`);
  }
  if (!/(?:call|whatsapp|contact)[\s\S]{0,80}(?:70289\s*70289|7028970289)/i.test(answer)) {
    issues.push('unverified-rate answer is missing the verified handoff contact');
  }
  if (/\b(?:rough\s+pre-gst|gst-inclusive\s+value|rate\s+as\s+on)\b/i.test(answer)) {
    issues.push('unverified-rate answer presents estimate/current-rate wording');
  }
}

function isPositiveFinite(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)));
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
