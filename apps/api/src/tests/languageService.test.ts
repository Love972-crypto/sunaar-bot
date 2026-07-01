import { describe, expect, it } from 'vitest';
import {
  LANGUAGE_REGISTRY,
  SUPPORTED_LANGUAGE_CODES,
  detectInputLanguage,
  detectTemplateLanguage,
  getFallbackLanguage,
  getLanguageConfig,
  getPublicEnabledLanguages,
  getResponseMode,
  getSupportLevel,
  isCustomerReadyLanguage,
  isLanguageEnabled,
  isRtlLanguage,
  normalizeLanguageCode,
  normalizeMultilingualInput,
  resolveResponseLanguage,
  type ScriptFamily,
  type SupportedLanguageCode
} from '../services/languageService.js';

type DetectionCase = [string, SupportedLanguageCode, ScriptFamily, string?];

const englishDetectionCases: DetectionCase[] = [
  'today gold rate',
  'gold price today',
  'showroom location',
  'exchange policy',
  'certificate details',
  'diamond certificate',
  'custom design process',
  'payment modes',
  'complaint helpline',
  'callback request',
  'manager escalation',
  'old gold exchange',
  'kitty scheme',
  'loyalty program',
  'HUID verification',
  'BIS Care app',
  'GST invoice',
  'repair service',
  'return policy',
  'refund process',
  'parking information',
  'online order',
  'golden temple information',
  'cricket score',
  'the gold price',
  'store score report',
  'weather forecast',
  'job vacancy',
  'human agent',
  'branch address'
].map((text) => [text, 'en', 'latin']);

const hinglishRequired = [
  'rate kya hai',
  'sona ka rate',
  'sone ka bhav',
  'making charges kitni hai',
  'mujhe callback chahiye',
  'showroom kahan hai',
  'purana sona exchange',
  'complaint karni hai',
  'bill milega kya',
  'EMI hai kya',
  'manager se baat karni hai',
  'staff rude tha',
  'jhootha vaada kiya',
  'call nahi aayi'
];

const hinglishDetectionCases: DetectionCase[] = [
  ...hinglishRequired,
  'aaj ka gold rate kya hai',
  'mujhe diamond certificate chahiye',
  'panchkula showroom batao',
  'rajouri ka phone number do',
  'kitne baje showroom khulta hai',
  'old gold exchange karwana hai',
  'return policy kya hai',
  'refund milega kya',
  'GST bill milega kya',
  'gold chain kitne ki padegi',
  '10 gram ring ka daam',
  'custom design banwa sakte hain',
  'kitty scheme batao',
  'loyalty points kaise milte hain',
  'complaint number do',
  'human se baat karwa do',
  'urgent call karwa do',
  'payment UPI se kar sakte hain',
  'card chalega kya',
  'cash payment kar sakte hain',
  'HUID verify kaise karu',
  'BIS hallmark kya hota hai',
  'diamond asli kaise verify karoge',
  'birthstone pendant options milenge',
  'photo design dikhao',
  'app login issue hai',
  'wrong code aaya hai',
  'job vacancy hai kya',
  'sunaar ke baare me batao',
  'tumhara naam kya hai',
  'delhi showrooms batao',
  'nearest showroom kaunsa hai',
  'pincode se showroom batao',
  'kharab service hai',
  'bad service ki complaint karni hai',
  'manager ko complaint bhejo'
].map((text) => [text, 'hinglish', 'latin']);

