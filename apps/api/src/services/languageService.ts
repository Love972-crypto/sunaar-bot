export type SupportedLanguageCode =
  | 'en'
  | 'hi'
  | 'hinglish'
  | 'pa'
  | 'gu'
  | 'mr'
  | 'bn'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml'
  | 'ur';

export type ResponseLanguageCode = 'en' | 'hi' | 'hinglish';
export type TemplateLanguageMode = 'english' | 'hindi' | 'hinglish';
export type ScriptFamily =
  | 'latin'
  | 'devanagari'
  | 'gurmukhi'
  | 'gujarati'
  | 'bengali'
  | 'tamil'
  | 'telugu'
  | 'kannada'
  | 'malayalam'
  | 'arabic'
  | 'unknown';

export interface LanguageConfig {
  code: SupportedLanguageCode;
  name: string;
  scriptFamily: ScriptFamily;
  enabled: boolean;
  fallbackLanguage: ResponseLanguageCode;
  direction: 'ltr' | 'rtl';
  detectionMarkers: readonly string[];
}

export interface LanguageDetection {
  language: SupportedLanguageCode;
  confidence: number;
  script: ScriptFamily;
}

export const LANGUAGE_REGISTRY: Record<SupportedLanguageCode, LanguageConfig> = {
  en: {
    code: 'en',
    name: 'English',
    scriptFamily: 'latin',
    enabled: true,
    fallbackLanguage: 'en',
    direction: 'ltr',
    detectionMarkers: ['gold', 'showroom', 'price', 'exchange', 'certificate']
  },
  hi: {
    code: 'hi',
    name: 'Hindi',
    scriptFamily: 'devanagari',
    enabled: true,
    fallbackLanguage: 'hi',
    direction: 'ltr',
    detectionMarkers: ['kya', 'hai', 'kitna', 'sone', 'batao']
  },
  hinglish: {
    code: 'hinglish',
    name: 'Hinglish',
    scriptFamily: 'latin',
    enabled: true,
    fallbackLanguage: 'hinglish',
    direction: 'ltr',
    detectionMarkers: ['kya', 'hai', 'batao', 'milega', 'sone', 'kaise']
  },
  pa: {
    code: 'pa',
    name: 'Punjabi',
    scriptFamily: 'gurmukhi',
    enabled: false,
    fallbackLanguage: 'en',
    direction: 'ltr',
    detectionMarkers: ['gurmukhi']
  },
  gu: {
    code: 'gu',
    name: 'Gujarati',
    scriptFamily: 'gujarati',
    enabled: false,
    fallbackLanguage: 'en',
    direction: 'ltr',
    detectionMarkers: ['gujarati']
  },
  mr: {
    code: 'mr',
    name: 'Marathi',
    scriptFamily: 'devanagari',
    enabled: false,
    fallbackLanguage: 'en',
    direction: 'ltr',
    detectionMarkers: ['marathi']
  },
  bn: {
    code: 'bn',
    name: 'Bengali',
    scriptFamily: 'bengali',
    enabled: false,
    fallbackLanguage: 'en',
    direction: 'ltr',
    detectionMarkers: ['bengali']
  },
  ta: {
    code: 'ta',
    name: 'Tamil',
    scriptFamily: 'tamil',
    enabled: false,
    fallbackLanguage: 'en',
    direction: 'ltr',
    detectionMarkers: ['tamil']
  },
  te: {
    code: 'te',
    name: 'Telugu',
    scriptFamily: 'telugu',
    enabled: false,
    fallbackLanguage: 'en',
    direction: 'ltr',
    detectionMarkers: ['telugu']
  },
  kn: {
    code: 'kn',
    name: 'Kannada',
    scriptFamily: 'kannada',
    enabled: false,
    fallbackLanguage: 'en',
    direction: 'ltr',
    detectionMarkers: ['kannada']
  },
  ml: {
    code: 'ml',
    name: 'Malayalam',
    scriptFamily: 'malayalam',
    enabled: false,
    fallbackLanguage: 'en',
    direction: 'ltr',
    detectionMarkers: ['malayalam']
  },
  ur: {
    code: 'ur',
    name: 'Urdu',
    scriptFamily: 'arabic',
    enabled: false,
    fallbackLanguage: 'en',
    direction: 'rtl',
    detectionMarkers: ['urdu', 'arabic']
  }
};

