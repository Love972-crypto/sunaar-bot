import crypto from 'node:crypto';

export type LearningRedaction = 'email' | 'phone' | 'secret_code' | 'customer_id' | 'name';

export interface RedactedLearningText {
  text: string;
  redactions: LearningRedaction[];
  changed: boolean;
}

const emailPattern = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu;
const indianPhonePattern = /(?<!\d)(?:\+?91[\s().-]*)?[6-9](?:[\s().-]*\d){9}(?!\d)/gu;
const secretCodePattern = /\b(otp|one[\s-]?time password|verification code|security code|login code|pin)\s*[:=-]?\s*\d{4,8}\b/giu;
const customerIdPattern = /\b(customer|account|member|membership|order|invoice)\s*(?:id|number|no\.?|#)\s*[:=-]?\s*[A-Z0-9-]{5,32}\b/giu;
const explicitNamePattern = /(?<![\p{L}\p{N}_])(my name is|name is|name\s*:|mera naam(?: hai)?|mera name(?: hai)?|naam\s*:|ਮੇਰਾ (?:ਨਾਮ|ਨਾਂ)|मेरा नाम)\s+([\p{L}][\p{L}.'-]*(?:\s+[\p{L}][\p{L}.'-]*){0,3})/giu;

export function redactLearningText(input: string): RedactedLearningText {
  let text = input.normalize('NFKC').replace(/\uFFFD/g, ' ').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ');
  const redactions = new Set<LearningRedaction>();

  text = text.replace(emailPattern, () => {
    redactions.add('email');
    return '[EMAIL]';
  });
  text = text.replace(indianPhonePattern, () => {
    redactions.add('phone');
    return '[PHONE]';
  });
  text = text.replace(secretCodePattern, (_match, label: string) => {
    redactions.add('secret_code');
    return `${label} [SECRET_CODE]`;
  });
  text = text.replace(customerIdPattern, (_match, label: string) => {
    redactions.add('customer_id');
    return `${label} id [CUSTOMER_ID]`;
  });
  text = text.replace(explicitNamePattern, (_match, prefix: string) => {
    redactions.add('name');
    return `${prefix} [NAME]`;
  });

  text = text.replace(/\s+/g, ' ').trim();
  return {
    text,
    redactions: [...redactions].sort(),
    changed: redactions.size > 0 || text !== input
  };
}

export function normalizeLearningText(input: string) {
  return redactLearningText(input).text.toLocaleLowerCase('und').replace(/\s+/g, ' ').trim();
}

export function hashLearningText(input: string) {
  return crypto.createHash('sha256').update(normalizeLearningText(input)).digest('hex');
}

export function containsUnredactedLearningPii(input: string) {
  return emailPattern.test(resetPattern(emailPattern, input)) ||
    indianPhonePattern.test(resetPattern(indianPhonePattern, input)) ||
    secretCodePattern.test(resetPattern(secretCodePattern, input)) ||
    customerIdPattern.test(resetPattern(customerIdPattern, input));
}

function resetPattern(pattern: RegExp, input: string) {
  pattern.lastIndex = 0;
  return input;
}