const hindiDetectionCases: DetectionCase[] = [
  'à¤¸à¥‹à¤¨à¥‡ à¤•à¤¾ à¤°à¥‡à¤Ÿ à¤•à¥à¤¯à¤¾ à¤¹à¥ˆ',
  'à¤šà¤‚à¤¡à¥€à¤—à¤¢à¤¼ showroom details',
  'à¤ªà¥à¤°à¤¾à¤¨à¤¾ à¤¸à¥‹à¤¨à¤¾ exchange à¤•à¤°à¤¨à¤¾ à¤¹à¥ˆ',
  'à¤®à¥à¤à¥‡ callback à¤šà¤¾à¤¹à¤¿à¤',
  'complaint à¤•à¤°à¤¨à¥€ à¤¹à¥ˆ',
  'à¤¶à¥‹à¤°à¥‚à¤® à¤•à¤¹à¤¾à¤ à¤¹à¥ˆ',
  'à¤¬à¤¿à¤² à¤®à¤¿à¤²à¥‡à¤—à¤¾ à¤•à¥à¤¯à¤¾',
  'à¤ˆà¤à¤®à¤†à¤ˆ à¤¹à¥ˆ à¤•à¥à¤¯à¤¾',
  'à¤®à¥ˆà¤¨à¥‡à¤œà¤° à¤¸à¥‡ à¤¬à¤¾à¤¤ à¤•à¤°à¤¨à¥€ à¤¹à¥ˆ',
  'à¤¸à¥à¤Ÿà¤¾à¤« rude à¤¥à¤¾',
  'à¤à¥‚à¤ à¤¾ à¤µà¤¾à¤¦à¤¾ à¤•à¤¿à¤¯à¤¾',
  'à¤•à¥‰à¤² à¤¨à¤¹à¥€à¤‚ à¤†à¤ˆ',
  'à¤¹à¥€à¤°à¥‡ à¤•à¤¾ certificate à¤šà¤¾à¤¹à¤¿à¤',
  'à¤¡à¤¾à¤¯à¤®à¤‚à¤¡ à¤…à¤¸à¤²à¥€ à¤•à¥ˆà¤¸à¥‡ verify à¤•à¤°à¥‡à¤‚',
  'à¤•à¤¸à¥à¤Ÿà¤® à¤¡à¤¿à¤œà¤¾à¤‡à¤¨ à¤¬à¤¨à¤µà¤¾ à¤¸à¤•à¤¤à¥‡ à¤¹à¥ˆà¤‚',
  'à¤ªà¥à¤°à¤¾à¤¨à¥‡ à¤—à¤¹à¤¨à¥‡ exchange à¤•à¤°à¤¨à¥‡ à¤¹à¥ˆà¤‚',
  'GST invoice à¤®à¤¿à¤²à¥‡à¤—à¤¾ à¤•à¥à¤¯à¤¾',
  'HUID à¤•à¥ˆà¤¸à¥‡ verify à¤•à¤°à¥‡à¤‚',
  'BIS hallmark à¤•à¥à¤¯à¤¾ à¤¹à¥ˆ',
  'à¤•à¤¿à¤Ÿà¥€ scheme à¤¬à¤¤à¤¾à¤“',
  'loyalty points à¤•à¥ˆà¤¸à¥‡ à¤®à¤¿à¤²à¤¤à¥‡ à¤¹à¥ˆà¤‚',
  'à¤°à¤¾à¤œà¥Œà¤°à¥€ Garden phone number',
  'à¤²à¤¾à¤œà¤ªà¤¤ à¤¨à¤—à¤° address',
  'à¤ªà¥€à¤¤à¤®à¤ªà¥à¤°à¤¾ showroom location',
  'à¤ªà¤‚à¤šà¤•à¥‚à¤²à¤¾ showroom details',
  'à¤®à¤¨à¥€à¤®à¤¾à¤œà¤°à¤¾ à¤•à¥ˆà¤¸à¥‡ à¤ªà¤¹à¥à¤‚à¤šà¥‡',
  'à¤¶à¥‹à¤°à¥‚à¤® timings à¤¬à¤¤à¤¾à¤“',
  '10 gram à¤…à¤‚à¤—à¥‚à¤ à¥€ à¤•à¤¾ amount',
  '22kt chain का price',
  '14kt rate à¤¬à¤¤à¤¾à¤“',
  '18kt ring का amount',
  '24kt à¤¸à¥‹à¤¨à¥‡ à¤•à¤¾ rate',
  'à¤šà¤¾à¤‚à¤¦à¥€ à¤•à¤¾ rate',
  'platinum jewellery à¤¹à¥ˆ à¤•à¥à¤¯à¤¾',
  'white gold ring à¤®à¤¿à¤²à¥‡à¤—à¥€',
  'complaint helpline à¤¦à¥‹',
  'human agent à¤¸à¥‡ à¤¬à¤¾à¤¤',
  'urgent callback à¤šà¤¾à¤¹à¤¿à¤',
  'payment modes à¤¬à¤¤à¤¾à¤“',
  'cash/card/UPI à¤šà¤²à¥‡à¤—à¤¾',
  'old gold cash à¤®à¤¿à¤²à¥‡à¤—à¤¾ à¤•à¥à¤¯à¤¾',
  'return à¤•à¤¿à¤¤à¤¨à¥‡ à¤¦à¤¿à¤¨ à¤®à¥‡à¤‚ à¤¹à¥‹à¤—à¤¾',
  'refund policy à¤¬à¤¤à¤¾à¤“',
  'repair service à¤¹à¥ˆ à¤•à¥à¤¯à¤¾',
  'polishing à¤•à¤°à¤µà¤¾ à¤¸à¤•à¤¤à¥‡ à¤¹à¥ˆà¤‚',
  'engraving à¤•à¤°à¤¤à¥‡ à¤¹à¥‹',
  'wedding collection à¤¹à¥ˆ à¤•à¥à¤¯à¤¾',
  'daily wear jewellery है क्या',
  'men kada collection है क्या',
  'diamond offer à¤•à¥à¤¯à¤¾ à¤¹à¥ˆ'
].map((text) => [text, 'hi', 'devanagari']);

