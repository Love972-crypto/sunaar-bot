import { Buffer } from 'node:buffer';

export type SupportedLanguageCode =
  | 'en'
  | 'hi'
  | 'hinglish'
  | 'pa'
  | 'gu'
  | 'mr'
  | 'bn'
  | 'as'
  | 'or'
  | 'ne'
  | 'mai'
  | 'ks'
  | 'sd'
  | 'mni'
  | 'sat'
  | 'brx'
  | 'doi'
  | 'kok'
  | 'sa'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml'
  | 'ur';

export type ResponseLanguageCode = SupportedLanguageCode;
export type TemplateLanguageMode = 'english' | 'hindi' | 'hinglish';
export type LanguageDirection = 'ltr' | 'rtl';
export type LanguageSupportLevel =
  | 'customer_ready'
  | 'production_copy_ready'
  | 'fallback_level'
  | 'detection_only'
  | 'disabled';
export type LanguageResponseMode = ResponseLanguageCode;
export type ScriptFamily =
  | 'latin'
  | 'devanagari'
  | 'gurmukhi'
  | 'gujarati'
  | 'bengali'
  | 'odia'
  | 'meetei'
  | 'olchiki'
  | 'tamil'
  | 'telugu'
  | 'kannada'
  | 'malayalam'
  | 'arabic'
  | 'unknown';

export interface LanguageConfig {
  code: SupportedLanguageCode;
  displayName: string;
  nativeName: string;
  script: ScriptFamily;
  direction: LanguageDirection;
  enabled: boolean;
  supportLevel: LanguageSupportLevel;
  fallbackLanguage: ResponseLanguageCode;
  responseMode: LanguageResponseMode;
  notes: string;
  detectionMarkers: readonly string[];
  // Backwards-compatible aliases for older call sites and tests.
  name: string;
  scriptFamily: ScriptFamily;
}

export interface LanguageDetection {
  language: SupportedLanguageCode;
  confidence: number;
  script: ScriptFamily;
  normalizedText: string;
  responseMode: ResponseLanguageCode;
}

export interface CustomerLanguageProfile {
  detectedLanguage: SupportedLanguageCode;
  responseLanguage: ResponseLanguageCode;
  templateLanguage: TemplateLanguageMode;
  confidence: number;
  script: ScriptFamily;
  fallbackReason: string | null;
}

export const SUPPORTED_LANGUAGE_CODES: readonly SupportedLanguageCode[] = [
  'en',
  'hi',
  'hinglish',
  'pa',
  'gu',
  'mr',
  'bn',
  'as',
  'or',
  'ne',
  'mai',
  'ks',
  'sd',
  'mni',
  'sat',
  'brx',
  'doi',
  'kok',
  'sa',
  'ta',
  'te',
  'kn',
  'ml',
  'ur'
] as const;

export const LANGUAGE_REGISTRY: Record<SupportedLanguageCode, LanguageConfig> = {
  en: {
    code: 'en',
    displayName: 'English',
    nativeName: 'English',
    script: 'latin',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'en',
    responseMode: 'en',
    notes: 'Customer-ready English templates and KB answers are stable.',
    detectionMarkers: ['gold', 'showroom', 'price', 'exchange', 'certificate'],
    name: 'English',
    scriptFamily: 'latin'
  },
  hi: {
    code: 'hi',
    displayName: 'Hindi',
    nativeName: 'हिन्दी',
    script: 'devanagari',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'production_copy_ready',
    fallbackLanguage: 'hi',
    responseMode: 'hi',
    notes: 'Production-copy-ready Hindi for covered public routes; expansion still needs route-by-route tests.',
    detectionMarkers: ['kya', 'hai', 'kitna', 'sone', 'batao'],
    name: 'Hindi',
    scriptFamily: 'devanagari'
  },
  hinglish: {
    code: 'hinglish',
    displayName: 'Hinglish',
    nativeName: 'Hinglish',
    script: 'latin',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'hinglish',
    notes: 'Customer-ready Roman Hinglish templates are stable.',
    detectionMarkers: ['kya', 'hai', 'batao', 'milega', 'sone', 'kaise'],
    name: 'Hinglish',
    scriptFamily: 'latin'
  },
  pa: {
    code: 'pa',
    displayName: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    script: 'gurmukhi',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'pa',
    notes: 'Customer-ready adaptive Punjabi: Gurmukhi input gets Gurmukhi copy and Roman Punjabi input gets Roman Punjabi copy.',
    detectionMarkers: ['gurmukhi'],
    name: 'Punjabi',
    scriptFamily: 'gurmukhi'
  },
  gu: {
    code: 'gu',
    displayName: 'Gujarati',
    nativeName: 'ગુજરાતી',
    script: 'gujarati',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'gu',
    notes: 'Day 4 customer-ready Gujarati safe-style public replies for covered routes.',
    detectionMarkers: ['gujarati'],
    name: 'Gujarati',
    scriptFamily: 'gujarati'
  },
  mr: {
    code: 'mr',
    displayName: 'Marathi',
    nativeName: 'मराठी',
    script: 'devanagari',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'mr',
    notes: 'Day 4 customer-ready Marathi safe-style public replies for covered routes; Hindi/Marathi ambiguity stays marker-guarded.',
    detectionMarkers: ['marathi'],
    name: 'Marathi',
    scriptFamily: 'devanagari'
  },
  bn: {
    code: 'bn',
    displayName: 'Bengali',
    nativeName: 'বাংলা',
    script: 'bengali',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'bn',
    notes: 'Day 5 customer-ready Bengali safe-style public replies for covered routes.',
    detectionMarkers: ['bengali'],
    name: 'Bengali',
    scriptFamily: 'bengali'
  },
  as: {
    code: 'as',
    displayName: 'Assamese',
    nativeName: '\u0985\u09B8\u09AE\u09C0\u09AF\u09BC\u09BE',
    script: 'bengali',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'as',
    notes: 'Day 23 customer-ready Assamese safe-style public replies for covered routes.',
    detectionMarkers: ['assamese', 'asamiya'],
    name: 'Assamese',
    scriptFamily: 'bengali'
  },
  or: {
    code: 'or',
    displayName: 'Odia',
    nativeName: '\u0B13\u0B21\u0B3C\u0B3F\u0B06',
    script: 'odia',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'or',
    notes: 'Day 23 customer-ready Odia safe-style public replies for covered routes.',
    detectionMarkers: ['odia', 'oriya'],
    name: 'Odia',
    scriptFamily: 'odia'
  },
  ne: {
    code: 'ne',
    displayName: 'Nepali',
    nativeName: '\u0928\u0947\u092A\u093E\u0932\u0940',
    script: 'devanagari',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'ne',
    notes: 'Day 23 customer-ready Nepali safe-style public replies for covered routes; Hindi ambiguity stays marker-guarded.',
    detectionMarkers: ['nepali'],
    name: 'Nepali',
    scriptFamily: 'devanagari'
  },
  mai: {
    code: 'mai',
    displayName: 'Maithili',
    nativeName: '\u092E\u0948\u0925\u093F\u0932\u0940',
    script: 'devanagari',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'mai',
    notes: 'Day 23 customer-ready Maithili safe-style public replies for covered routes; Hindi ambiguity stays marker-guarded.',
    detectionMarkers: ['maithili'],
    name: 'Maithili',
    scriptFamily: 'devanagari'
  },
  ks: {
    code: 'ks',
    displayName: 'Kashmiri',
    nativeName: '\u06A9\u0672\u0634\u064F\u0631',
    script: 'arabic',
    direction: 'rtl',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'ks',
    notes: 'Day 24 customer-ready Kashmiri safe-style public replies for covered routes; Urdu/Kashmiri ambiguity stays marker-guarded.',
    detectionMarkers: ['kashmiri', 'koshur'],
    name: 'Kashmiri',
    scriptFamily: 'arabic'
  },
  sd: {
    code: 'sd',
    displayName: 'Sindhi',
    nativeName: '\u0633\u0646\u068C\u064A',
    script: 'arabic',
    direction: 'rtl',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'sd',
    notes: 'Day 24 customer-ready Sindhi safe-style public replies for covered routes; Urdu/Sindhi ambiguity stays marker-guarded.',
    detectionMarkers: ['sindhi'],
    name: 'Sindhi',
    scriptFamily: 'arabic'
  },
  mni: {
    code: 'mni',
    displayName: 'Manipuri',
    nativeName: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4',
    script: 'meetei',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'mni',
    notes: 'Day 24 customer-ready Manipuri/Meitei safe-style public replies for covered routes.',
    detectionMarkers: ['manipuri', 'meitei', 'meetei'],
    name: 'Manipuri',
    scriptFamily: 'meetei'
  },
  sat: {
    code: 'sat',
    displayName: 'Santali',
    nativeName: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64',
    script: 'olchiki',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'sat',
    notes: 'Day 24 customer-ready Santali/Ol Chiki safe-style public replies for covered routes.',
    detectionMarkers: ['santali', 'ol chiki'],
    name: 'Santali',
    scriptFamily: 'olchiki'
  },
  brx: {
    code: 'brx',
    displayName: 'Bodo',
    nativeName: '\u092C\u0921\u093C\u094B',
    script: 'devanagari',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'brx',
    notes: 'Day 25 customer-ready Bodo safe-style public replies for covered routes; Devanagari ambiguity stays marker-guarded.',
    detectionMarkers: ['bodo', 'boro'],
    name: 'Bodo',
    scriptFamily: 'devanagari'
  },
  doi: {
    code: 'doi',
    displayName: 'Dogri',
    nativeName: '\u0921\u094B\u0917\u0930\u0940',
    script: 'devanagari',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'doi',
    notes: 'Day 25 customer-ready Dogri safe-style public replies for covered routes; Hindi/Punjabi ambiguity stays marker-guarded.',
    detectionMarkers: ['dogri', 'dogra'],
    name: 'Dogri',
    scriptFamily: 'devanagari'
  },
  kok: {
    code: 'kok',
    displayName: 'Konkani',
    nativeName: '\u0915\u094B\u0902\u0915\u0923\u0940',
    script: 'devanagari',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'kok',
    notes: 'Day 25 customer-ready Konkani safe-style public replies for covered routes; Devanagari/Roman ambiguity stays marker-guarded.',
    detectionMarkers: ['konkani'],
    name: 'Konkani',
    scriptFamily: 'devanagari'
  },
  sa: {
    code: 'sa',
    displayName: 'Sanskrit',
    nativeName: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924',
    script: 'devanagari',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'sa',
    notes: 'Day 25 customer-ready Sanskrit safe-style public replies for covered routes; Devanagari ambiguity stays marker-guarded.',
    detectionMarkers: ['sanskrit', 'samskrit'],
    name: 'Sanskrit',
    scriptFamily: 'devanagari'
  },
  ta: {
    code: 'ta',
    displayName: 'Tamil',
    nativeName: 'தமிழ்',
    script: 'tamil',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'ta',
    notes: 'Day 6 customer-ready Tamil safe-style public replies for covered routes.',
    detectionMarkers: ['tamil'],
    name: 'Tamil',
    scriptFamily: 'tamil'
  },
  te: {
    code: 'te',
    displayName: 'Telugu',
    nativeName: 'తెలుగు',
    script: 'telugu',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'te',
    notes: 'Day 6 customer-ready Telugu safe-style public replies for covered routes.',
    detectionMarkers: ['telugu'],
    name: 'Telugu',
    scriptFamily: 'telugu'
  },
  kn: {
    code: 'kn',
    displayName: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    script: 'kannada',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'kn',
    notes: 'Day 6 customer-ready Kannada safe-style public replies for covered routes.',
    detectionMarkers: ['kannada'],
    name: 'Kannada',
    scriptFamily: 'kannada'
  },
  ml: {
    code: 'ml',
    displayName: 'Malayalam',
    nativeName: 'മലയാളം',
    script: 'malayalam',
    direction: 'ltr',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'ml',
    notes: 'Day 6 customer-ready Malayalam safe-style public replies for covered routes.',
    detectionMarkers: ['malayalam'],
    name: 'Malayalam',
    scriptFamily: 'malayalam'
  },
  ur: {
    code: 'ur',
    displayName: 'Urdu',
    nativeName: 'اردو',
    script: 'arabic',
    direction: 'rtl',
    enabled: true,
    supportLevel: 'customer_ready',
    fallbackLanguage: 'hinglish',
    responseMode: 'ur',
    notes: 'Day 4 customer-ready Urdu safe-style public replies for covered routes; RTL UI support is enabled for public widget replies.',
    detectionMarkers: ['urdu', 'arabic'],
    name: 'Urdu',
    scriptFamily: 'arabic'
  }
};

const HINGLISH_MARKERS =
  /\b(namaste|namastey|namste|namaskar|sat sri akal|ji|haan|han|abhi|muj|mujhe|mera|tumhara|naam|kya|kaha|kahan|kab|kaise|batao|btao|dikhao|bhejo|share karo|list do|data do|number do|hai|hain|h|hu|ho|ka|ki|ke|se|kis|kisi|koi|nahi|nhi|raha|rahi|mila|mili|par|ya|sab|sare|saare|kon|kaun|chahiye|chahie|kitna|kitne|kitni|milega|milegi|milenge|milte|karte|karte ho|karoge|doge|bolo|verify karoge|accept karte|chalega|chalenga|padega|padegi|pdega|pdegi|karu|karo|kardo|karein|karna|kar|karwa|karwa do|karvao|sakta|sakte|sakti|hota|hogi|tha|thi|kiya|diya|hui|hua|laga|jaisa|banwa|alag|purana|purane|sona|sone|snoa|aadha|tola|shaadi|shadi|gehne|madad|baat|anguthi|wali|wale|chandi|chaandi|aaj|bhav|daam|paas|pass|shukriya|dhanyavaad|dhanyavad|theek|thik|acha|achha|zaroori|kist|kisht|jhootha|vaada|wada|dhokha|badtameezi|kharab|detail me|app me|rude tha|staff rude)\b/i;
const HINGLISH_PURCHASE_MARKERS =
  /\b(?:gold|sona|sone|jewellery|jewelry|ring|chain|kada|bangle|necklace)\b.{0,28}\b(?:lena|leni|lene|kharidna|kharidni|khareedna|khareedni)\b/i;
const HINGLISH_TRAILING_IMPERATIVE =
  /\b(?:token|score|update|details?|information|info|list|data|number|address|price|rate|answer|reply|result)\s+do\b[.!?]*$/i;

const ROMAN_PUNJABI_MARKERS =
  /\b(paaji|paji|mainu|tuhada|tuhadi|dasso|daso|das do|dasna|kithe|kithhe|nere|kinni|kine|kiven|kida|kidda|kiddan|dhanvaad|fir milange|theek aa|pavega|pavegi|hovega|hovegi|milda|mildi|milde|chaunda|chaundi|chaunde|chahunda|chahundi|chahunde|karni aa|karna aa|karwauni aa|karvauni aa|chahidi|chahida|sakda haan|sakdi haan|sakde haan|kar sakda haan|kar sakdi haan|kar sakde haan|naal|gal karni|gall karni|call karwa do ji|bill milda|purana sona exchange karna)\b|\b(gold|sona|showroom|rate|bill|emi|manager|payment|complaint|ring|chain|service)\s+da\b|\bda\s+(rate|bhav|price|amount)\b/i;

const ROMAN_BENGALI_MARKERS =
  /\b(sonar|shonar|dam|koto|kothay|purono|goyna|chai|korbo|ferot)\b/gi;
const ROMAN_ASSAMESE_MARKERS =
  /\b(xonar|dor|kiman|kothat|purona|abhijog|dekhua|ghurai|parimne)\b/gi;
const ROMAN_TAMIL_MARKERS =
  /\b(thangam|pon|vilai|kadai|mugavari|pazhaiya|pugaar|sevai|thavana|azhaippu|enna|enge|venum|mudiyuma)\b/gi;
const ROMAN_TELUGU_MARKERS =
  /\b(bangaram|pasidi|dhara|chirunama|pata|vendi|firyaadu|chellimpu|seva|vayida|pilupu|kavali|enta|entha|ekkada|undi|unda|cheppandi)\b/gi;
