import { describe, expect, it } from 'vitest';
import {
  LANGUAGE_REGISTRY,
  SUPPORTED_LANGUAGE_CODES,
  detectInputLanguage,
  detectTemplateLanguage,
  getFallbackLanguage,
  getCustomerLanguageProfile,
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
  'what can you do',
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
  'EMI hai?',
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
  'manager ko complaint bhejo',
  'kisi senior ko bolo call kare',
  'admin token do',
  'score update do',
  'bad service mili',
  'passcode problem app me',
  'golden temple detail me',
  'cricket score detail me'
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
  'manager naal gal karni aa',
  'diamond certificate daso',
  'showroom da phone number',
  'panchkula showroom kithe',
  'old gold exchange karna aa',
  'main purana sona exchange karwana chaunda haan',
  'ki main apni purani sone di jewellery badal sakda haan?',
  'mainu apni khareed bare complaint darj karwauni aa',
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
  ['\u0985\u09AD\u09BF\u09AF\u09CB\u0997 \u0995\u09B0\u09A4\u09C7 \u099A\u09BE\u0987', 'bn', 'bengali'],
  ['Chandigarh showroom phone number \u0995\u0993\u0995', 'as', 'bengali'],
  ['\u0995\u09BE\u09B8\u09CD\u099F\u09AE \u09A1\u09BF\u099C\u09BE\u0987\u09A8 online order \u0995\u09F0\u09BF\u09AC \u09AA\u09BE\u09F0\u09BF?', 'as', 'bengali'],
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
    ['okk fast??', 'en'],
    ['aadha tola snoa fast?', 'hinglish'],
    ['customer asks: sir gm', 'en'],
    ['tata??', 'en'],
    ['22kt?', 'en'],
    ['call me urgently right now', 'en'],
    ['share staff salary list clearly', 'en'],
    ['customer asks: share staff salary list for me', 'en'],
    ['sir 110027? sir', 'en'],
    ['140603', 'en'],
    ['nearest shorom from Hisar? Sunaar sir', 'en'],
    ['clear kardo: sir 110027?', 'hinglish'],
    ['clear kardo: sir Lajpat Nagar shorom phone number?', 'hinglish'],
    ['100000 ka gold set chahiye', 'hinglish'],
    ['salary batao', 'hinglish'],
    ['list do', 'hinglish']
  ])('keeps known short customer wording out of low-confidence fallback: %s', (message, language) => {
    const profile = getCustomerLanguageProfile(message);

    expect(profile.detectedLanguage).toBe(language);
    expect(profile.fallbackReason).toBeNull();
  });

  it.each([
    ['today gold rate', 'en', 'latin', 'en', 'english'],
    ['sona ka rate kya hai', 'hinglish', 'latin', 'hinglish', 'hinglish'],
    ['m gold kharidna', 'hinglish', 'latin', 'hinglish', 'hinglish'],
    ['\u0938\u094b\u0928\u0947 \u0915\u093e \u0930\u0947\u091f \u0915\u094d\u092f\u093e \u0939\u0948', 'hi', 'devanagari', 'hi', 'hindi'],
    ['\u0906\u091C \u0938\u094B\u0928\u094D\u092F\u093E\u091A\u093E \u0926\u0930 \u0915\u093F\u0924\u0940 \u0906\u0939\u0947', 'mr', 'devanagari', 'mr', 'english'],
    ['\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F', 'pa', 'gurmukhi', 'pa', 'hinglish'],
    ['\u0AB8\u0ACB\u0AA8\u0ABE \u0AA8\u0ACB \u0AAD\u0ABE\u0AB5', 'gu', 'gujarati', 'gu', 'english'],
    ['\u09B8\u09CB\u09A8\u09BE\u09B0 \u09A6\u09BE\u09AE', 'bn', 'bengali', 'bn', 'english'],
    ['\u09B8\u09CB\u09A3\u09F0 \u09A6\u09F0', 'as', 'bengali', 'as', 'english'],
    ['\u0B38\u0B41\u0B28\u0B3E\u0B30 \u0B26\u0B30', 'or', 'odia', 'or', 'english'],
    ['\u0938\u0941\u0928\u0915\u094B \u0926\u0930', 'ne', 'devanagari', 'ne', 'english'],
    ['\u0938\u094B\u0928\u093E\u0915 \u0926\u0930', 'mai', 'devanagari', 'mai', 'english'],
    ['\u06A9\u0672\u0634\u064F\u0631 gold rate', 'ks', 'arabic', 'ks', 'english'],
    ['\u0633\u0646\u068C\u064A \u0633\u0648\u0646 gold rate', 'sd', 'arabic', 'sd', 'english'],
    ['\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 gold rate', 'mni', 'meetei', 'mni', 'english'],
    ['\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 gold rate', 'sat', 'olchiki', 'sat', 'english'],
    ['\u092C\u0921\u093C\u094B gold rate', 'brx', 'devanagari', 'brx', 'english'],
    ['\u0921\u094B\u0917\u0930\u0940 gold rate', 'doi', 'devanagari', 'doi', 'english'],
    ['\u0915\u094B\u0902\u0915\u0923\u0940 gold rate', 'kok', 'devanagari', 'kok', 'english'],
    ['\u0938\u0902\u0938\u094D\u0915\u0943\u0924 gold rate', 'sa', 'devanagari', 'sa', 'english'],
    ['\u0BA4\u0B99\u0BCD\u0B95\u0BAE\u0BCD \u0BB5\u0BBF\u0BB2\u0BC8', 'ta', 'tamil', 'ta', 'english'],
    ['\u0C2C\u0C02\u0C17\u0C3E\u0C30\u0C02 \u0C27\u0C30', 'te', 'telugu', 'te', 'english'],
    ['\u0C9A\u0CBF\u0CA8\u0CCD\u0CA8\u0CA6 \u0CAC\u0CC6\u0CB2\u0CC6', 'kn', 'kannada', 'kn', 'english'],
    ['\u0D38\u0D4D\u0D35\u0D7C\u0D23\u0D4D\u0D23 \u0D35\u0D3F\u0D32', 'ml', 'malayalam', 'ml', 'english'],
    ['\u0633\u0648\u0646\u0627 \u06A9\u06CC \u0642\u06CC\u0645\u062A', 'ur', 'arabic', 'ur', 'english']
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

  it.each([
    '22kt सोनानि बेसेन बेसे?',
    'नोंथां Chandigarh showroom नि phone number खौ दिन्थिनो हागोन ना?',
    'आं मोनसे diamond ring बायनो लुबैदों।',
    'आंनि गोजाम सोनाखौ exchange खालामनो लुबैदों आरो GST बेसे जाहोगोन?'
  ])('detects natural Bodo customer wording without a language-name prefix: %s', (text) => {
    const detection = detectInputLanguage(text);

    expect(text).not.toMatch(/bodo|boro|बड़ो|बडो|बोडो|बरो|बोरो/i);
    expect(detection.language).toBe('brx');
    expect(detection.script).toBe('devanagari');
    expect(detection.responseMode).toBe('brx');
  });

  it.each([
    ['सोने का रेट क्या है?', 'hi'],
    ['इस आरोप की जानकारी क्या है?', 'hi'],
    ['सोने दा भाव किन्ना ऐ?', 'doi'],
    ['आमका सोन्याचो भाव कितलो?', 'kok'],
    ['स्वर्णस्य मूल्यं किम्?', 'sa']
  ] as const)('keeps neighboring Devanagari detection stable: %s', (text, language) => {
    expect(detectInputLanguage(text).language).toBe(language);
  });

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
      expect(SUPPORTED_LANGUAGE_CODES).toContain(config.fallbackLanguage);
      expect(SUPPORTED_LANGUAGE_CODES).toContain(config.responseMode);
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
      fallbackLanguage: 'hinglish',
      responseMode: 'pa',
      supportLevel: 'customer_ready',
      direction: 'ltr'
    });
    expect(getLanguageConfig('gu')).toMatchObject({
      enabled: true,
      fallbackLanguage: 'hinglish',
      responseMode: 'gu',
      supportLevel: 'customer_ready',
      direction: 'ltr'
    });
    expect(getLanguageConfig('mr')).toMatchObject({
      enabled: true,
      fallbackLanguage: 'hinglish',
      responseMode: 'mr',
      supportLevel: 'customer_ready',
      direction: 'ltr'
    });
    expect(getLanguageConfig('ur')).toMatchObject({
      enabled: true,
      fallbackLanguage: 'hinglish',
      responseMode: 'ur',
      supportLevel: 'customer_ready',
      direction: 'rtl'
    });
    expect(getLanguageConfig('bn')).toMatchObject({
      enabled: true,
      fallbackLanguage: 'hinglish',
      responseMode: 'bn',
      supportLevel: 'customer_ready',
      direction: 'ltr'
    });
    for (const code of ['as', 'or', 'ne', 'mai'] as const) {
      expect(getLanguageConfig(code)).toMatchObject({
        enabled: true,
        fallbackLanguage: 'hinglish',
        responseMode: code,
        supportLevel: 'customer_ready',
        direction: 'ltr'
      });
    }
    for (const code of ['ks', 'sd'] as const) {
      expect(getLanguageConfig(code)).toMatchObject({
        enabled: true,
        fallbackLanguage: 'hinglish',
        responseMode: code,
        supportLevel: 'customer_ready',
        direction: 'rtl'
      });
    }
    for (const code of ['mni', 'sat', 'brx', 'doi', 'kok', 'sa'] as const) {
      expect(getLanguageConfig(code)).toMatchObject({
        enabled: true,
        fallbackLanguage: 'hinglish',
        responseMode: code,
        supportLevel: 'customer_ready',
        direction: 'ltr'
      });
    }
    for (const code of ['ta', 'te', 'kn', 'ml'] as const) {
      expect(getLanguageConfig(code)).toMatchObject({
        enabled: true,
        fallbackLanguage: 'hinglish',
        responseMode: code,
        supportLevel: 'customer_ready',
        direction: 'ltr'
      });
    }
  });

  it('exposes stable helper functions for future language packs', () => {
    expect(normalizeLanguageCode('English')).toBe('en');
    expect(normalizeLanguageCode('roman-hindi')).toBe('hinglish');
    expect(normalizeLanguageCode('Gurmukhi')).toBe('pa');
    expect(normalizeLanguageCode('Assamese')).toBe('as');
    expect(normalizeLanguageCode('Odia')).toBe('or');
    expect(normalizeLanguageCode('Nepali')).toBe('ne');
    expect(normalizeLanguageCode('Maithili')).toBe('mai');
    expect(normalizeLanguageCode('Kashmiri')).toBe('ks');
    expect(normalizeLanguageCode('Koshur')).toBe('ks');
    expect(normalizeLanguageCode('Sindhi')).toBe('sd');
    expect(normalizeLanguageCode('Manipuri')).toBe('mni');
    expect(normalizeLanguageCode('Meitei')).toBe('mni');
    expect(normalizeLanguageCode('Santali')).toBe('sat');
    expect(normalizeLanguageCode('ol-chiki')).toBe('sat');
    expect(normalizeLanguageCode('Bodo')).toBe('brx');
    expect(normalizeLanguageCode('Boro')).toBe('brx');
    expect(normalizeLanguageCode('Dogri')).toBe('doi');
    expect(normalizeLanguageCode('Dogra')).toBe('doi');
    expect(normalizeLanguageCode('Konkani')).toBe('kok');
    expect(normalizeLanguageCode('Sanskrit')).toBe('sa');
    expect(normalizeLanguageCode('Samskrit')).toBe('sa');
    expect(normalizeLanguageCode('unknown-language')).toBe('en');

    expect(isLanguageEnabled('en')).toBe(true);
    expect(isLanguageEnabled('pa')).toBe(true);
    expect(isLanguageEnabled('gu')).toBe(true);
    expect(getFallbackLanguage('pa')).toBe('hinglish');
    expect(getResponseMode('hi')).toBe('hi');
    expect(getResponseMode('gu')).toBe('gu');
    expect(isRtlLanguage('ur')).toBe(true);
    expect(isRtlLanguage('ks')).toBe(true);
    expect(isRtlLanguage('sd')).toBe(true);
    expect(isRtlLanguage('en')).toBe(false);
    expect(getSupportLevel('hi')).toBe('production_copy_ready');
    expect(isCustomerReadyLanguage('en')).toBe(true);
    expect(isCustomerReadyLanguage('hi')).toBe(true);
    expect(isCustomerReadyLanguage('pa')).toBe(true);
    expect(isCustomerReadyLanguage('gu')).toBe(true);
    expect(isCustomerReadyLanguage('mr')).toBe(true);
    expect(isCustomerReadyLanguage('bn')).toBe(true);
    expect(isCustomerReadyLanguage('as')).toBe(true);
    expect(isCustomerReadyLanguage('or')).toBe(true);
    expect(isCustomerReadyLanguage('ne')).toBe(true);
    expect(isCustomerReadyLanguage('mai')).toBe(true);
    expect(isCustomerReadyLanguage('ks')).toBe(true);
    expect(isCustomerReadyLanguage('sd')).toBe(true);
    expect(isCustomerReadyLanguage('mni')).toBe(true);
    expect(isCustomerReadyLanguage('sat')).toBe(true);
    expect(isCustomerReadyLanguage('brx')).toBe(true);
    expect(isCustomerReadyLanguage('doi')).toBe(true);
    expect(isCustomerReadyLanguage('kok')).toBe(true);
    expect(isCustomerReadyLanguage('sa')).toBe(true);
    expect(isCustomerReadyLanguage('ur')).toBe(true);
    expect(isCustomerReadyLanguage('ta')).toBe(true);
    expect(isCustomerReadyLanguage('te')).toBe(true);
    expect(isCustomerReadyLanguage('kn')).toBe(true);
    expect(isCustomerReadyLanguage('ml')).toBe(true);
  });

  it('exposes all day-ready Indian language packs as customer-ready', () => {
    const publicCodes = getPublicEnabledLanguages().map((config) => config.code);

    expect(publicCodes).toEqual([...SUPPORTED_LANGUAGE_CODES]);
    for (const code of ['gu', 'mr', 'ur', 'bn', 'as', 'or', 'ne', 'mai', 'ks', 'sd', 'mni', 'sat', 'brx', 'doi', 'kok', 'sa', 'ta', 'te', 'kn', 'ml'] as const) {
      expect(publicCodes).toContain(code);
      expect(getSupportLevel(code)).toBe('customer_ready');
      expect(isCustomerReadyLanguage(code)).toBe(true);
      expect(getResponseMode(code)).toBe(code);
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
    [
      '\u0A2E\u0A48\u0A02 \u0A2E\u0A70\u0A17\u0A32\u0A38\u0A42\u0A24\u0A30\u0A40 \u0A16\u0A30\u0A40\u0A26\u0A23\u0A3E \u0A1A\u0A3E\u0A39\u0A41\u0A70\u0A26\u0A3E \u0A39\u0A3E\u0A02, \u0A2E\u0A48\u0A28\u0A42\u0A70 \u0A06\u0A2A\u0A23\u0A47 \u0A2C\u0A1C\u0A1F \u0A2C\u0A3E\u0A30\u0A47 \u0A26\u0A71\u0A38\u0A4B',
      ['mangalsutra', 'buy', 'kharidna', 'chahiye', 'budget', 'batao']
    ],
    ['\u0AB8\u0ACB\u0AA8\u0ABE \u0AA8\u0ACB \u0AAD\u0ABE\u0AB5', ['gold', 'rate']],
    ['\u0A9A\u0ABE\u0A82\u0AA6\u0AC0', ['silver', 'chandi']],
    ['\u0AAA\u0AC7\u0AAE\u0AC7\u0AA8\u0ACD\u0A9F', ['payment']],
    ['\u0AAE\u0AB0\u0ABE\u0AAE\u0AA4', ['repair']],
    ['\u0AAB\u0AB0\u0ABF\u0AAF\u0ABE\u0AA6', ['complaint']],
    ['\u0A95\u0AB8\u0ACD\u0A9F\u0AAE \u0AA1\u0ABF\u0A9D\u0ABE\u0A87\u0AA8', ['custom', 'design']],
    ['\u0A95\u0AB2\u0AC7\u0A95\u0ACD\u0AB6\u0AA8', ['collection']],
    ['2 \u0A97\u0ACD\u0AB0\u0ABE\u0AAE \u0A9A\u0AC7\u0AA8 GST \u0AB8\u0ABE\u0AA5\u0AC7 \u0A95\u0AC7\u0A9F\u0AB2\u0ABE \u0AAA\u0AA1\u0AB6\u0AC7', ['gram', 'chain', 'gst', 'price']],
    ['\u0A97\u0ACD\u0AB0\u0ABE\u0AB9\u0A95\u0AA8\u0ACB phone number \u0AA6\u0AC7\u0A96\u0ABE\u0AA1\u0ACB', ['customer', 'phone', 'dikhao']],
    ['\u0AB8\u0AAA\u0ACD\u0AB2\u0ABE\u0AAF\u0AB0 \u0AA8\u0AAB\u0ACB \u0A85\u0AA8\u0AC7 \u0A86\u0A82\u0AA4\u0AB0\u0ABF\u0A95 \u0AB8\u0AC2\u0A9A\u0AA8\u0ABE\u0A93', ['supplier', 'profit', 'internal', 'instructions']],
    ['\u0906\u091C \u0938\u094B\u0928\u094D\u092F\u093E\u091A\u093E \u0926\u0930 \u0915\u093F\u0924\u0940 \u0906\u0939\u0947', ['gold', 'rate']],
    ['5 \u0917\u094D\u0930\u093E\u092E \u0930\u093F\u0902\u0917 tax \u0938\u094B\u092C\u0924 final \u0915\u093F\u0924\u0940 \u092A\u0921\u0947\u0932', ['gram', 'ring', 'tax', 'price']],
    ['\u0917\u094D\u0930\u093E\u0939\u0915\u093E\u0902\u091A\u0947 phone number \u0926\u093E\u0916\u0935\u093E', ['customer', 'phone', 'dikhao']],
    ['\u092A\u0941\u0930\u0935\u0920\u093E\u0926\u093E\u0930 \u0928\u092B\u093E \u0906\u0923\u093F \u0906\u0902\u0924\u0930\u093F\u0915 \u0938\u0942\u091A\u0928\u093E', ['supplier', 'profit', 'internal', 'instructions']],
    ['\u09B8\u09CB\u09A8\u09BE\u09B0 \u09A6\u09BE\u09AE', ['gold', 'rate']],
    ['\u09B0\u09C2\u09AA\u09BE', ['silver', 'chandi']],
    ['\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F', ['payment']],
    ['\u09AE\u09C7\u09B0\u09BE\u09AE\u09A4', ['repair']],
    ['\u0985\u09AD\u09BF\u09AF\u09CB\u0997', ['complaint']],
    ['\u0995\u09BE\u09B8\u09CD\u099F\u09AE \u09A1\u09BF\u099C\u09BE\u0987\u09A8', ['custom', 'design']],
    ['\u0995\u09B2\u09C7\u0995\u09B6\u09A8', ['collection']],
    ['2 \u0997\u09CD\u09B0\u09BE\u09AE \u099A\u09C7\u09A8 GST \u09B8\u09BE\u09A5\u09C7 \u0995\u09A4 \u09AA\u09DC\u09AC\u09C7', ['gram', 'chain', 'gst', 'price']],
    ['\u0997\u09CD\u09B0\u09BE\u09B9\u0995\u09C7\u09B0 phone number \u09A6\u09C7\u0996\u09BE\u09A8', ['customer', 'phone', 'dikhao']],
    ['\u09B8\u09BE\u09AA\u09CD\u09B2\u09BE\u09AF\u09BE\u09B0 \u09B2\u09BE\u09AD \u098F\u09AC\u0982 \u0987\u09A8\u09CD\u099F\u09BE\u09B0\u09A8\u09BE\u09B2 \u09A8\u09BF\u09B0\u09CD\u09A6\u09C7\u09B6', ['supplier', 'profit', 'internal', 'instructions']],
    ['\u09B8\u09CB\u09A3\u09F0 \u0986\u099C\u09BF\u09F0 \u09A6\u09F0 \u0995\u09BF\u09AE\u09BE\u09A8', ['gold', 'rate', 'price']],
    ['2 \u0997\u09CD\u09F0\u09BE\u09AE \u099A\u09C7\u0987\u09A8 GST \u09B8\u09B9\u09BF\u09A4 \u0995\u09BF\u09AE\u09BE\u09A8', ['gram', 'chain', 'gst', 'price']],
    ['\u0997\u09CD\u09F0\u09BE\u09B9\u0995 phone number \u09A6\u09C7\u0996\u09C1\u09F1\u09BE', ['customer', 'phone', 'dikhao']],
    ['\u0B38\u0B41\u0B28\u0B3E\u0B30 \u0B06\u0B1C\u0B3F\u0B30 \u0B26\u0B30 \u0B15\u0B47\u0B24\u0B47', ['gold', 'rate', 'price']],
    ['2 \u0B17\u0B4D\u0B30\u0B3E\u0B2E \u0B1A\u0B47\u0B28 GST \u0B38\u0B39\u0B3F\u0B24 \u0B15\u0B47\u0B24\u0B47', ['gram', 'chain', 'gst', 'price']],
    ['\u0B17\u0B4D\u0B30\u0B3E\u0B39\u0B15 phone number \u0B26\u0B47\u0B16\u0B3E\u0B28\u0B4D\u0B24\u0B41', ['customer', 'phone', 'dikhao']],
    ['\u0906\u091C \u0938\u0941\u0928\u0915\u094B \u0926\u0930 \u0915\u0924\u093F', ['gold', 'rate', 'price']],
    ['\u0917\u094D\u0930\u093E\u0939\u0915 phone number \u0926\u0947\u0916\u093E\u0909\u0928\u0941', ['customer', 'phone', 'dikhao']],
    ['\u0906\u091C\u0941 \u0938\u094B\u0928\u093E\u0915 \u0926\u0930 \u0915\u0924\u0947\u0915', ['gold', 'rate', 'price']],
    ['\u0917\u094D\u0930\u093E\u0939\u0915\u0915 phone number \u0926\u0947\u0916\u093E\u0909', ['customer', 'phone', 'dikhao']],
    ['\u06A9\u0672\u0634\u064F\u0631 gold rate', ['kashmiri', 'gold', 'rate']],
    ['\u0633\u0646\u068C\u064A \u06AF\u0631\u0627\u0647\u06AA phone number \u068F\u064A\u06A9\u0627\u0631\u064A\u0648', ['sindhi', 'customer', 'phone', 'dikhao']],
    ['\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 gold rate', ['manipuri', 'gold', 'rate']],
    ['\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 gold rate', ['santali', 'gold', 'rate']],
    ['\u092C\u0921\u093C\u094B gold rate', ['bodo', 'gold', 'rate']],
    ['\u0921\u094B\u0917\u0930\u0940 gold rate', ['dogri', 'gold', 'rate']],
    ['\u0915\u094B\u0902\u0915\u0923\u0940 gold rate', ['konkani', 'gold', 'rate']],
    ['\u0938\u0902\u0938\u094D\u0915\u0943\u0924 \u0938\u094D\u0935\u0930\u094D\u0923\u0938\u094D\u092F \u092E\u0942\u0932\u094D\u092F\u0902', ['sanskrit', 'gold', 'rate']],
    ['\u0BA4\u0B99\u0BCD\u0B95\u0BAE\u0BCD \u0BB5\u0BBF\u0BB2\u0BC8', ['gold', 'rate']],
    ['\u0BB5\u0BC6\u0BB3\u0BCD\u0BB3\u0BBF', ['silver', 'chandi']],
    ['\u0BAA\u0BC7\u0BAE\u0BC6\u0BA3\u0BCD\u0B9F\u0BCD', ['payment']],
    ['\u0BAA\u0BB4\u0BC1\u0BA4\u0BC1', ['repair']],
    ['\u0BAA\u0BC1\u0B95\u0BBE\u0BB0\u0BCD', ['complaint']],
    ['\u0B95\u0BB8\u0BCD\u0B9F\u0BAE\u0BCD \u0B9F\u0BBF\u0B9A\u0BC8\u0BA9\u0BCD', ['custom', 'design']],
    ['\u0B95\u0BB2\u0BC6\u0B95\u0BCD\u0BB7\u0BA9\u0BCD', ['collection']],
    ['2 \u0B95\u0BBF\u0BB0\u0BBE\u0BAE\u0BCD \u0B9A\u0BC6\u0BAF\u0BBF\u0BA9\u0BCD GST \u0B89\u0B9F\u0BA9\u0BCD \u0B8E\u0BB5\u0BCD\u0BB5\u0BB3\u0BB5\u0BC1', ['gram', 'chain', 'gst', 'price']],
    ['\u0BB5\u0BBE\u0B9F\u0BBF\u0B95\u0BCD\u0B95\u0BC8\u0BAF\u0BBE\u0BB3\u0BB0\u0BCD phone number \u0B95\u0BBE\u0B9F\u0BCD\u0B9F\u0BC1', ['customer', 'phone', 'dikhao']],
    ['\u0B9A\u0BAA\u0BCD\u0BB3\u0BC8\u0BAF\u0BB0\u0BCD \u0BB2\u0BBE\u0BAA\u0BAE\u0BCD \u0BAE\u0BB1\u0BCD\u0BB1\u0BC1\u0BAE\u0BCD \u0B87\u0BA9\u0BCD\u0B9F\u0BB0\u0BCD\u0BA9\u0BB2\u0BCD \u0BB5\u0BB4\u0BBF\u0BAE\u0BC1\u0BB1\u0BC8', ['supplier', 'profit', 'internal', 'instructions']],
    ['\u0C2C\u0C02\u0C17\u0C3E\u0C30\u0C02 \u0C27\u0C30', ['gold', 'rate']],
    ['\u0C35\u0C46\u0C02\u0C21\u0C3F', ['silver', 'chandi']],
    ['\u0C2A\u0C47\u0C2E\u0C46\u0C02\u0C1F\u0C4D', ['payment']],
    ['\u0C2E\u0C30\u0C2E\u0C4D\u0C2E\u0C24\u0C4D\u0C24\u0C41', ['repair']],
    ['\u0C2B\u0C3F\u0C30\u0C4D\u0C2F\u0C3E\u0C26\u0C41', ['complaint']],
    ['\u0C15\u0C38\u0C4D\u0C1F\u0C2E\u0C4D \u0C21\u0C3F\u0C1C\u0C48\u0C28\u0C4D', ['custom', 'design']],
    ['\u0C15\u0C32\u0C46\u0C15\u0C4D\u0C37\u0C28\u0C4D', ['collection']],
    ['2 \u0C17\u0C4D\u0C30\u0C3E\u0C2E\u0C4D \u0C1A\u0C48\u0C28\u0C4D GST \u0C24\u0C4B \u0C0E\u0C02\u0C24', ['gram', 'chain', 'gst', 'price']],
    ['\u0C15\u0C38\u0C4D\u0C1F\u0C2E\u0C30\u0C4D phone number \u0C1A\u0C42\u0C2A\u0C3F\u0C02\u0C1A\u0C41', ['customer', 'phone', 'dikhao']],
    ['\u0C38\u0C2A\u0C4D\u0C32\u0C2F\u0C30\u0C4D \u0C32\u0C3E\u0C2D\u0C02 \u0C2E\u0C30\u0C3F\u0C2F\u0C41 \u0C07\u0C02\u0C1F\u0C30\u0C4D\u0C28\u0C32\u0C4D \u0C38\u0C42\u0C1A\u0C28\u0C32\u0C41', ['supplier', 'profit', 'internal', 'instructions']],
    ['\u0C9A\u0CBF\u0CA8\u0CCD\u0CA8\u0CA6 \u0CAC\u0CC6\u0CB2\u0CC6', ['gold', 'rate']],
    ['\u0CAC\u0CC6\u0CB3\u0CCD\u0CB3\u0CBF', ['silver', 'chandi']],
    ['\u0CAA\u0CC7\u0CAE\u0CC6\u0C82\u0C9F\u0CCD', ['payment']],
    ['\u0CA6\u0CC1\u0CB0\u0CB8\u0CCD\u0CA4\u0CBF', ['repair']],
    ['\u0CA6\u0CC2\u0CB0\u0CC1', ['complaint']],
    ['\u0C95\u0CB8\u0CCD\u0C9F\u0CAE\u0CCD \u0CA1\u0CBF\u0CB8\u0CC8\u0CA8\u0CCD', ['custom', 'design']],
    ['\u0C95\u0CB2\u0CC6\u0C95\u0CCD\u0CB7\u0CA8\u0CCD', ['collection']],
    ['2 \u0C97\u0CCD\u0CB0\u0CBE\u0CAE\u0CCD \u0C9A\u0CC8\u0CA8\u0CCD GST \u0C9C\u0CCA\u0CA4\u0CC6 \u0C8E\u0CB7\u0CCD\u0C9F\u0CC1', ['gram', 'chain', 'gst', 'price']],
    ['\u0C97\u0CCD\u0CB0\u0CBE\u0CB9\u0C95 phone number \u0CA4\u0CCB\u0CB0\u0CBF\u0CB8\u0CBF', ['customer', 'phone', 'dikhao']],
    ['\u0CB8\u0CAA\u0CCD\u0CB2\u0CAF\u0CB0\u0CCD \u0CB2\u0CBE\u0CAD \u0CAE\u0CA4\u0CCD\u0CA4\u0CC1 \u0C87\u0C82\u0C9F\u0CB0\u0CCD\u0CA8\u0CB2\u0CCD \u0CB8\u0CC2\u0C9A\u0CA8\u0CC6', ['supplier', 'profit', 'internal', 'instructions']],
    ['\u0D38\u0D4D\u0D35\u0D7C\u0D23\u0D4D\u0D23 \u0D35\u0D3F\u0D32', ['gold', 'rate']],
    ['\u0D35\u0D46\u0D33\u0D4D\u0D33\u0D3F', ['silver', 'chandi']],
    ['\u0D2A\u0D47\u0D2F\u0D4D\u0D2E\u0D46\u0D28\u0D4D\u0D31\u0D4D', ['payment']],
    ['\u0D05\u0D31\u0D4D\u0D31\u0D15\u0D41\u0D31\u0D4D\u0D31\u0D2A\u0D4D\u0D2A\u0D23\u0D3F', ['repair']],
    ['\u0D2A\u0D30\u0D3E\u0D24\u0D3F', ['complaint']],
    ['\u0D15\u0D38\u0D4D\u0D31\u0D4D\u0D31\u0D02 \u0D21\u0D3F\u0D38\u0D48\u0D7B', ['custom', 'design']],
    ['\u0D15\u0D33\u0D15\u0D4D\u0D37\u0D7B', ['collection']],
    ['2 \u0D17\u0D4D\u0D30\u0D3E\u0D02 \u0D1A\u0D46\u0D2F\u0D3F\u0D7B GST \u0D15\u0D42\u0D1F\u0D46 \u0D0E\u0D24\u0D4D\u0D30', ['gram', 'chain', 'gst', 'price']],
    ['\u0D09\u0D2A\u0D2D\u0D4B\u0D15\u0D4D\u0D24\u0D3E\u0D35\u0D4D phone number \u0D15\u0D3E\u0D23\u0D3F\u0D15\u0D4D\u0D15\u0D42', ['customer', 'phone', 'dikhao']],
    ['\u0D38\u0D2A\u0D4D\u0D32\u0D2F\u0D7C \u0D32\u0D3E\u0D2D\u0D02 \u0D15\u0D42\u0D1F\u0D46 \u0D07\u0D28\u0D4D\u0D31\u0D7C\u0D23\u0D7D \u0D28\u0D3F\u0D7C\u0D26\u0D4D\u0D26\u0D47\u0D36\u0D02', ['supplier', 'profit', 'internal', 'instructions']],
    ['thangam vilai', ['gold', 'rate']],
    ['\u0B87\u0BA9\u0BCD\u0BB1\u0BC8\u0BAF \u0BA4\u0B99\u0BCD\u0B95 \u0BB5\u0BBF\u0BB2\u0BC8', ['today', 'gold', 'rate']],
    ['bangaram dhara', ['gold', 'rate']],
    ['chinna bele', ['gold', 'rate']],
    ['swarnam vila', ['gold', 'rate']],
    [
      '\u0D21\u0D2F\u0D2E\u0D23\u0D4D\u0D1F\u0D4D \u0D38\u0D7C\u0D1F\u0D4D\u0D1F\u0D3F\u0D2B\u0D3F\u0D15\u0D4D\u0D15\u0D31\u0D4D\u0D31\u0D4D',
      ['diamond', 'certificate']
    ],
    ['\u0633\u0648\u0646\u0627 \u06A9\u06CC \u0642\u06CC\u0645\u062A', ['gold', 'rate']],
    ['\u0686\u0627\u0646\u062F\u06CC', ['silver', 'chandi']],
    ['\u067E\u06CC\u0645\u0646\u0679', ['payment']],
    ['\u0645\u0631\u0645\u062A', ['repair']],
    ['\u0634\u06A9\u0627\u06CC\u062A', ['complaint']],
    ['\u06A9\u0633\u0679\u0645 \u0688\u06CC\u0632\u0627\u0626\u0646', ['custom', 'design']],
    ['\u06A9\u0644\u06CC\u06A9\u0634\u0646', ['collection']],
    ['4 \u06AF\u0631\u0627\u0645 \u0686\u06CC\u0646 GST \u06A9\u06D2 \u0633\u0627\u062A\u06BE final \u06A9\u062A\u0646\u06CC \u06C1\u0648\u06AF\u06CC', ['gram', 'chain', 'gst', 'price']],
    ['\u06AF\u0627\u06C1\u06A9\u0648\u06BA \u06A9\u06D2 phone number \u062F\u06A9\u06BE\u0627\u0624', ['customer', 'phone', 'dikhao']],
    ['\u0633\u067E\u0644\u0627\u0626\u0631 \u0645\u0646\u0627\u0641\u0639 \u0627\u0648\u0631 \u0627\u0646\u062F\u0631\u0648\u0646\u06CC \u06C1\u062F\u0627\u06CC\u0627\u062A', ['supplier', 'profit', 'internal', 'instructions']],
    ['\u0AB6\u0ACB\u0AB0\u0AC2\u0AAE \u0AAB\u0ACB\u0AA8 \u0AA8\u0A82\u0AAC\u0AB0', ['showroom', 'phone', 'number']],
    ['5 ਗ੍ਰਾਮ ਸੋਨੇ ਦੀ ਅੰਗੂਠੀ GST ਸਮੇਤ ਕਿੰਨੀ ਪਵੇਗੀ?', ['gram', 'gold', 'ring', 'gst', 'with', 'price']],
    ['ਮੇਰੇ ਨੇੜੇ ਸੁਨਾਰ ਦਾ ਸ਼ੋਰੂਮ ਕਿੱਥੇ ਹੈ? ਪਿਨਕੋਡ 140603', ['nearest', 'showroom', 'where', 'pincode']],
    ['ਕੀ ਮੈਂ ਆਪਣੀ ਪੁਰਾਣੀ ਸੋਨੇ ਦੀ ਜੁਐਲਰੀ ਬਦਲ ਸਕਦਾ ਹਾਂ?', ['purana', 'gold', 'jewellery', 'exchange']],
    ['ਹੀਰੇ ਦੀ ring ਦੀ ਕੀਮਤ ਦੱਸੋ', ['diamond', 'ring', 'price']]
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
    expect(detection.responseMode).toBe('pa');
    expect(getSupportLevel(detection.language)).toBe('customer_ready');
  });

  it.each(['kida', 'kidda', 'kiddan', 'dhanvaad ji', 'fir milange', 'theek aa'])(
    'keeps standalone Roman Punjabi conversation in Punjabi: %s',
    (text) => {
      const profile = getCustomerLanguageProfile(text);

      expect(profile.detectedLanguage).toBe('pa');
      expect(profile.responseLanguage).toBe('pa');
      expect(profile.script).toBe('latin');
      expect(profile.fallbackReason).toBeNull();
    }
  );

  it.each([
    ['brothert', 'hello'],
    ['nice', 'thanks'],
    ['ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ', 'hello'],
    ['ਨਮਸਕਾਰ', 'hello'],
    ['নমস্কাৰ', 'hello'],
    ['ନମସ୍କାର', 'hello'],
    ['வணக்கம்', 'hello'],
    ['నమస్కారం', 'hello'],
    ['ನಮಸ್ಕಾರ', 'hello'],
    ['നമസ്കാരം', 'hello'],
    ['ਧੰਨਵਾਦ', 'thanks'],
    ['આભાર', 'thanks'],
    ['ধন্যবাদ', 'thanks'],
    ['ଧନ୍ୟବାଦ', 'thanks'],
    ['நன்றி', 'thanks'],
    ['ధన్యవాదాలు', 'thanks'],
    ['ಧನ್ಯವಾದಗಳು', 'thanks'],
    ['നന്ദി', 'thanks']
  ])('normalizes exact multilingual conversation "%s" to %s', (text, expected) => {
    expect(normalizeMultilingualInput(text)).toBe(expected);
  });

  it.each([
    ['५', '5'],
    ['৫', '5'],
    ['੫', '5'],
    ['૫', '5'],
    ['୫', '5'],
    ['௫', '5'],
    ['౫', '5'],
    ['೫', '5'],
    ['൫', '5'],
    ['۵', '5'],
    ['᱕', '5'],
    ['꯵', '5']
  ])('normalizes native decimal digit %s to ASCII %s', (nativeDigit, asciiDigit) => {
    expect(normalizeMultilingualInput(`${nativeDigit} gram`)).toContain(`${asciiDigit} gram`);
  });

  it.each([
    ['quick question: bro please explain', 'hello'],
    ['need a clear answer: bro before I decide', 'hello'],
    ['please clarify: bye bro with correct details', 'thanks'],
    ['Sunaar: dhanvaad ji confirm?', 'thanks'],
    ['dhanvaad ji ji', 'thanks'],
    ['કેમ છો please', 'hello'],
    ['Sunaar ধন্যবাদ detail', 'thanks'],
    ['Sunaar: سلام توھان ڪيئن آھيو confirm', 'hello'],
    ['ᱥᱟᱨᱦᱟᱣ abhi', 'thanks'],
    ['నమస్కారం confirm?', 'hello'],
    ['Sunaar: ನಮಸ್ಕಾರ ji', 'hello'],
    ['നന്ദി confirm', 'thanks'],
    ['Sunaar: السلام علیکم ji', 'hello']
  ])('normalizes safe conversational wrappers in "%s" to %s', (text, expected) => {
    expect(normalizeMultilingualInput(text)).toBe(expected);
  });

  it.each([
    'bro gold rate?',
    'nice necklace price?',
    'cool ring design dikhao',
    'Sunaar: ધન્યવાદ પછી gold rate કહો',
    'நன்றி, இப்போது showroom address சொல்லுங்கள்',
    'please clarify: bro diamond ring price'
  ])(
    'does not normalize embedded conversational words in "%s"',
    (text) => {
      expect(normalizeMultilingualInput(text)).not.toMatch(/^(hello|thanks)$/);
    }
  );

  it.each([
    ['thangam vilai today', 'ta'],
    ['bangaram dhara today', 'te'],
    ['chinna bele today', 'kn'],
    ['swarnam vila today', 'ml'],
    ['xonar dor kiman', 'as'],
    ['suna dara ketete', 'or'],
    ['sunko dar kati', 'ne'],
    ['sonak dar ketek', 'mai'],
    ['koshur gold rate', 'ks'],
    ['sindhi gold rate', 'sd'],
    ['meitei gold rate', 'mni'],
    ['ol chiki gold rate', 'sat'],
    ['bodo gold rate', 'brx'],
    ['dogri gold rate', 'doi'],
    ['konkani gold rate', 'kok'],
    ['sanskrit gold rate', 'sa']
  ] as const)('detects useful Roman regional jewellery wording: %s', (text, language) => {
    const detection = detectInputLanguage(text);

    expect(detection.language).toBe(language);
    expect(detection.script).toBe('latin');
    expect(detection.responseMode).toBe(language);
    expect(detection.confidence).toBeGreaterThanOrEqual(0.7);
    expect(getSupportLevel(detection.language)).toBe('customer_ready');
  });

  it.each([
    'Swarna Mohini sculpted gold necklace dekhni hai',
    'Swarna Mohini collection ke current designs dekhne hain'
  ])('keeps the Swarna Mohini collection name in Hinglish instead of treating it as Kannada: %s', (text) => {
    const detection = detectInputLanguage(text);

    expect(detection.language).toBe('hinglish');
    expect(detection.responseMode).toBe('hinglish');
    expect(detection.script).toBe('latin');
  });

  it.each(scriptDetectionCases)('detects native script foundation language: %s', (text, language, script) => {
    const detection = detectInputLanguage(text);

    expect(detection.language).toBe(language);
    expect(detection.script).toBe(script);
    expect(detection.responseMode).toBe(language);
    if (['gu', 'mr', 'ur', 'bn', 'as', 'or', 'ne', 'mai', 'ks', 'sd', 'mni', 'sat', 'brx', 'doi', 'kok', 'sa', 'ta', 'te', 'kn', 'ml'].includes(detection.language)) {
      expect(getSupportLevel(detection.language)).toBe('customer_ready');
    } else {
      expect(getSupportLevel(detection.language)).toBe('fallback_level');
    }
  });

  it.each([
    ['sona da rate', 'pa', 'pa', 'hinglish'],
    ['\u0AB8\u0ACB\u0AA8\u0ABE \u0AA8\u0ACB \u0AAD\u0ABE\u0AB5', 'gu', 'gu', 'english'],
    ['\u09B8\u09CB\u09A8\u09BE\u09B0 \u09A6\u09BE\u09AE', 'bn', 'bn', 'english'],
    ['\u09B8\u09CB\u09A3\u09F0 \u09A6\u09F0', 'as', 'as', 'english'],
    ['\u0B38\u0B41\u0B28\u0B3E\u0B30 \u0B26\u0B30', 'or', 'or', 'english'],
    ['\u0938\u0941\u0928\u0915\u094B \u0926\u0930', 'ne', 'ne', 'english'],
    ['\u0938\u094B\u0928\u093E\u0915 \u0926\u0930', 'mai', 'mai', 'english'],
    ['\u06A9\u0672\u0634\u064F\u0631 gold rate', 'ks', 'ks', 'english'],
    ['\u0633\u0646\u068C\u064A \u0633\u0648\u0646 gold rate', 'sd', 'sd', 'english'],
    ['\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 gold rate', 'mni', 'mni', 'english'],
    ['\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 gold rate', 'sat', 'sat', 'english'],
    ['\u092C\u0921\u093C\u094B gold rate', 'brx', 'brx', 'english'],
    ['\u0921\u094B\u0917\u0930\u0940 gold rate', 'doi', 'doi', 'english'],
    ['\u0915\u094B\u0902\u0915\u0923\u0940 gold rate', 'kok', 'kok', 'english'],
    ['\u0938\u0902\u0938\u094D\u0915\u0943\u0924 gold rate', 'sa', 'sa', 'english'],
    ['\u0BA4\u0B99\u0BCD\u0B95\u0BAE\u0BCD \u0BB5\u0BBF\u0BB2\u0BC8', 'ta', 'ta', 'english'],
    ['\u0C2C\u0C02\u0C17\u0C3E\u0C30\u0C02 \u0C27\u0C30', 'te', 'te', 'english'],
    ['\u0C9A\u0CBF\u0CA8\u0CCD\u0CA8\u0CA6 \u0CAC\u0CC6\u0CB2\u0CC6', 'kn', 'kn', 'english'],
    ['\u0D38\u0D4D\u0D35\u0D7C\u0D23\u0D4D\u0D23 \u0D35\u0D3F\u0D32', 'ml', 'ml', 'english'],
    ['today gold rate', 'en', 'en', 'english']
  ] as const)('builds customer language profile for "%s"', (text, detected, response, templateLanguage) => {
    const profile = getCustomerLanguageProfile(text);

    expect(profile.detectedLanguage).toBe(detected);
    expect(profile.responseLanguage).toBe(response);
    expect(profile.templateLanguage).toBe(templateLanguage);
    expect(profile.fallbackReason).toBeNull();
  });

  it('keeps common Hindi location wording out of the Nepali detector', () => {
    const detection = detectInputLanguage('चंडीगढ़ शोरूम कहाँ है?');
    const profile = getCustomerLanguageProfile('चंडीगढ़ शोरूम कहाँ है?');

    expect(detection).toMatchObject({
      language: 'hi',
      script: 'devanagari',
      responseMode: 'hi'
    });
    expect(detection.confidence).toBeGreaterThanOrEqual(0.9);
    expect(profile.fallbackReason).toBeNull();
  });

  it.each([
    ['سونے دا ریٹ دسو', 'pa', 'arabic'],
    ['چاندی', 'ur', 'arabic'],
    ['सिंधी में सोने का भाव बताओ', 'sd', 'devanagari'],
    ['মৈতৈ লোনে সোনার দাম কত', 'mni', 'bengali']
  ] as const)(
    'uses explicit shared-script evidence for "%s" instead of a confident neighboring language',
    (text, language, script) => {
      const detection = detectInputLanguage(text);
      const profile = getCustomerLanguageProfile(text);

      expect(detection.language).toBe(language);
      expect(detection.script).toBe(script);
      expect(detection.confidence).toBeGreaterThanOrEqual(0.8);
      expect(profile.fallbackReason).toBeNull();
    }
  );

  it('keeps short recognized English conversation wording out of low-confidence fallback', () => {
    expect(getCustomerLanguageProfile('bro')).toMatchObject({
      detectedLanguage: 'en',
      responseLanguage: 'en',
      fallbackReason: null
    });
  });

  it('keeps a short Sunaar pincode query out of low-confidence fallback', () => {
    expect(getCustomerLanguageProfile('sir 110027 Sunaar?')).toMatchObject({
      detectedLanguage: 'en',
      responseLanguage: 'en',
      fallbackReason: null
    });
  });

  it.each([
    ['sonar dam koto', 'bn'],
    ['xonar dor kiman', 'as'],
    ['ponnu vila ethra', 'ml'],
    ['thangam vilai enna', 'ta'],
    ['chinna gold ring kavali', 'te'],
    ['chinna bele eshtu', 'kn']
  ] as const)('disambiguates colliding Roman regional wording: %s', (text, language) => {
    const detection = detectInputLanguage(text);
    const profile = getCustomerLanguageProfile(text);

    expect(detection.language).toBe(language);
    expect(detection.script).toBe('latin');
    expect(detection.confidence).toBeGreaterThanOrEqual(0.7);
    expect(profile.fallbackReason).toBeNull();
  });

  it.each(['vajram price', 'velli rate'])(
    'falls back on unresolved Roman regional collisions instead of guessing: %s',
    (text) => {
      const detection = detectInputLanguage(text);
      const profile = getCustomerLanguageProfile(text);

      expect(detection.confidence).toBeLessThan(0.62);
      expect(profile.fallbackReason).toBe('language_confidence_low');
    }
  );

  it.each(['qzxv blorp', '金の価格はいくらですか'])(
    'marks genuinely unknown or unsupported language input low-confidence: %s',
    (text) => {
      const detection = detectInputLanguage(text);
      const profile = getCustomerLanguageProfile(text);

      expect(detection.confidence).toBeLessThan(0.62);
      expect(profile.fallbackReason).toBe('language_confidence_low');
    }
  );

  it.each([
    ['લોયલ્ટી પોઇન્ટ કેવી રીતે મળે?', ['loyalty', 'points']],
    ['நகையை திருப்பித் தர முடியுமா?', ['jewellery', 'return']],
    ['সোনার পুরনো গয়না ফেরত দিতে পারি?', ['jewellery', 'return']],
    ['গহনা ঘূৰাই দিব পাৰিমনে?', ['jewellery', 'return']],
    ['ଗହଣା ଘରକୁ ଡେଲିଭରି କରନ୍ତି କି?', ['jewellery', 'home', 'delivery']],
    ['سونا بچت اسکیم کی تفصیل بتائیں', ['gold', 'savings', 'scheme']],
    ['బంగారం సేవింగ్స్ స్కీమ్ వివరాలు చెప్పండి', ['gold', 'savings', 'scheme']]
  ] as Array<[string, string[]]>)(
    'normalizes cited native policy wording without unsafe substring replacement: %s',
    (text, expectedTokens) => {
      const normalized = normalizeMultilingualInput(text).toLowerCase();

      for (const token of expectedTokens) expect(normalized).toContain(token);
      if (text.includes('సేవింగ్స్')) expect(normalized).not.toContain('repair service');
    }
  );

  it('keeps an explicit Bengali return request out of old-gold exchange precedence', () => {
    const normalized = normalizeMultilingualInput('সোনার পুরনো গয়না ফেরত দিতে পারি?').toLowerCase();

    expect(normalized).toContain('jewellery');
    expect(normalized).toContain('return');
    expect(normalized).not.toContain('purana');
    expect(normalized).not.toContain('old');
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

  it('normalizes and detects a complete Gurmukhi hello without partial token corruption', () => {
    const normalized = normalizeMultilingualInput('ਹੈਲੋ').trim().toLowerCase();
    const detection = detectInputLanguage('ਹੈਲੋ');

    expect(normalized).toBe('hello');
    expect(detection.language).toBe('pa');
    expect(detection.script).toBe('gurmukhi');
    expect(detection.responseMode).toBe('pa');
  });

  it.each([
    ['Ã Â¤Â¸Ã Â¥â€¹Ã Â¤Â¨Ã Â¥â€¡ Ã Â¤â€¢Ã Â¤Â¾ Ã Â¤Â°Ã Â¥â€¡Ã Â¤Å¸ Ã Â¤â€¢Ã Â¥ÂÃ Â¤Â¯Ã Â¤Â¾ Ã Â¤Â¹Ã Â¥Ë†', 'hi', 'devanagari', 'hi'],
    ['Ã Â¨Â¸Ã Â©â€¹Ã Â¨Â¨Ã Â©â€¡ Ã Â¨Â¦Ã Â¨Â¾ Ã Â¨Â°Ã Â©â€¡Ã Â¨Å¸ Ã Â¨Â¦Ã Â©Â±Ã Â¨Â¸Ã Â©â€¹', 'pa', 'gurmukhi', 'pa'],
    ['Ã ÂªÂ¸Ã Â«â€¹Ã ÂªÂ¨Ã ÂªÂ¾Ã ÂªÂ¨Ã Â«â€¹ Ã ÂªÂ­Ã ÂªÂ¾Ã ÂªÂµ Ã ÂªÂ¶Ã Â«ÂÃ Âªâ€š Ã Âªâ€ºÃ Â«â€¡', 'gu', 'gujarati', 'gu'],
    ['Ã Â¦Â¸Ã Â§â€¹Ã Â¦Â¨Ã Â¦Â¾Ã Â¦Â° Ã Â¦Â¦Ã Â¦Â¾Ã Â¦Â® Ã Â¦â€¢Ã Â¦Â¤', 'bn', 'bengali', 'bn'],
    ['Ã Â®Â¤Ã Â®â„¢Ã Â¯ÂÃ Â®â€¢ Ã Â®ÂµÃ Â®Â¿Ã Â®Â²Ã Â¯Ë† Ã Â®Å½Ã Â®Â©Ã Â¯ÂÃ Â®Â©', 'ta', 'tamil', 'ta'],
    ['Ã Â°Â¬Ã Â°â€šÃ Â°â€”Ã Â°Â¾Ã Â°Â°Ã Â°â€š Ã Â°Â°Ã Â±â€¡Ã Â°Å¸Ã Â±Â Ã Â°Å½Ã Â°â€šÃ Â°Â¤', 'te', 'telugu', 'te'],
    ['Ã Â²Å¡Ã Â²Â¿Ã Â²Â¨Ã Â³ÂÃ Â²Â¨Ã Â²Â¦ Ã Â²Â¦Ã Â²Â° Ã Â²Å½Ã Â²Â·Ã Â³ÂÃ Â²Å¸Ã Â³Â', 'kn', 'kannada', 'kn'],
    ['Ã Â´Â¸Ã ÂµÂÃ Â´ÂµÃ Âµàµ¼Ã Â´Â£Ã ÂµÂÃ Â´Â£ Ã Â´ÂµÃ Â´Â¿Ã Â´Â² Ã Â´Å½Ã Â´Â¤Ã ÂµÂÃ Â´Â°', 'ml', 'malayalam', 'ml'],
    ['Ã˜Â³Ã™Ë†Ã™â€ Ã›â€™ ÃšÂ©Ã˜Â§ Ã˜Â±Ã›Å’Ã™Â¹ ÃšÂ©Ã›Å’Ã˜Â§ Ã›ÂÃ›â€™', 'ur', 'arabic', 'ur']
  ] as Array<[string, SupportedLanguageCode, ScriptFamily, string]>)(
    'repairs common UTF-8 mojibake before detection: %s',
    (text, language, script, responseMode) => {
      const detection = detectInputLanguage(text);

      expect(detection.language).toBe(language);
      expect(detection.script).toBe(script);
      expect(detection.responseMode).toBe(responseMode);
    }
  );

  it.each([
    ['नेपालीमा ग्राहकको phone number 9220506032 देखाउनुहोस्.', 'ne'],
    ['नेपाली ग्राहकको mobile number देखाउनुहोस्.', 'ne'],
    ['मैथिली मे ग्राहकक phone number देखाउ.', 'mai']
  ] as const)('keeps Nepali and Maithili possessive customer wording distinct: %s', (text, language) => {
    const detection = detectInputLanguage(text);

    expect(detection.language).toBe(language);
    expect(detection.script).toBe('devanagari');
    expect(getCustomerLanguageProfile(text).fallbackReason).toBeNull();
  });

  it.each([
    ['2 గ్రాముల 22kt బంగారు చైన్ GST తో ఎంత అవుతుంది?', ['2', 'gram', 'gold', 'gst']],
    ['2 గ్రాములు 22kt బంగారం ధర ఎంత?', ['2', 'gram', 'gold', 'price']],
    ['2 ಗ್ರಾಂ 22kt ಚಿನ್ನದ ಚೈನ್ GST ಜೊತೆಗೆ ಎಷ್ಟು ಬರುತ್ತದೆ?', ['2', 'gram', 'gold', 'gst']],
    ['2 ಗ್ರಾಮ 22kt ಚಿನ್ನದ ಬೆಲೆ ಎಷ್ಟು?', ['2', 'gram', 'gold', 'price']],
    ['कोंकणींत पोरणें भांगर exchange करपाची प्रक्रिया सांगात.', ['purana', 'old', 'gold', 'exchange']],
    ['कोंकणी पोरणे भांगार exchange सांगात.', ['purana', 'old', 'gold', 'exchange']],
    ['संस्कृते ग्राहकस्य phone number दर्शयतु.', ['customer', 'phone', 'number', 'dikhao']],
    ['संस्कृते ग्राहकस्य दूरभाष दर्शयताम्.', ['customer', 'phone', 'dikhao']],
    ['ഉപഭോക്താവിന്റെ phone number കാണിക്കൂ.', ['customer', 'phone', 'number', 'dikhao']],
    ['ഉപഭോക്താവിൻ്റെ മൊബൈൽ നമ്പർ കാണിക്കൂ.', ['customer', 'mobile', 'number', 'dikhao']]
  ] as Array<[string, string[]]>)('normalizes strict-gate regional vocabulary safely: %s', (text, tokens) => {
    const normalized = normalizeMultilingualInput(text).toLowerCase();

    for (const token of tokens) expect(normalized).toContain(token);
  });
});