const punjabiDetectionCases: DetectionCase[] = [
  'sona da rate',
  'gold da rate',
  'showroom kithe hai',
  'Chandigarh showroom daso',
  'rate dasso',
  'call karwa do ji',
  'complaint karni aa',
  'purana sona exchange karna',
  'making charge kinni hai',
  'payment kiven kar sakde haan',
  'paaji gold rate daso',
  'bill milda hai?',
  'EMI hai?',
  'manager naal gal karni aa',
  'diamond certificate daso',
  'showroom da phone number',
  'panchkula showroom kithe',
  'old gold exchange karna aa',
  'kitty scheme daso',
  'loyalty points milda',
  'à¨¸à©‹à¨¨à©‡ à¨¦à¨¾ à¨°à©‡à¨Ÿ à¨¦à©±à¨¸à©‹',
  'à¨šà©°à¨¡à©€à¨—à©œà©à¨¹ showroom details',
  'à¨ªà©à¨°à¨¾à¨£à¨¾ à¨¸à©‹à¨¨à¨¾ exchange à¨•à¨°à¨¨à¨¾ à¨¹à©ˆ',
  'à¨®à©ˆà¨¨à©‚à©° call back à¨šà¨¾à¨¹à©€à¨¦à¨¾',
  'complaint à¨•à¨°à¨¨à©€ à¨†',
  'à¨¸à¨¼à©‹à¨°à©‚à¨® à¨•à¨¿à©±à¨¥à©‡ à¨¹à©ˆ',
  'à¨¬à¨¿à©±à¨² à¨®à¨¿à¨²à¨¦à¨¾ à¨¹à©ˆ',
  'EMI à¨¹à©ˆ?',
  'à¨®à©ˆà¨¨à©‡à¨œà¨° à¨¨à¨¾à¨² à¨—à©±à¨² à¨•à¨°à¨¨à©€ à¨†',
  'à¨¸à¨Ÿà¨¾à¨« rude à¨¸à©€',
  'à¨à©‚à¨ à¨¾ à¨µà¨¾à¨…à¨¦à¨¾ à¨•à©€à¨¤à¨¾',
  'à¨•à¨¾à¨² à¨¨à¨¹à©€à¨‚ à¨†à¨ˆ',
  'à¨¹à©€à¨°à©‡ à¨¦à¨¾ certificate',
  'à¨ªà©à¨°à¨¾à¨£à©‡ à¨—à¨¹à¨¿à¨£à©‡ exchange',
  'GST invoice à¨®à¨¿à¨²à©‡à¨—à¨¾',
  'HUID verify à¨•à¨¿à¨µà©‡à¨‚',
  'BIS hallmark à¨•à©€ à¨¹à©ˆ',
  'à¨•à¨¿à¨Ÿà©€ scheme à¨¦à©±à¨¸à©‹',
  'à¨°à¨œà©Œà¨°à©€ phone number',
  'à¨²à¨¾à¨œà¨ªà¨¤ address',
  'à¨ªà©€à¨¤à¨®à¨ªà©à¨°à¨¾ showroom',
  'à¨ªà©°à¨šà¨•à©‚à¨²à¨¾ showroom details',
  'à¨®à¨¨à©€à¨®à¨¾à¨œà¨°à¨¾ à¨•à¨¿à¨µà©‡à¨‚ à¨ªà¨¹à©à©°à¨šà©‡',
  'showroom timing à¨¦à©±à¨¸à©‹',
  '10 gram ring da price',
  '22kt chain da rate',
  '14kt rate daso',
  '18kt ring da amount',
  '24kt sona da rate',
  'repair service kinni hai?'
].map((text) => [text, 'pa', /[\u0A00-\u0A7F]|à¨|Ã Â¨/.test(text) ? 'gurmukhi' : 'latin']);