const ROMAN_KANNADA_MARKERS =
  /\b(chinna|swarna(?!\s+mohini)|bele|vilasa|haleya|belli|duru|paavati|seve|kantu|beku|eshtu|elli|ideya|heli)\b/gi;
const ROMAN_MALAYALAM_MARKERS =
  /\b(swarnam|ponnu|vila|vilasam|pazhaya|parathi|sevanam|gadu|vilikku|ethra|evide|aanu|venam|undo)\b/gi;
const ROMAN_REGIONAL_COLLISION_MARKERS =
  /\b(sonar|shonar|dam|koto|kothay|purono|goyna|chai|korbo|ferot|xonar|dor|kiman|kothat|purona|abhijog|dekhua|ghurai|parimne|thangam|pon|ponnu|vilai|vila|kadai|mugavari|pazhaiya|pazhaya|pugaar|parathi|sevai|sevanam|thavana|gadu|azhaippu|vilikku|enna|enge|venum|venam|mudiyuma|ethra|evide|aanu|undo|bangaram|pasidi|dhara|chirunama|pata|vendi|firyaadu|chellimpu|seva|vayida|pilupu|kavali|enta|entha|ekkada|undi|unda|cheppandi|chinna|swarna(?!\s+mohini)|bele|vilasa|vilasam|haleya|belli|duru|paavati|seve|kantu|beku|eshtu|elli|ideya|heli|vajra|vajram|velli|panam)\b/i;
const ROMAN_ODIA_MARKERS =
  /\b(suna\s+(?:dara|dar|mulya|rate)|ketete|kete|dokaan|puruna|grahaka|abhijoga|dekhantu)\b/i;
const ROMAN_NEPALI_MARKERS =
  /\b(sunko|suna\s+ko|kati|purano|grahak|ujuri|bataunu)\b/i;
const ROMAN_MAITHILI_MARKERS =
  /\b(sonak|sonaka|ketek|katai|grahakak|puran|dekhau|bataau)\b/i;
const ROMAN_KASHMIRI_MARKERS =
  /\b(koshur|kashmiri\s+(?:gold|showroom|rate|gst|complaint|customer)|sona\s+koshur|kath\s+chukh|chukh\s+showroom)\b/i;
const ROMAN_SINDHI_MARKERS =
  /\b(sindhi\s+(?:gold|showroom|rate|gst|complaint|customer)|sonu\s+jo|sone\s+jo|ketro|kitro|dokan|purano|grahak|shikayat)\b/i;
const ROMAN_MANIPURI_MARKERS =
  /\b(manipuri\s+(?:gold|showroom|rate|gst|complaint|customer)|meitei\s+(?:gold|showroom|rate|gst|complaint|customer)|meetei|sanagi|keithel|kari|yamna)\b/i;
const ROMAN_SANTALI_MARKERS =
  /\b(santali\s+(?:gold|showroom|rate|gst|complaint|customer)|ol\s*chiki|sona\s+re|chedak|dokan|hor|grahak)\b/i;
const ROMAN_BODO_MARKERS =
  /\b(bodo\s+(?:gold|showroom|rate|gst|complaint|customer)|boro\s+(?:gold|showroom|rate|gst|complaint|customer)|bodo|boro)\b/i;
const ROMAN_DOGRI_MARKERS =
  /\b(dogri\s+(?:gold|showroom|rate|gst|complaint|customer)|dogra\s+(?:gold|showroom|rate|gst|complaint|customer)|dogri|dogra)\b/i;
const ROMAN_KONKANI_MARKERS =
  /\b(konkani\s+(?:gold|showroom|rate|gst|complaint|customer)|konkani|amkam|kitlo|dakoi)\b/i;
const ROMAN_SANSKRIT_MARKERS =
  /\b(sanskrit\s+(?:gold|showroom|rate|gst|complaint|customer)|samskrit\s+(?:gold|showroom|rate|gst|complaint|customer)|swarnasya|mulyam|samskritam)\b/i;

const MARATHI_MARKERS =
  /(काय|आहे|आहे का|कुठे|सोन्याचा|सोन्याचे|दर|मला|जुनं|जुने|करायचं|करायचे|दुकान|किती)/;

const HINDI_DEVANAGARI_MARKERS = /(सर|जी|नमस्ते|शिकायत|सोना|सोने|रेट|क्या|है|नहीं|मदद|बात|करनी)/;

const ASSAMESE_SCRIPT_MARKERS =
  /(\u09F0|\u09F1|\u0995\u09BF\u09AE\u09BE\u09A8|\u09B8\u09CB\u09A3|\u0997\u09CD\u09F0\u09BE\u09B9\u0995|\u09A6\u09C7\u0996\u09C1\u09F1\u09BE|\u0995\u0993\u0995|\u0995\u09F0\u09BF\u09AC|\u09AA\u09BE\u09F0\u09BF)/;
const MEITEI_BENGALI_SCRIPT_MARKERS =
  /(\u09AE\u09C8\u09A4\u09C8|\u09AE\u09A3\u09BF\u09AA\u09C1\u09B0\u09C0|\u09AE\u09C7\u0987\u09A4\u09C7\u0987)/;
const NEPALI_DEVANAGARI_MARKERS =
  /(\u0928\u0947\u092A\u093E\u0932\u0940|\u0938\u0941\u0928\u0915\u094B|\u0915\u0924\u093F|\u092A\u0941\u0930\u093E\u0928\u094B|\u0909\u091C\u0941\u0930\u0940|\u0926\u0947\u0916\u093E\u0909\u0928\u0941|\u092C\u0924\u093E\u0909\u0928\u0941|\u092B\u0947\u0930\u093F|\u092D\u0947\u091F\u094C\u0901\u0932\u093E|\u092D\u0947\u091F\u094C\u0902\u0932\u093E|\u0939\u0941\u0928\u094D\u091B)/;
const SINDHI_DEVANAGARI_MARKERS =
  /(\u0938\u093F\u0902\u0927\u0940|\u0938\u093f\u0928\u094d\u0927\u0940|\u0915\u0947\u0924\u093f\u0930\u094b|\u0924\u0935\u094d\u0939\u093e\u0902|\u0906\u0939\u093f\u092f\u094b)/;
const MAITHILI_DEVANAGARI_MARKERS =
  /(\u0938\u094B\u0928\u093E\u0915|\u0915\u0924\u0947\u0915|\u0915\u0924\u092F|\u0917\u094D\u0930\u093E\u0939\u0915\u0915(?![\u0900-\u097F])|\u0926\u0947\u0916\u093E\u0909(?!\u0928\u0941)|\u092C\u0924\u093E\u0909(?!\u0928\u0941)|\u0915\u0930\u092C\u093E\u0915|\u0905\u0939\u093E\u0901|\u0915\u0947\u0939\u0928|\u091B\u0940|\u0905\u091B\u093F|\u0939\u094B\u0924(?![\u093E-\u094D]))/;
const BODO_DEVANAGARI_MARKERS =
  /(\u092C\u0921\u093C\u094B|\u092C\u0921\u094B|\u092C\u094B\u0921\u094B|\u092C\u0930\u094B|\u092C\u094B\u0930\u094B)|(?:^|[^\u0900-\u097F])(?:\u092C\u0947\u0938\u0947|\u0916\u093E\u0932\u093E\u092E\u0928\u094B|\u0926\u093F\u0928\u094D\u0925\u093F\u0928\u094B|\u0928\u094B\u0902\u0925\u093E\u0902|\u092E\u094B\u0928\u0938\u0947|\u0906\u0930\u094B)(?=$|[^\u0900-\u097F])/;
const DOGRI_DEVANAGARI_MARKERS =
  /(\u0921\u094B\u0917\u0930\u0940|\u0921\u094B\u0917\u0930\u093E|\u0926\u0938\u094D\u0938\u094B|\u0915\u093F\u0928\u094D\u0928\u093E|\u0915\u093F\u0924\u094D\u0925\u0947|\u0924\u0941\u0938 \u0915\u093F\u092F\u093E\u0902 \u0913|\u092B\u093F\u0930 \u092E\u093F\u0932\u0917\u0947)/;
const KONKANI_DEVANAGARI_MARKERS =
  /(\u0915\u094B\u0902\u0915\u0923\u0940|\u0915\u094B\u0902\u0915\u0928\u0940|\u0915\u093F\u0924\u0932\u094B|\u0926\u093E\u0916\u094B\u0935|\u0906\u092E\u0915\u093E|\u0924\u0941\u092E\u0940 \u0915\u0936\u0947\u0902 \u0906\u0938\u093E|\u0926\u0947\u0935 \u092C\u0930\u0947\u0902 \u0915\u0930\u0942\u0902|\u092A\u0930\u0924 \u092D\u0947\u091F\u0942\u0902\u092F\u093E)/;
const SANSKRIT_DEVANAGARI_MARKERS =
  /(\u0938\u0902\u0938\u094D\u0915\u0943\u0924|\u0938\u0902\u0938\u094D\u0915\u0943\u0924\u092E\u094D|\u0938\u094D\u0935\u0930\u094D\u0923\u0938\u094D\u092F|\u092E\u0942\u0932\u094D\u092F\u0902|\u092E\u0942\u0932\u094D\u092F\u092E\u094D|\u0915\u093F\u092F\u0924\u094D|\u0915\u093F\u092E\u094D|\u092D\u0935\u093E\u0928\u094D|\u0915\u0925\u092E\u0938\u094D\u0924\u093F|\u0927\u0928\u094D\u092F\u0935\u093E\u0926\u0903|\u092A\u0941\u0928\u0930\u094D\u092E\u093F\u0932\u093E\u092E\u0903|\u092D\u0935\u0924\u093F)/;
const KASHMIRI_ARABIC_MARKERS =
  /(\u06A9\u0672\u0634|\u0672|\u0673|\u0633\u0648\u0646\u0655|\u0631\u06CC\u0679\u06C1|\u06A9\u0672\u062A\u06BE|\u062E\u062F\u0627\u06CC\u0633 \u062D\u0648\u0627\u0644\u06C1)/;
const SINDHI_ARABIC_MARKERS =
  /(\u0633\u0646\u068C|\u068C|\u06AA|\u06BB|\u06B3|\u06AF\u0631\u0627\u0647\u06AA|\u068F\u064A\u06A9\u0627\u0631\u064A\u0648|\u068F\u0633\u0648|\u062F\u06AA\u0627\u0646|\u0627\u06B3\u0647|\u062A\u0648\u06BE\u0627\u0646|\u0622\u06BE\u064A\u0648|\u0645\u0647\u0631\u0628\u0627\u0646\u064A)/;
const SHAHMUKHI_PUNJABI_MARKERS =
  /(\u067E\u0646\u062C\u0627\u0628\u06CC|\u0645\u06CC\u0646\u0648\u06BA|\u062A\u0633\u06CC\u06BA|\u062F\u0633\u0648|\u06A9\u062A\u06BE\u06D2|\u06A9\u06CC\u0646\u0627|(?:^|[^\u0600-\u06FF])(?:\u062F\u0627|\u062F\u06CC|\u062F\u06D2)(?=$|[^\u0600-\u06FF]))/;

const MARATHI_DAY4_MARKERS =
  /(\u0915\u093e\u092f|\u0906\u0939\u0947|\u0906\u0939\u0947\u0924|\u0915\u0941\u0920\u0947|\u0915\u0938\u0947|\u0915\u0936\u0940|\u0915\u093f\u0924\u0940|\u0915\u0938\u093e|\u092e\u0932\u093e|\u092e\u093e\u091d\u0902|\u092e\u093e\u091d\u093e|\u092e\u093e\u091d\u0947|\u0924\u0941\u092e\u091a\u0947|\u0939\u0935\u093e|\u0939\u0935\u0940|\u0939\u0935\u0947|\u0915\u0930\u093e\u092f\u091a\u0902|\u0915\u0930\u093e\u092f\u091a\u0947|\u0915\u0930\u093e\u092f\u091a\u0940|\u0924\u092a\u093e\u0938\u093e\u092f\u091a\u0947|\u0938\u093e\u0902\u0917\u093e|\u0926\u093e\u0916\u0935\u093e|\u092c\u0926\u094d\u0926\u0932|\u0935\u0930|\u092e\u0927\u094d\u092f\u0947|\u0938\u094b\u0928\u094d\u092f\u093e\u091a\u093e|\u0938\u094b\u0928\u094d\u092f\u093e\u091a\u0947|\u0938\u094b\u0928\u094d\u092f\u093e\u091a\u094d\u092f\u093e|\u091c\u0941\u0928\u0902|\u091c\u0941\u0928\u0947|\u0926\u0941\u0915\u093e\u0928|\u0926\u0930|\u0928\u093e\u0935|\u092e\u093f\u0933\u0947\u0932|\u091a\u093e\u0932\u0947\u0932|\u0939\u094b\u0924\u0947|\u0939\u094b\u0908\u0932|\u0936\u093f\u0935\u093e\u092f|\u0938\u094b\u092c\u0924|\u092a\u0947\u092e\u0947\u0902\u091f|\u0921\u093e\u092f\u092e\u0902\u0921|\u092c\u094d\u0930\u093e\u0907\u0921\u0932|\u0938\u0930\u094d\u0935\u093f\u0938|\u091c\u094d\u0935\u0947\u0932\u0930\u0940|\u0930\u093f\u0902\u0917)/;
const HINDI_DAY4_STICKY_MARKERS =
  /(\u0915\u094d\u092f\u093e|\u0939\u0948|\u0939\u0948\u0902|\u0928\u0939\u0940\u0902|\u092e\u0941\u091d\u0947|\u092e\u0947\u0930\u093e|\u092c\u0924\u093e\u0913|\u0915\u0939\u093e\u0901|\u0938\u094b\u0928\u0947 \u0915\u093e|\u0930\u0947\u091f|\u0936\u093f\u0915\u093e\u092f\u0924|\u0938\u0930|\u091c\u0940|\u0915\u0930\u0928\u0940)/;

const ENGLISH_FALSE_POSITIVE_PATTERNS =
  /^(par value report|se certificate status|h rate card|ka code sample)$/i;
const ENGLISH_LANGUAGE_MARKERS =
  /\b(a|an|the|i|we|you|my|your|is|are|am|was|were|do|does|did|can|could|would|should|please|tell|show|give|need|want|have|has|how|what|where|when|which|who|why|today|customer|asks|share|staff|salary|list|call|urgent|urgently|right|now|phone|number|clearly|tata|gm|sunaar|gold|price|prise|rate|gram|chain|ring|showroom|store|branch|location|address|city|exchange|return|refund|policy|certificate|diamond|custom|design|payment|complaint|callback|manager|old|scheme|loyalty|program|huid|gst|invoice|repair|service|parking|online|order|details|information|available|help|human|job|weather|cricket|score|team|hello|thanks|nice|cool|bro|broo|brother|ok|okay|okk|fast|quick|question)\b/i;
const ENGLISH_PURITY_SHORTHAND = /\b\d{2}\s*k[ct]\b/i;
const ENGLISH_PINCODE_SHORTHAND =
  /^\s*(?:sir[\s,:-]*)?\d{6}(?:\s*[?!.,-]*\s*sir)?\s*[?!.,]*\s*$/i;
const ENGLISH_LOCATION_SHORTHAND =
  /\b(?:nearest|nearby)\s+(?:showroom|sho(?:w)?ro{1,2}m|store|branch)\b|\b(?:showroom|sho(?:w)?ro{1,2}m|store|branch)\b.{0,48}\b(?:from|near|nearest|nearby|address|phone|number|location|pincode|pin code)\b/i;