const HINGLISH_MARKERS =
  /\b(namaste|namastey|namste|namaskar|sat sri akal|ji|abhi|muj|mujhe|mera|tumhara|naam|kya|kaha|kahan|kab|kaise|batao|btao|dikhao|bhejo|share karo|list do|data do|hai|hain|h|hu|ho|ka|ki|ke|se|kis|koi|nahi|nhi|raha|rahi|mila|par|ya|sab|sare|saare|kon|kaun|chahiye|chahie|kitna|kitne|kitni|milega|milegi|milenge|milte|karte|karte ho|karoge|doge|verify karoge|accept karte|chalega|chalenga|padega|padegi|pdega|pdegi|karu|karo|karein|karna|kar|karwa|karwa do|karvao|sakta|sakte|sakti|hota|hogi|tha|thi|kiya|diya|hui|hua|laga|jaisa|banwa|alag|purana|purane|sona|sone|shaadi|shadi|gehne|madad|baat|anguthi|wali|wale|chandi|chaandi|aaj|bhav|daam|paas|pass|shukriya|dhanyavaad|dhanyavad|theek|thik|acha|achha|zaroori|kist|kisht|jhootha|vaada|wada|dhokha|badtameezi|rude tha|staff rude)\b/i;

export function getLanguageConfig(code: SupportedLanguageCode): LanguageConfig {
  return LANGUAGE_REGISTRY[code];
}

export function detectInputLanguage(text: string): LanguageDetection {
  const script = detectScript(text);
  if (script === 'devanagari') return { language: 'hi', confidence: 0.98, script };
  if (script === 'gurmukhi') return { language: 'pa', confidence: 0.98, script };
  if (script === 'gujarati') return { language: 'gu', confidence: 0.98, script };
  if (script === 'bengali') return { language: 'bn', confidence: 0.98, script };
  if (script === 'tamil') return { language: 'ta', confidence: 0.98, script };
  if (script === 'telugu') return { language: 'te', confidence: 0.98, script };
  if (script === 'kannada') return { language: 'kn', confidence: 0.98, script };
  if (script === 'malayalam') return { language: 'ml', confidence: 0.98, script };
  if (script === 'arabic') return { language: 'ur', confidence: 0.98, script };

  if (HINGLISH_MARKERS.test(text)) {
    return { language: 'hinglish', confidence: 0.9, script: script === 'unknown' ? 'latin' : script };
  }

  return { language: 'en', confidence: text.trim() ? 0.7 : 0.2, script };
}

export function resolveResponseLanguage(detected: LanguageDetection | SupportedLanguageCode): ResponseLanguageCode {
  const language = typeof detected === 'string' ? detected : detected.language;
  return LANGUAGE_REGISTRY[language].fallbackLanguage;
}

export function toTemplateLanguageMode(responseLanguage: ResponseLanguageCode): TemplateLanguageMode {
  if (responseLanguage === 'hi') return 'hindi';
  return responseLanguage === 'hinglish' ? 'hinglish' : 'english';
}

export function detectTemplateLanguage(text: string): TemplateLanguageMode {
  return toTemplateLanguageMode(resolveResponseLanguage(detectInputLanguage(text)));
}