const scriptDetectionCases: DetectionCase[] = [
  ['àª¸à«‹àª¨àª¾àª¨à«‹ àª­àª¾àªµ àª¶à«àª‚ àª›à«‡', 'gu', 'gujarati'],
  ['showroom àª•à«àª¯àª¾àª‚ àª›à«‡', 'gu', 'gujarati'],
  ['àªœà«‚àª¨à«àª‚ àª¸à«‹àª¨à«àª‚ exchange àª•àª°àªµà«àª‚ àª›à«‡', 'gu', 'gujarati'],
  ['àªšàª¾àª‚àª¦à«€ àª®àª³à«‡ àª›à«‡?', 'gu', 'gujarati'],
  ['payment àª•à«‡àªµà«€ àª°à«€àª¤à«‡ àª•àª°à«àª‚', 'gu', 'gujarati'],
  ['complaint àª•àª°àªµà«€ àª›à«‡', 'gu', 'gujarati'],
  ['diamond certificate àª¶à«àª‚ àª›à«‡', 'gu', 'gujarati'],
  ['HUID verify àª•àª°àªµà«àª‚ àª›à«‡', 'gu', 'gujarati'],
  ['custom design àªœà«‹àªˆàª', 'gu', 'gujarati'],
  ['showroom phone àª¨àª‚àª¬àª°', 'gu', 'gujarati'],
  ['à¦¸à§‹à¦¨à¦¾à¦° à¦¦à¦¾à¦® à¦•à¦¤', 'bn', 'bengali'],
  ['showroom à¦•à§‹à¦¥à¦¾à¦¯à¦¼', 'bn', 'bengali'],
  ['à¦ªà§à¦°à¦¨à§‹ à¦¸à§‹à¦¨à¦¾ exchange à¦•à¦°à¦¤à§‡ à¦šà¦¾à¦‡', 'bn', 'bengali'],
  ['payment à¦•à§€à¦­à¦¾à¦¬à§‡ à¦•à¦°à¦¬', 'bn', 'bengali'],
  ['complaint à¦•à¦°à¦¤à§‡ à¦šà¦¾à¦‡', 'bn', 'bengali'],
  ['diamond certificate à¦šà¦¾à¦‡', 'bn', 'bengali'],
  ['HUID verify à¦•à¦°à¦¬', 'bn', 'bengali'],
  ['custom design à¦šà¦¾à¦‡', 'bn', 'bengali'],
  ['showroom \u09AB\u09CB\u09A8 number', 'bn', 'bengali'],
  ['silver à¦†à¦›à§‡ à¦•à¦¿', 'bn', 'bengali'],
  ['à®¤à®™à¯à®• à®µà®¿à®²à¯ˆ à®Žà®©à¯à®©', 'ta', 'tamil'],
  ['showroom à®Žà®™à¯à®•à¯‡', 'ta', 'tamil'],
  ['à®ªà®´à¯ˆà®¯ à®¤à®™à¯à®•à®®à¯ exchange', 'ta', 'tamil'],
  ['payment à®Žà®ªà¯à®ªà®Ÿà®¿', 'ta', 'tamil'],
  ['complaint à®šà¯†à®¯à¯à®¯ à®µà¯‡à®£à¯à®Ÿà¯à®®à¯', 'ta', 'tamil'],
  ['diamond வைரம் certificate', 'ta', 'tamil'],
  ['HUID verify செய்ய', 'ta', 'tamil'],
  ['custom design à®µà¯‡à®£à¯à®Ÿà¯à®®à¯', 'ta', 'tamil'],
  ['showroom போன் number', 'ta', 'tamil'],
  ['silver jewellery à®•à®¿à®Ÿà¯ˆà®•à¯à®•à¯à®®à®¾', 'ta', 'tamil'],
  ['à°¬à°‚à°—à°¾à°°à°‚ à°°à±‡à°Ÿà± à°Žà°‚à°¤', 'te', 'telugu'],
  ['showroom à°Žà°•à±à°•à°¡ à°‰à°‚à°¦à°¿', 'te', 'telugu'],
  ['à°ªà°¾à°¤ à°¬à°‚à°—à°¾à°°à°‚ exchange', 'te', 'telugu'],
  ['payment à°Žà°²à°¾ à°šà±‡à°¯à°¾à°²à°¿', 'te', 'telugu'],
  ['complaint à°šà±‡à°¯à°¾à°²à°¿', 'te', 'telugu'],
  ['diamond వజ్రం certificate', 'te', 'telugu'],
  ['HUID verify చేయాలి', 'te', 'telugu'],
  ['custom design à°•à°¾à°µà°¾à°²à°¿', 'te', 'telugu'],
  ['showroom ఫోన్ number', 'te', 'telugu'],
  ['silver à°‰à°‚à°¦à°¾', 'te', 'telugu'],
  ['à²šà²¿à²¨à³à²¨à²¦ à²¦à²° à²Žà²·à³à²Ÿà³', 'kn', 'kannada'],
  ['showroom à²Žà²²à³à²²à²¿à²¦à³†', 'kn', 'kannada'],
  ['à²¹à²³à³†à²¯ à²šà²¿à²¨à³à²¨ exchange', 'kn', 'kannada'],
  ['payment à²¹à³‡à²—à³†', 'kn', 'kannada'],
  ['complaint à²®à²¾à²¡à²¬à³‡à²•à³', 'kn', 'kannada'],
  ['diamond ವಜ್ರ certificate', 'kn', 'kannada'],
  ['HUID verify ಮಾಡಿ', 'kn', 'kannada'],
  ['custom design à²¬à³‡à²•à³', 'kn', 'kannada'],
  ['showroom ಫೋನ್ number', 'kn', 'kannada'],
  ['silver à²‡à²¦à³†à²¯à²¾', 'kn', 'kannada'],
  ['à´¸àµà´µàµ¼à´£àµà´£ à´µà´¿à´² à´Žà´¤àµà´°', 'ml', 'malayalam'],
  ['showroom à´Žà´µà´¿à´Ÿàµ†à´¯à´¾à´£àµ', 'ml', 'malayalam'],
  ['à´ªà´´à´¯ à´¸àµà´µàµ¼à´£àµà´£à´‚ exchange', 'ml', 'malayalam'],
  ['payment à´Žà´™àµà´™à´¨àµ†', 'ml', 'malayalam'],
  ['complaint à´µàµ‡à´£à´‚', 'ml', 'malayalam'],
  ['diamond വജ്രം certificate', 'ml', 'malayalam'],
  ['HUID verify ചെയ്യണം', 'ml', 'malayalam'],
  ['custom design à´µàµ‡à´£à´‚', 'ml', 'malayalam'],
  ['showroom ഫോൺ number', 'ml', 'malayalam'],
  ['silver à´‰à´£àµà´Ÿàµ‹', 'ml', 'malayalam'],
  ['Ø³ÙˆÙ†Û’ Ú©Ø§ Ø±ÛŒÙ¹ Ú©ÛŒØ§ ÛÛ’', 'ur', 'arabic'],
  ['showroom Ú©ÛØ§Úº ÛÛ’', 'ur', 'arabic'],
  ['Ù¾Ø±Ø§Ù†Ø§ Ø³ÙˆÙ†Ø§ exchange Ú©Ø±Ù†Ø§ ÛÛ’', 'ur', 'arabic'],
  ['payment Ú©ÛŒØ³Û’ Ú©Ø±ÛŒÚº', 'ur', 'arabic'],
  ['complaint Ú©Ø±Ù†ÛŒ ÛÛ’', 'ur', 'arabic'],
  ['diamond certificate Ú†Ø§ÛÛŒÛ’', 'ur', 'arabic'],
  ['HUID verify Ú©Ø±Ù†Ø§ ÛÛ’', 'ur', 'arabic'],
  ['custom design Ú†Ø§ÛÛŒÛ’', 'ur', 'arabic'],
  ['showroom فون number', 'ur', 'arabic'],
  ['silver Ù…Ù„ØªØ§ ÛÛ’ØŸ', 'ur', 'arabic']
];