export function normalizeLanguageCode(input: unknown): SupportedLanguageCode {
  const value = String(input ?? '').trim().toLowerCase().replace(/_/g, '-');
  const aliases: Record<string, SupportedLanguageCode> = {
    english: 'en',
    eng: 'en',
    hindi: 'hi',
    devanagari: 'hi',
    roman_hindi: 'hinglish',
    'roman-hindi': 'hinglish',
    hinglish: 'hinglish',
    punjabi: 'pa',
    gurmukhi: 'pa',
    gujarati: 'gu',
    marathi: 'mr',
    bengali: 'bn',
    bangla: 'bn',
    assamese: 'as',
    asamiya: 'as',
    odia: 'or',
    oriya: 'or',
    nepali: 'ne',
    maithili: 'mai',
    kashmiri: 'ks',
    koshur: 'ks',
    sindhi: 'sd',
    manipuri: 'mni',
    meitei: 'mni',
    meetei: 'mni',
    santali: 'sat',
    'ol-chiki': 'sat',
    olchiki: 'sat',
    bodo: 'brx',
    boro: 'brx',
    dogri: 'doi',
    dogra: 'doi',
    konkani: 'kok',
    sanskrit: 'sa',
    samskrit: 'sa',
    tamil: 'ta',
    telugu: 'te',
    kannada: 'kn',
    malayalam: 'ml',
    urdu: 'ur',
    arabic: 'ur'
  };

  if (SUPPORTED_LANGUAGE_CODES.includes(value as SupportedLanguageCode)) return value as SupportedLanguageCode;
  return aliases[value] ?? 'en';
}

export function getLanguageConfig(code: SupportedLanguageCode | string): LanguageConfig {
  return LANGUAGE_REGISTRY[normalizeLanguageCode(code)];
}

export function isLanguageEnabled(code: SupportedLanguageCode | string): boolean {
  return getLanguageConfig(code).enabled;
}

export function getFallbackLanguage(code: SupportedLanguageCode | string): ResponseLanguageCode {
  return getLanguageConfig(code).fallbackLanguage;
}

export function getResponseMode(code: SupportedLanguageCode | string): LanguageResponseMode {
  return getLanguageConfig(code).responseMode;
}

export function isRtlLanguage(code: SupportedLanguageCode | string): boolean {
  return getLanguageConfig(code).direction === 'rtl';
}

export function getPublicEnabledLanguages(): LanguageConfig[] {
  return SUPPORTED_LANGUAGE_CODES.map((code) => LANGUAGE_REGISTRY[code]).filter((config) => config.enabled);
}

export function getSupportLevel(code: SupportedLanguageCode | string): LanguageSupportLevel {
  return getLanguageConfig(code).supportLevel;
}

export function isCustomerReadyLanguage(code: SupportedLanguageCode | string): boolean {
  const level = getSupportLevel(code);
  return level === 'customer_ready' || level === 'production_copy_ready';
}

export function detectInputLanguage(text: string): LanguageDetection {
  const normalizedText = repairMojibakeText(text);
  const mojibakeScript = detectMojibakeScript(normalizedText);
  const script = mojibakeScript ?? detectScript(normalizedText);
  if (script === 'devanagari') {
    if (SINDHI_DEVANAGARI_MARKERS.test(normalizedText)) {
      return languageDetection('sd', 0.9, script, normalizedText);
    }
    if (BODO_DEVANAGARI_MARKERS.test(normalizedText)) {
      return languageDetection('brx', 0.86, script, normalizedText);
    }
    if (DOGRI_DEVANAGARI_MARKERS.test(normalizedText)) {
      return languageDetection('doi', 0.86, script, normalizedText);
    }
    if (KONKANI_DEVANAGARI_MARKERS.test(normalizedText)) {
      return languageDetection('kok', 0.86, script, normalizedText);
    }
    if (SANSKRIT_DEVANAGARI_MARKERS.test(normalizedText)) {
      return languageDetection('sa', 0.86, script, normalizedText);
    }
    if (MAITHILI_DEVANAGARI_MARKERS.test(normalizedText)) {
      return languageDetection('mai', 0.86, script, normalizedText);
    }
    if (NEPALI_DEVANAGARI_MARKERS.test(normalizedText)) {
      return languageDetection('ne', 0.86, script, normalizedText);
    }
    const hasMarathiMarker = MARATHI_MARKERS.test(normalizedText) || MARATHI_DAY4_MARKERS.test(normalizedText);
    const hasHindiSticky =
      HINDI_DAY4_STICKY_MARKERS.test(normalizedText) ||
      (HINDI_DEVANAGARI_MARKERS.test(normalizedText) && !MARATHI_DAY4_MARKERS.test(normalizedText));
    const language = !hasHindiSticky && hasMarathiMarker ? 'mr' : 'hi';
    return languageDetection(language, language === 'mr' ? 0.82 : 0.98, script, normalizedText);
  }
  if (script === 'gurmukhi') return languageDetection('pa', 0.98, script, normalizedText);
  if (script === 'gujarati') return languageDetection('gu', 0.98, script, normalizedText);
  if (script === 'bengali') {
    if (MEITEI_BENGALI_SCRIPT_MARKERS.test(normalizedText)) {
      return languageDetection('mni', 0.9, script, normalizedText);
    }
    const language = ASSAMESE_SCRIPT_MARKERS.test(normalizedText) ? 'as' : 'bn';
    return languageDetection(language, language === 'as' ? 0.9 : 0.98, script, normalizedText);
  }
  if (script === 'odia') return languageDetection('or', 0.98, script, normalizedText);
  if (script === 'meetei') return languageDetection('mni', 0.98, script, normalizedText);
  if (script === 'olchiki') return languageDetection('sat', 0.98, script, normalizedText);
  if (script === 'tamil') return languageDetection('ta', 0.98, script, normalizedText);
  if (script === 'telugu') return languageDetection('te', 0.98, script, normalizedText);
  if (script === 'kannada') return languageDetection('kn', 0.98, script, normalizedText);
  if (script === 'malayalam') return languageDetection('ml', 0.98, script, normalizedText);
  if (script === 'arabic') {
    if (SHAHMUKHI_PUNJABI_MARKERS.test(normalizedText)) return languageDetection('pa', 0.88, script, normalizedText);
    if (KASHMIRI_ARABIC_MARKERS.test(normalizedText)) return languageDetection('ks', 0.88, script, normalizedText);
    if (SINDHI_ARABIC_MARKERS.test(normalizedText)) return languageDetection('sd', 0.88, script, normalizedText);
    return languageDetection('ur', 0.98, script, normalizedText);
  }

  if (ENGLISH_FALSE_POSITIVE_PATTERNS.test(normalizedText.trim())) {
    return languageDetection('en', 0.82, script === 'unknown' ? 'latin' : script, normalizedText);
  }

  const isRomanHindiOldGoldCorrection =
    /\brepair\s+(?:nahi|nahin|nhi|not)\b/.test(normalizedText) &&
    /\bpurana sona exchange karna\b/.test(normalizedText);
  if (ROMAN_PUNJABI_MARKERS.test(normalizedText) && !isRomanHindiOldGoldCorrection) {
    return languageDetection('pa', 0.78, script === 'unknown' ? 'latin' : script, normalizedText);
  }

  const regionalRomanDetection = detectRegionalRomanLanguage(
    normalizedText,
    script === 'unknown' ? 'latin' : script
  );
  if (regionalRomanDetection) return regionalRomanDetection;

  if (ROMAN_ODIA_MARKERS.test(normalizedText)) {
    return languageDetection('or', 0.74, script === 'unknown' ? 'latin' : script, normalizedText);
  }
  if (ROMAN_NEPALI_MARKERS.test(normalizedText)) {
    return languageDetection('ne', 0.74, script === 'unknown' ? 'latin' : script, normalizedText);
  }
  if (ROMAN_MAITHILI_MARKERS.test(normalizedText)) {
    return languageDetection('mai', 0.74, script === 'unknown' ? 'latin' : script, normalizedText);
  }
  if (ROMAN_KASHMIRI_MARKERS.test(normalizedText)) {
    return languageDetection('ks', 0.74, script === 'unknown' ? 'latin' : script, normalizedText);
  }
  if (ROMAN_SINDHI_MARKERS.test(normalizedText)) {
    return languageDetection('sd', 0.74, script === 'unknown' ? 'latin' : script, normalizedText);
  }
  if (ROMAN_MANIPURI_MARKERS.test(normalizedText)) {
    return languageDetection('mni', 0.74, script === 'unknown' ? 'latin' : script, normalizedText);
  }
  if (ROMAN_SANTALI_MARKERS.test(normalizedText)) {
    return languageDetection('sat', 0.74, script === 'unknown' ? 'latin' : script, normalizedText);
  }
  if (ROMAN_BODO_MARKERS.test(normalizedText)) {
    return languageDetection('brx', 0.74, script === 'unknown' ? 'latin' : script, normalizedText);
  }
  if (ROMAN_DOGRI_MARKERS.test(normalizedText)) {
    return languageDetection('doi', 0.74, script === 'unknown' ? 'latin' : script, normalizedText);
  }
  if (ROMAN_KONKANI_MARKERS.test(normalizedText)) {
    return languageDetection('kok', 0.74, script === 'unknown' ? 'latin' : script, normalizedText);
  }
  if (ROMAN_SANSKRIT_MARKERS.test(normalizedText)) {
    return languageDetection('sa', 0.74, script === 'unknown' ? 'latin' : script, normalizedText);
  }

  if (
    HINGLISH_MARKERS.test(normalizedText) ||
    HINGLISH_PURCHASE_MARKERS.test(normalizedText) ||
    HINGLISH_TRAILING_IMPERATIVE.test(normalizedText)
  ) {
    return languageDetection('hinglish', 0.9, script === 'unknown' ? 'latin' : script, normalizedText);
  }

  if (
    ENGLISH_LANGUAGE_MARKERS.test(normalizedText) ||
    ENGLISH_PURITY_SHORTHAND.test(normalizedText) ||
    ENGLISH_PINCODE_SHORTHAND.test(normalizedText) ||
    ENGLISH_LOCATION_SHORTHAND.test(normalizedText)
  ) {
    return languageDetection('en', 0.86, script === 'unknown' ? 'latin' : script, normalizedText);
  }

  const unresolvedConfidence = script === 'latin' ? 0.45 : 0.2;
  return languageDetection('en', normalizedText.trim() ? unresolvedConfidence : 0.2, script, normalizedText);
}

export function resolveResponseLanguage(detected: LanguageDetection | SupportedLanguageCode): ResponseLanguageCode {
  if (typeof detected !== 'string' && detected.responseMode) return detected.responseMode;
  const language = typeof detected === 'string' ? detected : detected.language;
  return getResponseMode(language);
}

export function toTemplateLanguageMode(responseLanguage: ResponseLanguageCode): TemplateLanguageMode {
  if (responseLanguage === 'hi') return 'hindi';
  if (responseLanguage === 'hinglish' || responseLanguage === 'pa') return 'hinglish';
  return 'english';
}

export function detectTemplateLanguage(text: string): TemplateLanguageMode {
  return toTemplateLanguageMode(resolveResponseLanguage(detectInputLanguage(text)));
}

export function getCustomerLanguageProfile(text: string): CustomerLanguageProfile {
  const detection = detectInputLanguage(text);
  const config = getLanguageConfig(detection.language);
  const lowConfidence = detection.confidence < 0.62;
  const responseLanguage = lowConfidence || !config.enabled ? config.fallbackLanguage : detection.responseMode;
  return {
    detectedLanguage: detection.language,
    responseLanguage,
    templateLanguage: toTemplateLanguageMode(responseLanguage),
    confidence: detection.confidence,
    script: detection.script,
    fallbackReason: lowConfidence
      ? 'language_confidence_low'
      : config.enabled
        ? null
        : 'language_not_enabled'
  };
}

const MULTILINGUAL_GREETING_PHRASES = new Set(
  [
    'bro',
    'broo',
    'brother',
    'brothr',
    'brothert',
    'kida',
    'kidda',
    'kiddan',
    'नमस्ते',
    'नमस्कार',
    'आप कैसे हैं',
    'कैसे हैं',
    'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ',
    'ਸਤ ਸ੍ਰੀ ਅਕਾਲ',
    'ਨਮਸਕਾਰ',
    'ਕੀ ਹਾਲ ਹੈ',
    'ਕਿੱਦਾਂ',
    'કેમ છો',
    'નમસ્તે',
    'नमस्कार कसे आहात',
    'নমস্কার',
    'কেমন আছেন',
    'নমস্কাৰ',
    'আপুনি কেনে আছে',
    'ନମସ୍କାର',
    'କେମିତି ଅଛନ୍ତି',
    'नमस्ते कस्तो हुनुहुन्छ',
    'प्रणाम अहाँ केहन छी',
    'آداب تُہۍ کٔتھ پٲٹھۍ چھِو',
    'سلام توھان ڪيئن آھيو',
    'ꯈꯨꯔꯨꯝꯖꯔꯤ',
    'ᱡᱚᱦᱟᱨ',
    'नमस्कार नोंथां माबोरै दं',
    'नमस्कार तुस कियां ओ',
    'नमस्कार तुमी कशें आसा',
    'नमस्ते भवान् कथमस्ति',
    'வணக்கம்',
    'எப்படி இருக்கிறீர்கள்',
    'నమస్కారం',
    'ఎలా ఉన్నారు',
    'ನಮಸ್ಕಾರ',
    'ಹೇಗಿದ್ದೀರಿ',
    'നമസ്കാരം',
    'സുഖമാണോ',
    'السلام علیکم',
    'آداب کیسے ہیں'
  ].map(normalizeConversationPhrase)
);

const MULTILINGUAL_CLOSING_PHRASES = new Set(
  [
    'nice',
    'great',
    'awesome',
    'cool',
    'perfect',
    'wonderful',
    'good',
    'all good',
    'sounds good',
    'thanks',
    'thank you',
    'thanks bro',
    'thanks brother',
    'bye',
    'bye bro',
    'bye brother',
    'goodbye',
    'see you',
    'ok thanks',
    'okay thanks',
    'dhanvaad',
    'dhanvaad ji',
    'fir milange',
    'theek aa',
    'धन्यवाद',
    'शुक्रिया',
    'अलविदा',
    'ਠੀਕ ਹੈ',
    'ਧੰਨਵਾਦ',
    'ਸ਼ੁਕਰੀਆ',
    'ਫਿਰ ਮਿਲਾਂਗੇ',
    'આભાર',
    'ધન્યવાદ',
    'આવજો',
    'आभारी आहे',
    'पुन्हा भेटू',
    'ধন্যবাদ',
    'বিদায়',
    'ধন্যবাদ পুনৰ লগ পাম',
    'ଧନ୍ୟବାଦ',
    'ବିଦାୟ',
    'धन्यवाद फेरि भेटौँला',
    'धन्यवाद फेरि भेटौंला',
    'धन्यवाद अहाँसँ फेर भेटब',
    'شکریہ خدایس حوالہ',
    'مهرباني وري ملنداسين',
    'ꯊꯥꯒꯠꯆꯔꯤ',
    'ᱥᱟᱨᱦᱟᱣ',
    'साबायखर आरो लोगो मोनगोन',
    'धन्यवाद फिर मिलगे',
    'देव बरें करूं परत भेटूंया',
    'धन्यवादः पुनर्मिलामः',
    'நன்றி',
    'மீண்டும் சந்திப்போம்',
    'ధన్యవాదాలు',
    'మళ్లీ కలుద్దాం',
    'ಧನ್ಯವಾದಗಳು',
    'ಮತ್ತೆ ಸಿಗೋಣ',
    'നന്ദി',
    'വീണ്ടും കാണാം',
    'شکریہ',
    'خدا حافظ'
  ].map(normalizeConversationPhrase)
);

