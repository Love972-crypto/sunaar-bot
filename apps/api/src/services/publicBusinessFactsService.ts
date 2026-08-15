import type { RagAnswer } from '../types.js';
import { query } from '../db.js';
import { getPublishedSiteRevision } from './siteContentVersionSignal.js';
import type { SiteBusinessFactValue } from './siteContentTypes.js';

type FactRow = {
  fact_key: string;
  published_value: string;
  is_public: number;
  shared_with_bot: number;
};

type PublishedBotFacts = {
  whatsappPhone: string;
  crmPhone: string | null;
  makingPercent: number;
  diamondPercent: number;
  gstPercent: number;
};

const COMPILED_FALLBACK: PublishedBotFacts = {
  whatsappPhone: '+91 7028970289',
  crmPhone: '+91 8968827022',
  makingPercent: 0,
  diamondPercent: 50,
  gstPercent: 3
};

let cachedFacts = COMPILED_FALLBACK;
let cachedRevision = -1;
let refreshedAt = 0;
let refreshPromise: Promise<PublishedBotFacts> | null = null;

function parseValue(value: string): SiteBusinessFactValue {
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as SiteBusinessFactValue) : {};
  } catch {
    return {};
  }
}

function safeAmount(value: SiteBusinessFactValue | undefined, fallback: number) {
  return typeof value?.amount === 'number' && Number.isFinite(value.amount) ? value.amount : fallback;
}

function safePhone(value: SiteBusinessFactValue | undefined, fallback: string) {
  const phone = typeof value?.phone === 'string' ? value.phone.trim() : '';
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 12 ? phone : fallback;
}

async function loadPublishedBotFacts() {
  const revision = getPublishedSiteRevision();
  if (cachedRevision === revision && Date.now() - refreshedAt < 30_000) return cachedFacts;
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const result = await query<FactRow>(
        `SELECT fact_key, published_value, is_public, shared_with_bot
         FROM site_business_facts
         WHERE fact_key IN (
           'contact.whatsapp', 'contact.crm_helpline', 'offer.zero_making',
           'offer.diamond_value', 'tax.jewellery_gst'
         )`
      );
      const rows = new Map(result.rows.map((row) => [row.fact_key, row]));
      const sharedValue = (key: string) => {
        const row = rows.get(key);
        return row && Boolean(row.is_public) && Boolean(row.shared_with_bot)
          ? parseValue(row.published_value)
          : undefined;
      };
      const whatsappPhone = safePhone(sharedValue('contact.whatsapp'), COMPILED_FALLBACK.whatsappPhone);
      const crmRow = rows.get('contact.crm_helpline');
      const crmValue = sharedValue('contact.crm_helpline');
      cachedFacts = {
        whatsappPhone,
        crmPhone:
          crmRow && (!Boolean(crmRow.is_public) || !Boolean(crmRow.shared_with_bot))
            ? null
            : safePhone(crmValue, COMPILED_FALLBACK.crmPhone ?? whatsappPhone),
        makingPercent: safeAmount(sharedValue('offer.zero_making'), COMPILED_FALLBACK.makingPercent),
        diamondPercent: safeAmount(sharedValue('offer.diamond_value'), COMPILED_FALLBACK.diamondPercent),
        gstPercent: safeAmount(sharedValue('tax.jewellery_gst'), COMPILED_FALLBACK.gstPercent)
      };
      cachedRevision = revision;
      refreshedAt = Date.now();
      return cachedFacts;
    } catch {
      cachedRevision = revision;
      refreshedAt = Date.now();
      return cachedFacts;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

function displayPhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  const national = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.slice(-10);
  if (national.length !== 10) return phone.trim();
  return `+91 ${national.slice(0, 5)} ${national.slice(5)}`;
}

function flexiblePhonePattern(phone: string) {
  const digits = phone.replace(/\D/g, '').slice(-10);
  const nationalPattern = digits.split('').join('[\\s-]*');
  return new RegExp(`(?<!\\d)(?:\\+?91[\\s-]*)?${nationalPattern}(?!\\d)`, 'g');
}

function replaceFactNumber(text: string, current: number, label: 'making' | 'diamond' | 'gst') {
  if (label === 'making') {
    return text.replace(/\b0\s*%\s*(making)\b/gi, `${current}% $1`);
  }
  if (label === 'diamond') {
    return text.replace(/\b50\s*%\s*(off)\b/gi, `${current}% $1`);
  }
  return text.replace(/\b3\s*%\s*(GST|tax)\b/gi, `${current}% $1`);
}

export async function applyPublishedBusinessFactsToPublicAnswer<T extends RagAnswer>(answer: T): Promise<T> {
  const facts = await loadPublishedBotFacts();
  const whatsapp = displayPhone(facts.whatsappPhone);
  let text = answer.answer.replace(flexiblePhonePattern(COMPILED_FALLBACK.whatsappPhone), whatsapp);

  if (COMPILED_FALLBACK.crmPhone) {
    if (facts.crmPhone) {
      text = text.replace(
        flexiblePhonePattern(COMPILED_FALLBACK.crmPhone),
        displayPhone(facts.crmPhone)
      );
    } else {
      text = text
        .replace(
          new RegExp(`CRM\\s+Helpline\\s+${flexiblePhonePattern(COMPILED_FALLBACK.crmPhone).source}`, 'gi'),
          `Sunaar WhatsApp ${whatsapp}`
        )
        .replace(flexiblePhonePattern(COMPILED_FALLBACK.crmPhone), whatsapp);
    }
  }

  text = replaceFactNumber(text, facts.makingPercent, 'making');
  text = replaceFactNumber(text, facts.diamondPercent, 'diamond');
  text = replaceFactNumber(text, facts.gstPercent, 'gst');
  return text === answer.answer ? answer : { ...answer, answer: text };
}

export async function getPublishedBotBusinessFactsForTesting() {
  return loadPublishedBotFacts();
}