export function normalizeMultilingualInput(text: string): string {
  let value = text.normalize('NFC');
  const replacements: Array<[RegExp, string]> = [
    [/\u0A1A\u0A70\u0A21\u0A40\u0A17\u0A5C\u0A4D\u0A39|\u0A1A\u0A70\u0A21\u0A40\u0A17\u0A5C|\u0A1A\u0A70\u0A21\u0A40\u0A17\u0A5D|\u0A1A\u0A70\u0A21\u0A40\u0A17\u0A21\u0A4D\u0A39|\u0A1A\u0A70\u0A21\u0A40\u0A17\u0A21/g, ' chandigarh '],
    [/\u0A38\u0A4B\u0A28\u0A47|\u0A38\u0A4B\u0A28\u0A3E/g, ' sona gold '],
    [/\u0A1A\u0A3E\u0A02\u0A26\u0A40|\u0A1A\u0A3E\u0A01\u0A26\u0A40/g, ' silver chandi '],
    [/\u0A26\u0A3E|\u0A26\u0A40|\u0A26\u0A47/g, ' ka '],
    [/\u0A30\u0A47\u0A1F|\u0A2D\u0A3E\u0A05/g, ' rate price '],
    [/\u0A36\u0A4B\u0A30\u0A42\u0A2E|\u0A38\u0A1F\u0A4B\u0A30/g, ' showroom store '],
    [/\u0A2A\u0A24\u0A3E|\u0A32\u0A4B\u0A15\u0A47\u0A36\u0A28/g, ' address location '],
    [/\u0A2B\u0A4B\u0A28|\u0A28\u0A70\u0A2C\u0A30/g, ' phone number '],
    [/\u0A2E\u0A47\u0A15\u0A3F\u0A70\u0A17|\u0A1A\u0A3E\u0A30\u0A1C/g, ' making charge '],
    [/\u0A10\u0A15\u0A38\u0A1A\u0A47\u0A02\u0A1C/g, ' exchange '],
    [/\u0A39\u0A40\u0A30\u0A3E|\u0A39\u0A40\u0A30\u0A47/g, ' diamond '],
    [/\u0A1A\u0A3E\u0A02\u0A26\u0A40|\u0A1A\u0A3E\u0A01\u0A26\u0A40/g, ' silver chandi '],
    [/\u0A2A\u0A32\u0A48\u0A1F\u0A3F\u0A28\u0A2E/g, ' platinum '],
    [/\u0A39\u0A3E\u0A32\u0A2E\u0A3E\u0A30\u0A15/g, ' hallmark huid '],
    [/\u0A2D\u0A41\u0A17\u0A24\u0A3E\u0A28|\u0A2A\u0A47\u0A2E\u0A48\u0A02\u0A1F|\u0A2F\u0A42\u0A2A\u0A40\u0A06\u0A08/g, ' payment upi '],
    [/\u0A15\u0A3F\u0A38\u0A3C\u0A24|\u0A15\u0A3F\u0A36\u0A24|\u0A08\u0A10\u0A2E\u0A06\u0A08/g, ' emi installment '],
    [/\u0A2E\u0A41\u0A30\u0A70\u0A2E\u0A24|\u0A38\u0A47\u0A35\u0A3E/g, ' repair service '],
    [/\u0A36\u0A3F\u0A15\u0A3E\u0A07\u0A24|\u0A38\u0A3C\u0A3F\u0A15\u0A3E\u0A07\u0A24|\u0A16\u0A30\u0A3E\u0A2C/g, ' complaint '],
    [/\u0A15\u0A38\u0A1F\u0A2E|\u0A21\u0A3F\u0A1C\u0A3C\u0A3E\u0A08\u0A28|\u0A21\u0A3F\u0A1C\u0A3E\u0A08\u0A28/g, ' custom design '],
    [/\u0A15\u0A32\u0A48\u0A15\u0A36\u0A28|\u0A15\u0A32\u0A48\u0A15\u0A38\u0A3C\u0A28/g, ' collection '],
    [/\u0AB8\u0ACB\u0AA8\u0ABE|\u0AB8\u0ACB\u0AA8\u0ABE\u0AA8\u0ACB|\u0AB8\u0ACB\u0AA8\u0AC1\u0A82/g, ' sona gold '],
    [/\u0AAD\u0ABE\u0AB5|\u0AB0\u0AC7\u0A9F|\u0A95\u0ABF\u0A82\u0AAE\u0AA4/g, ' rate price '],
    [/\u0AB6\u0ACB\u0AB0\u0AC2\u0AAE|\u0AB8\u0ACD\u0A9F\u0ACB\u0AB0/g, ' showroom store '],
    [/\u0AB8\u0AB0\u0AA8\u0ABE\u0AAE\u0AC1\u0A82|\u0AB2\u0ACB\u0A95\u0AC7\u0AB6\u0AA8/g, ' address location '],
    [/\u0AAB\u0ACB\u0AA8|\u0AA8\u0A82\u0AAC\u0AB0/g, ' phone number '],
    [/\u0AAE\u0AC7\u0A95\u0ABF\u0A82\u0A97|\u0A9A\u0ABE\u0AB0\u0ACD\u0A9C/g, ' making charge '],
    [/\u0A8F\u0A95\u0ACD\u0AB8\u0A9A\u0AC7\u0AA8\u0ACD\u0A9C/g, ' exchange '],
    [/\u0AB9\u0AC0\u0AB0\u0ABE/g, ' diamond '],
    [/\u0A9A\u0ABE\u0A82\u0AA6\u0AC0|\u0A9A\u0ABE\u0A81\u0AA6\u0AC0/g, ' silver chandi '],
    [/\u0AAA\u0ACD\u0AB2\u0AC7\u0A9F\u0ABF\u0AA8\u0AAE/g, ' platinum '],
    [/\u0AB9\u0ACB\u0AB2\u0AAE\u0ABE\u0AB0\u0ACD\u0A95|\u0AB9\u0ACB\u0AB2\u0AAE\u0ABE\u0AB0\u0ACD\u0A95/g, ' hallmark huid '],
    [/\u0A9A\u0AC1\u0A95\u0AB5\u0AA3\u0AC0|\u0AAA\u0AC7\u0AAE\u0AC7\u0AA8\u0ACD\u0A9F|\u0AAF\u0AC1\u0AAA\u0AC0\u0A86\u0A88/g, ' payment upi '],
    [/\u0AB9\u0AAA\u0ACD\u0AA4\u0ABE|\u0A87\u0A8F\u0AAE\u0A86\u0A88/g, ' emi installment '],
    [/\u0AAE\u0AB0\u0ABE\u0AAE\u0AA4|\u0AB8\u0AC7\u0AB5\u0ABE/g, ' repair service '],
    [/\u0AAB\u0AB0\u0ABF\u0AAF\u0ABE\u0AA6/g, ' complaint '],
    [/\u0A95\u0AB8\u0ACD\u0A9F\u0AAE|\u0AA1\u0ABF\u0A9D\u0ABE\u0A87\u0AA8|\u0AA1\u0ABF\u0A9C\u0ABE\u0A87\u0AA8/g, ' custom design '],
    [/\u0A95\u0AB2\u0AC7\u0A95\u0ACD\u0AB6\u0AA8|\u0A95\u0AB2\u0AC7\u0A95\u0ACD\u0AB8\u0AA8/g, ' collection '],
    [/\u09B8\u09CB\u09A8\u09BE\u09B0|\u09B8\u09CB\u09A8\u09BE/g, ' sona gold '],
    [/\u09A6\u09BE\u09AE|\u09B0\u09C7\u099F|\u09A6\u09B0/g, ' rate price '],
    [/\u09B6\u09CB\u09B0\u09C1\u09AE|\u09B8\u09CD\u099F\u09CB\u09B0/g, ' showroom store '],
    [/\u09A0\u09BF\u0995\u09BE\u09A8\u09BE|\u09B2\u09CB\u0995\u09C7\u09B6\u09A8/g, ' address location '],
    [/\u09AB\u09CB\u09A8|\u09A8\u09AE\u09CD\u09AC\u09B0/g, ' phone number '],
    [/\u09AE\u09C7\u0995\u09BF\u0982|\u099A\u09BE\u09B0\u09CD\u099C/g, ' making charge '],
    [/\u098F\u0995\u09CD\u09B8\u099A\u09C7\u099E\u09CD\u099C/g, ' exchange '],
    [/\u09B9\u09C0\u09B0\u09BE/g, ' diamond '],
    [/\u09B0\u09C2\u09AA\u09BE|\u09B0\u09C1\u09AA\u09BE|\u09B0\u09CC\u09AA\u09CD\u09AF/g, ' silver chandi '],
    [/\u09AA\u09CD\u09B2\u09BE\u099F\u09BF\u09A8\u09BE\u09AE/g, ' platinum '],
    [/\u09B9\u09B2\u09AE\u09BE\u09B0\u09CD\u0995/g, ' hallmark huid '],
    [/\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F|\u09AA\u09B0\u09BF\u09B6\u09CB\u09A7|\u0987\u0989\u09AA\u09BF\u0986\u0987/g, ' payment upi '],
    [/\u0987\u098F\u09AE\u0986\u0987|\u0995\u09BF\u09B8\u09CD\u09A4\u09BF/g, ' emi installment '],
    [/\u09AE\u09C7\u09B0\u09BE\u09AE\u09A4|\u09B8\u09C7\u09AC\u09BE/g, ' repair service '],
    [/\u0985\u09AD\u09BF\u09AF\u09CB\u0997/g, ' complaint '],
    [/\u0995\u09BE\u09B8\u09CD\u099F\u09AE|\u09A1\u09BF\u099C\u09BE\u0987\u09A8/g, ' custom design '],
    [/\u0995\u09BE\u09B2\u09C7\u0995\u09B6\u09A8|\u0995\u09B2\u09C7\u0995\u09B6\u09A8/g, ' collection '],
    [/\u0BA4\u0B99\u0BCD\u0B95\u0BAE\u0BCD|\u0BAA\u0BCA\u0BA9\u0BCD/g, ' gold sona '],
    [/\u0BB5\u0BBF\u0BB2\u0BC8|\u0BB0\u0BC7\u0B9F\u0BCD/g, ' rate price '],
    [/\u0BB7\u0BCB\u0BB0\u0BC2\u0BAE\u0BCD|\u0B95\u0B9F\u0BC8/g, ' showroom store '],
    [/\u0BAE\u0BC1\u0B95\u0BB5\u0BB0\u0BBF|\u0BB2\u0BCA\u0B95\u0BC7\u0BB7\u0BA9\u0BCD/g, ' address location '],
    [/\u0BA4\u0BCA\u0BB2\u0BC8\u0BAA\u0BC7\u0B9A\u0BBF|\u0BA8\u0BAE\u0BCD\u0BAA\u0BB0\u0BCD/g, ' phone number '],
    [/\u0BAE\u0BC7\u0B95\u0BCD\u0B95\u0BBF\u0B99\u0BCD|\u0B9A\u0BBE\u0BB0\u0BCD\u0B9C\u0BCD/g, ' making charge '],
    [/\u0B8E\u0B95\u0BCD\u0BB8\u0BCD\u0B9A\u0BC7\u0B9E\u0BCD\u0B9A\u0BCD/g, ' exchange '],
    [/\u0BB5\u0BC8\u0BB0\u0BAE\u0BCD/g, ' diamond '],
    [/\u0BB5\u0BC6\u0BB3\u0BCD\u0BB3\u0BBF/g, ' silver chandi '],
    [/\u0BAA\u0BBF\u0BB3\u0BBE\u0B9F\u0BCD\u0B9F\u0BBF\u0BA9\u0BAE\u0BCD/g, ' platinum '],
    [/\u0BB9\u0BBE\u0BB2\u0BCD\u0BAE\u0BBE\u0BB0\u0BCD\u0B95\u0BCD/g, ' hallmark huid '],
    [/\u0B95\u0B9F\u0BCD\u0B9F\u0BA3\u0BAE\u0BCD|\u0BAA\u0BA3\u0BAE\u0BCD|\u0BAA\u0BC7\u0BAE\u0BC6\u0BA3\u0BCD\u0B9F\u0BCD/g, ' payment upi '],
    [/\u0B88\u0BAE\u0B90|\u0BA4\u0BB5\u0BA3\u0BC8/g, ' emi installment '],
    [/\u0BAA\u0BB4\u0BC1\u0BA4\u0BC1|\u0B9A\u0BC7\u0BB5\u0BC8/g, ' repair service '],
    [/\u0BAA\u0BC1\u0B95\u0BBE\u0BB0\u0BCD/g, ' complaint '],
    [/\u0B95\u0BB8\u0BCD\u0B9F\u0BAE\u0BCD|\u0B9F\u0BBF\u0B9A\u0BC8\u0BA9\u0BCD/g, ' custom design '],
    [/\u0B95\u0BB2\u0BC6\u0B95\u0BCD\u0BB7\u0BA9\u0BCD/g, ' collection '],
    [/\u0C2C\u0C02\u0C17\u0C3E\u0C30\u0C02|\u0C2A\u0C38\u0C3F\u0C21\u0C3F/g, ' gold sona '],
    [/\u0C27\u0C30|\u0C30\u0C47\u0C1F\u0C41/g, ' rate price '],
    [/\u0C37\u0C4B\u0C30\u0C42\u0C2E\u0C4D|\u0C38\u0C4D\u0C1F\u0C4B\u0C30\u0C4D/g, ' showroom store '],
    [/\u0C1A\u0C3F\u0C30\u0C41\u0C28\u0C3E\u0C2E\u0C3E|\u0C32\u0C4A\u0C15\u0C47\u0C37\u0C28\u0C4D/g, ' address location '],
    [/\u0C2B\u0C4B\u0C28\u0C4D|\u0C28\u0C02\u0C2C\u0C30\u0C4D/g, ' phone number '],
    [/\u0C2E\u0C47\u0C15\u0C3F\u0C02\u0C17\u0C4D|\u0C1B\u0C3E\u0C30\u0C4D\u0C1C\u0C4D/g, ' making charge '],
    [/\u0C0E\u0C15\u0C4D\u0C38\u0C4D\u0C1A\u0C47\u0C02\u0C1C\u0C4D/g, ' exchange '],
    [/\u0C35\u0C1C\u0C4D\u0C30\u0C02/g, ' diamond '],
    [/\u0C35\u0C46\u0C02\u0C21\u0C3F/g, ' silver chandi '],
    [/\u0C2A\u0C4D\u0C32\u0C3E\u0C1F\u0C3F\u0C28\u0C02/g, ' platinum '],
    [/\u0C39\u0C3E\u0C32\u0C4D\u0C2E\u0C3E\u0C30\u0C4D\u0C15\u0C4D/g, ' hallmark huid '],
    [/\u0C1A\u0C46\u0C32\u0C4D\u0C32\u0C3F\u0C02\u0C2A\u0C41|\u0C2A\u0C47\u0C2E\u0C46\u0C02\u0C1F\u0C4D/g, ' payment upi '],
    [/\u0C08\u0C0E\u0C2E\u0C4D\u0C10|\u0C35\u0C3E\u0C2F\u0C3F\u0C26\u0C3E/g, ' emi installment '],
    [/\u0C2E\u0C30\u0C2E\u0C4D\u0C2E\u0C24\u0C4D\u0C24\u0C41|\u0C38\u0C47\u0C35/g, ' repair service '],
    [/\u0C2B\u0C3F\u0C30\u0C4D\u0C2F\u0C3E\u0C26\u0C41/g, ' complaint '],
    [/\u0C15\u0C38\u0C4D\u0C1F\u0C2E\u0C4D|\u0C21\u0C3F\u0C1C\u0C48\u0C28\u0C4D/g, ' custom design '],
    [/\u0C15\u0C32\u0C46\u0C15\u0C4D\u0C37\u0C28\u0C4D/g, ' collection '],
    [/\u0C9A\u0CBF\u0CA8\u0CCD\u0CA8|\u0C9A\u0CBF\u0CA8\u0CCD\u0CA8\u0CA6/g, ' gold sona '],
    [/\u0CAC\u0CC6\u0CB2\u0CC6|\u0CB0\u0CC7\u0C9F\u0CCD/g, ' rate price '],
    [/\u0CB6\u0CCB\u0CB0\u0CC2\u0CAE\u0CCD|\u0CB8\u0CCD\u0C9F\u0CCB\u0CB0\u0CCD/g, ' showroom store '],
    [/\u0CB5\u0CBF\u0CB3\u0CBE\u0CB8|\u0CB2\u0CCA\u0C95\u0CC7\u0CB7\u0CA8\u0CCD/g, ' address location '],
    [/\u0CAB\u0CCB\u0CA8\u0CCD|\u0CA8\u0C82\u0CAC\u0CB0\u0CCD/g, ' phone number '],
    [/\u0CAE\u0CC7\u0C95\u0CBF\u0C82\u0C97\u0CCD|\u0C9A\u0CBE\u0CB0\u0CCD\u0C9C\u0CCD/g, ' making charge '],
    [/\u0C8E\u0C95\u0CCD\u0CB8\u0CCD\u0C9A\u0CC7\u0C82\u0C9C\u0CCD/g, ' exchange '],
    [/\u0CB5\u0C9C\u0CCD\u0CB0/g, ' diamond '],
    [/\u0CAC\u0CC6\u0CB3\u0CCD\u0CB3\u0CBF/g, ' silver chandi '],
    [/\u0CAA\u0CCD\u0CB2\u0CBE\u0C9F\u0CBF\u0CA8\u0C82/g, ' platinum '],
    [/\u0CB9\u0CBE\u0CB2\u0CCD\u0CAE\u0CBE\u0CB0\u0CCD\u0C95\u0CCD/g, ' hallmark huid '],
    [/\u0CAA\u0CBE\u0CB5\u0CA4\u0CBF|\u0CAA\u0CC7\u0CAE\u0CC6\u0C82\u0C9F\u0CCD/g, ' payment upi '],
    [/\u0C88\u0C8E\u0CAE\u0CCD\u0C90|\u0C95\u0C82\u0CA4\u0CC1/g, ' emi installment '],
    [/\u0CA6\u0CC1\u0CB0\u0CB8\u0CCD\u0CA4\u0CBF|\u0CB8\u0CC7\u0CB5\u0CC6/g, ' repair service '],
    [/\u0CA6\u0CC2\u0CB0\u0CC1/g, ' complaint '],
    [/\u0C95\u0CB8\u0CCD\u0C9F\u0CAE\u0CCD|\u0CA1\u0CBF\u0CB8\u0CC8\u0CA8\u0CCD/g, ' custom design '],
    [/\u0C95\u0CB2\u0CC6\u0C95\u0CCD\u0CB7\u0CA8\u0CCD/g, ' collection '],
    [/\u0D38\u0D4D\u0D35\u0D7C\u0D23\u0D4D\u0D23|\u0D38\u0D4D\u0D35\u0D7C\u0D23\u0D02/g, ' gold sona '],
    [/\u0D35\u0D3F\u0D32|\u0D31\u0D47\u0D31\u0D4D\u0D31\u0D4D/g, ' rate price '],
    [/\u0D37\u0D4B\u0D31\u0D42\u0D02|\u0D38\u0D4D\u0D31\u0D4D\u0D31\u0D4B\u0D7C/g, ' showroom store '],
    [/\u0D35\u0D3F\u0D32\u0D3E\u0D38\u0D02|\u0D32\u0D4A\u0D15\u0D4D\u0D15\u0D47\u0D37\u0D7B/g, ' address location '],
    [/\u0D2B\u0D4B\u0D7A|\u0D28\u0D2E\u0D4D\u0D2A\u0D7C/g, ' phone number '],
    [/\u0D2E\u0D47\u0D15\u0D4D\u0D15\u0D3F\u0D02\u0D17\u0D4D|\u0D1A\u0D3E\u0D7C\u0D1C\u0D4D/g, ' making charge '],
    [/\u0D0E\u0D15\u0D4D\u0D38\u0D4D\u0D1A\u0D47\u0D1E\u0D4D\u0D1A\u0D4D/g, ' exchange '],
    [/\u0D35\u0D1C\u0D4D\u0D30\u0D02/g, ' diamond '],
    [/\u0D35\u0D46\u0D33\u0D4D\u0D33\u0D3F/g, ' silver chandi '],
    [/\u0D2A\u0D4D\u0D32\u0D3E\u0D31\u0D4D\u0D31\u0D3F\u0D28\u0D02/g, ' platinum '],
    [/\u0D39\u0D3E\u0D7E\u0D2E\u0D3E\u0D7C\u0D15\u0D4D\u0D15\u0D4D/g, ' hallmark huid '],
    [/\u0D2A\u0D47\u0D2F\u0D4D\u0D2E\u0D46\u0D28\u0D4D\u0D31\u0D4D|\u0D2A\u0D23\u0D02/g, ' payment upi '],
    [/\u0D08\u0D0E\u0D02\u0D10|\u0D17\u0D21\u0D41/g, ' emi installment '],
    [/\u0D05\u0D31\u0D4D\u0D31\u0D15\u0D41\u0D31\u0D4D\u0D31\u0D2A\u0D4D\u0D2A\u0D23\u0D3F|\u0D38\u0D47\u0D35\u0D28\u0D02/g, ' repair service '],
    [/\u0D2A\u0D30\u0D3E\u0D24\u0D3F/g, ' complaint '],
    [/\u0D15\u0D38\u0D4D\u0D31\u0D4D\u0D31\u0D02|\u0D21\u0D3F\u0D38\u0D48\u0D7B/g, ' custom design '],
    [/\u0D15\u0D33\u0D15\u0D4D\u0D37\u0D7B/g, ' collection '],
    [/\u0633\u0648\u0646\u0627|\u0630\u06C1\u0628/g, ' gold sona '],
    [/\u0642\u06CC\u0645\u062A|\u0631\u06CC\u0679/g, ' rate price '],
    [/\u0634\u0648\s?\u0631\u0648\u0645|\u0627\u0633\u0679\u0648\u0631/g, ' showroom store '],
    [/\u067E\u062A\u06C1|\u0644\u0648\u06A9\u06CC\u0634\u0646/g, ' address location '],
    [/\u0641\u0648\u0646|\u0646\u0645\u0628\u0631/g, ' phone number '],
    [/\u0645\u06CC\u06A9\u0646\u06AF|\u0686\u0627\u0631\u062C/g, ' making charge '],
    [/\u0627\u06CC\u06A9\u0633\u0686\u06CC\u0646\u062C/g, ' exchange '],
    [/\u06C1\u06CC\u0631\u0627|\u0627\u0644\u0645\u0627\u0633/g, ' diamond '],
    [/\u0686\u0627\u0646\u062F\u06CC/g, ' silver chandi '],
    [/\u067E\u0644\u0627\u0679\u06CC\u0646\u0645/g, ' platinum '],
    [/\u06C1\u0627\u0644\s?\u0645\u0627\u0631\u06A9/g, ' hallmark huid '],
    [/\u0627\u062F\u0627\u0626\u06CC\u06AF\u06CC|\u067E\u06CC\u0645\u0646\u0679/g, ' payment upi '],
    [/\u0627\u06CC\s?\u0627\u06CC\u0645\s?\u0622\u0626\u06CC|\u0642\u0633\u0637/g, ' emi installment '],
    [/\u0645\u0631\u0645\u062A|\u0633\u0631\u0648\u0633/g, ' repair service '],
    [/\u0634\u06A9\u0627\u06CC\u062A/g, ' complaint '],
    [/\u06A9\u0633\u0679\u0645|\u0688\u06CC\u0632\u0627\u0626\u0646/g, ' custom design '],
    [/\u06A9\u0644\u06CC\u06A9\u0634\u0646/g, ' collection ']
  ];

  for (const [source, target] of replacements) value = value.replace(source, target);
  return value;
}

function detectScript(text: string): ScriptFamily {
  if (/[\u0900-\u097F]/.test(text)) return 'devanagari';
  if (/[\u0A00-\u0A7F]/.test(text)) return 'gurmukhi';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gujarati';
  if (/[\u0980-\u09FF]/.test(text)) return 'bengali';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'tamil';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'telugu';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kannada';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'malayalam';
  if (/[\u0600-\u06FF]/.test(text)) return 'arabic';
  return /[a-z]/i.test(text) ? 'latin' : 'unknown';
}