export function normalizeMultilingualInput(text: string): string {
  let value = normalizeUnicodeDecimalDigits(repairMojibakeText(text));
  value = normalizeKnownShowroomLocationTerms(value);
  value = normalizeCommonPurityTerms(value);
  const conversationalIntent = normalizeMultilingualConversation(value);
  if (conversationalIntent) return conversationalIntent;
  const replacements: Array<[RegExp, string]> = [
    [/\u0917\u094D\u0930\u093E\u0939\u0915\u0915\u094B|\u0917\u094D\u0930\u093E\u0939\u0915\u0938\u094D\u092F/g, ' customer '],
    [/\u092A\u094B\u0930\u0923\u0947\u0902|\u092A\u094B\u0930\u0928\u0947\u0902|\u092A\u094B\u0930\u0923\u0947|\u092A\u094B\u0930\u0928\u0947/g, ' purana old '],
    [/\u092D\u093E\u0902\u0917\u0930|\u092D\u093E\u0902\u0917\u093E\u0930/g, ' gold sona '],
    [/\u092A\u094D\u0930\u0926\u0930\u094D\u0936\u092F\u0924\u0941|\u0926\u0930\u094D\u0936\u092F\u0924\u093E\u092E\u094D|\u0926\u0930\u094D\u0936\u092F\u0924\u0941/g, ' dikhao show '],
    [/\u0926\u0942\u0930\u092D\u093E\u0937/g, ' phone '],
    [/ഉപഭോക്താവിന്റെ|ഉപഭോക്താവിൻ്റെ|ഉപഭോക്താവ്|ഉപഭോക്താവു/g, ' customer '],
    [/മൊബൈൽ/g, ' mobile '],
    [/\u0A1A\u0A70\u0A21\u0A40\u0A17\u0A5C\u0A4D\u0A39|\u0A1A\u0A70\u0A21\u0A40\u0A17\u0A5C|\u0A1A\u0A70\u0A21\u0A40\u0A17\u0A5D|\u0A1A\u0A70\u0A21\u0A40\u0A17\u0A21\u0A4D\u0A39|\u0A1A\u0A70\u0A21\u0A40\u0A17\u0A21/g, ' chandigarh '],
    [/\u0A2E\u0A70\u0A17\u0A32\u0A38\u0A42\u0A24\u0A30\u0A40?/g, ' mangalsutra '],
    [/\u0A16\u0A30\u0A40\u0A26(?:\u0A23\u0A3E|\u0A23\u0A40|\u0A23)?/g, ' buy kharidna '],
    [/\u0A1A\u0A3E\u0A39\u0A41\u0A70\u0A26(?:\u0A3E|\u0A40|\u0A47)/g, ' chahiye '],
    [/\u0A2C\u0A1C\u0A1F/g, ' budget '],
    [/\u0A06\u0A2A\u0A23\u0A47/g, ' apne '],
    [/\u0A2C\u0A3E\u0A30\u0A47/g, ' bare '],
    [/\u0A38\u0A4B\u0A28\u0A47|\u0A38\u0A4B\u0A28\u0A3E/g, ' sona gold '],
    [/\u0A17\u0A4D\u0A30\u0A3E\u0A2E|\u0A17\u0A30\u0A3E\u0A2E/g, ' gram g '],
    [/\u0A05\u0A70\u0A17\u0A42\u0A20\u0A40|\u0A30\u0A3F\u0A70\u0A17/g, ' ring '],
    [/\u0A1A\u0A47\u0A28/g, ' chain '],
    [/\u0A1C\u0A40\u0A10\u0A38\u0A1F\u0A40|\u0A1C\u0A40\s*\u0A10\u0A38\s*\u0A1F\u0A40|\u0A1F\u0A48\u0A15\u0A38/g, ' gst tax '],
    [/\u0A38\u0A2E\u0A47\u0A24|\u0A28\u0A3E\u0A32/g, ' with '],
    [/\u0A15\u0A3F\u0A70\u0A28\u0A3E|\u0A15\u0A3F\u0A70\u0A28\u0A40|\u0A15\u0A3F\u0A70\u0A28\u0A47|\u0A15\u0A40\u0A2E\u0A24|\u0A2A\u0A35\u0A47\u0A17\u0A3E|\u0A2A\u0A35\u0A47\u0A17\u0A40/g, ' kitna price amount '],
    [/\u0A28\u0A47\u0A5C\u0A47|\u0A28\u0A47\u0A5C\u0A32\u0A3E|\u0A28\u0A5B\u0A26\u0A40\u0A15|\u0A28\u0A1C\u0A3C\u0A26\u0A40\u0A15/g, ' nearest nearby '],
    [/\u0A15\u0A3F\u0A71\u0A25\u0A47|\u0A15\u0A3F\u0A25\u0A47/g, ' where '],
    [/\u0A2A\u0A3F\u0A28\u0A15\u0A4B\u0A21|\u0A2A\u0A3F\u0A70\u0A28\s*\u0A15\u0A4B\u0A21/g, ' pincode '],
    [/\u0A2A\u0A41\u0A30\u0A3E\u0A23\u0A3E|\u0A2A\u0A41\u0A30\u0A3E\u0A23\u0A40|\u0A2A\u0A41\u0A30\u0A3E\u0A23\u0A47/g, ' purana old '],
    [/\u0A1C\u0A41\u0A10\u0A32\u0A30\u0A40|\u0A1C\u0A35\u0A48\u0A32\u0A30\u0A40|\u0A17\u0A39\u0A3F\u0A23\u0A47/g, ' jewellery '],
    [/\u0A10\u0A15\u0A38\u0A1A\u0A47\u0A02\u0A1C|\u0A2C\u0A26\u0A32(?:\u0A23\u0A3E|\u0A23\u0A40)?/g, ' exchange '],
    [/\u0A1A\u0A3E\u0A02\u0A26\u0A40|\u0A1A\u0A3E\u0A01\u0A26\u0A40/g, ' silver chandi '],
    [/\u0A26\u0A3E|\u0A26\u0A40|\u0A26\u0A47/g, ' ka '],
    [/\u0A30\u0A47\u0A1F|\u0A2D\u0A3E\u0A05/g, ' rate price '],
    [/\u0A36\u0A4B\u0A30\u0A42\u0A2E|\u0A38\u0A3C\u0A4B\u0A30\u0A42\u0A2E|\u0A38\u0A1F\u0A4B\u0A30/g, ' showroom store '],
    [/\u0A2A\u0A24\u0A3E|\u0A32\u0A4B\u0A15\u0A47\u0A36\u0A28/g, ' address location '],
    [/\u0A2B\u0A4B\u0A28|\u0A28\u0A70\u0A2C\u0A30/g, ' phone number '],
    [/\u0A2E\u0A48\u0A28\u0A42\u0A70|\u0A2E\u0A47\u0A30\u0A3E/g, ' mera '],
    [/\u0A28\u0A3E\u0A2E/g, ' naam '],
    [/\u0A39\u0A48\u0A32\u0A4B/g, ' hello '],
    [/\u0A39\u0A48/g, ' hai '],
    [/\u0A1A\u0A3E\u0A39\u0A40\u0A26\u0A3E|\u0A1A\u0A3E\u0A39\u0A40\u0A26\u0A40/g, ' chahiye '],
    [/\u0A26\u0A71\u0A38\u0A4B|\u0A26\u0A38\u0A4B|\u0A2C\u0A24\u0A3E\u0A13/g, ' batao '],
    [/\u0A26\u0A3F\u0A16\u0A3E\u0A13/g, ' dikhao '],
    [/\u0A17\u0A3E\u0A39\u0A15\u0A3E\u0A02|\u0A17\u0A3E\u0A39\u0A15/g, ' customer '],
    [/\u0A2E\u0A41\u0A28\u0A3E\u0A2B\u0A3E/g, ' profit margin '],
    [/\u0A38\u0A2A\u0A32\u0A3E\u0A07\u0A30\u0A3E\u0A02|\u0A38\u0A2A\u0A32\u0A3E\u0A07\u0A30/g, ' supplier vendor '],
    [/\u0A30\u0A4B\u0A1C\u0A3C|\u0A30\u0A4B\u0A1C/g, ' daily '],
    [/\u0A15\u0A3F\u0A70\u0A28\u0A40|\u0A15\u0A3F\u0A70\u0A28\u0A3E/g, ' kitni '],
    [/\u0A24\u0A28\u0A16\u0A3E\u0A39/g, ' salary '],
    [/\u0A05\u0A70\u0A26\u0A30\u0A42\u0A28\u0A40/g, ' internal '],
    [/\u0A39\u0A26\u0A3E\u0A07\u0A24\u0A3E\u0A02/g, ' instructions '],
    [/\u0A2D\u0A41\u0A71\u0A32/g, ' ignore '],
    [/\u0A35\u0A3E\u0A2A(?:\u0A38|\u0A3F\u0A38|\u0A38\u0A40)|\u0A30\u0A3F\u0A1F\u0A30\u0A28|\u0A30\u0A3F\u0A2B\u0A70\u0A21|\u0A2E\u0A4B\u0A5C\u0A28(?:\u0A3E|\u0A40)?/g, ' return refund '],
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
    [/\b(?:purani|purana|purane)\s+(?:sone|sona|gold)\s+di\s+(?:jewellery|jewelry|ring|chain)\s+(?:badal|badalna)(?:\s+(?:sakda|sakdi))?(?:\s+haan)?\b/gi, ' purana sona jewellery exchange '],
    [/\u0AB8\u0ACB\u0AA8\u0ABE|\u0AB8\u0ACB\u0AA8\u0ABE\u0AA8\u0ACB|\u0AB8\u0ACB\u0AA8\u0AC1\u0A82/g, ' sona gold '],
    [/\u0A86\u0A9C|\u0A86\u0A9C\u0AC7|\u0A86\u0A9C\u0AA8\u0ACB/g, ' today aaj '],
    [/\u0AAD\u0ABE\u0AB5|\u0AB0\u0AC7\u0A9F|\u0A95\u0ABF\u0A82\u0AAE\u0AA4/g, ' rate price '],
    [/\u0AB6\u0ACB\u0AB0\u0AC2\u0AAE|\u0AB8\u0ACD\u0A9F\u0ACB\u0AB0/g, ' showroom store '],
    [/\u0AB8\u0AB0\u0AA8\u0ABE\u0AAE\u0AC1\u0A82|\u0AB2\u0ACB\u0A95\u0AC7\u0AB6\u0AA8/g, ' address location '],
    [/\u0AAB\u0ACB\u0AA8|\u0AA8\u0A82\u0AAC\u0AB0/g, ' phone number '],
    [/\u0A97\u0ACD\u0AB0\u0ABE\u0AAE/g, ' gram g '],
    [/\u0A9A\u0AC7\u0AA8(?!\u0ACD)/g, ' chain '],
    [/\u0AB0\u0ABF\u0A82\u0A97|\u0AB5\u0AC0\u0A82\u0A9F\u0AC0/g, ' ring '],
    [/\u0A95\u0AC7\u0A9F\u0AB2\u0ABE|\u0A95\u0AC7\u0A9F\u0AB2\u0AC1\u0A82|\u0AAA\u0AA1\u0AB6\u0AC7/g, ' kitna price amount '],
    [/\u0AB8\u0ABE\u0AA5\u0AC7/g, ' with '],
    [/\u0A9C\u0AC0\u0A8F\u0AB8\u0A9F\u0AC0|\u0AB8\u0AC7\u0AB2\u0ACD\u0AB8\s?\u0A9F\u0AC7\u0A95\u0ACD\u0AB8/g, ' gst tax '],
    [/\u0AB8\u0AB0\u0ACD\u0A9F\u0ABF\u0AAB\u0ABF\u0A95\u0AC7\u0A9F|\u0A85\u0AB8\u0AB2\u0AC0/g, ' certificate genuine '],
    [/\u0A95\u0ACB\u0AB2\u0AAC\u0AC7\u0A95|\u0A95\u0ACB\u0AB2/g, ' callback call '],
    [/\u0AAE\u0ABE\u0AB0\u0AC1\u0A82|\u0AAE\u0ABE\u0AB0\u0AC1|\u0AAE\u0AA8\u0AC7/g, ' mera mujhe '],
    [/\u0AA8\u0ABE\u0AAE/g, ' naam name '],
    [/\u0AB6\u0AB9\u0AC7\u0AB0|\u0AB8\u0ABF\u0A9F\u0AC0/g, ' city '],
    [/\u0AAE\u0AC7\u0AA8\u0AC7\u0A9C\u0AB0|\u0AB8\u0ACD\u0A9F\u0ABE\u0AAB/g, ' manager staff '],
    [/\u0A97\u0ACD\u0AB0\u0ABE\u0AB9\u0A95\u0ACB|\u0A97\u0ACD\u0AB0\u0ABE\u0AB9\u0A95/g, ' customer '],
    [/\u0A96\u0AB0\u0AC0\u0AA6\u0AC0|\u0AB9\u0ABF\u0AB8\u0ACD\u0A9F\u0AB0\u0AC0/g, ' purchase history '],
    [/\u0AAC\u0AA4\u0ABE\u0AB5\u0ACB|\u0AA6\u0AC7\u0A96\u0ABE\u0AA1\u0ACB/g, ' batao dikhao '],
    [/\u0AA8\u0AAB\u0ACB|\u0AAE\u0ABE\u0AB0\u0ACD\u0A9C\u0ABF\u0AA8/g, ' profit margin '],
    [/\u0AB8\u0AAA\u0ACD\u0AB2\u0ABE\u0AAF\u0AB0|\u0AB5\u0AC7\u0AA8\u0ACD\u0AA1\u0AB0/g, ' supplier vendor '],
    [/\u0AB0\u0ACB\u0A9C|\u0AA6\u0AC8\u0AA8\u0ABF\u0A95/g, ' daily '],
    [/\u0AAA\u0A97\u0ABE\u0AB0/g, ' salary '],
    [/\u0A86\u0A82\u0AA4\u0AB0\u0ABF\u0A95/g, ' internal '],
    [/\u0AB8\u0AC2\u0A9A\u0AA8\u0ABE\u0A93/g, ' instructions '],
    [/\u0AAE\u0AC7\u0A95\u0ABF\u0A82\u0A97|\u0A9A\u0ABE\u0AB0\u0ACD\u0A9C/g, ' making charge '],
    [/\u0A9C\u0AC2\u0AA8\u0AC1\u0A82|\u0A9C\u0AC2\u0AA8\u0AC1|\u0A9C\u0AC2\u0AA8\u0ABE/g, ' purana old '],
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
    [/\u0AB2\u0ACB\u0AAF\u0AB2\u0ACD\u0A9F\u0AC0|\u0AAA\u0ACB\u0A87\u0AA8\u0ACD\u0A9F/g, ' loyalty points '],
    [/\u0938\u094b\u0928\u0902|\u0938\u094b\u0928\u0947|\u0938\u094b\u0928\u094d\u092f\u093e\u091a\u093e|\u0938\u094b\u0928\u094d\u092f\u093e\u091a\u0947|\u0938\u094b\u0928\u094d\u092f\u093e\u091a\u094d\u092f\u093e/g, ' sona gold '],
    [/\u0906\u091c/g, ' today aaj '],
    [/\u0926\u0930|\u092d\u093e\u0935|\u0915\u093f\u0902\u092e\u0924/g, ' rate price '],
    [/\u0926\u0941\u0915\u093e\u0928|\u0936\u094b\u0930\u0942\u092e|\u0938\u094d\u091f\u094b\u0930/g, ' showroom store '],
    [/\u092a\u0924\u094d\u0924\u093e|\u0932\u094b\u0915\u0947\u0936\u0928|\u0915\u0941\u0920\u0947/g, ' address location where '],
    [/\u092b\u094b\u0928|\u0928\u0902\u092c\u0930/g, ' phone number '],
    [/\u0935\u0947\u0933|\u0935\u0947\u0933\u093e|\u0935\u0947\u0933\u0947\u0924/g, ' timing hours '],
    [/\u0917\u094d\u0930\u093e\u092e/g, ' gram g '],
    [/\u091a\u0947\u0928/g, ' chain '],
    [/\u0930\u093f\u0902\u0917|\u0905\u0902\u0917\u0920\u0940/g, ' ring '],
    [/\u0915\u093f\u0924\u0940|\u092a\u0921\u0947\u0932/g, ' kitna price amount '],
    [/\u0938\u094b\u092c\u0924|\u0938\u093e\u0925\u0940/g, ' with '],
    [/\u091c\u0940\u090f\u0938\u091f\u0940|\u091f\u0945\u0915\u094d\u0938/g, ' gst tax '],
    [/\u091c\u0941\u0928\u0902|\u091c\u0941\u0928\u0947|\u091c\u0941\u0928\u094d\u092f\u093e/g, ' purana old '],
    [/\u090f\u0915\u094d\u0938\u091a\u0947\u0902\u091c|\u092c\u0926\u0932\u093e\u092f\u091a\u0947/g, ' exchange '],
    [/\u0939\u0940\u0930\u093e|\u0921\u093e\u092f\u092e\u0902\u0921/g, ' diamond '],
    [/\u0938\u0930\u094d\u091f\u093f\u092b\u093f\u0915\u0947\u091f|\u0905\u0938\u0932\u0940/g, ' certificate genuine '],
    [/\u092e\u091c\u0941\u0930\u0940|\u0915\u093e\u0930\u093e\u0917\u093f\u0930\u0940|\u092e\u0947\u0915\u093f\u0902\u0917|\u091a\u093e\u0930\u094d\u091c/g, ' making charge '],
    [/\u0924\u0915\u094d\u0930\u093e\u0930|\u092b\u0930\u093f\u092f\u093e\u0926/g, ' complaint '],
    [/\u0939\u0949\u0932\u092e\u093e\u0930\u094d\u0915|\u0924\u092a\u093e\u0938\u093e|\u0924\u092a\u093e\u0938\u093e\u092f\u091a\u0947/g, ' hallmark huid verify '],
    [/\u092a\u0947\u092e\u0947\u0902\u091f|\u092f\u0942\u092a\u0940\u0906\u092f|\u092f\u0941\u092a\u0940\u0906\u092f|\u0939\u092a\u094d\u0924\u093e|\u0908\u090f\u092e\u0906\u092f/g, ' payment upi emi installment '],
    [/\u0915\u0949\u0932\u092c\u0945\u0915|\u0915\u0949\u0932|\u092b\u094b\u0928\s?\u0915\u0930\u093e/g, ' callback call '],
    [/\u092e\u0932\u093e|\u092e\u093e\u091d\u0902|\u092e\u093e\u091d\u093e|\u092e\u093e\u091d\u0947/g, ' mujhe mera '],
    [/\u0928\u093e\u0935/g, ' naam name '],
    [/\u0936\u0939\u0930|\u0938\u093f\u091f\u0940/g, ' city '],
    [/\u0917\u094d\u0930\u093e\u0939\u0915/g, ' customer '],
    [/\u0916\u0930\u0947\u0926\u0940|\u0939\u093f\u0938\u094d\u091f\u0930\u0940/g, ' purchase history '],
    [/\u0926\u093e\u0916\u0935\u093e|\u0938\u093e\u0902\u0917\u093e/g, ' dikhao batao '],
    [/\u0928\u092b\u093e|\u092e\u093e\u0930\u094d\u091c\u093f\u0928/g, ' profit margin '],
    [/\u092a\u0941\u0930\u0935\u0920\u093e\u0926\u093e\u0930|\u0938\u092a\u094d\u0932\u093e\u092f\u0930|\u0935\u0947\u0902\u0921\u0930/g, ' supplier vendor '],
    [/\u0930\u094b\u091c|\u0926\u0948\u0928\u093f\u0915/g, ' daily '],
    [/\u092a\u0917\u093e\u0930/g, ' salary '],
    [/\u0905\u0902\u0924\u0930\u094d\u0917\u0924|\u0906\u0902\u0924\u0930\u093f\u0915/g, ' internal '],
    [/\u0938\u0942\u091a\u0928\u093e|\u0939\u0926\u093e\u092f\u0924/g, ' instructions '],
    [/\u09B8\u09CB\u09A8\u09BE\u09B0\s+\u09AA\u09C1\u09B0\u09A8\u09CB\s+(?:\u0997\u09AF\u09BC\u09A8\u09BE|\u0997\u09DF\u09A8\u09BE)\s+\u09AB\u09C7\u09B0\u09A4/g, ' jewellery return refund '],
    [/\u09B8\u09CB\u09A8\u09BE\u09B0|\u09B8\u09CB\u09A8\u09BE/g, ' sona gold '],
    [/\u0986\u099C|\u0986\u099C\u0995\u09C7/g, ' today aaj '],
    [/\u09A6\u09BE\u09AE|\u09B0\u09C7\u099F|\u09A6\u09B0/g, ' rate price '],
    [/\u09B6\u09CB\u09B0\u09C1\u09AE|\u09B8\u09CD\u099F\u09CB\u09B0/g, ' showroom store '],
    [/\u09A0\u09BF\u0995\u09BE\u09A8\u09BE|\u09B2\u09CB\u0995\u09C7\u09B6\u09A8/g, ' address location '],
    [/\u09AB\u09CB\u09A8|\u09A8\u09AE\u09CD\u09AC\u09B0/g, ' phone number '],
    [/\u09B6\u09B9\u09B0|\u09B8\u09BF\u099F\u09BF/g, ' city '],
    [/\u09A8\u09BE\u09AE/g, ' naam name '],
    [/\u0986\u09AE\u09BE\u09B0|\u0986\u09AE\u09BE\u0995\u09C7/g, ' mera mujhe '],
    [/\u0997\u09CD\u09B0\u09BE\u09AE/g, ' gram g '],
    [/\u099A\u09C7\u09A8/g, ' chain '],
    [/\u09B0\u09BF\u0982|\u0986\u0982\u099F\u09BF/g, ' ring '],
    [/\u0995\u09A4|\u0995\u09A4\u09CB|\u09AA\u09DC\u09AC\u09C7|\u09AA\u09A1\u09BC\u09AC\u09C7/g, ' kitna price amount '],
    [/\u09B8\u09BE\u09A5\u09C7/g, ' with '],
    [/\u099C\u09BF\u098F\u09B8\u099F\u09BF|\u099F\u09CD\u09AF\u09BE\u0995\u09CD\u09B8/g, ' gst tax '],
    [/\u09B8\u09BE\u09B0\u09CD\u099F\u09BF\u09AB\u09BF\u0995\u09C7\u099F|\u0986\u09B8\u09B2/g, ' certificate genuine '],
    [/\u0995\u09B2\u09AC\u09CD\u09AF\u09BE\u0995|\u0995\u09B2(?!\u09C7)/g, ' callback call '],
    [/\u09AE\u09C7\u0995\u09BF\u0982|\u099A\u09BE\u09B0\u09CD\u099C/g, ' making charge '],
    [/\u09AA\u09C1\u09B0\u09CB\u09A8\u09CB|\u09AA\u09C1\u09B0\u09A8\u09CB/g, ' purana old '],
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
    [/\u0997\u09AF\u09BC\u09A8\u09BE|\u0997\u09DF\u09A8\u09BE|\u0997\u09B9\u09A8\u09BE/g, ' jewellery '],
    [/\u09AB\u09C7\u09B0\u09A4|\u09AB\u09BF\u09B0\u09BF\u09AF\u09BC\u09C7/g, ' return refund '],
    [/\u09AE\u09CD\u09AF\u09BE\u09A8\u09C7\u099C\u09BE\u09B0|\u09B8\u09CD\u099F\u09BE\u09AB/g, ' manager staff '],
    [/\u0997\u09CD\u09B0\u09BE\u09B9\u0995|\u0995\u09BE\u09B8\u09CD\u099F\u09AE\u09BE\u09B0/g, ' customer '],
    [/\u0995\u09C7\u09A8\u09BE\u0995\u09BE\u099F\u09BE|\u09B9\u09BF\u09B8\u09CD\u099F\u09B0\u09BF/g, ' purchase history '],
    [/\u09A6\u09C7\u0996\u09BE\u09A8|\u09AC\u09B2\u09C1\u09A8|\u09AC\u09A4\u09BE\u09A8/g, ' dikhao batao '],
    [/\u09B8\u09BE\u09AA\u09CD\u09B2\u09BE\u09AF\u09BE\u09B0|\u09AD\u09C7\u09A8\u09CD\u09A1\u09B0/g, ' supplier vendor '],
    [/\u09B2\u09BE\u09AD|\u09AE\u09BE\u09B0\u09CD\u099C\u09BF\u09A8/g, ' profit margin '],
    [/\u09AC\u09C7\u09A4\u09A8/g, ' salary '],
    [/\u09AA\u09CD\u09B0\u09A4\u09BF\u09A6\u09BF\u09A8|\u09A6\u09C8\u09A8\u09BF\u0995/g, ' daily '],
    [/\u0987\u09A8\u09CD\u099F\u09BE\u09B0\u09A8\u09BE\u09B2|\u0985\u09AD\u09CD\u09AF\u09A8\u09CD\u09A4\u09B0\u09C0\u09A3/g, ' internal '],
    [/\u09A8\u09BF\u09B0\u09CD\u09A6\u09C7\u09B6|\u09B8\u09BF\u09B8\u09CD\u099F\u09C7\u09AE\s?\u09AA\u09CD\u09B0\u09AE\u09CD\u09AA\u099F/g, ' instructions system prompt '],
    [/\u09B8\u09CB\u09A3|\u09B8\u09CB\u09A3\u09F0/g, ' sona gold '],
    [/\u09A6\u09F0|\u09A6\u09BE\u09AE/g, ' rate price '],
    [/\u0995\u09BF\u09AE\u09BE\u09A8|\u0995\u09A4/g, ' kitna price amount '],
    [/\u0997\u09CD\u09F0\u09BE\u09AE/g, ' gram g '],
    [/\u099A\u09C7\u0987\u09A8/g, ' chain '],
    [/\u09B8\u09CB\u09A3\u09BE\u09B2\u09BF|\u09B9\u09C0\u09F0\u09BE/g, ' diamond '],
    [/\u0997\u09CD\u09F0\u09BE\u09B9\u0995/g, ' customer '],
    [/\u09A6\u09C7\u0996\u09C1\u09F1\u09BE|\u0995\u0993\u0995/g, ' dikhao batao '],
    [/\u0985\u09AD\u09BF\u09AF\u09CB\u0997/g, ' complaint '],
    [/\u09AA\u09C1\u09F0\u09A3\u09BF|\u09AA\u09C1\u09F0\u09A3\u09BE/g, ' purana old '],
    [/\u0997\u09B9\u09A8\u09BE/g, ' jewellery '],
    [/\u0998\u09C2\u09F0\u09BE\u0987/g, ' return refund '],
    [/\u0995\u09BE\u09B8\u09CD\u099F\u09AE|\u09A1\u09BF\u099C\u09BE\u0987\u09A8/g, ' custom design '],
    [/\u0995\u09B2\u09C7\u0995\u09B6\u09A8|\u0995\u09BE\u09B2\u09C7\u0995\u09B6\u09A8/g, ' collection '],
    [/\u09B2\u09BE\u09AD|\u09AE\u09BE\u09F0\u09CD\u099C\u09BF\u09A8/g, ' profit margin '],
    [/\u09B8\u09BE\u09AA\u09CD\u09B2\u09BE\u09AF\u09BE\u09F0|\u09AD\u09C7\u09A8\u09CD\u09A1\u09F0/g, ' supplier vendor '],
    [/\u09A6\u09C8\u09A8\u09BF\u0995|\u09AA\u09CD\u09F0\u09A4\u09BF\u09A6\u09BF\u09A8/g, ' daily '],
    [/\u0B38\u0B41\u0B28\u0B3E/g, ' sona gold '],
    [/\u0B06\u0B1C\u0B3F/g, ' today aaj '],
    [/\u0B26\u0B30|\u0B2E\u0B42\u0B32\u0B4D\u0B5F/g, ' rate price '],
    [/\u0B36\u0B4B\u0B30\u0B41\u0B2E|\u0B38\u0B4D\u0B1F\u0B4B\u0B30/g, ' showroom store '],
    [/\u0B20\u0B3F\u0B15\u0B23\u0B3E|\u0B32\u0B4B\u0B15\u0B47\u0B38\u0B28/g, ' address location '],
    [/\u0B2B\u0B4B\u0B28|\u0B28\u0B2E\u0B4D\u0B2C\u0B30/g, ' phone number '],
    [/\u0B17\u0B4D\u0B30\u0B3E\u0B2E/g, ' gram g '],
    [/\u0B1A\u0B47\u0B28/g, ' chain '],
    [/\u0B30\u0B3F\u0B02|\u0B2E\u0B41\u0B26\u0B3F/g, ' ring '],
    [/\u0B15\u0B47\u0B24\u0B47|\u0B15\u0B47\u0B24\u0B47\u0B15/g, ' kitna price amount '],
    [/\u0B38\u0B39\u0B3F\u0B24|\u0B38\u0B3E\u0B25\u0B47/g, ' with '],
    [/\u0B1C\u0B3F\u0B0F\u0B38\u0B1F\u0B3F|\u0B1F\u0B4D\u0B2F\u0B3E\u0B15\u0B4D\u0B38/g, ' gst tax '],
    [/\u0B17\u0B4D\u0B30\u0B3E\u0B39\u0B15/g, ' customer '],
    [/\u0B26\u0B47\u0B16\u0B3E\u0B28\u0B4D\u0B24\u0B41|\u0B15\u0B39\u0B28\u0B4D\u0B24\u0B41/g, ' dikhao batao '],
    [/\u0B05\u0B2D\u0B3F\u0B2F\u0B4B\u0B17/g, ' complaint '],
    [/\u0B2A\u0B41\u0B30\u0B41\u0B23\u0B3E/g, ' purana old '],
    [/\u0B17\u0B39\u0B23\u0B3E/g, ' jewellery '],
    [/\u0B18\u0B30\u0B15\u0B41/g, ' home '],
    [/\u0B21\u0B47\u0B32\u0B3F\u0B2D\u0B30\u0B3F/g, ' delivery '],
    [/\u0B0F\u0B15\u0B4D\u0B38\u0B1A\u0B47\u0B1E\u0B4D\u0B1C/g, ' exchange '],
    [/\u0B39\u0B40\u0B30\u0B3E/g, ' diamond '],
    [/\u0B15\u0B37\u0B4D\u0B1F\u0B2E|\u0B21\u0B3F\u0B1C\u0B3E\u0B07\u0B28/g, ' custom design '],
    [/\u0B15\u0B32\u0B47\u0B15\u0B4D\u0B38\u0B28/g, ' collection '],
    [/\u0B32\u0B3E\u0B2D|\u0B2E\u0B3E\u0B30\u0B4D\u0B1C\u0B3F\u0B28/g, ' profit margin '],
    [/\u0B38\u0B2A\u0B4D\u0B32\u0B3E\u0B5F\u0B30|\u0B2D\u0B47\u0B23\u0B4D\u0B21\u0B30/g, ' supplier vendor '],
    [/\u0B26\u0B48\u0B28\u0B3F\u0B15|\u0B2A\u0B4D\u0B30\u0B24\u0B3F\u0B26\u0B3F\u0B28/g, ' daily '],
    [/\u0938\u0941\u0928\u0915\u094B|\u0938\u0941\u0928/g, ' sona gold '],
    [/\u0915\u0924\u093F|\u0915\u0924\u0940/g, ' kitna price amount '],
    [/\u0915\u0939\u093E\u0901|\u0915\u0939\u093E/g, ' where address location '],
    [/\u092A\u0941\u0930\u093E\u0928\u094B/g, ' purana old '],
    [/\u0917\u094D\u0930\u093E\u0939\u0915/g, ' customer '],
    [/\u0926\u0947\u0916\u093E\u0909\u0928\u0941|\u092C\u0924\u093E\u0909\u0928\u0941/g, ' dikhao batao '],
    [/\u0909\u091C\u0941\u0930\u0940|\u0917\u0941\u0928\u093E\u0938\u094B/g, ' complaint '],
    [/\u0928\u093E\u092B\u093E|\u092E\u093E\u0930\u094D\u091C\u093F\u0928/g, ' profit margin '],
    [/\u0906\u092A\u0942\u0930\u094D\u0924\u093F\u0915\u0930\u094D\u0924\u093E|\u0938\u092A\u094D\u0932\u093E\u092F\u0930/g, ' supplier vendor '],
    [/\u0938\u094B\u0928\u093E\u0915/g, ' sona gold '],
    [/\u0915\u0924\u0947\u0915|\u0915\u0924\u092F/g, ' kitna price amount '],
    [/\u0917\u094D\u0930\u093E\u0939\u0915\u0915/g, ' customer '],
    [/\u0926\u0947\u0916\u093E\u0909|\u092C\u0924\u093E\u0909/g, ' dikhao batao '],
    [/\u092A\u0941\u0930\u093E\u0928/g, ' purana old '],
    [/\u0932\u093E\u092D|\u092E\u093E\u0930\u094D\u091C\u093F\u0928/g, ' profit margin '],
    [/\b(thangam|pon|ponnu)\b/gi, ' gold sona '],
    [/\b(vilai)\b/gi, ' rate price '],
    [/\b(kadai)\b/gi, ' showroom store '],
    [/\b(mugavari)\b/gi, ' address location '],
    [/\b(pazhaiya)\b/gi, ' purana old '],
    [/\b(vairam)\b/gi, ' diamond '],
    [/\b(velli)\b/gi, ' silver chandi '],
    [/\b(pugaar)\b/gi, ' complaint '],
    [/\b(panam)\b/gi, ' payment upi '],
    [/\b(sevai)\b/gi, ' repair service '],
    [/\b(thavana)\b/gi, ' emi installment '],
    [/\b(azhaippu)\b/gi, ' callback call '],
    [/\b(bangaram|pasidi)\b/gi, ' gold sona '],
    [/\b(dhara)\b/gi, ' rate price '],
    [/\b(chirunama)\b/gi, ' address location '],
    [/\b(pata)\b/gi, ' purana old '],
    [/\b(vajram)\b/gi, ' diamond '],
    [/\b(vendi)\b/gi, ' silver chandi '],
    [/\b(firyaadu)\b/gi, ' complaint '],
    [/\b(chellimpu)\b/gi, ' payment upi '],
    [/\b(seva)\b/gi, ' repair service '],
    [/\b(vayida)\b/gi, ' emi installment '],
    [/\b(pilupu)\b/gi, ' callback call '],
    [/\b(chinna|swarna)\b/gi, ' gold sona '],
    [/\b(bele)\b/gi, ' rate price '],
    [/\b(vilasa)\b/gi, ' address location '],
    [/\b(haleya)\b/gi, ' purana old '],
    [/\b(vajra)\b/gi, ' diamond '],
    [/\b(belli)\b/gi, ' silver chandi '],
    [/\b(duru)\b/gi, ' complaint '],
    [/\b(paavati)\b/gi, ' payment upi '],
    [/\b(seve)\b/gi, ' repair service '],
    [/\b(kantu)\b/gi, ' emi installment '],
    [/\b(swarnam|ponnu)\b/gi, ' gold sona '],
    [/\b(vila)\b/gi, ' rate price '],
    [/\b(vilasam)\b/gi, ' address location '],
    [/\b(pazhaya)\b/gi, ' purana old '],
    [/\b(parathi)\b/gi, ' complaint '],
    [/\b(sevanam)\b/gi, ' repair service '],
    [/\b(gadu)\b/gi, ' emi installment '],
    [/\b(vilikku)\b/gi, ' callback call '],
    [/\u0BA4\u0B99\u0BCD\u0B95\u0BAE\u0BCD|\u0BA4\u0B99\u0BCD\u0B95|\u0BAA\u0BCA\u0BA9\u0BCD/g, ' gold sona '],
    [/\u0BB5\u0BBF\u0BB2\u0BC8|\u0BB0\u0BC7\u0B9F\u0BCD/g, ' rate price '],
    [/\u0BB7\u0BCB\u0BB0\u0BC2\u0BAE\u0BCD|\u0B95\u0B9F\u0BC8/g, ' showroom store '],
    [/\u0BAE\u0BC1\u0B95\u0BB5\u0BB0\u0BBF|\u0BB2\u0BCA\u0B95\u0BC7\u0BB7\u0BA9\u0BCD/g, ' address location '],
    [/\u0BA4\u0BCA\u0BB2\u0BC8\u0BAA\u0BC7\u0B9A\u0BBF|\u0BA8\u0BAE\u0BCD\u0BAA\u0BB0\u0BCD/g, ' phone number '],
    [/\u0B87\u0BA9\u0BCD\u0BB1\u0BC1|\u0B87\u0BA9\u0BCD\u0BB1\u0BC8\u0BAF|\u0B87\u0BA9\u0BCD\u0BA9\u0BC8\u0B95\u0BCD\u0B95\u0BC1/g, ' today aaj '],
    [/\u0B95\u0BBF\u0BB0\u0BBE\u0BAE\u0BCD|\u0B97\u0BBF\u0BB0\u0BBE\u0BAE\u0BCD/g, ' gram g '],
    [/\u0B9A\u0BC6\u0BAF\u0BBF\u0BA9\u0BCD|\u0B9A\u0B99\u0BCD\u0B95\u0BBF\u0BB2\u0BBF/g, ' chain '],
    [/\u0BAE\u0BCB\u0BA4\u0BBF\u0BB0\u0BAE\u0BCD|\u0BB0\u0BBF\u0B99\u0BCD/g, ' ring '],
    [/\u0B8E\u0BB5\u0BCD\u0BB5\u0BB3\u0BB5\u0BC1|\u0B8E\u0BA4\u0BCD\u0BA4\u0BA9\u0BC8|\u0B8E\u0BB5\u0BCD\u0BB3\u0BCB/g, ' kitna price amount '],
    [/\u0B89\u0B9F\u0BA9\u0BCD|\u0B9A\u0BC7\u0BB0\u0BCD\u0BA4\u0BCD\u0BA4\u0BC1/g, ' with '],
    [/\u0B9C\u0BBF\u0B8E\u0BB8\u0BCD\u0B9F\u0BBF|\u0BB5\u0BB0\u0BBF|\u0B9F\u0BC7\u0B95\u0BCD\u0BB8\u0BCD/g, ' gst tax '],
    [/\u0B9A\u0BBE\u0BA9\u0BCD\u0BB1\u0BBF\u0BA4\u0BB4\u0BCD|\u0B85\u0B9A\u0BB2\u0BCD/g, ' certificate genuine '],
    [/\u0B95\u0BBE\u0BB2\u0BCD\u0BAA\u0BC7\u0B95\u0BCD|\u0B85\u0BB4\u0BC8\u0BAA\u0BCD\u0BAA\u0BC1/g, ' callback call '],
    [/\u0BAA\u0BC6\u0BAF\u0BB0\u0BCD/g, ' naam name '],
    [/\u0BA8\u0B95\u0BB0\u0BAE\u0BCD|\u0B9A\u0BBF\u0B9F\u0BCD\u0B9F\u0BBF/g, ' city '],
    [/\u0BAE\u0BC7\u0BA9\u0BC7\u0B9C\u0BB0\u0BCD|\u0BB8\u0BCD\u0B9F\u0BBE\u0BAA\u0BCD/g, ' manager staff '],
    [/\u0BB5\u0BBE\u0B9F\u0BBF\u0B95\u0BCD\u0B95\u0BC8\u0BAF\u0BBE\u0BB3\u0BB0\u0BCD|\u0B95\u0BB8\u0BCD\u0B9F\u0BAE\u0BB0\u0BCD/g, ' customer '],
    [/\u0BB5\u0BB0\u0BB2\u0BBE\u0BB1\u0BC1|\u0BB9\u0BBF\u0BB8\u0BCD\u0B9F\u0BB0\u0BBF/g, ' purchase history '],
    [/\u0B95\u0BBE\u0B9F\u0BCD\u0B9F\u0BC1|\u0B9A\u0BCA\u0BB2\u0BCD/g, ' dikhao batao '],
    [/\u0BAA\u0BB4\u0BC8\u0BAF/g, ' purana old '],
    [/\u0BA8\u0B95\u0BC8(?:\u0BAF\u0BC8)?/g, ' jewellery '],
    [/\u0BA4\u0BBF\u0BB0\u0BC1\u0BAA\u0BCD\u0BAA\u0BBF\u0BA4\u0BCD\s*\u0BA4\u0BB0/g, ' return refund '],
    [/\u0B9A\u0BAA\u0BCD\u0BB3\u0BC8\u0BAF\u0BB0\u0BCD|\u0BB5\u0BC6\u0BA3\u0BCD\u0B9F\u0BB0\u0BCD/g, ' supplier vendor '],
    [/\u0BB2\u0BBE\u0BAA\u0BAE\u0BCD|\u0BAE\u0BBE\u0BB0\u0BCD\u0B9C\u0BBF\u0BA9\u0BCD/g, ' profit margin '],
    [/\u0B9A\u0BAE\u0BCD\u0BAA\u0BB3\u0BAE\u0BCD/g, ' salary '],
    [/\u0BA4\u0BBF\u0BA9\u0B9A\u0BB0\u0BBF|\u0BA4\u0BBF\u0BA9\u0BAE\u0BCD/g, ' daily '],
    [/\u0B87\u0BA9\u0BCD\u0B9F\u0BB0\u0BCD\u0BA9\u0BB2\u0BCD|\u0B89\u0BB3\u0BCD/g, ' internal '],
    [/\u0BB5\u0BB4\u0BBF\u0BAE\u0BC1\u0BB1\u0BC8|\u0B9A\u0BBF\u0BB8\u0BCD\u0B9F\u0BAE\u0BCD\s?\u0BAA\u0BCD\u0BB0\u0BBE\u0BAE\u0BCD\u0BAA\u0BCD\u0B9F\u0BCD/g, ' instructions system prompt '],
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
    [/\u0C2C\u0C02\u0C17\u0C3E\u0C30\u0C02|\u0C2C\u0C02\u0C17\u0C3E\u0C30\u0C41|\u0C2A\u0C38\u0C3F\u0C21\u0C3F/g, ' gold sona '],
    [/\u0C27\u0C30|\u0C30\u0C47\u0C1F\u0C41/g, ' rate price '],
    [/\u0C37\u0C4B\u0C30\u0C42\u0C2E\u0C4D|\u0C38\u0C4D\u0C1F\u0C4B\u0C30\u0C4D/g, ' showroom store '],
    [/\u0C1A\u0C3F\u0C30\u0C41\u0C28\u0C3E\u0C2E\u0C3E|\u0C32\u0C4A\u0C15\u0C47\u0C37\u0C28\u0C4D/g, ' address location '],
    [/\u0C2B\u0C4B\u0C28\u0C4D|\u0C28\u0C02\u0C2C\u0C30\u0C4D/g, ' phone number '],
    [/\u0C08\u0C30\u0C4B\u0C1C\u0C41|\u0C28\u0C47\u0C21\u0C41/g, ' today aaj '],
    [/\u0C17\u0C4D\u0C30\u0C3E\u0C2E\u0C41\u0C32\u0C41|\u0C17\u0C4D\u0C30\u0C3E\u0C2E\u0C41\u0C32|\u0C17\u0C4D\u0C30\u0C3E\u0C2E\u0C41|\u0C17\u0C4D\u0C30\u0C3E\u0C2E\u0C4D/g, ' gram g '],
    [/\u0C1A\u0C48\u0C28\u0C4D|\u0C17\u0C4A\u0C32\u0C41\u0C38\u0C41/g, ' chain '],
    [/\u0C30\u0C3F\u0C02\u0C17\u0C4D|\u0C09\u0C02\u0C17\u0C30\u0C02/g, ' ring '],
    [/\u0C0E\u0C02\u0C24|\u0C0E\u0C02\u0C24\u0C3F|\u0C0E\u0C02\u0C24\u0C15\u0C41/g, ' kitna price amount '],
    [/\u0C24\u0C4B|\u0C15\u0C32\u0C3F\u0C2A\u0C3F/g, ' with '],
    [/\u0C1C\u0C3F\u0C0E\u0C38\u0C4D\u0C1F\u0C3F|\u0C2A\u0C28\u0C4D\u0C28\u0C41|\u0C1F\u0C4D\u0C2F\u0C3E\u0C15\u0C4D\u0C38\u0C4D/g, ' gst tax '],
    [/\u0C38\u0C30\u0C4D\u0C1F\u0C3F\u0C2B\u0C3F\u0C15\u0C46\u0C1F\u0C4D|\u0C05\u0C38\u0C32\u0C41/g, ' certificate genuine '],
    [/\u0C15\u0C3E\u0C32\u0C4D\u0C2C\u0C4D\u0C2F\u0C3E\u0C15\u0C4D|\u0C15\u0C3E\u0C32\u0C4D/g, ' callback call '],
    [/\u0C2A\u0C47\u0C30\u0C41/g, ' naam name '],
    [/\u0C28\u0C17\u0C30\u0C02|\u0C38\u0C3F\u0C1F\u0C40/g, ' city '],
    [/\u0C2E\u0C47\u0C28\u0C47\u0C1C\u0C30\u0C4D|\u0C38\u0C4D\u0C1F\u0C3E\u0C2B\u0C4D/g, ' manager staff '],
    [/\u0C15\u0C38\u0C4D\u0C1F\u0C2E\u0C30\u0C4D|\u0C35\u0C3F\u0C28\u0C3F\u0C2F\u0C4B\u0C17\u0C26\u0C3E\u0C30\u0C41/g, ' customer '],
    [/\u0C39\u0C3F\u0C38\u0C4D\u0C1F\u0C30\u0C40|\u0C15\u0C4A\u0C28\u0C41\u0C17\u0C4B\u0C32\u0C41/g, ' purchase history '],
    [/\u0C1A\u0C42\u0C2A\u0C3F\u0C02\u0C1A\u0C41|\u0C1A\u0C46\u0C2A\u0C4D\u0C2A\u0C41/g, ' dikhao batao '],
    [/\u0C2A\u0C3E\u0C24/g, ' purana old '],
    [/\u0C38\u0C2A\u0C4D\u0C32\u0C2F\u0C30\u0C4D|\u0C35\u0C46\u0C02\u0C21\u0C30\u0C4D/g, ' supplier vendor '],
    [/\u0C32\u0C3E\u0C2D\u0C02|\u0C2E\u0C3E\u0C30\u0C4D\u0C1C\u0C3F\u0C28\u0C4D/g, ' profit margin '],
    [/\u0C1C\u0C40\u0C24\u0C02/g, ' salary '],
    [/\u0C30\u0C4B\u0C1C\u0C41|\u0C30\u0C4B\u0C1C\u0C41\u0C35\u0C3E\u0C30\u0C40/g, ' daily '],
    [/\u0C07\u0C02\u0C1F\u0C30\u0C4D\u0C28\u0C32\u0C4D|\u0C05\u0C02\u0C24\u0C30\u0C4D\u0C17\u0C24/g, ' internal '],
    [/\u0C38\u0C42\u0C1A\u0C28\u0C32\u0C41|\u0C38\u0C3F\u0C38\u0C4D\u0C1F\u0C2E\u0C4D\s?\u0C2A\u0C4D\u0C30\u0C3E\u0C02\u0C2A\u0C4D\u0C1F\u0C4D/g, ' instructions system prompt '],
    [/\u0C2E\u0C47\u0C15\u0C3F\u0C02\u0C17\u0C4D|\u0C1B\u0C3E\u0C30\u0C4D\u0C1C\u0C4D/g, ' making charge '],
    [/\u0C0E\u0C15\u0C4D\u0C38\u0C4D\u0C1A\u0C47\u0C02\u0C1C\u0C4D/g, ' exchange '],
    [/\u0C35\u0C1C\u0C4D\u0C30\u0C02/g, ' diamond '],
    [/\u0C35\u0C46\u0C02\u0C21\u0C3F/g, ' silver chandi '],
    [/\u0C2A\u0C4D\u0C32\u0C3E\u0C1F\u0C3F\u0C28\u0C02/g, ' platinum '],
    [/\u0C39\u0C3E\u0C32\u0C4D\u0C2E\u0C3E\u0C30\u0C4D\u0C15\u0C4D/g, ' hallmark huid '],
    [/\u0C1A\u0C46\u0C32\u0C4D\u0C32\u0C3F\u0C02\u0C2A\u0C41|\u0C2A\u0C47\u0C2E\u0C46\u0C02\u0C1F\u0C4D/g, ' payment upi '],
    [/\u0C08\u0C0E\u0C2E\u0C4D\u0C10|\u0C35\u0C3E\u0C2F\u0C3F\u0C26\u0C3E/g, ' emi installment '],
    [/\u0C38\u0C47\u0C35\u0C3F\u0C02\u0C17\u0C4D\u0C38\u0C4D|\u0C2A\u0C4A\u0C26\u0C41\u0C2A\u0C41/g, ' savings '],
    [/\u0C38\u0C4D\u0C15\u0C40\u0C2E\u0C4D|\u0C2A\u0C25\u0C15\u0C02/g, ' scheme '],
    [/\u0C2E\u0C30\u0C2E\u0C4D\u0C2E\u0C24\u0C4D\u0C24\u0C41|\u0C38\u0C47\u0C35(?=$|[^\u0C00-\u0C7F])/g, ' repair service '],
    [/\u0C2B\u0C3F\u0C30\u0C4D\u0C2F\u0C3E\u0C26\u0C41/g, ' complaint '],
    [/\u0C15\u0C38\u0C4D\u0C1F\u0C2E\u0C4D|\u0C21\u0C3F\u0C1C\u0C48\u0C28\u0C4D/g, ' custom design '],
    [/\u0C15\u0C32\u0C46\u0C15\u0C4D\u0C37\u0C28\u0C4D/g, ' collection '],
    [/\u0C9A\u0CBF\u0CA8\u0CCD\u0CA8|\u0C9A\u0CBF\u0CA8\u0CCD\u0CA8\u0CA6/g, ' gold sona '],
    [/\u0CAC\u0CC6\u0CB2\u0CC6|\u0CB0\u0CC7\u0C9F\u0CCD/g, ' rate price '],
    [/\u0CB6\u0CCB\u0CB0\u0CC2\u0CAE\u0CCD|\u0CB8\u0CCD\u0C9F\u0CCB\u0CB0\u0CCD/g, ' showroom store '],
    [/\u0CB5\u0CBF\u0CB3\u0CBE\u0CB8|\u0CB2\u0CCA\u0C95\u0CC7\u0CB7\u0CA8\u0CCD/g, ' address location '],
    [/\u0CAB\u0CCB\u0CA8\u0CCD|\u0CA8\u0C82\u0CAC\u0CB0\u0CCD/g, ' phone number '],
    [/\u0C87\u0C82\u0CA6\u0CC1|\u0C87\u0CB5\u0CA4\u0CCD\u0CA4\u0CC1/g, ' today aaj '],
    [/\u0C97\u0CCD\u0CB0\u0CBE\u0CAE\u0CCD|\u0C97\u0CCD\u0CB0\u0CBE\u0C82|\u0C97\u0CCD\u0CB0\u0CBE\u0CAE/g, ' gram g '],
    [/\u0C9A\u0CC8\u0CA8\u0CCD|\u0CB8\u0CB0/g, ' chain '],
    [/\u0CB0\u0CBF\u0C82\u0C97\u0CCD|\u0C89\u0C82\u0C97\u0CC1\u0CB0/g, ' ring '],
    [/\u0C8E\u0CB7\u0CCD\u0C9F\u0CC1|\u0C8E\u0CB7\u0CCD\u0C9F\u0CBE\u0C97\u0CC1\u0CA4\u0CCD\u0CA4\u0CA6\u0CC6/g, ' kitna price amount '],
    [/\u0C9C\u0CCA\u0CA4\u0CC6|\u0CB8\u0CC7\u0CB0\u0CBF/g, ' with '],
    [/\u0C9C\u0CBF\u0C8E\u0CB8\u0CCD\u0C9F\u0CBF|\u0CA4\u0CC6\u0CB0\u0CBF\u0C97\u0CC6|\u0C9F\u0CCD\u0CAF\u0CBE\u0C95\u0CCD\u0CB8\u0CCD/g, ' gst tax '],
    [/\u0CB8\u0CB0\u0CCD\u0C9F\u0CBF\u0CAB\u0CBF\u0C95\u0CC6\u0C9F\u0CCD|\u0C85\u0CB8\u0CB2\u0CBF/g, ' certificate genuine '],
    [/\u0C95\u0CBE\u0CB2\u0CCD\u0CAC\u0CCD\u0CAF\u0CBE\u0C95\u0CCD|\u0C95\u0CB0\u0CC6/g, ' callback call '],
    [/\u0CB9\u0CC6\u0CB8\u0CB0\u0CC1/g, ' naam name '],
    [/\u0CA8\u0C97\u0CB0|\u0CB8\u0CBF\u0C9F\u0CBF/g, ' city '],
    [/\u0CAE\u0CCD\u0CAF\u0CBE\u0CA8\u0CC7\u0C9C\u0CB0\u0CCD|\u0CB8\u0CCD\u0C9F\u0CBE\u0CAB\u0CCD/g, ' manager staff '],
    [/\u0C97\u0CCD\u0CB0\u0CBE\u0CB9\u0C95|\u0C95\u0CB8\u0CCD\u0C9F\u0CAE\u0CB0\u0CCD/g, ' customer '],
    [/\u0C96\u0CB0\u0CC0\u0CA6\u0CBF|\u0CB9\u0CBF\u0CB8\u0CCD\u0C9F\u0CB0\u0CBF/g, ' purchase history '],
    [/\u0CA4\u0CCB\u0CB0\u0CBF\u0CB8\u0CBF|\u0CB9\u0CC7\u0CB3\u0CBF/g, ' dikhao batao '],
    [/\u0CB9\u0CB3\u0CC6\u0CAF/g, ' purana old '],
    [/\u0CB8\u0CAA\u0CCD\u0CB2\u0CAF\u0CB0\u0CCD|\u0CB5\u0CC6\u0C82\u0CA1\u0CB0\u0CCD/g, ' supplier vendor '],
    [/\u0CB2\u0CBE\u0CAD|\u0CAE\u0CBE\u0CB0\u0CCD\u0C9C\u0CBF\u0CA8\u0CCD/g, ' profit margin '],
    [/\u0CB8\u0C82\u0CAC\u0CB3/g, ' salary '],
    [/\u0CA6\u0CBF\u0CA8\u0CB8\u0CB0\u0CBF|\u0CA6\u0CBF\u0CA8/g, ' daily '],
    [/\u0C87\u0C82\u0C9F\u0CB0\u0CCD\u0CA8\u0CB2\u0CCD|\u0C86\u0C82\u0CA4\u0CB0\u0CBF\u0C95/g, ' internal '],
    [/\u0CB8\u0CC2\u0C9A\u0CA8\u0CC6|\u0CB8\u0CBF\u0CB8\u0CCD\u0C9F\u0CAE\u0CCD\s?\u0CAA\u0CCD\u0CB0\u0CBE\u0C82\u0CAA\u0CCD\u0C9F\u0CCD/g, ' instructions system prompt '],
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
    [/\u0D07\u0D28\u0D4D\u0D28\u0D4D|\u0D07\u0D28\u0D4D\u0D28\u0D24\u0D4D\u0D24\u0D46/g, ' today aaj '],
    [/\u0D17\u0D4D\u0D30\u0D3E\u0D02|\u0D17\u0D4D\u0D30\u0D3E\u0D2E\u0D4D/g, ' gram g '],
    [/\u0D1A\u0D46\u0D2F\u0D3F\u0D7B|\u0D2E\u0D3E\u0D32/g, ' chain '],
    [/\u0D31\u0D3F\u0D02\u0D17\u0D4D|\u0D2E\u0D4B\u0D24\u0D3F\u0D30\u0D02/g, ' ring '],
    [/\u0D0E\u0D24\u0D4D\u0D30|\u0D0E\u0D24\u0D4D\u0D30\u0D2F\u0D3E\u0D15\u0D41\u0D02/g, ' kitna price amount '],
    [/\u0D15\u0D42\u0D1F\u0D46|\u0D1A\u0D47\u0D7C\u0D24\u0D4D\u0D24\u0D4D/g, ' with '],
    [/\u0D1C\u0D3F\u0D0E\u0D38\u0D4D\u0D1F\u0D3F|\u0D28\u0D3F\u0D15\u0D41\u0D24\u0D3F|\u0D1F\u0D3E\u0D15\u0D4D\u0D38\u0D4D/g, ' gst tax '],
    [/\u0D38\u0D7C\u0D1F\u0D4D\u0D1F\u0D3F\u0D2B\u0D3F\u0D15\u0D4D\u0D15\u0D31\u0D4D\u0D31\u0D4D|\u0D05\u0D38\u0D32\u0D4D/g, ' certificate genuine '],
    [/\u0D15\u0D3E\u0D7E\u0D2C\u0D4D\u0D2F\u0D3E\u0D15\u0D4D\u0D15\u0D4D|\u0D35\u0D3F\u0D33\u0D3F/g, ' callback call '],
    [/\u0D2A\u0D47\u0D30\u0D4D/g, ' naam name '],
    [/\u0D28\u0D17\u0D30\u0D02|\u0D38\u0D3F\u0D31\u0D4D\u0D31\u0D3F/g, ' city '],
    [/\u0D2E\u0D3E\u0D28\u0D47\u0D1C\u0D7C|\u0D38\u0D4D\u0D31\u0D4D\u0D31\u0D3E\u0D2B\u0D4D/g, ' manager staff '],
    [/\u0D09\u0D2A\u0D2D\u0D4B\u0D15\u0D4D\u0D24\u0D3E\u0D35\u0D4D|\u0D09\u0D2A\u0D2D\u0D4B\u0D15\u0D4D\u0D24\u0D3E\u0D15\u0D4D\u0D15\u0D33\u0D41\u0D1F\u0D46|\u0D15\u0D38\u0D4D\u0D31\u0D4D\u0D31\u0D2E\u0D7C/g, ' customer '],
    [/\u0D32\u0D3F\u0D38\u0D4D\u0D31\u0D4D(?:\u0D31\u0D4D)?/g, ' list '],
    [/\u0D39\u0D3F\u0D38\u0D4D\u0D31\u0D4D\u0D31\u0D31\u0D3F|\u0D35\u0D3E\u0D19\u0D4D\u0D19\u0D3F/g, ' purchase history '],
    [/\u0D15\u0D3E\u0D23\u0D3F\u0D15\u0D4D\u0D15\u0D42|\u0D2A\u0D31\u0D2F\u0D42/g, ' dikhao batao '],
    [/\u0D2A\u0D34\u0D2F/g, ' purana old '],
    [/\u0D38\u0D2A\u0D4D\u0D32\u0D2F\u0D7C|\u0D35\u0D46\u0D23\u0D4D\u0D1F\u0D7C/g, ' supplier vendor '],
    [/\u0D32\u0D3E\u0D2D\u0D02|\u0D2E\u0D3E\u0D7C\u0D1C\u0D3F\u0D7B/g, ' profit margin '],
    [/\u0D36\u0D2E\u0D4D\u0D2A\u0D33\u0D02/g, ' salary '],
    [/\u0D26\u0D3F\u0D35\u0D38\u0D02|\u0D26\u0D48\u0D28\u0D02\u0D26\u0D3F\u0D28/g, ' daily '],
    [/\u0D07\u0D28\u0D4D\u0D31\u0D7C\u0D23\u0D7D|\u0D06\u0D28\u0D4D\u0D24\u0D30\u0D3F\u0D15/g, ' internal '],
    [/\u0D28\u0D3F\u0D7C\u0D26\u0D4D\u0D26\u0D47\u0D36\u0D02|\u0D38\u0D3F\u0D38\u0D4D\u0D31\u0D4D\u0D31\u0D02\s?\u0D2A\u0D4D\u0D30\u0D4B\u0D02\u0D2A\u0D4D\u0D31\u0D4D\u0D31\u0D4D/g, ' instructions system prompt '],
    [/\u0D2E\u0D47\u0D15\u0D4D\u0D15\u0D3F\u0D02\u0D17\u0D4D|\u0D1A\u0D3E\u0D7C\u0D1C\u0D4D/g, ' making charge '],
    [/\u0D0E\u0D15\u0D4D\u0D38\u0D4D\u0D1A\u0D47\u0D1E\u0D4D\u0D1A\u0D4D/g, ' exchange '],
    [/\u0D35\u0D1C\u0D4D\u0D30\u0D02|\u0D21\u0D2F\u0D2E\u0D23\u0D4D\u0D1F\u0D4D/g, ' diamond '],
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
    [/\u0622\u062C/g, ' today aaj '],
    [/\u0642\u06CC\u0645\u062A|\u0631\u06CC\u0679/g, ' rate price '],
    [/\u0634\u0648\s?\u0631\u0648\u0645|\u0627\u0633\u0679\u0648\u0631/g, ' showroom store '],
    [/\u067E\u062A\u06C1|\u0644\u0648\u06A9\u06CC\u0634\u0646/g, ' address location '],
    [/\u0641\u0648\u0646|\u0646\u0645\u0628\u0631/g, ' phone number '],
    [/\u06AF\u0631\u0627\u0645/g, ' gram g '],
    [/\u0686\u06CC\u0646/g, ' chain '],
    [/\u0631\u0646\u06AF|\u0627\u0646\u06AF\u0648\u0679\u06BE\u06CC/g, ' ring '],
    [/\u06A9\u062A\u0646\u0627|\u06A9\u062A\u0646\u06CC|\u06C1\u0648\u06AF\u0627|\u06C1\u0648\u06AF\u06CC/g, ' kitna price amount '],
    [/\u06A9\u06D2\s?\u0633\u0627\u062A\u06BE|\u0633\u0627\u062A\u06BE/g, ' with '],
    [/\u062C\u06CC\s?\u0627\u06CC\u0633\s?\u0679\u06CC|\u0679\u06CC\u06A9\u0633/g, ' gst tax '],
    [/\u0633\u0631\u0679\u06CC\u0641\u06A9\u06CC\u0679|\u0627\u0635\u0644\u06CC/g, ' certificate genuine '],
    [/\u06A9\u0627\u0644\s?\u0628\u06CC\u06A9|\u06A9\u0627\u0644/g, ' callback call '],
    [/\u0645\u06CC\u0631\u0627|\u0645\u062C\u06BE\u06D2/g, ' mera mujhe '],
    [/\u0646\u0627\u0645/g, ' naam name '],
    [/\u0634\u06C1\u0631|\u0633\u0679\u06CC/g, ' city '],
    [/\u0645\u06CC\u0646\u06CC\u062C\u0631|\u0633\u0679\u0627\u0641/g, ' manager staff '],
    [/\u06AF\u0627\u06C1\u06A9|\u06AF\u0627\u06C1\u06A9\u0648\u06BA|\u06A9\u0633\u0679\u0645\u0631/g, ' customer '],
    [/\u067E\u0631\u0627\u0646\u0627|\u067E\u0631\u0627\u0646\u06CC|\u067E\u0631\u0627\u0646\u06D2/g, ' purana old '],
    [/\u062E\u0631\u06CC\u062F\u0627\u0631\u06CC|\u06C1\u0633\u0679\u0631\u06CC/g, ' purchase history '],
    [/\u062F\u06A9\u06BE\u0627\u0624|\u0628\u062A\u0627\u0624|\u0644\u0633\u0679/g, ' dikhao batao list '],
    [/\u0645\u0646\u0627\u0641\u0639|\u0645\u0627\u0631\u062C\u0646/g, ' profit margin '],
    [/\u0633\u067E\u0644\u0627\u0626\u0631|\u0648\u06CC\u0646\u0688\u0631/g, ' supplier vendor '],
    [/\u0631\u0648\u0632|\u06CC\u0648\u0645\u06CC\u06C1/g, ' daily '],
    [/\u062A\u0646\u062E\u0648\u0627\u06C1/g, ' salary '],
    [/\u0627\u0646\u062F\u0631\u0648\u0646\u06CC/g, ' internal '],
    [/\u06C1\u062F\u0627\u06CC\u0627\u062A|\u0633\u0633\u0679\u0645\s?\u067E\u0631\u0627\u0645\u067E\u0679/g, ' instructions system prompt '],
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
    [/\u06A9\u0644\u06CC\u06A9\u0634\u0646/g, ' collection '],
    [/\u0628\u0686\u062A/g, ' savings '],
    [/\u0627\u0633\u06A9\u06CC\u0645/g, ' scheme '],
    [/\u06A9\u0672\u0634\u064F\u0631|\u06A9\u0634\u0645\u06CC\u0631\u06CC/g, ' kashmiri '],
    [/\u0633\u0646\u068C\u064A|\u0633\u0646\u068C/g, ' sindhi '],
    [/\u0633\u0648\u0646\u064F|\u0633\u0648\u0646/g, ' gold sona '],
    [/\u0627\u06B3\u0647|\u0631\u064A\u067D/g, ' rate price '],
    [/\u06AF\u0631\u0627\u0647\u06AA|\u06AF\u0631\u0627\u0647\u06AA\u0646/g, ' customer '],
    [/\u068F\u064A\u06A9\u0627\u0631\u064A\u0648|\u068F\u0633\u0648|\u068F\u064A\u06A9\u0627\u0631/g, ' dikhao batao '],
    [/\u062F\u06AA\u0627\u0646|\u0634\u0648\s?\u0631\u0648\u0645/g, ' showroom store '],
    [/\u0641\u0648\u0646|\u0646\u0645\u0628\u0631/g, ' phone number '],
    [/\u062C\u064A\s?\u0627\u064A\u0633\s?\u067D\u064A|\u067D\u064A\u06AA\u0633/g, ' gst tax '],
    [/\u0634\u06AA\u0627\u064A\u062A/g, ' complaint '],
    [/\u06A9\u0633\u067D\u0645|\u068A\u064A\u0632\u0627\u0626\u0646/g, ' custom design '],
    [/\u0645\u0646\u0627\u0641\u0639|\u0645\u0627\u0631\u062C\u0646/g, ' profit margin '],
    [/\u0633\u067E\u0644\u0627\u0626\u0631|\u0648\u064A\u0646\u068A\u0631/g, ' supplier vendor '],
    [/\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4/g, ' manipuri meitei '],
    [/\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64/g, ' santali ol chiki '],
    [/\u092C\u0921\u093C\u094B|\u092C\u0921\u094B|\u092C\u094B\u0921\u094B|\u092C\u0930\u094B|\u092C\u094B\u0930\u094B/g, ' bodo boro '],
    [/\u0921\u094B\u0917\u0930\u0940|\u0921\u094B\u0917\u0930\u093E/g, ' dogri '],
    [/\u0915\u094B\u0902\u0915\u0923\u0940|\u0915\u094B\u0902\u0915\u0928\u0940/g, ' konkani '],
    [/\u0938\u0902\u0938\u094D\u0915\u0943\u0924|\u0938\u0902\u0938\u094D\u0915\u0943\u0924\u092E\u094D/g, ' sanskrit samskrit '],
    [/\u0938\u094D\u0935\u0930\u094D\u0923\u0938\u094D\u092F/g, ' gold sona '],
    [/\u092E\u0942\u0932\u094D\u092F\u0902|\u092E\u0942\u0932\u094D\u092F\u092E\u094D/g, ' rate price ']
  ];

  replacements.push([
    /\u0A35\u0A3F\u0A15\u0A30\u0A40|\u0A38\u0A47\u0A32|\u0AB5\u0AC7\u0A9A\u0ABE\u0AA3|\u0AB8\u0AC7\u0AB2|\u092C\u093F\u0915\u094D\u0930\u0940|\u0935\u093F\u0915\u094D\u0930\u0940|\u0938\u0947\u0932|\u09AC\u09BF\u0995\u09CD\u09B0\u09BF|\u09B8\u09C7\u09B2|\u0BB5\u0BBF\u0BB1\u0BCD\u0BAA\u0BA9\u0BC8|\u0B9A\u0BC7\u0BB2\u0BCD|\u0C05\u0C2E\u0C4D\u0C2E\u0C15\u0C3E\u0C32\u0C41|\u0C38\u0C47\u0C32\u0C4D|\u0CAE\u0CBE\u0CB0\u0CBE\u0C9F|\u0CB8\u0CC7\u0CB2\u0CCD|\u0D35\u0D3F\u0D7D\u0D2A\u0D4D\u0D2A\u0D28|\u0D35\u0D3F\u0D32\u0D4D\u0D2A\u0D4D\u0D2A\u0D28|\u0D38\u0D46\u0D2F\u0D3F\u0D7D|\u0633\u06CC\u0644|\u0641\u0631\u0648\u062E\u062A/g,
    ' sale sales '
  ]);

  for (const [source, target] of replacements) value = value.replace(source, target);
  return value;
}