const negativeDetectionCases: DetectionCase[] = [
  ['cricket score', 'en', 'latin'],
  ['weather kya hai', 'hinglish', 'latin'],
  ['the gold price', 'en', 'latin'],
  ['store score confusion', 'en', 'latin'],
  ['kharab', 'hinglish', 'latin'],
  ['BIS Care', 'en', 'latin'],
  ['service kharab hai', 'hinglish', 'latin'],
  ['score kya hai', 'hinglish', 'latin'],
  ['golden temple', 'en', 'latin'],
  ['golden temple history', 'en', 'latin'],
  ['par value report', 'en', 'latin'],
  ['SE certificate status', 'en', 'latin'],
  ['hi team', 'en', 'latin'],
  ['H rate card', 'en', 'latin'],
  ['ka code sample', 'en', 'latin']
];

describe('multilingual language architecture', () => {
  it.each([
    ['today gold rate', 'en', 'latin', 'en', 'english'],
    ['sona ka rate kya hai', 'hinglish', 'latin', 'hinglish', 'hinglish'],
    ['\u0938\u094b\u0928\u0947 \u0915\u093e \u0930\u0947\u091f \u0915\u094d\u092f\u093e \u0939\u0948', 'hi', 'devanagari', 'hi', 'hindi'],
    ['\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F', 'pa', 'gurmukhi', 'en', 'english'],
    ['\u0AB8\u0ACB\u0AA8\u0ABE \u0AA8\u0ACB \u0AAD\u0ABE\u0AB5', 'gu', 'gujarati', 'en', 'english'],
    ['\u09B8\u09CB\u09A8\u09BE\u09B0 \u09A6\u09BE\u09AE', 'bn', 'bengali', 'en', 'english'],
    ['\u0BA4\u0B99\u0BCD\u0B95\u0BAE\u0BCD \u0BB5\u0BBF\u0BB2\u0BC8', 'ta', 'tamil', 'en', 'english'],
    ['\u0C2C\u0C02\u0C17\u0C3E\u0C30\u0C02 \u0C27\u0C30', 'te', 'telugu', 'en', 'english'],
    ['\u0C9A\u0CBF\u0CA8\u0CCD\u0CA8\u0CA6 \u0CAC\u0CC6\u0CB2\u0CC6', 'kn', 'kannada', 'en', 'english'],
    ['\u0D38\u0D4D\u0D35\u0D7C\u0D23\u0D4D\u0D23 \u0D35\u0D3F\u0D32', 'ml', 'malayalam', 'en', 'english'],
    ['\u0633\u0648\u0646\u0627 \u06A9\u06CC \u0642\u06CC\u0645\u062A', 'ur', 'arabic', 'en', 'english']
  ])(
    'detects input "%s" as %s and resolves safe template language',
    (text, language, script, responseLanguage, templateLanguage) => {
      const detection = detectInputLanguage(text);

      expect(detection.language).toBe(language as SupportedLanguageCode);
      expect(detection.script).toBe(script as ScriptFamily);
      expect(resolveResponseLanguage(detection)).toBe(responseLanguage);
      expect(detectTemplateLanguage(text)).toBe(templateLanguage);
    }
  );

  it('keeps one complete registry entry for every supported language code', () => {
    expect(Object.keys(LANGUAGE_REGISTRY).sort()).toEqual([...SUPPORTED_LANGUAGE_CODES].sort());
    expect(new Set(SUPPORTED_LANGUAGE_CODES).size).toBe(SUPPORTED_LANGUAGE_CODES.length);

    for (const code of SUPPORTED_LANGUAGE_CODES) {
      const config = getLanguageConfig(code);

      expect(config.code).toBe(code);
      expect(config.displayName).toBeTruthy();
      expect(config.nativeName).toBeTruthy();
      expect(config.script).toBeTruthy();
      expect(config.scriptFamily).toBe(config.script);
      expect(config.name).toBe(config.displayName);
      expect(['ltr', 'rtl']).toContain(config.direction);
      expect(typeof config.enabled).toBe('boolean');
      expect(['customer_ready', 'production_copy_ready', 'fallback_level', 'detection_only', 'disabled']).toContain(
        config.supportLevel
      );
      expect(['en', 'hi', 'hinglish']).toContain(config.fallbackLanguage);
      expect(['en', 'hi', 'hinglish']).toContain(config.responseMode);
      expect(config.notes).toBeTruthy();
      expect(Array.isArray(config.detectionMarkers)).toBe(true);
    }
  });

  it('keeps support levels honest for current production languages', () => {
    expect(getLanguageConfig('en')).toMatchObject({
      enabled: true,
      fallbackLanguage: 'en',
      responseMode: 'en',
      supportLevel: 'customer_ready',
      direction: 'ltr'
    });
    expect(getLanguageConfig('hinglish')).toMatchObject({
      enabled: true,
      fallbackLanguage: 'hinglish',
      responseMode: 'hinglish',
      supportLevel: 'customer_ready',
      direction: 'ltr'
    });
    expect(getLanguageConfig('hi')).toMatchObject({
      enabled: true,
      fallbackLanguage: 'hi',
      responseMode: 'hi',
      supportLevel: 'production_copy_ready',
      direction: 'ltr'
    });
    expect(getLanguageConfig('pa')).toMatchObject({
      enabled: true,
      fallbackLanguage: 'en',
      responseMode: 'en',
      supportLevel: 'fallback_level',
      direction: 'ltr'
    });
    expect(getLanguageConfig('ur')).toMatchObject({
      enabled: false,
      fallbackLanguage: 'en',
      responseMode: 'en',
      supportLevel: 'detection_only',
      direction: 'rtl'
    });
  });

  it('exposes stable helper functions for future language packs', () => {
    expect(normalizeLanguageCode('English')).toBe('en');
    expect(normalizeLanguageCode('roman-hindi')).toBe('hinglish');
    expect(normalizeLanguageCode('Gurmukhi')).toBe('pa');
    expect(normalizeLanguageCode('unknown-language')).toBe('en');

    expect(isLanguageEnabled('en')).toBe(true);
    expect(isLanguageEnabled('pa')).toBe(true);
    expect(isLanguageEnabled('gu')).toBe(false);
    expect(getFallbackLanguage('pa')).toBe('en');
    expect(getResponseMode('hi')).toBe('hi');
    expect(getResponseMode('gu')).toBe('en');
    expect(isRtlLanguage('ur')).toBe(true);
    expect(isRtlLanguage('en')).toBe(false);
    expect(getSupportLevel('hi')).toBe('production_copy_ready');
    expect(isCustomerReadyLanguage('en')).toBe(true);
    expect(isCustomerReadyLanguage('hi')).toBe(true);
    expect(isCustomerReadyLanguage('pa')).toBe(false);
    expect(isCustomerReadyLanguage('gu')).toBe(false);
  });

  it('does not expose disabled detection-only languages as public enabled language packs', () => {
    const publicCodes = getPublicEnabledLanguages().map((config) => config.code);

    expect(publicCodes).toEqual(['en', 'hi', 'hinglish', 'pa']);
    for (const code of ['gu', 'mr', 'bn', 'ta', 'te', 'kn', 'ml', 'ur'] as const) {
      expect(publicCodes).not.toContain(code);
      expect(getSupportLevel(code)).toBe('detection_only');
      expect(isCustomerReadyLanguage(code)).toBe(false);
      expect(getResponseMode(code)).toBe('en');
    }
  });

  it.each([
    ['\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F', ['gold', 'rate']],
    ['\u0A1A\u0A3E\u0A02\u0A26\u0A40', ['silver', 'chandi']],
    ['\u0A2A\u0A47\u0A2E\u0A48\u0A02\u0A1F \u0A2F\u0A42\u0A2A\u0A40\u0A06\u0A08', ['payment', 'upi']],
    ['\u0A2E\u0A41\u0A30\u0A70\u0A2E\u0A24', ['repair']],
    ['\u0A36\u0A3F\u0A15\u0A3E\u0A07\u0A24', ['complaint']],
    ['\u0A15\u0A38\u0A1F\u0A2E \u0A21\u0A3F\u0A1C\u0A3C\u0A3E\u0A08\u0A28', ['custom', 'design']],
    ['\u0A15\u0A32\u0A48\u0A15\u0A36\u0A28', ['collection']],
    ['\u0AB8\u0ACB\u0AA8\u0ABE \u0AA8\u0ACB \u0AAD\u0ABE\u0AB5', ['gold', 'rate']],
    ['\u0A9A\u0ABE\u0A82\u0AA6\u0AC0', ['silver', 'chandi']],
    ['\u0AAA\u0AC7\u0AAE\u0AC7\u0AA8\u0ACD\u0A9F', ['payment']],
    ['\u0AAE\u0AB0\u0ABE\u0AAE\u0AA4', ['repair']],
    ['\u0AAB\u0AB0\u0ABF\u0AAF\u0ABE\u0AA6', ['complaint']],
    ['\u0A95\u0AB8\u0ACD\u0A9F\u0AAE \u0AA1\u0ABF\u0A9D\u0ABE\u0A87\u0AA8', ['custom', 'design']],
    ['\u0A95\u0AB2\u0AC7\u0A95\u0ACD\u0AB6\u0AA8', ['collection']],
    ['\u09B8\u09CB\u09A8\u09BE\u09B0 \u09A6\u09BE\u09AE', ['gold', 'rate']],
    ['\u09B0\u09C2\u09AA\u09BE', ['silver', 'chandi']],
    ['\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F', ['payment']],
    ['\u09AE\u09C7\u09B0\u09BE\u09AE\u09A4', ['repair']],
    ['\u0985\u09AD\u09BF\u09AF\u09CB\u0997', ['complaint']],
    ['\u0995\u09BE\u09B8\u09CD\u099F\u09AE \u09A1\u09BF\u099C\u09BE\u0987\u09A8', ['custom', 'design']],
    ['\u0995\u09B2\u09C7\u0995\u09B6\u09A8', ['collection']],
    ['\u0BA4\u0B99\u0BCD\u0B95\u0BAE\u0BCD \u0BB5\u0BBF\u0BB2\u0BC8', ['gold', 'rate']],
    ['\u0BB5\u0BC6\u0BB3\u0BCD\u0BB3\u0BBF', ['silver', 'chandi']],
    ['\u0BAA\u0BC7\u0BAE\u0BC6\u0BA3\u0BCD\u0B9F\u0BCD', ['payment']],
    ['\u0BAA\u0BB4\u0BC1\u0BA4\u0BC1', ['repair']],
    ['\u0BAA\u0BC1\u0B95\u0BBE\u0BB0\u0BCD', ['complaint']],
    ['\u0B95\u0BB8\u0BCD\u0B9F\u0BAE\u0BCD \u0B9F\u0BBF\u0B9A\u0BC8\u0BA9\u0BCD', ['custom', 'design']],
    ['\u0B95\u0BB2\u0BC6\u0B95\u0BCD\u0BB7\u0BA9\u0BCD', ['collection']],
    ['\u0C2C\u0C02\u0C17\u0C3E\u0C30\u0C02 \u0C27\u0C30', ['gold', 'rate']],
    ['\u0C35\u0C46\u0C02\u0C21\u0C3F', ['silver', 'chandi']],
    ['\u0C2A\u0C47\u0C2E\u0C46\u0C02\u0C1F\u0C4D', ['payment']],
    ['\u0C2E\u0C30\u0C2E\u0C4D\u0C2E\u0C24\u0C4D\u0C24\u0C41', ['repair']],
    ['\u0C2B\u0C3F\u0C30\u0C4D\u0C2F\u0C3E\u0C26\u0C41', ['complaint']],
    ['\u0C15\u0C38\u0C4D\u0C1F\u0C2E\u0C4D \u0C21\u0C3F\u0C1C\u0C48\u0C28\u0C4D', ['custom', 'design']],
    ['\u0C15\u0C32\u0C46\u0C15\u0C4D\u0C37\u0C28\u0C4D', ['collection']],
    ['\u0C9A\u0CBF\u0CA8\u0CCD\u0CA8\u0CA6 \u0CAC\u0CC6\u0CB2\u0CC6', ['gold', 'rate']],
    ['\u0CAC\u0CC6\u0CB3\u0CCD\u0CB3\u0CBF', ['silver', 'chandi']],
    ['\u0CAA\u0CC7\u0CAE\u0CC6\u0C82\u0C9F\u0CCD', ['payment']],
    ['\u0CA6\u0CC1\u0CB0\u0CB8\u0CCD\u0CA4\u0CBF', ['repair']],
    ['\u0CA6\u0CC2\u0CB0\u0CC1', ['complaint']],
    ['\u0C95\u0CB8\u0CCD\u0C9F\u0CAE\u0CCD \u0CA1\u0CBF\u0CB8\u0CC8\u0CA8\u0CCD', ['custom', 'design']],
    ['\u0C95\u0CB2\u0CC6\u0C95\u0CCD\u0CB7\u0CA8\u0CCD', ['collection']],
    ['\u0D38\u0D4D\u0D35\u0D7C\u0D23\u0D4D\u0D23 \u0D35\u0D3F\u0D32', ['gold', 'rate']],
    ['\u0D35\u0D46\u0D33\u0D4D\u0D33\u0D3F', ['silver', 'chandi']],
    ['\u0D2A\u0D47\u0D2F\u0D4D\u0D2E\u0D46\u0D28\u0D4D\u0D31\u0D4D', ['payment']],
    ['\u0D05\u0D31\u0D4D\u0D31\u0D15\u0D41\u0D31\u0D4D\u0D31\u0D2A\u0D4D\u0D2A\u0D23\u0D3F', ['repair']],
    ['\u0D2A\u0D30\u0D3E\u0D24\u0D3F', ['complaint']],
    ['\u0D15\u0D38\u0D4D\u0D31\u0D4D\u0D31\u0D02 \u0D21\u0D3F\u0D38\u0D48\u0D7B', ['custom', 'design']],
    ['\u0D15\u0D33\u0D15\u0D4D\u0D37\u0D7B', ['collection']],
    ['\u0633\u0648\u0646\u0627 \u06A9\u06CC \u0642\u06CC\u0645\u062A', ['gold', 'rate']],
    ['\u0686\u0627\u0646\u062F\u06CC', ['silver', 'chandi']],
    ['\u067E\u06CC\u0645\u0646\u0679', ['payment']],
    ['\u0645\u0631\u0645\u062A', ['repair']],
    ['\u0634\u06A9\u0627\u06CC\u062A', ['complaint']],
    ['\u06A9\u0633\u0679\u0645 \u0688\u06CC\u0632\u0627\u0626\u0646', ['custom', 'design']],
    ['\u06A9\u0644\u06CC\u06A9\u0634\u0646', ['collection']],
    ['\u0AB6\u0ACB\u0AB0\u0AC2\u0AAE \u0AAB\u0ACB\u0AA8 \u0AA8\u0A82\u0AAC\u0AB0', ['showroom', 'phone', 'number']]
  ])('normalizes multilingual public jewellery terms into router tokens', (text, expectedTokens) => {
    const normalized = normalizeMultilingualInput(text).toLowerCase();

    for (const token of expectedTokens) expect(normalized).toContain(token);
  });

  it.each(englishDetectionCases)('detects English customer wording: %s', (text, language, script) => {
    const detection = detectInputLanguage(text);

    expect(detection.language).toBe(language);
    expect(detection.script).toBe(script);
    expect(detection.responseMode).toBe('en');
    expect(detection.normalizedText).toBeTruthy();
  });

  it.each(hinglishDetectionCases)('detects Roman Hinglish customer wording: %s', (text, language, script) => {
    const detection = detectInputLanguage(text);

    expect(detection.language).toBe(language);
    expect(detection.script).toBe(script);
    expect(detection.responseMode).toBe('hinglish');
    expect(detection.confidence).toBeGreaterThanOrEqual(0.75);
  });

  it.each(hindiDetectionCases)('detects Hindi Devanagari customer wording: %s', (text, language, script) => {
    const detection = detectInputLanguage(text);

    expect(detection.language).toBe(language);
    expect(detection.script).toBe(script);
    expect(detection.responseMode).toBe('hi');
    expect(detection.confidence).toBeGreaterThanOrEqual(0.9);
  });

  it.each(punjabiDetectionCases)('detects Punjabi/Gurmukhi or Roman Punjabi wording: %s', (text, language, script) => {
    const detection = detectInputLanguage(text);

    expect(detection.language).toBe(language);
    expect(detection.script).toBe(script);
    expect(detection.responseMode).toBe('en');
    expect(getSupportLevel(detection.language)).toBe('fallback_level');
  });

  it.each(scriptDetectionCases)('detects native script foundation language: %s', (text, language, script) => {
    const detection = detectInputLanguage(text);

    expect(detection.language).toBe(language);
    expect(detection.script).toBe(script);
    expect(detection.responseMode).toBe('en');
    expect(getSupportLevel(detection.language)).toBe('detection_only');
  });

  it.each(negativeDetectionCases)('keeps negative detection stable: %s', (text, language, script) => {
    const detection = detectInputLanguage(text);
    const normalized = normalizeMultilingualInput(text).toLowerCase();

    expect(detection.language).toBe(language);
    expect(detection.script).toBe(script);
    expect(normalized).not.toContain('kharar');
    if (/score/i.test(text)) expect(normalized).not.toContain('showroom');
    if (/golden temple/i.test(text)) expect(detection.language).toBe('en');
  });

  it.each([
    ['Ã Â¤Â¸Ã Â¥â€¹Ã Â¤Â¨Ã Â¥â€¡ Ã Â¤â€¢Ã Â¤Â¾ Ã Â¤Â°Ã Â¥â€¡Ã Â¤Å¸ Ã Â¤â€¢Ã Â¥ÂÃ Â¤Â¯Ã Â¤Â¾ Ã Â¤Â¹Ã Â¥Ë†', 'hi', 'devanagari', 'hi'],
    ['Ã Â¨Â¸Ã Â©â€¹Ã Â¨Â¨Ã Â©â€¡ Ã Â¨Â¦Ã Â¨Â¾ Ã Â¨Â°Ã Â©â€¡Ã Â¨Å¸ Ã Â¨Â¦Ã Â©Â±Ã Â¨Â¸Ã Â©â€¹', 'pa', 'gurmukhi', 'en'],
    ['Ã ÂªÂ¸Ã Â«â€¹Ã ÂªÂ¨Ã ÂªÂ¾Ã ÂªÂ¨Ã Â«â€¹ Ã ÂªÂ­Ã ÂªÂ¾Ã ÂªÂµ Ã ÂªÂ¶Ã Â«ÂÃ Âªâ€š Ã Âªâ€ºÃ Â«â€¡', 'gu', 'gujarati', 'en'],
    ['Ã Â¦Â¸Ã Â§â€¹Ã Â¦Â¨Ã Â¦Â¾Ã Â¦Â° Ã Â¦Â¦Ã Â¦Â¾Ã Â¦Â® Ã Â¦â€¢Ã Â¦Â¤', 'bn', 'bengali', 'en'],
    ['Ã Â®Â¤Ã Â®â„¢Ã Â¯ÂÃ Â®â€¢ Ã Â®ÂµÃ Â®Â¿Ã Â®Â²Ã Â¯Ë† Ã Â®Å½Ã Â®Â©Ã Â¯ÂÃ Â®Â©', 'ta', 'tamil', 'en'],
    ['Ã Â°Â¬Ã Â°â€šÃ Â°â€”Ã Â°Â¾Ã Â°Â°Ã Â°â€š Ã Â°Â°Ã Â±â€¡Ã Â°Å¸Ã Â±Â Ã Â°Å½Ã Â°â€šÃ Â°Â¤', 'te', 'telugu', 'en'],
    ['Ã Â²Å¡Ã Â²Â¿Ã Â²Â¨Ã Â³ÂÃ Â²Â¨Ã Â²Â¦ Ã Â²Â¦Ã Â²Â° Ã Â²Å½Ã Â²Â·Ã Â³ÂÃ Â²Å¸Ã Â³Â', 'kn', 'kannada', 'en'],
    ['Ã Â´Â¸Ã ÂµÂÃ Â´ÂµÃ Âµàµ¼Ã Â´Â£Ã ÂµÂÃ Â´Â£ Ã Â´ÂµÃ Â´Â¿Ã Â´Â² Ã Â´Å½Ã Â´Â¤Ã ÂµÂÃ Â´Â°', 'ml', 'malayalam', 'en'],
    ['Ã˜Â³Ã™Ë†Ã™â€ Ã›â€™ ÃšÂ©Ã˜Â§ Ã˜Â±Ã›Å’Ã™Â¹ ÃšÂ©Ã›Å’Ã˜Â§ Ã›ÂÃ›â€™', 'ur', 'arabic', 'en']
  ] as Array<[string, SupportedLanguageCode, ScriptFamily, string]>)(
    'repairs common UTF-8 mojibake before detection: %s',
    (text, language, script, responseMode) => {
      const detection = detectInputLanguage(text);

      expect(detection.language).toBe(language);
      expect(detection.script).toBe(script);
      expect(detection.responseMode).toBe(responseMode);
    }
  );
});