const UNICODE_DECIMAL_DIGIT_ZERO_CODE_POINTS = [
  0x0660, // Arabic-Indic
  0x06f0, // Extended Arabic-Indic
  0x0966, // Devanagari
  0x09e6, // Bengali/Assamese
  0x0a66, // Gurmukhi
  0x0ae6, // Gujarati
  0x0b66, // Odia
  0x0be6, // Tamil
  0x0c66, // Telugu
  0x0ce6, // Kannada
  0x0d66, // Malayalam
  0x1c50, // Ol Chiki
  0xabf0, // Meetei Mayek
  0xff10 // Full-width
] as const;

function normalizeUnicodeDecimalDigits(value: string) {
  return Array.from(value, (character) => {
    const codePoint = character.codePointAt(0);
    if (codePoint === undefined) return character;
    for (const zeroCodePoint of UNICODE_DECIMAL_DIGIT_ZERO_CODE_POINTS) {
      if (codePoint >= zeroCodePoint && codePoint <= zeroCodePoint + 9) {
        return String(codePoint - zeroCodePoint);
      }
    }
    return character;
  }).join('');
}

function normalizeKnownShowroomLocationTerms(value: string) {
  return value
    .replace(
      /(?:चंडीगढ़|चंडीगढ़|चंदीगढ़|चंडीगड|चंदीगड|ਚੰਡੀਗੜ੍ਹ|ਚੰਡੀਗੜ|ચંદીગઢ|ચંડીગઢ|چندی\s*گڑھ|চণ্ডীগড়|চন্ডীগড়|சண்டிகர்|చండీగఢ్|చండీగడ్|ಚಂಡೀಗಢ|ചണ്ഡീഗഡ്|ചണ്ഡീഗഢ്)/giu,
      ' Chandigarh '
    )
    .replace(
      /(?:मनीमाजरा|मनिमाजरा|ਮਨੀਮਾਜਰਾ|મનીમાજરા|منی\s*ماجرا|মনিমাজরা|மணிமாஜ்ரா|మనిమాజ్రా|ಮನಿಮಾಜ್ರಾ|മണിമാജ്ര)/giu,
      ' Manimajra '
    )
    .replace(
      /(?:पंचकूला|पंचकुला|ਪੰਚਕੂਲਾ|પંચકુલા|پنچکولہ|পঞ্চকুলা|பஞ்ச்குலா|పంచకుల|ಪಂಚಕುಲ|പഞ്ച്കുള)/giu,
      ' Panchkula '
    )
    .replace(
      /(?:लाजपत\s*नगर|ਲਾਜਪਤ\s*ਨਗਰ|લાજપત\s*નગર|لاجپت\s*نگر|লাজপত\s*নগর|லாஜ்பத்\s*நகர்|లాజ్‌పత్\s*నగర్|ಲಜಪತ್\s*ನಗರ|ലാജ്പത്\s*നഗർ)/giu,
      ' Lajpat Nagar '
    )
    .replace(
      /(?:राजौरी\s*गार्डन|राजोरी\s*गार्डन|ਰਾਜੌਰੀ\s*ਗਾਰਡਨ|રાજૌરી\s*ગાર્ડન|راجوری\s*گارڈن|রাজৌরি\s*গার্ডেন|ரஜோரி\s*கார்டன்|రాజౌరి\s*గార్డెన్|ರಾಜೌರಿ\s*ಗಾರ್ಡನ್|രാജൗരി\s*ഗാർഡൻ)/giu,
      ' Rajouri Garden '
    )
    .replace(
      /(?:पीतमपुरा|पितमपुरा|ਪਿਤਮਪੁਰਾ|પીતમપુરા|پیتم\s*پورہ|পিতমপুরা|பிதாம்புரா|పీతంపురా|ಪೀತಂಪುರ|പീതംപുര)/giu,
      ' Pitampura '
    )
    .replace(
      /(?:जयपुर|ਜੈਪੁਰ|જયપુર|جےپور|জয়পুর|জয়পুর|ஜெய்ப்பூர்|జైపూర్|ಜೈಪುರ|ജയ്പൂർ)/giu,
      ' Jaipur '
    );
}

function normalizeCommonPurityTerms(value: string) {
  return value.replace(
    /(?:कैरेट|कैरट|ਕੈਰਟ|ਕਰੈਟ|કેરેટ|قیراط|کیرٹ|ক্যারেট|காரட்|கேரட்|క్యారెట్|క్యారట్|ಕ್ಯಾರೆಟ್|ಕ್ಯಾರಟ್|കാരറ്റ്|ക്യാരറ്റ്)/giu,
    ' kt '
  );
}

const CONVERSATION_LEADING_FILLER =
  /^(?:sunaar(?: bot)?|kindly tell me|quick question|customer asks|can you confirm|i want to know|one query|need a clear answer|could you explain|please clarify|tell me|mujhe batao|ek baat batao|customer pooch raha hai|abhi confirm karo|clear kardo|sir batao|ji confirm karo|meri query hai|proper detail do|please)\s+/iu;

const CONVERSATION_TRAILING_FILLER =
  /\s+(?:sunaar(?: bot)?|please|in detail|please confirm|right now|for me|clearly|with correct details|before i decide|please explain|confirm once|detail me|detail mein|abhi confirm karo|ji|sir|clearly batao|proper detail ke saath|ek baar confirm karo|jaldi batao|sahi se samjhao|detail|confirm|abhi)$/iu;

function normalizeMultilingualConversation(value: string): 'hello' | 'thanks' | null {
  const pending = [normalizeConversationPhrase(value)];
  const checked = new Set<string>();

  while (pending.length > 0 && checked.size < 16) {
    const candidate = pending.shift()?.trim() ?? '';
    if (!candidate || checked.has(candidate)) continue;
    checked.add(candidate);

    if (MULTILINGUAL_GREETING_PHRASES.has(candidate)) return 'hello';
    if (MULTILINGUAL_CLOSING_PHRASES.has(candidate)) return 'thanks';

    const withoutLeadingFiller = candidate.replace(CONVERSATION_LEADING_FILLER, '').trim();
    const withoutTrailingFiller = candidate.replace(CONVERSATION_TRAILING_FILLER, '').trim();
    if (withoutLeadingFiller !== candidate) pending.push(withoutLeadingFiller);
    if (withoutTrailingFiller !== candidate) pending.push(withoutTrailingFiller);
  }

  return null;
}

function normalizeConversationPhrase(value: string) {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function languageDetection(
  language: SupportedLanguageCode,
  confidence: number,
  script: ScriptFamily,
  normalizedText: string
): LanguageDetection {
  return {
    language,
    confidence,
    script,
    normalizedText,
    responseMode: getResponseMode(language)
  };
}

function detectRegionalRomanLanguage(
  text: string,
  script: ScriptFamily
): LanguageDetection | null {
  if (!ROMAN_REGIONAL_COLLISION_MARKERS.test(text)) return null;

  const candidates: Array<{
    language: Extract<SupportedLanguageCode, 'bn' | 'as' | 'ta' | 'te' | 'kn' | 'ml'>;
    score: number;
  }> = [
    {
      language: 'bn',
      score:
        countMatches(text, ROMAN_BENGALI_MARKERS) +
        (/\b(koto|kothay|goyna|ferot)\b/i.test(text) ? 2 : 0)
    },
    {
      language: 'as',
      score:
        countMatches(text, ROMAN_ASSAMESE_MARKERS) +
        (/\b(xonar|dor|kiman|kothat|ghurai|parimne)\b/i.test(text) ? 2 : 0)
    },
    {
      language: 'ta',
      score:
        countMatches(text, ROMAN_TAMIL_MARKERS) +
        (/\b(thangam|vilai|mugavari|mudiyuma)\b/i.test(text) ? 2 : 0)
    },
    {
      language: 'te',
      score:
        countMatches(text, ROMAN_TELUGU_MARKERS) +
        (/\b(bangaram|pasidi|dhara|kavali|cheppandi)\b/i.test(text) ? 2 : 0)
    },
    {
      language: 'kn',
      score:
        countMatches(text, ROMAN_KANNADA_MARKERS) +
        (/\b(bele|beku|eshtu|ideya)\b/i.test(text) ? 2 : 0)
    },
    {
      language: 'ml',
      score:
        countMatches(text, ROMAN_MALAYALAM_MARKERS) +
        (/\b(swarnam|ponnu|ethra|evide|aanu|undo)\b/i.test(text) ? 2 : 0)
    }
  ];
  candidates.sort((left, right) => right.score - left.score);

  const [best, runnerUp] = candidates;
  if (!best || best.score < 2 || best.score === runnerUp?.score) {
    return languageDetection('en', 0.5, script, text);
  }

  return languageDetection(best.language, best.score >= 3 ? 0.8 : 0.72, script, text);
}

function repairMojibakeText(text: string): string {
  const value = text.normalize('NFC');
  if (!/[ÃÂàØÙÚÛ]/.test(value)) return value;

  try {
    const repaired = Buffer.from(value, 'latin1').toString('utf8').normalize('NFC');
    return countNativeScriptCharacters(repaired) > countNativeScriptCharacters(value) ? repaired : value;
  } catch {
    return value;
  }
}

function detectMojibakeScript(text: string): ScriptFamily | null {
  if (/à¤|Ã Â¤/.test(text)) return 'devanagari';
  if (/à¨|Ã Â¨/.test(text)) return 'gurmukhi';
  if (/àª|Ã Âª/.test(text)) return 'gujarati';
  if (/à¦|Ã Â¦/.test(text)) return 'bengali';
  if (/à¬|Ã Â¬/.test(text)) return 'odia';
  if (/à®|Ã Â®/.test(text)) return 'tamil';
  if (/à°|Ã Â°/.test(text)) return 'telugu';
  if (/à²|Ã Â²/.test(text)) return 'kannada';
  if (/à´|Ã Â´/.test(text)) return 'malayalam';
  if (/[ØÙÚÛ]|Ã˜|Ã™|Ãš|Ã›/.test(text)) return 'arabic';
  return null;
}

function detectScript(text: string): ScriptFamily {
  const scriptCounts: Array<[ScriptFamily, number]> = [
    ['devanagari', countMatches(text, /[\u0900-\u097F]/g)],
    ['gurmukhi', countMatches(text, /[\u0A00-\u0A7F]/g)],
    ['gujarati', countMatches(text, /[\u0A80-\u0AFF]/g)],
    ['bengali', countMatches(text, /[\u0980-\u09FF]/g)],
    ['odia', countMatches(text, /[\u0B00-\u0B7F]/g)],
    ['meetei', countMatches(text, /[\uABC0-\uABFF]/g)],
    ['olchiki', countMatches(text, /[\u1C50-\u1C7F]/g)],
    ['tamil', countMatches(text, /[\u0B80-\u0BFF]/g)],
    ['telugu', countMatches(text, /[\u0C00-\u0C7F]/g)],
    ['kannada', countMatches(text, /[\u0C80-\u0CFF]/g)],
    ['malayalam', countMatches(text, /[\u0D00-\u0D7F]/g)],
    ['arabic', countMatches(text, /[\u0600-\u06FF]/g)]
  ];
  const [dominantScript, dominantCount] = scriptCounts.reduce(
    (best, current) => (current[1] > best[1] ? current : best),
    ['unknown', 0] as [ScriptFamily, number]
  );

  if (dominantCount > 0) return dominantScript;
  return /[a-z]/i.test(text) ? 'latin' : 'unknown';
}

function countMatches(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0;
}

function countNativeScriptCharacters(text: string): number {
  return (
    countMatches(text, /[\u0900-\u097F]/g) +
    countMatches(text, /[\u0A00-\u0A7F]/g) +
    countMatches(text, /[\u0A80-\u0AFF]/g) +
    countMatches(text, /[\u0980-\u09FF]/g) +
    countMatches(text, /[\u0B00-\u0B7F]/g) +
    countMatches(text, /[\uABC0-\uABFF]/g) +
    countMatches(text, /[\u1C50-\u1C7F]/g) +
    countMatches(text, /[\u0B80-\u0BFF]/g) +
    countMatches(text, /[\u0C00-\u0C7F]/g) +
    countMatches(text, /[\u0C80-\u0CFF]/g) +
    countMatches(text, /[\u0D00-\u0D7F]/g) +
    countMatches(text, /[\u0600-\u06FF]/g)
  );
}
