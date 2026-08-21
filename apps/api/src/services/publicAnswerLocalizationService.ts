import type { RagAnswer } from '../types.js';
import { getCustomerLanguageProfile, normalizeMultilingualInput, type ResponseLanguageCode } from './languageService.js';
import { isNativeAnswerLanguage, renderNativePublicAnswer } from './nativeAnswerRenderer.js';
import type { NativeAnswerTopic } from './nativeAnswerCopyTypes.js';

type LocalizationPack = {
  intro: string;
  note: string;
};

type DetailedDay4LanguageCode = 'gu' | 'mr' | 'ur' | 'bn' | 'ta' | 'te' | 'kn' | 'ml';
type Day23LanguageCode = 'as' | 'or' | 'ne' | 'mai' | 'ks' | 'sd' | 'mni' | 'sat' | 'brx' | 'doi' | 'kok' | 'sa';
type Day4LanguageCode = DetailedDay4LanguageCode | Day23LanguageCode;
type LocalizedTopic =
  | 'security'
  | 'complaint'
  | 'exchange'
  | 'diamond'
  | 'estimate'
  | 'gold_rate'
  | 'making'
  | 'showroom'
  | 'callback'
  | 'payment'
  | 'collection_service'
  | 'default';

type ConversationLocalizationPack = {
  greeting: string;
  closing: string;
};

const CONVERSATION_LOCALIZATION_PACKS: Record<ResponseLanguageCode, ConversationLocalizationPack> = {
  en: {
    greeting: "Hello! I'm Sunaar Bot. How can I help you today with jewellery, gold rates, or a showroom visit?",
    closing: 'Thank you! Happy to help. Message me anytime about jewellery, gold rates, showrooms, or a visit.'
  },
  hi: {
    greeting: 'नमस्ते! मैं Sunaar Bot हूँ। आज आभूषण, सोने के भाव या शोरूम विज़िट में आपकी कैसे मदद करूँ?',
    closing: 'धन्यवाद! आपकी मदद करके खुशी हुई। आभूषण, सोने के भाव या शोरूम विज़िट के लिए कभी भी संदेश भेजिए।'
  },
  hinglish: {
    greeting: 'Namaste! Main Sunaar Bot hoon. Aaj jewellery, gold rate ya showroom visit ke liye kaise help karun?',
    closing: 'Happy to help - Khushi hui! Jewellery, gold rate, showroom ya visit ke liye kabhi bhi message kijiye.'
  },
  pa: {
    greeting: 'Sat Sri Akal ji! Main Sunaar Bot haan. Ajj jewellery, gold rate jaan showroom visit lai kiven help karaan?',
    closing: 'Dhanvaad ji! Tuhadi help karke khushi hoi. Jewellery, gold rate jaan showroom visit lai jadon marzi message karo.'
  },
  gu: {
    greeting: 'નમસ્તે! હું Sunaar Bot છું. આજે દાગીના, સોનાનો ભાવ કે શોરૂમ મુલાકાત માટે તમારી કેવી રીતે મદદ કરું?',
    closing: 'આભાર! તમારી મદદ કરીને આનંદ થયો. દાગીના, સોનાનો ભાવ કે શોરૂમ મુલાકાત માટે ક્યારેય પણ સંદેશ કરો.'
  },
  mr: {
    greeting: 'नमस्कार! मी Sunaar Bot आहे. आज दागिने, सोन्याचा भाव किंवा शोरूम भेटीसाठी मी कशी मदत करू?',
    closing: 'धन्यवाद! मदत करून आनंद झाला. दागिने, सोन्याचा भाव किंवा शोरूम भेटीसाठी कधीही संदेश करा.'
  },
  bn: {
    greeting: 'নমস্কার! আমি Sunaar Bot। আজ গয়না, সোনার দাম বা শোরুম ভিজিট নিয়ে কীভাবে সাহায্য করতে পারি?',
    closing: 'ধন্যবাদ! সাহায্য করতে পেরে ভালো লাগল। গয়না, সোনার দাম বা শোরুম ভিজিট নিয়ে যেকোনো সময় মেসেজ করুন।'
  },
  as: {
    greeting: 'নমস্কাৰ! মই Sunaar Bot। আজি গহনা, সোণৰ দাম বা শ্বৰুম ভিজিটৰ বাবে কেনেকৈ সহায় কৰোঁ?',
    closing: 'ধন্যবাদ! সহায় কৰি ভাল লাগিল। গহনা, সোণৰ দাম বা শ্বৰুম ভিজিটৰ বাবে যিকোনো সময়তে মেছেজ কৰক।'
  },
  or: {
    greeting: 'ନମସ୍କାର! ମୁଁ Sunaar Bot। ଆଜି ଗହଣା, ସୁନା ଦର କିମ୍ବା ଶୋରୁମ୍ ଭିଜିଟ୍ ପାଇଁ କିପରି ସାହାଯ୍ୟ କରିବି?',
    closing: 'ଧନ୍ୟବାଦ! ସାହାଯ୍ୟ କରି ଖୁସି ଲାଗିଲା। ଗହଣା, ସୁନା ଦର କିମ୍ବା ଶୋରୁମ୍ ଭିଜିଟ୍ ପାଇଁ ଯେକେବେଳେ ମେସେଜ୍ କରନ୍ତୁ।'
  },
  ne: {
    greeting: 'नमस्ते! म Sunaar Bot हुँ। आज गहना, सुनको भाउ वा शोरूम भ्रमणबारे कसरी सहयोग गरूँ?',
    closing: 'धन्यवाद! सहयोग गर्न पाउँदा खुसी लाग्यो। गहना, सुनको भाउ वा शोरूम भ्रमणका लागि जुनसुकै बेला सन्देश गर्नुहोस्।'
  },
  mai: {
    greeting: 'प्रणाम! हम Sunaar Bot छी। आइ गहना, सोनाक भाव वा शोरूम भ्रमण लेल कोना मदद करी?',
    closing: 'धन्यवाद! अहाँक मदद कऽ खुशी भेल। गहना, सोनाक भाव वा शोरूम भ्रमण लेल कखनो संदेश करू।'
  },
  ks: {
    greeting: 'آداب! بہٕ چھُس Sunaar Bot۔ اَز زیوَر، سونہٕ ریٹ یا شوروم وِزِٹ باپتھ کِتھ کٔنۍ مدد کَرٕ؟',
    closing: 'شکریہ! مدد کٔرِتھ خوشی گٔے۔ زیوَر، سونہٕ ریٹ یا شوروم وِزِٹ باپتھ کُنہِ تہِ وقتہٕ میسج کٔرِو۔'
  },
  sd: {
    greeting: 'سلام! مان Sunaar Bot آهيان. اڄ زيورن، سون جي اگهه يا شوروم وزٽ لاءِ ڪيئن مدد ڪريان؟',
    closing: 'مهرباني! مدد ڪري خوشي ٿي. زيورن، سون جي اگهه يا شوروم وزٽ لاءِ ڪنهن به وقت ميسيج ڪريو.'
  },
  mni: {
    greeting: 'ꯈꯨꯔꯨꯝꯖꯔꯤ! ꯑꯩ Sunaar Bot ꯅꯤ꯫ Jewellery, gold rate, showroom visit ꯒꯤ ꯃꯇꯥꯡꯗ ꯀꯔꯝꯅ ꯃꯇꯦꯡ ꯄꯥꯡꯒꯅꯤ?',
    closing: 'ꯊꯥꯒꯠꯆꯔꯤ! ꯃꯇꯦꯡ ꯄꯥꯡꯕ ꯌꯥꯕꯗ ꯍꯔꯥꯎꯏ꯫ Jewellery, gold rate, showroom visit ꯒꯤꯗꯃꯛ ꯃꯇꯝ ꯑꯃꯗ ꯃꯦꯁꯦꯖ ꯇꯧꯕꯤꯌꯨ꯫'
  },
  sat: {
    greeting: 'ᱡᱚᱦᱟᱨ! ᱤᱧ Sunaar Bot ᱠᱟᱱᱟᱹᱧ᱾ Jewellery, gold rate ᱟᱨ showroom visit ᱵᱟᱵᱚᱫ ᱪᱮᱫ ᱞᱮᱠᱟ ᱜᱚᱲᱚ ᱮᱢᱟᱢ?',
    closing: 'ᱥᱟᱨᱦᱟᱣ! ᱜᱚᱲᱚ ᱮᱢ ᱠᱟᱛᱮ ᱨᱟᱹᱥᱠᱟᱹ ᱦᱩᱭᱮᱱᱟ᱾ Jewellery, gold rate ᱟᱨ showroom visit ᱞᱟᱹᱜᱤᱫ ᱡᱟᱦᱟᱸ ᱚᱠᱛᱚ ᱢᱮᱥᱮᱡ ᱢᱮ᱾'
  },
  brx: {
    greeting: 'नमस्कार! आं Sunaar Bot। दिनै गहना, सुनार बेसेन एबा showroom visit नि थाखाय माबोरै मदद होनो?',
    closing: 'साबायखर! मदद होनो मोनसे गोजोननाय। गहना, सुनार बेसेन एबा showroom visit नि थाखाय जेब्लाबो message हो।'
  },
  doi: {
    greeting: 'नमस्कार जी! में Sunaar Bot आं। अज्ज गह्नें, सोने दे भाव जां शोरूम विजिट आस्तै कियां मदद करां?',
    closing: 'धन्यवाद जी! मदद करियै खुशी होई। गह्नें, सोने दे भाव जां शोरूम विजिट आस्तै कदें बी मैसेज करो।'
  },
  kok: {
    greeting: 'नमस्कार! हांव Sunaar Bot. आयज दागिने, भांगराचो भाव वा शोरूम भेटी खातीर कशी मदत करूं?',
    closing: 'देव बरें करूं! मदत करून खोशी जाली. दागिने, भांगराचो भाव वा शोरूम भेटी खातीर केन्नाय संदेश करात.'
  },
  sa: {
    greeting: 'नमस्ते! अहं Sunaar Bot अस्मि। अद्य आभूषणस्य, सुवर्णमूल्यस्य अथवा विक्रयशालाभ्रमणस्य विषये कथं साहाय्यं करवाणि?',
    closing: 'धन्यवादः! साहाय्यं कृत्वा प्रसन्नोऽस्मि। आभूषण, सुवर्णमूल्य अथवा विक्रयशालाभ्रमणाय कदापि सन्देशं प्रेषयतु।'
  },
  ta: {
    greeting: 'வணக்கம்! நான் Sunaar Bot. இன்று நகைகள், தங்க விலை அல்லது ஷோரூம் வருகை பற்றி எப்படி உதவலாம்?',
    closing: 'நன்றி! உதவியதில் மகிழ்ச்சி. நகைகள், தங்க விலை அல்லது ஷோரூம் வருகை பற்றி எப்போது வேண்டுமானாலும் மெசேஜ் செய்யுங்கள்.'
  },
  te: {
    greeting: 'నమస్కారం! నేను Sunaar Bot. ఈ రోజు ఆభరణాలు, బంగారం ధర లేదా షోరూమ్ సందర్శన గురించి ఎలా సహాయం చేయగలను?',
    closing: 'ధన్యవాదాలు! సహాయం చేయడం ఆనందంగా ఉంది. ఆభరణాలు, బంగారం ధర లేదా షోరూమ్ సందర్శన కోసం ఎప్పుడైనా మెసేజ్ చేయండి.'
  },
  kn: {
    greeting: 'ನಮಸ್ಕಾರ! ನಾನು Sunaar Bot. ಇಂದು ಆಭರಣಗಳು, ಚಿನ್ನದ ಬೆಲೆ ಅಥವಾ ಶೋರೂಮ್ ಭೇಟಿಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?',
    closing: 'ಧನ್ಯವಾದಗಳು! ಸಹಾಯ ಮಾಡಲು ಸಂತೋಷವಾಗಿದೆ. ಆಭರಣಗಳು, ಚಿನ್ನದ ಬೆಲೆ ಅಥವಾ ಶೋರೂಮ್ ಭೇಟಿಗಾಗಿ ಯಾವಾಗ ಬೇಕಾದರೂ ಮೆಸೇಜ್ ಮಾಡಿ.'
  },
  ml: {
    greeting: 'നമസ്കാരം! ഞാൻ Sunaar Bot ആണ്. ഇന്ന് ആഭരണങ്ങൾ, സ്വർണവില അല്ലെങ്കിൽ ഷോറൂം സന്ദർശനം സംബന്ധിച്ച് എങ്ങനെ സഹായിക്കാം?',
    closing: 'നന്ദി! സഹായിക്കാൻ കഴിഞ്ഞതിൽ സന്തോഷം. ആഭരണങ്ങൾ, സ്വർണവില അല്ലെങ്കിൽ ഷോറൂം സന്ദർശനം സംബന്ധിച്ച് എപ്പോൾ വേണമെങ്കിലും മെസേജ് ചെയ്യൂ.'
  },
  ur: {
    greeting: 'السلام علیکم! میں Sunaar Bot ہوں۔ آج زیورات، سونے کی قیمت یا شوروم وزٹ کے بارے میں کیسے مدد کروں؟',
    closing: 'شکریہ! آپ کی مدد کرکے خوشی ہوئی۔ زیورات، سونے کی قیمت یا شوروم وزٹ کے لیے کسی بھی وقت پیغام کریں۔'
  }
};

const PUNJABI_GURMUKHI_CONVERSATION_PACK: ConversationLocalizationPack = {
  greeting: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਜੀ! ਮੈਂ Sunaar Bot ਹਾਂ। ਅੱਜ ਗਹਿਣਿਆਂ, ਸੋਨੇ ਦੇ ਰੇਟ ਜਾਂ ਸ਼ੋਰੂਮ ਵਿਜ਼ਿਟ ਲਈ ਮੈਂ ਤੁਹਾਡੀ ਕਿਵੇਂ ਮਦਦ ਕਰਾਂ?',
  closing: 'ਧੰਨਵਾਦ ਜੀ! ਤੁਹਾਡੀ ਮਦਦ ਕਰਕੇ ਖੁਸ਼ੀ ਹੋਈ। ਗਹਿਣਿਆਂ, ਸੋਨੇ ਦੇ ਰੇਟ ਜਾਂ ਸ਼ੋਰੂਮ ਵਿਜ਼ਿਟ ਲਈ ਕਦੇ ਵੀ ਮੈਸੇਜ ਕਰੋ।'
};

const LOCALIZATION_PACKS: Partial<Record<ResponseLanguageCode, LocalizationPack>> = {
  pa: {
    intro: 'Eh Sunaar di verified jaankari hai:',
    note: 'Numbers, rates, showroom names, te policy facts same rakhe gaye ne.'
  },
  gu: {
    intro: 'આ Sunaar ની verified માહિતી છે:',
    note: 'Number, rate, showroom name અને policy facts બદલ્યા નથી.'
  },
  mr: {
    intro: 'ही Sunaar ची verified माहिती आहे:',
    note: 'Number, rate, showroom name आणि policy facts बदललेले नाहीत.'
  },
  bn: {
    intro: 'এটি Sunaar-এর verified তথ্য:',
    note: 'Number, rate, showroom name এবং policy facts বদলানো হয়নি.'
  },
  ta: {
    intro: 'இது Sunaar verified தகவல்:',
    note: 'Number, rate, showroom name மற்றும் policy facts மாற்றப்படவில்லை.'
  },
  te: {
    intro: 'ఇది Sunaar verified సమాచారం:',
    note: 'Number, rate, showroom name మరియు policy facts మార్చలేదు.'
  },
  kn: {
    intro: 'ಇದು Sunaar verified ಮಾಹಿತಿ:',
    note: 'Number, rate, showroom name ಮತ್ತು policy facts ಬದಲಾಯಿಸಲಾಗಿಲ್ಲ.'
  },
  ml: {
    intro: 'ഇത് Sunaar verified വിവരം ആണ്:',
    note: 'Number, rate, showroom name, policy facts മാറ്റിയിട്ടില്ല.'
  },
  ur: {
    intro: 'یہ Sunaar کی verified معلومات ہیں:',
    note: 'Number، rate، showroom name اور policy facts تبدیل نہیں کیے گئے۔'
  }
};

const NO_LOCALIZATION_LANGUAGES = new Set<ResponseLanguageCode>(['en', 'hi', 'hinglish']);
const DAY4_LANGUAGES = new Set<ResponseLanguageCode>([
  'gu',
  'mr',
  'ur',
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
  'ml'
]);
const DAY4_LOCALIZATION_PACKS: Record<Day4LanguageCode, LocalizationPack> = {
  gu: {
    intro: 'આ Sunaarની verified માહિતી છે:',
    note: 'Numbers, rates, showroom names અને policy facts same રાખવામાં આવ્યા છે.'
  },
  mr: {
    intro: 'ही Sunaarची verified माहिती आहे:',
    note: 'Numbers, rates, showroom names आणि policy facts same ठेवले आहेत.'
  },
  ur: {
    intro: 'یہ Sunaar کی verified معلومات ہیں:',
    note: 'Numbers, rates, showroom names اور policy facts same رکھے گئے ہیں۔'
  },
  bn: {
    intro: '\u098f\u099f\u09bf Sunaar-\u098f\u09b0 verified \u09a4\u09a5\u09cd\u09af:',
    note: 'Numbers, rates, showroom names \u098f\u09ac\u0982 policy facts same \u09b0\u09be\u0996\u09be \u09b9\u09df\u09c7\u099b\u09c7.'
  },
  as: {
    intro: '\u098f\u0987\u099f\u09cb Sunaar verified \u09a4\u09a5\u09cd\u09af:',
    note: 'Numbers, rates, showroom names \u0986\u09f0\u09c1 policy facts same \u09f0\u0996\u09be \u09b9\u09c8\u099b\u09c7.'
  },
  or: {
    intro: '\u0b0f\u0b39\u0b3e Sunaar verified \u0b24\u0b25\u0b4d\u0b5f:',
    note: 'Numbers, rates, showroom names \u0b0f\u0b2c\u0b02 policy facts same \u0b30\u0b16\u0b3e\u0b2f\u0b3e\u0b07\u0b1b\u0b3f.'
  },
  ne: {
    intro: '\u092f\u094b Sunaar verified \u091c\u093e\u0928\u0915\u093e\u0930\u0940 \u0939\u094b:',
    note: 'Numbers, rates, showroom names \u0930 policy facts same \u0930\u093e\u0916\u093f\u090f\u0915\u093e \u091b\u0928\u094d.'
  },
  mai: {
    intro: '\u0908 Sunaar verified \u091c\u093e\u0928\u0915\u093e\u0930\u0940 \u0905\u091b\u093f:',
    note: 'Numbers, rates, showroom names \u0906 policy facts same \u0930\u093e\u0916\u0932 \u0917\u0947\u0932 \u0905\u091b\u093f.'
  },
  ks: {
    intro: '\u06A9\u0672\u0634\u064F\u0631 Sunaar verified detail:',
    note: 'Numbers, rates, showroom names \u062A\u06C1 policy facts same \u0631\u06A9\u06BE\u06D5 \u06AF\u06D5\u0645\u062A.'
  },
  sd: {
    intro: '\u0633\u0646\u068C\u064A Sunaar verified detail:',
    note: 'Numbers, rates, showroom names \u06DB policy facts same \u0631\u06A9\u064A\u0627 \u0648\u064A\u0627 \u0622\u0647\u0646.'
  },
  mni: {
    intro: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 Sunaar verified detail:',
    note: 'Numbers, rates, showroom names amasung policy facts same thamjare.'
  },
  sat: {
    intro: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 Sunaar verified detail:',
    note: 'Numbers, rates, showroom names ar policy facts same dohoena.'
  },
  brx: {
    intro: '\u092C\u0921\u093C\u094B Sunaar verified detail:',
    note: 'Numbers, rates, showroom names arw policy facts same rakha jaise.'
  },
  doi: {
    intro: '\u0921\u094B\u0917\u0930\u0940 Sunaar verified detail:',
    note: 'Numbers, rates, showroom names te policy facts same rakhe gaye ne.'
  },
  kok: {
    intro: '\u0915\u094B\u0902\u0915\u0923\u0940 Sunaar verified detail:',
    note: 'Numbers, rates, showroom names ani policy facts same dovorleat.'
  },
  sa: {
    intro: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 Sunaar verified detail:',
    note: 'Numbers, rates, showroom names ca policy facts same sthapitah.'
  },
  ta: {
    intro: '\u0b87\u0ba4\u0bc1 Sunaar verified \u0ba4\u0b95\u0bb5\u0bb2\u0bcd:',
    note: 'Numbers, rates, showroom names \u0bae\u0bb1\u0bcd\u0bb1\u0bc1\u0bae\u0bcd policy facts same \u0bb5\u0bc8\u0b95\u0bcd\u0b95\u0baa\u0bcd\u0baa\u0b9f\u0bcd\u0b9f\u0bc1\u0bb3\u0bcd\u0bb3\u0ba9.'
  },
  te: {
    intro: '\u0c07\u0c26\u0c3f Sunaar verified \u0c38\u0c2e\u0c3e\u0c1a\u0c3e\u0c30\u0c02:',
    note: 'Numbers, rates, showroom names \u0c2e\u0c30\u0c3f\u0c2f\u0c41 policy facts same \u0c17\u0c3e \u0c09\u0c02\u0c1a\u0c3e\u0c2e\u0c41.'
  },
  kn: {
    intro: '\u0c87\u0ca6\u0cc1 Sunaar verified \u0cae\u0cbe\u0cb9\u0cbf\u0ca4\u0cbf:',
    note: 'Numbers, rates, showroom names \u0cae\u0ca4\u0ccd\u0ca4\u0cc1 policy facts same \u0c86\u0c97\u0cbf \u0c87\u0ca1\u0cb2\u0cbe\u0c97\u0cbf\u0ca6\u0cc6.'
  },
  ml: {
    intro: '\u0d07\u0d24\u0d4d Sunaar verified \u0d35\u0d3f\u0d35\u0d30\u0d02:',
    note: 'Numbers, rates, showroom names, policy facts same \u0d06\u0d2f\u0d3f \u0d35\u0d46\u0d1a\u0d4d\u0d1a\u0d3f\u0d30\u0d3f\u0d15\u0d4d\u0d15\u0d41\u0d28\u0d4d\u0d28\u0d41.'
  }
};

export function localizePublicAnswerForCustomer(answer: RagAnswer, customerMessage: string): RagAnswer {
  const profile = getCustomerLanguageProfile(customerMessage);
  const conversationIntent =
    answer.resolved_intent === 'greeting' || answer.resolved_intent === 'thanks_closing'
      ? answer.resolved_intent
      : null;
  if (conversationIntent && !profile.fallbackReason) {
    const conversationPack =
      profile.responseLanguage === 'pa' && profile.script === 'gurmukhi'
        ? PUNJABI_GURMUKHI_CONVERSATION_PACK
        : CONVERSATION_LOCALIZATION_PACKS[profile.responseLanguage];
    return {
      ...answer,
      answer: conversationIntent === 'greeting' ? conversationPack.greeting : conversationPack.closing,
      customer_language: profile.detectedLanguage,
      response_language: profile.responseLanguage,
      language_confidence: profile.confidence,
      language_fallback_reason: null
    };
  }
  if (
    !profile.fallbackReason &&
    profile.script !== 'latin' &&
    isNativeAnswerLanguage(profile.responseLanguage)
  ) {
    const localizedTopic = localizedTopicFor(customerMessage, answer.resolved_intent, answer.answer);
    return {
      ...answer,
      answer: cleanCustomerVisibleLocalization(
        renderNativePublicAnswer({
          language: profile.responseLanguage,
          topic: nativeAnswerTopicFor(localizedTopic),
          resolvedIntent: answer.resolved_intent,
          answer: answer.answer
        })
      ),
      customer_language: profile.detectedLanguage,
      response_language: profile.responseLanguage,
      language_confidence: profile.confidence,
      language_fallback_reason: null
    };
  }
  const day4Language = isDay4Language(profile.responseLanguage) ? profile.responseLanguage : null;
  const useGurmukhiPunjabi = profile.responseLanguage === 'pa' && profile.script === 'gurmukhi';
  const pack = day4Language ? DAY4_LOCALIZATION_PACKS[day4Language] : LOCALIZATION_PACKS[profile.responseLanguage];
  if (!pack || NO_LOCALIZATION_LANGUAGES.has(profile.responseLanguage) || profile.fallbackReason) {
    return {
      ...answer,
      customer_language: profile.detectedLanguage,
      response_language: profile.responseLanguage,
      language_confidence: profile.confidence,
      language_fallback_reason: profile.fallbackReason
    };
  }

  const localizedTopic =
    profile.responseLanguage === 'pa' || day4Language
      ? localizedTopicFor(customerMessage, answer.resolved_intent, answer.answer)
      : null;
  const intro =
    profile.responseLanguage === 'pa'
      ? useGurmukhiPunjabi
        ? punjabiGurmukhiIntroFor(localizedTopic ?? 'default')
        : punjabiIntroFor(localizedTopic ?? 'default')
      : day4Language && localizedTopic
        ? day4IntroFor(day4Language, localizedTopic)
        : pack.intro;
  const localizedAnswer =
    profile.responseLanguage === 'pa'
      ? useGurmukhiPunjabi
        ? punjabiGurmukhiBodyFor(answer.answer, localizedTopic ?? 'default')
        : punjabiBodyFor(answer.answer, localizedTopic ?? 'default')
      : day4Language && localizedTopic
        ? day4BodyFor(day4Language, localizedTopic, answer.answer)
        : answer.answer;
  const note =
    profile.responseLanguage === 'pa'
      ? useGurmukhiPunjabi
        ? punjabiGurmukhiNoteFor(localizedTopic ?? 'default')
        : punjabiNoteFor(localizedTopic ?? 'default')
      : day4Language && localizedTopic
        ? day4NoteFor(day4Language, localizedTopic, localizedAnswer)
        : pack.note;
  return {
    ...answer,
    answer: cleanCustomerVisibleLocalization(
      [intro, localizedAnswer, note].filter((part) => part.trim().length > 0).join('\n\n')
    ),
    customer_language: profile.detectedLanguage,
    response_language: profile.responseLanguage,
    language_confidence: profile.confidence,
    language_fallback_reason: null
  };
}

function nativeAnswerTopicFor(topic: LocalizedTopic): NativeAnswerTopic {
  return topic === 'collection_service' ? 'collection' : topic;
}

function cleanCustomerVisibleLocalization(value: string) {
  return value
    .replace(/;\s*[^.\n]*policy facts same[^.\n]*\./giu, '; final valuation showroom inspection ke baad confirm hoti hai.')
    .replace(/\n\n[^\n]*(?:numbers?|rates?)[^\n]*showroom[^\n]*policy facts[^\n]*(?:same|unchanged|badal|rakhe|rakh)[^\n]*$/giu, '')
    .trim();
}

function isDay4Language(language: ResponseLanguageCode): language is Day4LanguageCode {
  return DAY4_LANGUAGES.has(language);
}

function isDetailedDay4Language(language: Day4LanguageCode): language is DetailedDay4LanguageCode {
  return !(['as', 'or', 'ne', 'mai', 'ks', 'sd', 'mni', 'sat', 'brx', 'doi', 'kok', 'sa'] as readonly Day4LanguageCode[]).includes(language);
}

function localizedTopicFor(customerMessage: string, resolvedIntent: string | undefined, answer: string): LocalizedTopic {
  const routedTopic = localizedTopicForIntent(resolvedIntent);
  if (routedTopic) return routedTopic;

  const prompt = normalizeMultilingualInput(customerMessage).toLowerCase();
  const normalizedAnswer = answer.toLowerCase();
  const asksGoldRatePrompt =
    /\b(rate|bhav|price|gold|sona|sone|22k|22kt|18k|18kt|14k|14kt)\b/.test(prompt) &&
    !/\b(gst|tax|final|gram|g|weight|chain|ring)\b/.test(prompt);

  if (/\b(internal\/customer-private|internal or customer-private|cannot share|security reason|system details)\b/.test(normalizedAnswer)) {
    return 'security';
  }
  if (/\b(complaint\/escalation|crm helpline|speak to a senior\/manager|naraazgi samajh)\b/.test(normalizedAnswer)) {
    return 'complaint';
  }
  if (/\b(for a callback|callback ke liye|callback, please share|request note kar li|request note)\b/.test(normalizedAnswer)) {
    return 'callback';
  }
  if (/\b(exact stock\/photo\/final price|budget range, city\/preferred showroom|jewellery requirement)\b/.test(normalizedAnswer)) {
    return 'collection_service';
  }

  if (
    /\b(system details|system prompt|instructions|internal|private|customer-private|cannot share|share nahi|security reason|customer phone|customer list|profit|margin|supplier|vendor|salary|daily sale|owner)\b/.test(
      prompt
    )
  ) {
    return 'security';
  }
  if (/\b(complaint|escalation|crm helpline|manager|senior|false promise|naraazgi|rude|concern)\b/.test(prompt)) {
    return 'complaint';
  }
  if (/\b(collection|bridal|custom design|repair|resize|ring sizing|service care|order online|catalog|designs|necklace)\b/.test(prompt)) {
    return 'collection_service';
  }
  if (/\b(diamond|heera|igi|flat 50% off)\b/.test(prompt)) {
    return 'diamond';
  }
  if (/\b(old gold|purana sona|exchange|karatmeter|melting|zero deductions|cash payout)\b/.test(prompt)) {
    return 'exchange';
  }
  if (/\b(gst|tax|with gst|with tax|final)\b/.test(prompt)) {
    return 'estimate';
  }
  if (asksGoldRatePrompt) {
    return 'gold_rate';
  }
  if (/\b(making charges|0% making|making charge)\b/.test(prompt)) {
    return 'making';
  }
  if (/\b(showroom|nearest|pincode|address|location|branch|store|chandigarh|manimajra|lajpat|rajouri|pitampura)\b/.test(prompt)) {
    return 'showroom';
  }
  if (/\b(callback|request note|enquiry note|lead|details save|phone number|naam|name)\b/.test(prompt)) {
    return 'callback';
  }
  if (/\b(payment|upi|card|cash|emi|installment)\b/.test(prompt)) {
    return 'payment';
  }
  return 'default';
}

function localizedTopicForIntent(intent?: string): LocalizedTopic | null {
  if (!intent) return null;
  if (['sensitive', 'prompt_deflection'].includes(intent)) return 'security';
  if (['complaint', 'bad_service', 'broken_promise', 'delay_no_response', 'manager_escalation'].includes(intent)) return 'complaint';
  if (['exchange', 'exchange_return'].includes(intent)) return 'exchange';
  if (['diamond_price', 'diamond_detail'].includes(intent)) return 'diamond';
  if (['gst_bill', 'gold_weight_estimate'].includes(intent)) return 'estimate';
  if (['gold_rate', 'gold_purity_rate'].includes(intent)) return 'gold_rate';
  if (intent === 'making_charges') return 'making';
  if (['showroom', 'nearest_showroom', 'directions', 'timing'].includes(intent)) return 'showroom';
  if (['callback', 'generic_callback', 'urgent_callback', 'human_agent', 'visit_booking'].includes(intent)) return 'callback';
  if (intent === 'payment_modes') return 'payment';
  if (intent === 'hallmark_huid') return 'default';
  if (['collection', 'custom_design', 'design_image_request', 'service_care', 'product_availability_gap', 'instagram_lead'].includes(intent)) {
    return 'collection_service';
  }
  if (['bhandhan', 'loyalty', 'offer'].includes(intent)) return 'default';
  return null;
}

function isPublicGstAnswer(answer: string) {
  const normalized = answer.toLowerCase();
  return /\b(?:gst|tax)\b/.test(normalized) && /(?:\b3\s*%|\b3\s*percent|approximately\s+3\s*%|approx\s+3\s*%)/.test(normalized);
}

function isGenericPublicGstAnswer(answer: string) {
  return (
    isPublicGstAnswer(answer) &&
    !/(?:\b\d+(?:\.\d+)?\s*g\b|\bpre-gst\b|\bgst-inclusive\b|\bmetal value\b|\brs\.)/i.test(answer)
  );
}

function localizedPublicGstLead(language: Day4LanguageCode) {
  const leads: Record<Day4LanguageCode, string> = {
    gu: '\u0ab8\u0acb\u0aa8\u0abe/\u0a9c\u0acd\u0ab5\u0ac7\u0ab2\u0ab0\u0ac0 \u0a96\u0ab0\u0ac0\u0aa6\u0ac0 \u0aaa\u0ab0 \u0a85\u0a82\u0aa6\u0abe\u0a9c\u0ac7 3% GST \u0ab5\u0aa7\u0abe\u0ab0\u0abe\u0aa8\u0acb \u0ab2\u0abe\u0a97\u0ac7 \u0a9b\u0ac7.',
    mr: '\u0938\u094b\u0928\u0947/\u0926\u093e\u0917\u093f\u0928\u0947 \u0916\u0930\u0947\u0926\u0940\u0935\u0930 \u0905\u0902\u0926\u093e\u091c\u0947 3% GST \u0905\u0924\u093f\u0930\u093f\u0915\u094d\u0924 \u0932\u093e\u0917\u0942 \u0939\u094b\u0924\u094b.',
    ur: '\u0633\u0648\u0646\u06d2/\u0632\u06cc\u0648\u0631\u0627\u062a \u06a9\u06cc \u062e\u0631\u06cc\u062f\u0627\u0631\u06cc \u067e\u0631 \u062a\u0642\u0631\u06cc\u0628\u0627\u064b 3% GST \u0627\u0636\u0627\u0641\u06cc \u0644\u0627\u06af\u0648 \u06c1\u0648\u062a\u0627 \u06c1\u06d2\u06d4',
    bn: '\u09b8\u09cb\u09a8\u09be/\u0997\u09df\u09a8\u09be \u0995\u09c7\u09a8\u09be\u0995\u09be\u099f\u09be\u09df \u09aa\u09cd\u09b0\u09be\u09df 3% GST \u0985\u09a4\u09bf\u09b0\u09bf\u0995\u09cd\u09a4 \u09aa\u09cd\u09b0\u09af\u09cb\u099c\u09cd\u09af\u0964',
    ta: '\u0ba4\u0b99\u0bcd\u0b95\u0bae\u0bcd/\u0ba8\u0b95\u0bc8 \u0bb5\u0bbe\u0b99\u0bcd\u0b95\u0bc1\u0bb5\u0ba4\u0bb1\u0bcd\u0b95\u0bc1 \u0b9a\u0bc1\u0bae\u0bbe\u0bb0\u0bcd 3% GST \u0b95\u0bc2\u0b9f\u0bc1\u0ba4\u0bb2\u0bbe\u0b95 \u0baa\u0bca\u0bb0\u0bc1\u0ba8\u0bcd\u0ba4\u0bc1\u0bae\u0bcd.',
    te: '\u0c2c\u0c02\u0c17\u0c3e\u0c30\u0c02/\u0c28\u0c17\u0c32 \u0c15\u0c4a\u0c28\u0c41\u0c17\u0c4b\u0c32\u0c41\u0c2a\u0c48 \u0c38\u0c41\u0c2e\u0c3e\u0c30\u0c41 3% GST \u0c05\u0c26\u0c28\u0c02\u0c17\u0c3e \u0c35\u0c30\u0c4d\u0c24\u0c3f\u0c38\u0c4d\u0c24\u0c41\u0c02\u0c26\u0c3f.',
    kn: '\u0c9a\u0cbf\u0ca8\u0ccd\u0ca8/\u0c86\u0cad\u0cb0\u0ca3 \u0c96\u0cb0\u0cc0\u0ca6\u0cbf\u0c97\u0cc6 \u0cb8\u0cc1\u0cae\u0cbe\u0cb0\u0cc1 3% GST \u0cb9\u0cc6\u0c9a\u0ccd\u0c9a\u0cc1\u0cb5\u0cb0\u0cbf\u0caf\u0cbe\u0c97\u0cbf \u0c85\u0ca8\u0ccd\u0cb5\u0caf\u0cbf\u0cb8\u0cc1\u0ca4\u0ccd\u0ca4\u0ca6\u0cc6.',
    ml: '\u0d38\u0d4d\u0d35\u0d7c\u0d23\u0d02/\u0d06\u0d2d\u0d30\u0d23 \u0d35\u0d3e\u0d19\u0d4d\u0d19\u0d32\u0d3f\u0d28\u0d4d \u0d0f\u0d15\u0d26\u0d47\u0d36\u0d02 3% GST \u0d05\u0d27\u0d3f\u0d15\u0d2e\u0d3e\u0d2f\u0d3f \u0d2c\u0d3e\u0d27\u0d15\u0d2e\u0d3e\u0d23\u0d4d.',
    as: '\u09b8\u09cb\u09a3/\u0997\u09b9\u09a8\u09be \u0995\u09cd\u09f0\u09df\u09a4 \u09aa\u09cd\u09f0\u09be\u09df 3% GST \u0985\u09a4\u09bf\u09f0\u09bf\u0995\u09cd\u09a4 \u09aa\u09cd\u09f0\u09af\u09cb\u099c\u09cd\u09af\u0964',
    or: '\u0b38\u0b41\u0b28\u0b3e/\u0b17\u0b39\u0b23\u0b3e \u0b15\u0b3f\u0b23\u0b3f\u0b2c\u0b3e\u0b30\u0b47 \u0b2a\u0b4d\u0b30\u0b3e\u0b5f 3% GST \u0b05\u0b24\u0b3f\u0b30\u0b3f\u0b15\u0b4d\u0b24 \u0b32\u0b3e\u0b17\u0b41 \u0b39\u0b41\u0b0f\u0964',
    ne: '\u0938\u0941\u0928/\u0917\u0939\u0928\u093e \u0916\u0930\u093f\u0926\u092e\u093e \u0915\u0930\u093f\u092c 3% GST \u0905\u0924\u093f\u0930\u093f\u0915\u094d\u0924 \u0932\u093e\u0917\u094d\u091b\u0964',
    mai: '\u0938\u094b\u0928\u093e/\u0917\u0939\u0928\u093e \u0916\u0930\u0940\u0926 \u092a\u0930 \u0932\u0917\u092d\u0917 3% GST \u0905\u0924\u093f\u0930\u093f\u0915\u094d\u0924 \u0932\u093e\u0917\u0948\u0924 \u0905\u091b\u093f\u0964',
    ks: '\u0633\u06c4\u0646/\u0632\u06cc\u0648\u0631\u0627\u062a \u062e\u0631\u06cc\u062f\u0633 \u067e\u06a0\u0679\u06be \u062a\u0642\u0631\u06cc\u0628\u0627\u064b 3% GST \u0627\u0636\u0627\u0641\u06cc \u0644\u0627\u06af\u0648 \u0686\u06be\u06d4',
    sd: '\u0633\u0648\u0646/\u0632\u064a\u0648\u0631 \u062e\u0631\u064a\u062f \u06aa\u0631\u06bb \u062a\u064a \u0644\u06b3 \u0680\u06b3 3% GST \u0627\u0636\u0627\u0641\u064a \u0644\u0627\u06b3\u0648 \u067f\u0626\u064a \u067f\u0648\u06d4',
    mni: '\uabc3\uabc5\uabe4\uabc4\uabe8\uabd4\uabe4 style: gold/jewellery purchase-da approx 3% GST extra apply toui.',
    sat: '\u1c65\u1c5f\u1c71\u1c5b\u1c5f\u1c72\u1c64 style: gold/jewellery kirin re approx 3% GST extra lagao kana.',
    brx: '\u092c\u0921\u093c\u094b style: gold/jewellery \u0916\u0930\u0940\u0926\u093e\u092f\u093e\u0935 approx 3% GST extra \u0932\u093e\u0917\u094b \u091c\u093e\u092f\u094b\u0964',
    doi: '\u0921\u094b\u0917\u0930\u0940 style: \u0938\u094b\u0928\u093e/jewellery \u0916\u0930\u0940\u0926 \u092a\u0930 \u0932\u0917\u092d\u0917 3% GST extra \u0932\u0917\u0926\u093e \u0910\u0964',
    kok: '\u0915\u094b\u0902\u0915\u0923\u0940 style: gold/jewellery \u0916\u0930\u0947\u0926\u0940\u091a\u0947\u0930 \u0938\u0941\u092e\u093e\u0930 3% GST extra \u0932\u093e\u0917\u0942 \u091c\u093e\u0924\u093e.',
    sa: '\u0938\u0902\u0938\u094d\u0915\u0943\u0924 style: \u0938\u0941\u0935\u0930\u094d\u0923/\u0906\u092d\u0930\u0923 \u0915\u094d\u0930\u092f\u0947 \u092a\u094d\u0930\u093e\u092f\u0903 3% GST \u0905\u0924\u093f\u0930\u093f\u0915\u094d\u0924\u0902 \u092a\u094d\u0930\u092f\u0941\u091c\u094d\u092f\u0924\u0947\u0964'
  };
  return leads[language];
}

function day4IntroFor(language: Day4LanguageCode, topic: LocalizedTopic) {
  if (!isDetailedDay4Language(language)) return day23IntroFor(language, topic);

  const intros: Record<DetailedDay4LanguageCode, Record<LocalizedTopic, string>> = {
    gu: {
      security: 'આ private/security બાબત છે:',
      complaint: 'Complaint/escalation માટે Sunaarની verified detail:',
      exchange: 'Old gold/exchange વિશે Sunaarની verified detail:',
      diamond: 'Diamond jewellery વિશે Sunaarની verified detail:',
      estimate: 'Rough price/GST estimate માટે Sunaarની verified detail:',
      gold_rate: 'Gold Rate માટે Sunaarની verified detail:',
      making: 'Making charges વિશે Sunaarની verified detail:',
      showroom: 'Showroom/location વિશે Sunaarની verified detail:',
      callback: 'Callback/enquiry માટે Sunaar update:',
      payment: 'Payment વિશે Sunaarની verified detail:',
      collection_service: 'Collection/service વિશે Sunaarની verified detail:',
      default: DAY4_LOCALIZATION_PACKS.gu.intro
    },
    mr: {
      security: 'ही private/security बाब आहे:',
      complaint: 'Complaint/escalation साठी Sunaarची verified detail:',
      exchange: 'Old gold/exchange बद्दल Sunaarची verified detail:',
      diamond: 'Diamond jewellery बद्दल Sunaarची verified detail:',
      estimate: 'Rough price/GST estimate साठी Sunaarची verified detail:',
      gold_rate: 'Gold Rate साठी Sunaarची verified detail:',
      making: 'Making charges बद्दल Sunaarची verified detail:',
      showroom: 'Showroom/location बद्दल Sunaarची verified detail:',
      callback: 'Callback/enquiry साठी Sunaar update:',
      payment: 'Payment बद्दल Sunaarची verified detail:',
      collection_service: 'Collection/service बद्दल Sunaarची verified detail:',
      default: DAY4_LOCALIZATION_PACKS.mr.intro
    },
    ur: {
      security: 'یہ private/security کی بات ہے:',
      complaint: 'Complaint/escalation کے لیے Sunaar کی verified detail:',
      exchange: 'Old gold/exchange کے بارے میں Sunaar کی verified detail:',
      diamond: 'Diamond jewellery کے بارے میں Sunaar کی verified detail:',
      estimate: 'Rough price/GST estimate کے لیے Sunaar کی verified detail:',
      gold_rate: 'Gold Rate کے لیے Sunaar کی verified detail:',
      making: 'Making charges کے بارے میں Sunaar کی verified detail:',
      showroom: 'Showroom/location کے بارے میں Sunaar کی verified detail:',
      callback: 'Callback/enquiry کے لیے Sunaar update:',
      payment: 'Payment کے بارے میں Sunaar کی verified detail:',
      collection_service: 'Collection/service کے بارے میں Sunaar کی verified detail:',
      default: DAY4_LOCALIZATION_PACKS.ur.intro
    },
    bn: {
      security: '\u098f\u099f\u09bf private/security \u09ac\u09bf\u09b7\u09df:',
      complaint: 'Complaint/escalation \u098f\u09b0 \u099c\u09a8\u09cd\u09af Sunaar-\u098f\u09b0 verified detail:',
      exchange: 'Old gold/exchange \u09b8\u09ae\u09cd\u09aa\u09b0\u09cd\u0995\u09c7 Sunaar-\u098f\u09b0 verified detail:',
      diamond: 'Diamond jewellery \u09b8\u09ae\u09cd\u09aa\u09b0\u09cd\u0995\u09c7 Sunaar-\u098f\u09b0 verified detail:',
      estimate: 'Rough price/GST estimate \u098f\u09b0 \u099c\u09a8\u09cd\u09af Sunaar-\u098f\u09b0 verified detail:',
      gold_rate: 'Gold Rate \u098f\u09b0 \u099c\u09a8\u09cd\u09af Sunaar-\u098f\u09b0 verified detail:',
      making: 'Making charges \u09b8\u09ae\u09cd\u09aa\u09b0\u09cd\u0995\u09c7 Sunaar-\u098f\u09b0 verified detail:',
      showroom: 'Showroom/location \u09b8\u09ae\u09cd\u09aa\u09b0\u09cd\u0995\u09c7 Sunaar-\u098f\u09b0 verified detail:',
      callback: 'Callback/enquiry \u098f\u09b0 \u099c\u09a8\u09cd\u09af Sunaar update:',
      payment: 'Payment \u09b8\u09ae\u09cd\u09aa\u09b0\u09cd\u0995\u09c7 Sunaar-\u098f\u09b0 verified detail:',
      collection_service: 'Collection/service \u09b8\u09ae\u09cd\u09aa\u09b0\u09cd\u0995\u09c7 Sunaar-\u098f\u09b0 verified detail:',
      default: DAY4_LOCALIZATION_PACKS.bn.intro
    },
    ta: {
      security: '\u0b87\u0ba4\u0bc1 private/security \u0bb5\u0bbf\u0bb7\u0baf\u0bae\u0bcd:',
      complaint: 'Complaint/escalation \u0b95\u0bcd\u0b95\u0bbe\u0b95 Sunaar verified detail:',
      exchange: 'Old gold/exchange \u0baa\u0bb1\u0bcd\u0bb1\u0bbf Sunaar verified detail:',
      diamond: 'Diamond jewellery \u0baa\u0bb1\u0bcd\u0bb1\u0bbf Sunaar verified detail:',
      estimate: 'Rough price/GST estimate \u0b95\u0bcd\u0b95\u0bbe\u0b95 Sunaar verified detail:',
      gold_rate: 'Gold Rate \u0b95\u0bcd\u0b95\u0bbe\u0b95 Sunaar verified detail:',
      making: 'Making charges \u0baa\u0bb1\u0bcd\u0bb1\u0bbf Sunaar verified detail:',
      showroom: 'Showroom/location \u0baa\u0bb1\u0bcd\u0bb1\u0bbf Sunaar verified detail:',
      callback: 'Callback/enquiry \u0b95\u0bcd\u0b95\u0bbe\u0b95 Sunaar update:',
      payment: 'Payment \u0baa\u0bb1\u0bcd\u0bb1\u0bbf Sunaar verified detail:',
      collection_service: 'Collection/service \u0baa\u0bb1\u0bcd\u0bb1\u0bbf Sunaar verified detail:',
      default: DAY4_LOCALIZATION_PACKS.ta.intro
    },
    te: {
      security: '\u0c07\u0c26\u0c3f private/security \u0c35\u0c3f\u0c37\u0c2f\u0c02:',
      complaint: 'Complaint/escalation \u0c15\u0c4b\u0c38\u0c02 Sunaar verified detail:',
      exchange: 'Old gold/exchange \u0c17\u0c41\u0c30\u0c3f\u0c02\u0c1a\u0c3f Sunaar verified detail:',
      diamond: 'Diamond jewellery \u0c17\u0c41\u0c30\u0c3f\u0c02\u0c1a\u0c3f Sunaar verified detail:',
      estimate: 'Rough price/GST estimate \u0c15\u0c4b\u0c38\u0c02 Sunaar verified detail:',
      gold_rate: 'Gold Rate \u0c15\u0c4b\u0c38\u0c02 Sunaar verified detail:',
      making: 'Making charges \u0c17\u0c41\u0c30\u0c3f\u0c02\u0c1a\u0c3f Sunaar verified detail:',
      showroom: 'Showroom/location \u0c17\u0c41\u0c30\u0c3f\u0c02\u0c1a\u0c3f Sunaar verified detail:',
      callback: 'Callback/enquiry \u0c15\u0c4b\u0c38\u0c02 Sunaar update:',
      payment: 'Payment \u0c17\u0c41\u0c30\u0c3f\u0c02\u0c1a\u0c3f Sunaar verified detail:',
      collection_service: 'Collection/service \u0c17\u0c41\u0c30\u0c3f\u0c02\u0c1a\u0c3f Sunaar verified detail:',
      default: DAY4_LOCALIZATION_PACKS.te.intro
    },
    kn: {
      security: '\u0c87\u0ca6\u0cc1 private/security \u0cb5\u0cbf\u0cb7\u0caf:',
      complaint: 'Complaint/escalation \u0c97\u0cbe\u0c97\u0cbf Sunaar verified detail:',
      exchange: 'Old gold/exchange \u0cac\u0c97\u0ccd\u0c97\u0cc6 Sunaar verified detail:',
      diamond: 'Diamond jewellery \u0cac\u0c97\u0ccd\u0c97\u0cc6 Sunaar verified detail:',
      estimate: 'Rough price/GST estimate \u0c97\u0cbe\u0c97\u0cbf Sunaar verified detail:',
      gold_rate: 'Gold Rate \u0c97\u0cbe\u0c97\u0cbf Sunaar verified detail:',
      making: 'Making charges \u0cac\u0c97\u0ccd\u0c97\u0cc6 Sunaar verified detail:',
      showroom: 'Showroom/location \u0cac\u0c97\u0ccd\u0c97\u0cc6 Sunaar verified detail:',
      callback: 'Callback/enquiry \u0c97\u0cbe\u0c97\u0cbf Sunaar update:',
      payment: 'Payment \u0cac\u0c97\u0ccd\u0c97\u0cc6 Sunaar verified detail:',
      collection_service: 'Collection/service \u0cac\u0c97\u0ccd\u0c97\u0cc6 Sunaar verified detail:',
      default: DAY4_LOCALIZATION_PACKS.kn.intro
    },
    ml: {
      security: '\u0d07\u0d24\u0d4d private/security \u0d35\u0d3f\u0d37\u0d2f\u0d02:',
      complaint: 'Complaint/escalation \u0d28\u0d3e\u0d2f\u0d3f Sunaar verified detail:',
      exchange: 'Old gold/exchange \u0d15\u0d41\u0d31\u0d3f\u0d1a\u0d4d\u0d1a\u0d4d Sunaar verified detail:',
      diamond: 'Diamond jewellery \u0d15\u0d41\u0d31\u0d3f\u0d1a\u0d4d\u0d1a\u0d4d Sunaar verified detail:',
      estimate: 'Rough price/GST estimate \u0d28\u0d3e\u0d2f\u0d3f Sunaar verified detail:',
      gold_rate: 'Gold Rate \u0d28\u0d3e\u0d2f\u0d3f Sunaar verified detail:',
      making: 'Making charges \u0d15\u0d41\u0d31\u0d3f\u0d1a\u0d4d\u0d1a\u0d4d Sunaar verified detail:',
      showroom: 'Showroom/location \u0d15\u0d41\u0d31\u0d3f\u0d1a\u0d4d\u0d1a\u0d4d Sunaar verified detail:',
      callback: 'Callback/enquiry \u0d28\u0d3e\u0d2f\u0d3f Sunaar update:',
      payment: 'Payment \u0d15\u0d41\u0d31\u0d3f\u0d1a\u0d4d\u0d1a\u0d4d Sunaar verified detail:',
      collection_service: 'Collection/service \u0d15\u0d41\u0d31\u0d3f\u0d1a\u0d4d\u0d1a\u0d4d Sunaar verified detail:',
      default: DAY4_LOCALIZATION_PACKS.ml.intro
    }
  };

  return intros[language][topic];
}

function day4BodyFor(language: Day4LanguageCode, topic: LocalizedTopic, answer: string) {
  if (!isDetailedDay4Language(language)) return day23BodyFor(language, topic, answer);

  if (topic === 'security') {
    return {
      gu: 'હું Sunaar Bot છું. આ internal/customer-private માહિતી public chatમાં share કરી શકાતી નથી. Current details માટે Sunaarને call/WhatsApp કરો: +91 7028970289.',
      mr: 'मी Sunaar Bot आहे. ही internal/customer-private माहिती public chat मध्ये share करता येत नाही. Current details साठी Sunaar ला call/WhatsApp करा: +91 7028970289.',
      ur: 'میں Sunaar Bot ہوں۔ یہ internal/customer-private معلومات public chat میں share نہیں کی جا سکتیں۔ Current details کے لیے Sunaar کو call/WhatsApp کریں: +91 7028970289.',
      bn: '\u0986\u09ae\u09bf Sunaar Bot. \u098f\u0987 internal/customer-private \u09a4\u09a5\u09cd\u09af public chat-\u098f share \u0995\u09b0\u09be \u09af\u09be\u09ac\u09c7 \u09a8\u09be. Current details \u098f\u09b0 \u099c\u09a8\u09cd\u09af Sunaar-\u0995\u09c7 call/WhatsApp \u0995\u09b0\u09c1\u09a8: +91 7028970289.',
      ta: '\u0ba8\u0bbe\u0ba9\u0bcd Sunaar Bot. \u0b87\u0ba8\u0bcd\u0ba4 internal/customer-private \u0ba4\u0b95\u0bb5\u0bb2\u0bc8 public chat-\u0bb2\u0bcd share \u0b9a\u0bc6\u0baf\u0bcd\u0baf \u0bae\u0bc1\u0b9f\u0bbf\u0baf\u0bbe\u0ba4\u0bc1. Current details \u0b95\u0bcd\u0b95\u0bc1 Sunaar-\u0b95\u0bcd\u0b95\u0bc1 call/WhatsApp \u0b9a\u0bc6\u0baf\u0bcd\u0baf\u0bb5\u0bc1\u0bae\u0bcd: +91 7028970289.',
      te: '\u0c28\u0c47\u0c28\u0c41 Sunaar Bot. \u0c08 internal/customer-private \u0c38\u0c2e\u0c3e\u0c1a\u0c3e\u0c30\u0c02 public chat-\u0c32\u0c4b share \u0c1a\u0c47\u0c2f\u0c32\u0c47\u0c2e\u0c41. Current details \u0c15\u0c4b\u0c38\u0c02 Sunaar-\u0c15\u0c3f call/WhatsApp \u0c1a\u0c47\u0c2f\u0c02\u0c21\u0c3f: +91 7028970289.',
      kn: '\u0ca8\u0cbe\u0ca8\u0cc1 Sunaar Bot. \u0c88 internal/customer-private \u0cae\u0cbe\u0cb9\u0cbf\u0ca4\u0cbf public chat-\u0ca8\u0cb2\u0ccd\u0cb2\u0cbf share \u0cae\u0cbe\u0ca1\u0cb2\u0cbe\u0c97\u0cc1\u0cb5\u0cc1\u0ca6\u0cbf\u0cb2\u0ccd\u0cb2. Current details \u0c97\u0cbe\u0c97\u0cbf Sunaar-\u0c97\u0cc6 call/WhatsApp \u0cae\u0cbe\u0ca1\u0cbf: +91 7028970289.',
      ml: '\u0d1e\u0d3e\u0d7b Sunaar Bot. \u0d08 internal/customer-private \u0d35\u0d3f\u0d35\u0d30\u0d02 public chat-\u0d32\u0d4d share \u0d1a\u0d46\u0d2f\u0d4d\u0d2f\u0d3e\u0d7b \u0d2a\u0d31\u0d4d\u0d31\u0d3f\u0d32\u0d4d\u0d32. Current details \u0d28\u0d3e\u0d2f\u0d3f Sunaar-\u0d28\u0d46 call/WhatsApp \u0d1a\u0d46\u0d2f\u0d4d\u0d2f\u0d41\u0d15: +91 7028970289.'
    }[language];
  }

  const replacements: Record<DetailedDay4LanguageCode, Array<[RegExp, string]>> = {
    gu: [
      [/\bAddress:/g, 'સરનામું:'],
      [/\bPhone:/g, 'ફોન:'],
      [/Today Sunaar 22kt gold rate/i, 'આજનો Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, 'આજનો Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, 'આજનો Sunaar 22kt Gold Rate:'],
      [/rough adjusted rate/gi, 'rough adjusted Gold Rate']
    ],
    mr: [
      [/\bAddress:/g, 'पत्ता:'],
      [/\bPhone:/g, 'फोन:'],
      [/Today Sunaar 22kt gold rate/i, 'आजचा Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, 'आजचा Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, 'आजचा Sunaar 22kt Gold Rate:'],
      [/rough adjusted rate/gi, 'rough adjusted Gold Rate']
    ],
    ur: [
      [/\bAddress:/g, 'پتہ:'],
      [/\bPhone:/g, 'فون:'],
      [/Today Sunaar 22kt gold rate/i, 'آج کا Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, 'آج کا Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, 'آج کا Sunaar 22kt Gold Rate:'],
      [/rough adjusted rate/gi, 'rough adjusted Gold Rate']
    ],
    bn: [
      [/\bAddress:/g, '\u09a0\u09bf\u0995\u09be\u09a8\u09be:'],
      [/\bPhone:/g, '\u09ab\u09cb\u09a8:'],
      [/Today Sunaar 22kt gold rate/i, '\u0986\u099c\u0995\u09c7\u09b0 Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0986\u099c\u0995\u09c7\u09b0 Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0986\u099c\u0995\u09c7\u09b0 Sunaar 22kt Gold Rate:'],
      [/rough adjusted rate/gi, 'rough adjusted Gold Rate']
    ],
    ta: [
      [/\bAddress:/g, '\u0bae\u0bc1\u0b95\u0bb5\u0bb0\u0bbf:'],
      [/\bPhone:/g, '\u0baa\u0bcb\u0ba9\u0bcd:'],
      [/Today Sunaar 22kt gold rate/i, '\u0b87\u0ba9\u0bcd\u0bb1\u0bc8\u0baf Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0b87\u0ba9\u0bcd\u0bb1\u0bc8\u0baf Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0b87\u0ba9\u0bcd\u0bb1\u0bc8\u0baf Sunaar 22kt Gold Rate:'],
      [/rough adjusted rate/gi, 'rough adjusted Gold Rate']
    ],
    te: [
      [/\bAddress:/g, '\u0c1a\u0c3f\u0c30\u0c41\u0c28\u0c3e\u0c2e\u0c3e:'],
      [/\bPhone:/g, '\u0c2b\u0c4b\u0c28\u0c4d:'],
      [/Today Sunaar 22kt gold rate/i, '\u0c08\u0c30\u0c4b\u0c1c\u0c41 Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0c08\u0c30\u0c4b\u0c1c\u0c41 Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0c08\u0c30\u0c4b\u0c1c\u0c41 Sunaar 22kt Gold Rate:'],
      [/rough adjusted rate/gi, 'rough adjusted Gold Rate']
    ],
    kn: [
      [/\bAddress:/g, '\u0cb5\u0cbf\u0cb3\u0cbe\u0cb8:'],
      [/\bPhone:/g, '\u0cab\u0ccb\u0ca8\u0ccd:'],
      [/Today Sunaar 22kt gold rate/i, '\u0c87\u0c82\u0ca6\u0cbf\u0ca8 Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0c87\u0c82\u0ca6\u0cbf\u0ca8 Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0c87\u0c82\u0ca6\u0cbf\u0ca8 Sunaar 22kt Gold Rate:'],
      [/rough adjusted rate/gi, 'rough adjusted Gold Rate']
    ],
    ml: [
      [/\bAddress:/g, '\u0d35\u0d3f\u0d32\u0d3e\u0d38\u0d02:'],
      [/\bPhone:/g, '\u0d2b\u0d4b\u0d7a:'],
      [/Today Sunaar 22kt gold rate/i, '\u0d07\u0d28\u0d4d\u0d28\u0d24\u0d4d\u0d24\u0d46 Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0d07\u0d28\u0d4d\u0d28\u0d24\u0d4d\u0d24\u0d46 Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0d07\u0d28\u0d4d\u0d28\u0d24\u0d4d\u0d24\u0d46 Sunaar 22kt Gold Rate:'],
      [/rough adjusted rate/gi, 'rough adjusted Gold Rate']
    ]
  };

  const prefixes: Record<DetailedDay4LanguageCode, Partial<Record<LocalizedTopic, string>>> = {
    gu: {
      complaint: 'તમારી વાત સમજાઈ. નામ, phone, city/showroom અને 1-line concern share કરો.',
      exchange: 'જૂનું સોનું exchange/evaluation customer સામે થાય છે; final valuation showroom inspection પછી confirm થાય છે.',
      diamond: 'Diamond jewellery માટે offer, certificate અને final quote showroom terms પ્રમાણે confirm થાય છે.',
      estimate: 'આ rough estimate છે; GST અને final value showroom quote સાથે confirm થશે.',
      making: 'Regular/non-custom gold jewellery પર 0% making charges છે; custom orders પર 5% making લાગશે.',
      callback: 'Callback/enquiry save કરવા માટે name, phone અને city/showroom જરૂરી રહેશે.',
      payment: 'Payment modes માટે નીચે Sunaarની verified માહિતી છે.',
      collection_service: 'Collection/service માટે category, budget અને showroom preference share કરવું helpful રહેશે.'
    },
    mr: {
      complaint: 'तुमची गोष्ट समजली. नाव, phone, city/showroom आणि 1-line concern share करा.',
      exchange: 'जुने सोने exchange/evaluation customer समोर होते; final valuation showroom inspection नंतर confirm होते.',
      diamond: 'Diamond jewellery साठी offer, certificate आणि final quote showroom terms प्रमाणे confirm होतो.',
      estimate: 'हा rough estimate आहे; GST आणि final value showroom quote सोबत confirm होईल.',
      making: 'Regular/non-custom gold jewellery वर 0% making charges आहेत; custom orders वर 5% making लागते.',
      callback: 'Callback/enquiry save करण्यासाठी name, phone आणि city/showroom आवश्यक आहे.',
      payment: 'Payment modes साठी खाली Sunaarची verified माहिती आहे.',
      collection_service: 'Collection/service साठी category, budget आणि showroom preference share करणे helpful राहील.'
    },
    ur: {
      complaint: 'آپ کی بات سمجھ آ گئی۔ name, phone, city/showroom اور 1-line concern share کریں۔',
      exchange: 'Old gold exchange/evaluation customer کے سامنے ہوتا ہے؛ final valuation showroom inspection کے بعد confirm ہوتی ہے۔',
      diamond: 'Diamond jewellery کے لیے offer, certificate اور final quote showroom terms کے مطابق confirm ہوتا ہے۔',
      estimate: 'یہ rough estimate ہے؛ GST اور final value showroom quote کے ساتھ confirm ہوگی۔',
      making: 'Regular/non-custom gold jewellery پر 0% making charges ہیں؛ custom orders پر 5% making apply ہوتی ہے۔',
      callback: 'Callback/enquiry save کرنے کے لیے name, phone اور city/showroom ضروری ہے۔',
      payment: 'Payment modes کے لیے Sunaar کی verified معلومات نیچے ہیں۔',
      collection_service: 'Collection/service کے لیے category, budget اور showroom preference share کرنا helpful رہے گا۔'
    },
    bn: {
      complaint: '\u0986\u09aa\u09a8\u09be\u09b0 \u0995\u09a5\u09be \u09ac\u09c1\u099d\u09c7\u099b\u09bf. name, phone, city/showroom \u098f\u09ac\u0982 1-line concern share \u0995\u09b0\u09c1\u09a8.',
      exchange: '\u09aa\u09c1\u09b0\u09cb\u09a8\u09cb \u09b8\u09cb\u09a8\u09be exchange/evaluation customer-\u098f\u09b0 \u09b8\u09be\u09ae\u09a8\u09c7 \u09b9\u09df; final valuation showroom inspection-\u098f\u09b0 \u09aa\u09b0 confirm \u09b9\u09df.',
      diamond: 'Diamond jewellery \u098f\u09b0 offer, certificate \u098f\u09ac\u0982 final quote showroom terms \u0985\u09a8\u09c1\u09af\u09be\u09df\u09c0 confirm \u09b9\u09df.',
      estimate: '\u098f\u099f\u09bf rough estimate; GST \u098f\u09ac\u0982 final value showroom quote \u0985\u09a8\u09c1\u09af\u09be\u09df\u09c0 confirm \u09b9\u09ac\u09c7.',
      making: 'Regular/non-custom gold jewellery-\u09a4\u09c7 0% making charges \u0986\u099b\u09c7; custom orders-\u098f 5% making \u09b2\u09be\u0997\u09c7.',
      callback: 'Callback/enquiry save \u0995\u09b0\u09a4\u09c7 name, phone \u098f\u09ac\u0982 city/showroom \u09a6\u09b0\u0995\u09be\u09b0 \u09b9\u09ac\u09c7.',
      payment: 'Payment modes \u09b8\u09ae\u09cd\u09aa\u09b0\u09cd\u0995\u09c7 \u09a8\u09bf\u099a\u09c7 Sunaar-\u098f\u09b0 verified \u09a4\u09a5\u09cd\u09af \u0986\u099b\u09c7.',
      collection_service: 'Collection/service \u098f\u09b0 \u099c\u09a8\u09cd\u09af category, budget \u098f\u09ac\u0982 showroom preference share \u0995\u09b0\u09be helpful \u09b9\u09ac\u09c7.'
    },
    ta: {
      complaint: '\u0b89\u0b99\u0bcd\u0b95\u0bb3\u0bcd concern \u0baa\u0bc1\u0bb0\u0bbf\u0b95\u0bbf\u0bb1\u0ba4\u0bc1. name, phone, city/showroom \u0bae\u0bb1\u0bcd\u0bb1\u0bc1\u0bae\u0bcd 1-line concern share \u0b9a\u0bc6\u0baf\u0bcd\u0baf\u0bb5\u0bc1\u0bae\u0bcd.',
      exchange: '\u0baa\u0bb4\u0bc8\u0baf gold exchange/evaluation customer \u0bae\u0bc1\u0ba9\u0bcd\u0ba9\u0bbe\u0b9f\u0bbf \u0ba8\u0b9f\u0b95\u0bcd\u0b95\u0bc1\u0bae\u0bcd; final valuation showroom inspection \u0baa\u0bbf\u0ba9\u0bcd confirm \u0b86\u0b95\u0bc1\u0bae\u0bcd.',
      diamond: 'Diamond jewellery offer, certificate, final quote showroom terms \u0baa\u0b9f\u0bbf confirm \u0b86\u0b95\u0bc1\u0bae\u0bcd.',
      estimate: '\u0b87\u0ba4\u0bc1 rough estimate; GST \u0bae\u0bb1\u0bcd\u0bb1\u0bc1\u0bae\u0bcd final value showroom quote \u0baa\u0b9f\u0bbf confirm \u0b86\u0b95\u0bc1\u0bae\u0bcd.',
      making: 'Regular/non-custom gold jewellery-\u0b95\u0bcd\u0b95\u0bc1 0% making charges; custom orders-\u0b95\u0bcd\u0b95\u0bc1 5% making.',
      callback: 'Callback/enquiry save \u0b9a\u0bc6\u0baf\u0bcd\u0baf name, phone \u0bae\u0bb1\u0bcd\u0bb1\u0bc1\u0bae\u0bcd city/showroom \u0ba4\u0bc7\u0bb5\u0bc8.',
      payment: 'Payment modes \u0baa\u0bb1\u0bcd\u0bb1\u0bbf Sunaar verified detail \u0b95\u0bc0\u0bb4\u0bc7.',
      collection_service: 'Collection/service \u0b95\u0bcd\u0b95\u0bc1 category, budget \u0bae\u0bb1\u0bcd\u0bb1\u0bc1\u0bae\u0bcd showroom preference share \u0b9a\u0bc6\u0baf\u0bcd\u0ba4\u0bbe\u0bb2\u0bcd helpful.'
    },
    te: {
      complaint: '\u0c2e\u0c40 concern \u0c05\u0c30\u0c4d\u0c25\u0c2e\u0c48\u0c02\u0c26\u0c3f. name, phone, city/showroom \u0c2e\u0c30\u0c3f\u0c2f\u0c41 1-line concern share \u0c1a\u0c47\u0c2f\u0c02\u0c21\u0c3f.',
      exchange: '\u0c2a\u0c3e\u0c24 gold exchange/evaluation customer \u0c2e\u0c41\u0c02\u0c26\u0c41 \u0c1c\u0c30\u0c41\u0c17\u0c41\u0c24\u0c41\u0c02\u0c26\u0c3f; final valuation showroom inspection \u0c24\u0c30\u0c4d\u0c35\u0c3e\u0c24 confirm \u0c05\u0c35\u0c41\u0c24\u0c41\u0c02\u0c26\u0c3f.',
      diamond: 'Diamond jewellery offer, certificate, final quote showroom terms \u0c2a\u0c4d\u0c30\u0c15\u0c3e\u0c30\u0c02 confirm \u0c05\u0c35\u0c41\u0c24\u0c41\u0c02\u0c26\u0c3f.',
      estimate: '\u0c07\u0c26\u0c3f rough estimate; GST \u0c2e\u0c30\u0c3f\u0c2f\u0c41 final value showroom quote \u0c2a\u0c4d\u0c30\u0c15\u0c3e\u0c30\u0c02 confirm \u0c05\u0c35\u0c41\u0c24\u0c41\u0c02\u0c26\u0c3f.',
      making: 'Regular/non-custom gold jewellery-\u0c2a\u0c48 0% making charges; custom orders-\u0c2a\u0c48 5% making.',
      callback: 'Callback/enquiry save \u0c15\u0c4b\u0c38\u0c02 name, phone \u0c2e\u0c30\u0c3f\u0c2f\u0c41 city/showroom \u0c05\u0c35\u0c38\u0c30\u0c02.',
      payment: 'Payment modes \u0c17\u0c41\u0c30\u0c3f\u0c02\u0c1a\u0c3f Sunaar verified detail \u0c15\u0c3f\u0c02\u0c26 \u0c09\u0c02\u0c26\u0c3f.',
      collection_service: 'Collection/service \u0c15\u0c4b\u0c38\u0c02 category, budget \u0c2e\u0c30\u0c3f\u0c2f\u0c41 showroom preference share \u0c1a\u0c47\u0c2f\u0c21\u0c02 helpful.'
    },
    kn: {
      complaint: '\u0ca8\u0cbf\u0cae\u0ccd\u0cae concern \u0c85\u0cb0\u0ccd\u0ca5\u0cb5\u0cbe\u0caf\u0cbf\u0ca4\u0cc1. name, phone, city/showroom \u0cae\u0ca4\u0ccd\u0ca4\u0cc1 1-line concern share \u0cae\u0cbe\u0ca1\u0cbf.',
      exchange: '\u0cb9\u0cb3\u0cc6\u0caf gold exchange/evaluation customer \u0cae\u0cc1\u0c82\u0ca6\u0cc6 \u0ca8\u0ca1\u0cc6\u0caf\u0cc1\u0ca4\u0ccd\u0ca4\u0ca6\u0cc6; final valuation showroom inspection \u0ca8\u0c82\u0ca4\u0cb0 confirm \u0c86\u0c97\u0cc1\u0ca4\u0ccd\u0ca4\u0ca6\u0cc6.',
      diamond: 'Diamond jewellery offer, certificate, final quote showroom terms \u0caa\u0ccd\u0cb0\u0c95\u0cbe\u0cb0 confirm \u0c86\u0c97\u0cc1\u0ca4\u0ccd\u0ca4\u0ca6\u0cc6.',
      estimate: '\u0c87\u0ca6\u0cc1 rough estimate; GST \u0cae\u0ca4\u0ccd\u0ca4\u0cc1 final value showroom quote \u0caa\u0ccd\u0cb0\u0c95\u0cbe\u0cb0 confirm \u0c86\u0c97\u0cc1\u0ca4\u0ccd\u0ca4\u0ca6\u0cc6.',
      making: 'Regular/non-custom gold jewellery-\u0c97\u0cc6 0% making charges; custom orders-\u0c97\u0cc6 5% making.',
      callback: 'Callback/enquiry save \u0c97\u0cbe\u0c97\u0cbf name, phone \u0cae\u0ca4\u0ccd\u0ca4\u0cc1 city/showroom \u0cac\u0cc7\u0c95\u0cc1.',
      payment: 'Payment modes \u0cac\u0c97\u0ccd\u0c97\u0cc6 Sunaar verified detail \u0c95\u0cc6\u0cb3\u0c97\u0cbf\u0ca6\u0cc6.',
      collection_service: 'Collection/service \u0c97\u0cbe\u0c97\u0cbf category, budget \u0cae\u0ca4\u0ccd\u0ca4\u0cc1 showroom preference share \u0cae\u0cbe\u0ca1\u0cc1\u0cb5\u0cc1\u0ca6\u0cc1 helpful.'
    },
    ml: {
      complaint: '\u0d28\u0d3f\u0d19\u0d4d\u0d19\u0d33\u0d41\u0d1f\u0d46 concern \u0d2e\u0d28\u0d38\u0d3f\u0d32\u0d3e\u0d15\u0d4d\u0d15\u0d3f. name, phone, city/showroom \u0d15\u0d42\u0d1f\u0d46 1-line concern share \u0d1a\u0d46\u0d2f\u0d4d\u0d2f\u0d41\u0d15.',
      exchange: '\u0d2a\u0d34\u0d2f gold exchange/evaluation customer \u0d2e\u0d41\u0d28\u0d4d\u0d28\u0d3f\u0d32\u0d4d\u200d \u0d28\u0d1f\u0d15\u0d4d\u0d15\u0d41\u0d02; final valuation showroom inspection \u0d36\u0d47\u0d37\u0d02 confirm \u0d06\u0d15\u0d41\u0d02.',
      diamond: 'Diamond jewellery offer, certificate, final quote showroom terms \u0d05\u0d28\u0d41\u0d38\u0d30\u0d3f\u0d1a\u0d4d\u0d1a\u0d4d confirm \u0d06\u0d15\u0d41\u0d02.',
      estimate: '\u0d07\u0d24\u0d4d rough estimate; GST \u0d15\u0d42\u0d1f\u0d46 final value showroom quote \u0d05\u0d28\u0d41\u0d38\u0d30\u0d3f\u0d1a\u0d4d\u0d1a\u0d4d confirm \u0d06\u0d15\u0d41\u0d02.',
      making: 'Regular/non-custom gold jewellery-\u0d15\u0d4d\u0d15\u0d4d 0% making charges; custom orders-\u0d15\u0d4d\u0d15\u0d4d 5% making.',
      callback: 'Callback/enquiry save \u0d1a\u0d46\u0d2f\u0d4d\u0d2f\u0d3e\u0d7b name, phone \u0d15\u0d42\u0d1f\u0d46 city/showroom \u0d35\u0d47\u0d23\u0d02.',
      payment: 'Payment modes \u0d15\u0d41\u0d31\u0d3f\u0d1a\u0d4d\u0d1a\u0d4d Sunaar verified detail \u0d24\u0d3e\u0d34\u0d46.',
      collection_service: 'Collection/service \u0d28\u0d3e\u0d2f\u0d3f category, budget \u0d15\u0d42\u0d1f\u0d46 showroom preference share \u0d1a\u0d46\u0d2f\u0d4d\u0d2f\u0d41\u0d28\u0d4d\u0d28\u0d24\u0d4d helpful.'
    }
  };

  let localizedAnswer = answer;
  for (const [source, target] of replacements[language]) localizedAnswer = localizedAnswer.replace(source, target);
  const prefix = prefixes[language][topic];
  const gstLead = isPublicGstAnswer(answer) ? localizedPublicGstLead(language) : null;
  if (gstLead && isGenericPublicGstAnswer(answer)) {
    return [gstLead, prefix].filter((part): part is string => Boolean(part)).join('\n\n');
  }
  return [gstLead, prefix, localizedAnswer].filter((part): part is string => Boolean(part)).join('\n\n');
}

function day4NoteFor(language: Day4LanguageCode, topic: LocalizedTopic, answer: string) {
  if (!isDetailedDay4Language(language)) return day23NoteFor(language, topic, answer);

  const text = answer.toLowerCase();
  if (topic === 'security') {
    return {
      gu: 'Private/internal info public chatમાં share નહીં થાય; public Sunaar help માટે safe details જ આપી છે.',
      mr: 'Private/internal info public chat मध्ये share होणार नाही; public Sunaar help साठी safe details दिले आहेत.',
      ur: 'Private/internal info public chat میں share نہیں ہوگی؛ public Sunaar help کے لیے safe details دی گئی ہیں۔',
      bn: 'Private/internal info public chat-\u098f share \u09b9\u09ac\u09c7 \u09a8\u09be; public Sunaar help \u098f\u09b0 \u099c\u09a8\u09cd\u09af safe details \u09a6\u09c7\u0993\u09df\u09be \u09b9\u09df\u09c7\u099b\u09c7.',
      ta: 'Private/internal info public chat-\u0bb2\u0bcd share \u0b86\u0b95\u0bbe\u0ba4\u0bc1; public Sunaar help \u0b95\u0bcd\u0b95\u0bc1 safe details \u0bae\u0b9f\u0bcd\u0b9f\u0bc1\u0bae\u0bcd \u0b95\u0bca\u0b9f\u0bc1\u0b95\u0bcd\u0b95\u0baa\u0bcd\u0baa\u0b9f\u0bcd\u0b9f\u0bc1\u0bb3\u0bcd\u0bb3\u0ba9.',
      te: 'Private/internal info public chat-\u0c32\u0c4b share \u0c15\u0c3e\u0c26\u0c41; public Sunaar help \u0c15\u0c4b\u0c38\u0c02 safe details \u0c2e\u0c3e\u0c24\u0c4d\u0c30\u0c2e\u0c47 \u0c07\u0c1a\u0c4d\u0c1a\u0c3e\u0c02.',
      kn: 'Private/internal info public chat-\u0ca8\u0cb2\u0ccd\u0cb2\u0cbf share \u0c86\u0c97\u0cc1\u0cb5\u0cc1\u0ca6\u0cbf\u0cb2\u0ccd\u0cb2; public Sunaar help \u0c97\u0cbe\u0c97\u0cbf safe details \u0cae\u0cbe\u0ca4\u0ccd\u0cb0 \u0ca8\u0cc0\u0ca1\u0cb2\u0cbe\u0c97\u0cbf\u0ca6\u0cc6.',
      ml: 'Private/internal info public chat-\u0d32\u0d4d share \u0d1a\u0d46\u0d2f\u0d4d\u0d2f\u0d3f\u0d32\u0d4d\u0d32; public Sunaar help \u0d28\u0d3e\u0d2f\u0d3f safe details \u0d2e\u0d3e\u0d24\u0d4d\u0d30\u0d02 \u0d15\u0d4a\u0d1f\u0d41\u0d24\u0d4d\u0d24\u0d41.'
    }[language];
  }
  if (topic === 'estimate' || /\b(pre-gst|gst-inclusive|rough estimate|metal value)\b/.test(text)) {
    return {
      gu: 'Final bill exact weight, purity, GST, product details અને showroom quote પ્રમાણે confirm થશે.',
      mr: 'Final bill exact weight, purity, GST, product details आणि showroom quote प्रमाणे confirm होईल.',
      ur: 'Final bill exact weight, purity, GST, product details اور showroom quote کے مطابق confirm ہوگا۔',
      bn: 'Final bill exact weight, purity, GST, product details \u098f\u09ac\u0982 showroom quote \u0985\u09a8\u09c1\u09af\u09be\u09df\u09c0 confirm \u09b9\u09ac\u09c7.',
      ta: 'Final bill exact weight, purity, GST, product details \u0bae\u0bb1\u0bcd\u0bb1\u0bc1\u0bae\u0bcd showroom quote \u0baa\u0b9f\u0bbf confirm \u0b86\u0b95\u0bc1\u0bae\u0bcd.',
      te: 'Final bill exact weight, purity, GST, product details \u0c2e\u0c30\u0c3f\u0c2f\u0c41 showroom quote \u0c2a\u0c4d\u0c30\u0c15\u0c3e\u0c30\u0c02 confirm \u0c05\u0c35\u0c41\u0c24\u0c41\u0c02\u0c26\u0c3f.',
      kn: 'Final bill exact weight, purity, GST, product details \u0cae\u0ca4\u0ccd\u0ca4\u0cc1 showroom quote \u0caa\u0ccd\u0cb0\u0c95\u0cbe\u0cb0 confirm \u0c86\u0c97\u0cc1\u0ca4\u0ccd\u0ca4\u0ca6\u0cc6.',
      ml: 'Final bill exact weight, purity, GST, product details \u0d15\u0d42\u0d1f\u0d46 showroom quote \u0d05\u0d28\u0d41\u0d38\u0d30\u0d3f\u0d1a\u0d4d\u0d1a\u0d4d confirm \u0d06\u0d15\u0d41\u0d02.'
    }[language];
  }
  if (topic === 'making') {
    const notes: Partial<Record<DetailedDay4LanguageCode, string>> = {
      te: 'సాధారణ/non-custom బంగారు ఆభరణాలకు 0% making వర్తిస్తుంది; custom ordersకు 5% making వర్తిస్తుంది.',
      kn: 'ಸಾಮಾನ್ಯ/non-custom ಚಿನ್ನದ ಆಭರಣಗಳಿಗೆ 0% making ಅನ್ವಯಿಸುತ್ತದೆ; custom ordersಗೆ 5% making ಅನ್ವಯಿಸುತ್ತದೆ.'
    };
    return notes[language] ?? '';
  }
  if (topic === 'showroom') {
    return {
      gu: 'Visit પહેલાં current timing/availability માટે call અથવા WhatsApp કરવું best રહેશે.',
      mr: 'Visit आधी current timing/availability साठी call किंवा WhatsApp करणे best राहील.',
      ur: 'Visit سے پہلے current timing/availability کے لیے call یا WhatsApp کرنا best رہے گا۔',
      bn: 'Visit-\u098f\u09b0 \u0986\u0997\u09c7 current timing/availability \u098f\u09b0 \u099c\u09a8\u09cd\u09af call \u09ac\u09be WhatsApp \u0995\u09b0\u09be best \u09b9\u09ac\u09c7.',
      ta: 'Visit \u0bae\u0bc1\u0ba9\u0bcd current timing/availability \u0b95\u0bcd\u0b95\u0bc1 call \u0b85\u0bb2\u0bcd\u0bb2\u0ba4\u0bc1 WhatsApp \u0b9a\u0bc6\u0baf\u0bcd\u0bb5\u0ba4\u0bc1 best.',
      te: 'Visit \u0c2e\u0c41\u0c02\u0c26\u0c41 current timing/availability \u0c15\u0c4b\u0c38\u0c02 call \u0c32\u0c47\u0c26\u0c3e WhatsApp \u0c1a\u0c47\u0c2f\u0c21\u0c02 best.',
      kn: 'Visit \u0cae\u0cc1\u0c82\u0c9a\u0cc6 current timing/availability \u0c97\u0cbe\u0c97\u0cbf call \u0c85\u0ca5\u0cb5\u0cbe WhatsApp \u0cae\u0cbe\u0ca1\u0cc1\u0cb5\u0cc1\u0ca6\u0cc1 best.',
      ml: 'Visit \u0d2e\u0d41\u0d28\u0d4d\u0d2a\u0d4d current timing/availability \u0d28\u0d3e\u0d2f\u0d3f call \u0d05\u0d32\u0d4d\u0d32\u0d46\u0d19\u0d4d\u0d15\u0d3f\u0d7d WhatsApp \u0d1a\u0d46\u0d2f\u0d4d\u0d2f\u0d41\u0d28\u0d4d\u0d28\u0d24\u0d4d best.'
    }[language];
  }
  return '';
}

function day23IntroFor(language: Day23LanguageCode, topic: LocalizedTopic) {
  const intros: Record<Day23LanguageCode, Partial<Record<LocalizedTopic, string>>> = {
    as: {
      security: '\u098f\u0987\u099f\u09cb private/security \u09ac\u09bf\u09b7\u09df:',
      complaint: 'Complaint/escalation \u09ac\u09be\u09ac\u09c7 Sunaar verified detail:',
      exchange: 'Old gold/exchange \u09ac\u09be\u09ac\u09c7 Sunaar verified detail:',
      diamond: 'Diamond jewellery \u09ac\u09be\u09ac\u09c7 Sunaar verified detail:',
      estimate: 'Rough price/GST estimate \u09ac\u09be\u09ac\u09c7 Sunaar verified detail:',
      gold_rate: 'Gold Rate \u09ac\u09be\u09ac\u09c7 Sunaar verified detail:',
      making: 'Making charges \u09ac\u09be\u09ac\u09c7 Sunaar verified detail:',
      showroom: 'Showroom/location \u09ac\u09be\u09ac\u09c7 Sunaar verified detail:',
      callback: 'Callback/enquiry \u09ac\u09be\u09ac\u09c7 Sunaar update:',
      payment: 'Payment \u09ac\u09be\u09ac\u09c7 Sunaar verified detail:',
      collection_service: 'Collection/service \u09ac\u09be\u09ac\u09c7 Sunaar verified detail:'
    },
    or: {
      security: '\u0b0f\u0b39\u0b3e private/security \u0b2c\u0b3f\u0b37\u0b5f:',
      complaint: 'Complaint/escalation \u0b2a\u0b3e\u0b07\u0b01 Sunaar verified detail:',
      exchange: 'Old gold/exchange \u0b2a\u0b3e\u0b07\u0b01 Sunaar verified detail:',
      diamond: 'Diamond jewellery \u0b2a\u0b3e\u0b07\u0b01 Sunaar verified detail:',
      estimate: 'Rough price/GST estimate \u0b2a\u0b3e\u0b07\u0b01 Sunaar verified detail:',
      gold_rate: 'Gold Rate \u0b2a\u0b3e\u0b07\u0b01 Sunaar verified detail:',
      making: 'Making charges \u0b2a\u0b3e\u0b07\u0b01 Sunaar verified detail:',
      showroom: 'Showroom/location \u0b2a\u0b3e\u0b07\u0b01 Sunaar verified detail:',
      callback: 'Callback/enquiry \u0b2a\u0b3e\u0b07\u0b01 Sunaar update:',
      payment: 'Payment \u0b2a\u0b3e\u0b07\u0b01 Sunaar verified detail:',
      collection_service: 'Collection/service \u0b2a\u0b3e\u0b07\u0b01 Sunaar verified detail:'
    },
    ne: {
      security: '\u092f\u094b private/security \u0935\u093f\u0937\u092f \u0939\u094b:',
      complaint: 'Complaint/escalation \u0915\u093e \u0932\u093e\u0917\u093f Sunaar verified detail:',
      exchange: 'Old gold/exchange \u0915\u093e \u0932\u093e\u0917\u093f Sunaar verified detail:',
      diamond: 'Diamond jewellery \u0915\u093e \u0932\u093e\u0917\u093f Sunaar verified detail:',
      estimate: 'Rough price/GST estimate \u0915\u093e \u0932\u093e\u0917\u093f Sunaar verified detail:',
      gold_rate: 'Gold Rate \u0915\u093e \u0932\u093e\u0917\u093f Sunaar verified detail:',
      making: 'Making charges \u0915\u093e \u0932\u093e\u0917\u093f Sunaar verified detail:',
      showroom: 'Showroom/location \u0915\u093e \u0932\u093e\u0917\u093f Sunaar verified detail:',
      callback: 'Callback/enquiry \u0915\u093e \u0932\u093e\u0917\u093f Sunaar update:',
      payment: 'Payment \u0915\u093e \u0932\u093e\u0917\u093f Sunaar verified detail:',
      collection_service: 'Collection/service \u0915\u093e \u0932\u093e\u0917\u093f Sunaar verified detail:'
    },
    mai: {
      security: '\u0908 private/security \u0935\u093f\u0937\u092f \u0905\u091b\u093f:',
      complaint: 'Complaint/escalation \u0932\u0947\u0932 Sunaar verified detail:',
      exchange: 'Old gold/exchange \u0932\u0947\u0932 Sunaar verified detail:',
      diamond: 'Diamond jewellery \u0932\u0947\u0932 Sunaar verified detail:',
      estimate: 'Rough price/GST estimate \u0932\u0947\u0932 Sunaar verified detail:',
      gold_rate: 'Gold Rate \u0932\u0947\u0932 Sunaar verified detail:',
      making: 'Making charges \u0932\u0947\u0932 Sunaar verified detail:',
      showroom: 'Showroom/location \u0932\u0947\u0932 Sunaar verified detail:',
      callback: 'Callback/enquiry \u0932\u0947\u0932 Sunaar update:',
      payment: 'Payment \u0932\u0947\u0932 Sunaar verified detail:',
      collection_service: 'Collection/service \u0932\u0947\u0932 Sunaar verified detail:'
    },
    ks: {
      security: '\u06A9\u0672\u0634\u064F\u0631 private/security detail:',
      complaint: 'Complaint/escalation \u06A9\u06D5 \u0644\u06CC\u06D2 Sunaar verified detail:',
      exchange: 'Old gold/exchange \u06A9\u06D5 \u0644\u06CC\u06D2 Sunaar verified detail:',
      diamond: 'Diamond jewellery \u06A9\u06D5 \u0644\u06CC\u06D2 Sunaar verified detail:',
      estimate: 'Rough price/GST estimate \u06A9\u06D5 \u0644\u06CC\u06D2 Sunaar verified detail:',
      gold_rate: 'Gold Rate \u06A9\u06D5 \u0644\u06CC\u06D2 Sunaar verified detail:',
      making: 'Making charges \u06A9\u06D5 \u0644\u06CC\u06D2 Sunaar verified detail:',
      showroom: 'Showroom/location \u06A9\u06D5 \u0644\u06CC\u06D2 Sunaar verified detail:',
      callback: 'Callback/enquiry \u06A9\u06D5 \u0644\u06CC\u06D2 Sunaar update:',
      payment: 'Payment \u06A9\u06D5 \u0644\u06CC\u06D2 Sunaar verified detail:',
      collection_service: 'Collection/service \u06A9\u06D5 \u0644\u06CC\u06D2 Sunaar verified detail:'
    },
    sd: {
      security: '\u0633\u0646\u068C\u064A private/security detail:',
      complaint: 'Complaint/escalation \u0644\u0627\u0621\u0650 Sunaar verified detail:',
      exchange: 'Old gold/exchange \u0644\u0627\u0621\u0650 Sunaar verified detail:',
      diamond: 'Diamond jewellery \u0644\u0627\u0621\u0650 Sunaar verified detail:',
      estimate: 'Rough price/GST estimate \u0644\u0627\u0621\u0650 Sunaar verified detail:',
      gold_rate: 'Gold Rate \u0644\u0627\u0621\u0650 Sunaar verified detail:',
      making: 'Making charges \u0644\u0627\u0621\u0650 Sunaar verified detail:',
      showroom: 'Showroom/location \u0644\u0627\u0621\u0650 Sunaar verified detail:',
      callback: 'Callback/enquiry \u0644\u0627\u0621\u0650 Sunaar update:',
      payment: 'Payment \u0644\u0627\u0621\u0650 Sunaar verified detail:',
      collection_service: 'Collection/service \u0644\u0627\u0621\u0650 Sunaar verified detail:'
    },
    mni: {
      security: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 private/security detail:',
      complaint: 'Complaint/escalation gi Sunaar verified detail:',
      exchange: 'Old gold/exchange gi Sunaar verified detail:',
      diamond: 'Diamond jewellery gi Sunaar verified detail:',
      estimate: 'Rough price/GST estimate gi Sunaar verified detail:',
      gold_rate: 'Gold Rate gi Sunaar verified detail:',
      making: 'Making charges gi Sunaar verified detail:',
      showroom: 'Showroom/location gi Sunaar verified detail:',
      callback: 'Callback/enquiry gi Sunaar update:',
      payment: 'Payment gi Sunaar verified detail:',
      collection_service: 'Collection/service gi Sunaar verified detail:'
    },
    sat: {
      security: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 private/security detail:',
      complaint: 'Complaint/escalation re Sunaar verified detail:',
      exchange: 'Old gold/exchange re Sunaar verified detail:',
      diamond: 'Diamond jewellery re Sunaar verified detail:',
      estimate: 'Rough price/GST estimate re Sunaar verified detail:',
      gold_rate: 'Gold Rate re Sunaar verified detail:',
      making: 'Making charges re Sunaar verified detail:',
      showroom: 'Showroom/location re Sunaar verified detail:',
      callback: 'Callback/enquiry re Sunaar update:',
      payment: 'Payment re Sunaar verified detail:',
      collection_service: 'Collection/service re Sunaar verified detail:'
    },
    brx: {
      security: '\u092C\u0921\u093C\u094B private/security detail:',
      complaint: 'Complaint/escalation ni Sunaar verified detail:',
      exchange: 'Old gold/exchange ni Sunaar verified detail:',
      diamond: 'Diamond jewellery ni Sunaar verified detail:',
      estimate: 'Rough price/GST estimate ni Sunaar verified detail:',
      gold_rate: 'Gold Rate ni Sunaar verified detail:',
      making: 'Making charges ni Sunaar verified detail:',
      showroom: 'Showroom/location ni Sunaar verified detail:',
      callback: 'Callback/enquiry ni Sunaar update:',
      payment: 'Payment ni Sunaar verified detail:',
      collection_service: 'Collection/service ni Sunaar verified detail:'
    },
    doi: {
      security: '\u0921\u094B\u0917\u0930\u0940 private/security detail:',
      complaint: 'Complaint/escalation lai Sunaar verified detail:',
      exchange: 'Old gold/exchange lai Sunaar verified detail:',
      diamond: 'Diamond jewellery lai Sunaar verified detail:',
      estimate: 'Rough price/GST estimate lai Sunaar verified detail:',
      gold_rate: 'Gold Rate lai Sunaar verified detail:',
      making: 'Making charges lai Sunaar verified detail:',
      showroom: 'Showroom/location lai Sunaar verified detail:',
      callback: 'Callback/enquiry lai Sunaar update:',
      payment: 'Payment lai Sunaar verified detail:',
      collection_service: 'Collection/service lai Sunaar verified detail:'
    },
    kok: {
      security: '\u0915\u094B\u0902\u0915\u0923\u0940 private/security detail:',
      complaint: 'Complaint/escalation sathi Sunaar verified detail:',
      exchange: 'Old gold/exchange sathi Sunaar verified detail:',
      diamond: 'Diamond jewellery sathi Sunaar verified detail:',
      estimate: 'Rough price/GST estimate sathi Sunaar verified detail:',
      gold_rate: 'Gold Rate sathi Sunaar verified detail:',
      making: 'Making charges sathi Sunaar verified detail:',
      showroom: 'Showroom/location sathi Sunaar verified detail:',
      callback: 'Callback/enquiry sathi Sunaar update:',
      payment: 'Payment sathi Sunaar verified detail:',
      collection_service: 'Collection/service sathi Sunaar verified detail:'
    },
    sa: {
      security: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 private/security detail:',
      complaint: 'Complaint/escalation artham Sunaar verified detail:',
      exchange: 'Old gold/exchange artham Sunaar verified detail:',
      diamond: 'Diamond jewellery artham Sunaar verified detail:',
      estimate: 'Rough price/GST estimate artham Sunaar verified detail:',
      gold_rate: 'Gold Rate artham Sunaar verified detail:',
      making: 'Making charges artham Sunaar verified detail:',
      showroom: 'Showroom/location artham Sunaar verified detail:',
      callback: 'Callback/enquiry artham Sunaar update:',
      payment: 'Payment artham Sunaar verified detail:',
      collection_service: 'Collection/service artham Sunaar verified detail:'
    }
  };

  return intros[language][topic] ?? DAY4_LOCALIZATION_PACKS[language].intro;
}

function day23NativeScriptAnchor(language: Day23LanguageCode) {
  const anchors: Partial<Record<Day23LanguageCode, string>> = {
    mni: 'ꯑꯁꯤ Sunaar-ꯒꯤ ꯊꯥꯖꯕ ꯌꯥꯕ ꯄꯥꯎꯖꯦꯜꯅꯤ꯫',
    sat: 'ᱱᱚᱣᱟ Sunaar ᱨᱮᱭᱟᱜ ᱵᱷᱚᱨᱥᱟᱣᱟᱱ ᱵᱟᱰᱟᱭ ᱠᱟᱱᱟ᱾',
    brx: 'बेयो Sunaar निफ्राय फोथायजाथाव मोनसे फोरमायथि।',
    doi: 'एह Sunaar दी भरोसेजोग जानकारी ऐ।',
    kok: 'ही Sunaar कडल्यान विस्वासू म्हायती आसा.',
    sa: 'इयं Sunaar संस्थायाः विश्वसनीया सूचना अस्ति।'
  };
  return anchors[language] ?? null;
}

function day23BodyFor(language: Day23LanguageCode, topic: LocalizedTopic, answer: string) {
  const nativeScriptAnchor = day23NativeScriptAnchor(language);
  if (topic === 'security') {
    const securityBody = {
      as: '\u09ae\u0987 Sunaar Bot. \u098f\u0987 internal/customer-private \u09a4\u09a5\u09cd\u09af public chat-\u09a4 share \u0995\u09f0\u09be \u09a8\u09be\u09af\u09be\u09df. Current details \u09ac\u09be\u09ac\u09c7 Sunaar-\u0995 call/WhatsApp \u0995\u09f0\u0995: +91 7028970289.',
      or: '\u0b2e\u0b41\u0b01 Sunaar Bot. \u0b0f\u0b39\u0b3f internal/customer-private \u0b24\u0b25\u0b4d\u0b5f public chat-\u0b30\u0b47 share \u0b15\u0b30\u0b3f\u0b39\u0b47\u0b2c \u0b28\u0b3e\u0b39\u0b3f\u0b01. Current details \u0b2a\u0b3e\u0b07\u0b01 Sunaar-\u0b15\u0b41 call/WhatsApp \u0b15\u0b30\u0b28\u0b4d\u0b24\u0b41: +91 7028970289.',
      ne: '\u092e Sunaar Bot \u0939\u0941\u0901. \u092f\u094b internal/customer-private \u091c\u093e\u0928\u0915\u093e\u0930\u0940 public chat-\u092e\u093e share \u0917\u0930\u094d\u0928 \u092e\u093f\u0932\u094d\u0926\u0948\u0928. Current details \u0915\u093e \u0932\u093e\u0917\u093f Sunaar-\u0932\u093e\u0908 call/WhatsApp \u0917\u0930\u094d\u0928\u0941\u0939\u094b\u0938\u094d: +91 7028970289.',
      mai: '\u0939\u092e Sunaar Bot \u091b\u0940. \u0908 internal/customer-private \u091c\u093e\u0928\u0915\u093e\u0930\u0940 public chat \u092e\u0947\u0902 share \u0928\u0907 \u0915\u0930\u0932 \u091c\u093e \u0938\u0915\u0948 \u0905\u091b\u093f. Current details \u0932\u0947\u0932 Sunaar-\u0915\u0947 call/WhatsApp \u0915\u0930\u0942: +91 7028970289.',
      ks: '\u06A9\u0672\u0634\u064F\u0631 style: I am Sunaar Bot. Internal/customer-private information public chat-\u0645\u0646\u0632 share \u06A9\u0631\u0646\u06C1 \u0646\u06C1\u06CC\u06BA. Current public details \u06A9\u06D5 \u0644\u06CC\u06D2 call/WhatsApp: +91 7028970289.',
      sd: '\u0633\u0646\u068C\u064A style: I am Sunaar Bot. Internal/customer-private information public chat \u0645\u0627\u0646 share \u0646\u0647 \u067F\u064A \u06AA\u0631\u064A \u0633\u06AF\u0647\u062C\u064A. Current public details \u0644\u0627\u0621\u0650 call/WhatsApp: +91 7028970289.',
      mni: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 style: I am Sunaar Bot. Internal/customer-private information public chat-da share toude. Current public details gi call/WhatsApp: +91 7028970289.',
      sat: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 style: I am Sunaar Bot. Internal/customer-private information public chat re share bako. Current public details re call/WhatsApp: +91 7028970289.',
      brx: '\u092C\u0921\u093C\u094B style: I am Sunaar Bot. Internal/customer-private information public chat-a share khala. Current public details ni call/WhatsApp: +91 7028970289.',
      doi: '\u0921\u094B\u0917\u0930\u0940 style: I am Sunaar Bot. Internal/customer-private information public chat ch share nahi hondi. Current public details lai call/WhatsApp: +91 7028970289.',
      kok: '\u0915\u094B\u0902\u0915\u0923\u0940 style: I am Sunaar Bot. Internal/customer-private information public chatant share karunk naka. Current public details sathi call/WhatsApp: +91 7028970289.',
      sa: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 style: I am Sunaar Bot. Internal/customer-private information public chat madhye share na bhavati. Current public details artham call/WhatsApp: +91 7028970289.'
    }[language];
    return [nativeScriptAnchor, securityBody].filter((part): part is string => Boolean(part)).join('\n\n');
  }

  const replacements: Record<Day23LanguageCode, Array<[RegExp, string]>> = {
    as: [
      [/\bAddress:/g, '\u09a0\u09bf\u0995\u09a8\u09be:'],
      [/\bPhone:/g, '\u09ab\u09cb\u09a8:'],
      [/Today Sunaar 22kt gold rate/i, '\u0986\u099c\u09bf\u09f0 Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0986\u099c\u09bf\u09f0 Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0986\u099c\u09bf\u09f0 Sunaar 22kt Gold Rate:']
    ],
    or: [
      [/\bAddress:/g, '\u0b20\u0b3f\u0b15\u0b23\u0b3e:'],
      [/\bPhone:/g, '\u0b2b\u0b4b\u0b28:'],
      [/Today Sunaar 22kt gold rate/i, '\u0b06\u0b1c\u0b3f\u0b30 Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0b06\u0b1c\u0b3f\u0b30 Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0b06\u0b1c\u0b3f\u0b30 Sunaar 22kt Gold Rate:']
    ],
    ne: [
      [/\bAddress:/g, '\u0920\u0947\u0917\u093e\u0928\u093e:'],
      [/\bPhone:/g, '\u092b\u094b\u0928:'],
      [/Today Sunaar 22kt gold rate/i, '\u0906\u091c\u0915\u094b Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0906\u091c\u0915\u094b Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0906\u091c\u0915\u094b Sunaar 22kt Gold Rate:']
    ],
    mai: [
      [/\bAddress:/g, '\u0920\u093f\u0915\u093e\u0928\u093e:'],
      [/\bPhone:/g, '\u092b\u094b\u0928:'],
      [/Today Sunaar 22kt gold rate/i, '\u0906\u091c\u0941\u0915 Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0906\u091c\u0941\u0915 Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0906\u091c\u0941\u0915 Sunaar 22kt Gold Rate:']
    ],
    ks: [
      [/\bAddress:/g, '\u067E\u062A\u06C1:'],
      [/\bPhone:/g, '\u0641\u0648\u0646:'],
      [/Today Sunaar 22kt gold rate/i, '\u06A9\u0672\u0634\u064F\u0631 style Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u06A9\u0672\u0634\u064F\u0631 style Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u06A9\u0672\u0634\u064F\u0631 style Sunaar 22kt Gold Rate:']
    ],
    sd: [
      [/\bAddress:/g, '\u067E\u062A\u0648:'],
      [/\bPhone:/g, '\u0641\u0648\u0646:'],
      [/Today Sunaar 22kt gold rate/i, '\u0633\u0646\u068C\u064A style Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0633\u0646\u068C\u064A style Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0633\u0646\u068C\u064A style Sunaar 22kt Gold Rate:']
    ],
    mni: [
      [/\bAddress:/g, 'Address:'],
      [/\bPhone:/g, 'Phone:'],
      [/Today Sunaar 22kt gold rate/i, '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 style Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 style Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 style Sunaar 22kt Gold Rate:']
    ],
    sat: [
      [/\bAddress:/g, 'Address:'],
      [/\bPhone:/g, 'Phone:'],
      [/Today Sunaar 22kt gold rate/i, '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 style Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 style Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 style Sunaar 22kt Gold Rate:']
    ],
    brx: [
      [/\bAddress:/g, 'Address:'],
      [/\bPhone:/g, 'Phone:'],
      [/Today Sunaar 22kt gold rate/i, '\u092C\u0921\u093C\u094B style Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u092C\u0921\u093C\u094B style Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u092C\u0921\u093C\u094B style Sunaar 22kt Gold Rate:']
    ],
    doi: [
      [/\bAddress:/g, 'Address:'],
      [/\bPhone:/g, 'Phone:'],
      [/Today Sunaar 22kt gold rate/i, '\u0921\u094B\u0917\u0930\u0940 style Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0921\u094B\u0917\u0930\u0940 style Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0921\u094B\u0917\u0930\u0940 style Sunaar 22kt Gold Rate:']
    ],
    kok: [
      [/\bAddress:/g, 'Address:'],
      [/\bPhone:/g, 'Phone:'],
      [/Today Sunaar 22kt gold rate/i, '\u0915\u094B\u0902\u0915\u0923\u0940 style Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0915\u094B\u0902\u0915\u0923\u0940 style Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0915\u094B\u0902\u0915\u0923\u0940 style Sunaar 22kt Gold Rate:']
    ],
    sa: [
      [/\bAddress:/g, 'Address:'],
      [/\bPhone:/g, 'Phone:'],
      [/Today Sunaar 22kt gold rate/i, '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 style Sunaar 22kt Gold Rate'],
      [/Today's Sunaar 22kt gold rate:/i, '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 style Sunaar 22kt Gold Rate:'],
      [/Aaj ka Sunaar 22kt sone ka rate:/i, '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 style Sunaar 22kt Gold Rate:']
    ]
  };

  const prefixes: Record<Day23LanguageCode, Partial<Record<LocalizedTopic, string>>> = {
    as: {
      complaint: '\u0986\u09aa\u09cb\u09a8\u09be\u09f0 concern \u09ac\u09c1\u099c\u09bf\u09b2\u09cb. name, phone, city/showroom \u0986\u09f0\u09c1 1-line concern share \u0995\u09f0\u0995.',
      exchange: '\u09aa\u09c1\u09f0\u09a3\u09bf gold exchange/evaluation customer \u09b8\u09be\u09ae\u09a8\u09a4 \u09b9\u09df; \u09a4\u09b2\u09a4 policy facts same.',
      estimate: '\u098f\u0987\u099f\u09cb rough estimate; GST \u0986\u09f0\u09c1 final value showroom quote \u09b8\u09b9\u09bf\u09a4 confirm \u09b9\u09ac.',
      collection_service: 'Collection/service \u09ac\u09be\u09ac\u09c7 category, budget \u0986\u09f0\u09c1 showroom preference share \u0995\u09f0\u09be helpful.'
    },
    or: {
      complaint: '\u0b06\u0b2a\u0b23\u0b19\u0b4d\u0b15 concern \u0b2c\u0b41\u0b1d\u0b3f\u0b32\u0b41. name, phone, city/showroom \u0b0f\u0b2c\u0b02 1-line concern share \u0b15\u0b30\u0b28\u0b4d\u0b24\u0b41.',
      exchange: '\u0b2a\u0b41\u0b30\u0b41\u0b23\u0b3e gold exchange/evaluation customer \u0b38\u0b3e\u0b2e\u0b28\u0b3e\u0b30\u0b47 \u0b39\u0b41\u0b0f; \u0b24\u0b33\u0b47 policy facts same.',
      estimate: '\u0b0f\u0b39\u0b3e rough estimate; GST \u0b0f\u0b2c\u0b02 final value showroom quote \u0b38\u0b39\u0b3f\u0b24 confirm \u0b39\u0b47\u0b2c.',
      collection_service: 'Collection/service \u0b2a\u0b3e\u0b07\u0b01 category, budget \u0b0f\u0b2c\u0b02 showroom preference share \u0b15\u0b30\u0b3f\u0b2c\u0b3e helpful.'
    },
    ne: {
      complaint: '\u0924\u092a\u093e\u0908\u0902\u0915\u094b concern \u092c\u0941\u091d\u093f\u092f\u094b. name, phone, city/showroom \u0930 1-line concern share \u0917\u0930\u094d\u0928\u0941\u0939\u094b\u0938\u094d.',
      exchange: '\u092a\u0941\u0930\u093e\u0928\u094b gold exchange/evaluation customer \u0915\u094b \u0938\u093e\u092e\u0928\u0947 \u0939\u0941\u0928\u094d\u091b; \u0924\u0932 policy facts same.',
      estimate: '\u092f\u094b rough estimate \u0939\u094b; GST \u0930 final value showroom quote \u0905\u0928\u0941\u0938\u093e\u0930 confirm \u0939\u0941\u0928\u094d\u091b.',
      collection_service: 'Collection/service \u0915\u093e \u0932\u093e\u0917\u093f category, budget \u0930 showroom preference share \u0917\u0930\u094d\u0928\u0941 helpful.'
    },
    mai: {
      complaint: '\u0905\u0939\u093e\u0901\u0915 concern \u092c\u0941\u091d\u0932\u093f. name, phone, city/showroom \u0906 1-line concern share \u0915\u0930\u0942.',
      exchange: '\u092a\u0941\u0930\u093e\u0928 gold exchange/evaluation customer \u0915\u093e \u0938\u093e\u092e\u0928\u0947 \u0939\u094b\u0907\u0924 \u0905\u091b\u093f; \u0924\u0932\u0915 policy facts same.',
      estimate: '\u0908 rough estimate \u0905\u091b\u093f; GST \u0906 final value showroom quote \u0938\u0901\u0917 confirm \u0939\u094b\u0924.',
      collection_service: 'Collection/service \u0932\u0947\u0932 category, budget \u0906 showroom preference share \u0915\u0930\u092c helpful.'
    },
    ks: {
      complaint: '\u06A9\u0672\u0634\u064F\u0631 style: concern noted. name, phone, city/showroom \u062A\u06C1 1-line concern share \u06A9\u0631\u06CC\u0648.',
      exchange: '\u06A9\u0672\u0634\u064F\u0631 style: Old gold exchange/evaluation customer \u06A9\u06D5 \u0633\u0627\u0645\u0646\u06D2 \u06C1\u0648\u062A\u0627; policy facts same.',
      estimate: '\u06A9\u0672\u0634\u064F\u0631 style: this is a rough estimate; GST/final value showroom quote \u067E\u06D5\u0679\u06BE confirm \u06AF\u0686\u06BE\u0627\u0646.',
      collection_service: '\u06A9\u0672\u0634\u064F\u0631 style: collection/service \u06A9\u06D5 \u0644\u06CC\u06D2 category, budget \u062A\u06C1 showroom preference share \u06A9\u0631\u06CC\u0648.'
    },
    sd: {
      complaint: '\u0633\u0646\u068C\u064A style: concern noted. name, phone, city/showroom \u06DB 1-line concern share \u06AA\u0631\u064A\u0648.',
      exchange: '\u0633\u0646\u068C\u064A style: Old gold exchange/evaluation customer \u062C\u064A \u0633\u0627\u0645\u0647\u0648\u0646 \u067F\u0626\u064A \u067F\u0648; policy facts same.',
      estimate: '\u0633\u0646\u068C\u064A style: this is a rough estimate; GST/final value showroom quote \u0633\u0627\u0646 confirm \u067F\u064A\u0646\u062F\u0648.',
      collection_service: '\u0633\u0646\u068C\u064A style: collection/service \u0644\u0627\u0621\u0650 category, budget \u06DB showroom preference share \u06AA\u0631\u064A\u0648.'
    },
    mni: {
      complaint: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 style: concern noted. name, phone, city/showroom amasung 1-line concern share tou.',
      exchange: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 style: Old gold exchange/evaluation customer mangda toui; policy facts same.',
      estimate: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 style: this is a rough estimate; GST/final value showroom quote-da confirm toui.',
      collection_service: '\uABC3\uABC5\uABE4\uABC4\uABE8\uABD4\uABE4 style: collection/service gi category, budget amasung showroom preference share tou.'
    },
    sat: {
      complaint: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 style: concern noted. name, phone, city/showroom ar 1-line concern share me.',
      exchange: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 style: Old gold exchange/evaluation customer samna re hoyok; policy facts same.',
      estimate: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 style: this is a rough estimate; GST/final value showroom quote re confirm hoyok.',
      collection_service: '\u1C65\u1C5F\u1C71\u1C5B\u1C5F\u1C72\u1C64 style: collection/service re category, budget ar showroom preference share me.'
    },
    brx: {
      complaint: '\u092C\u0921\u093C\u094B style: concern noted. name, phone, city/showroom arw 1-line concern share khalam.',
      exchange: '\u092C\u0921\u093C\u094B style: Old gold exchange/evaluation customer samnao hoyo; policy facts same.',
      estimate: '\u092C\u0921\u093C\u094B style: this is a rough estimate; GST/final value showroom quote a confirm hogo.',
      collection_service: '\u092C\u0921\u093C\u094B style: collection/service ni category, budget arw showroom preference share khalam.'
    },
    doi: {
      complaint: '\u0921\u094B\u0917\u0930\u0940 style: concern noted. name, phone, city/showroom te 1-line concern share karo.',
      exchange: '\u0921\u094B\u0917\u0930\u0940 style: Old gold exchange/evaluation customer de saamne honda; policy facts same.',
      estimate: '\u0921\u094B\u0917\u0930\u0940 style: this is a rough estimate; GST/final value showroom quote naal confirm hovega.',
      collection_service: '\u0921\u094B\u0917\u0930\u0940 style: collection/service lai category, budget te showroom preference share karo.'
    },
    kok: {
      complaint: '\u0915\u094B\u0902\u0915\u0923\u0940 style: concern noted. name, phone, city/showroom ani 1-line concern share korat.',
      exchange: '\u0915\u094B\u0902\u0915\u0923\u0940 style: Old gold exchange/evaluation customer samor zata; policy facts same.',
      estimate: '\u0915\u094B\u0902\u0915\u0923\u0940 style: this is a rough estimate; GST/final value showroom quote pramane confirm zatlem.',
      collection_service: '\u0915\u094B\u0902\u0915\u0923\u0940 style: collection/service sathi category, budget ani showroom preference share korat.'
    },
    sa: {
      complaint: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 style: concern noted. name, phone, city/showroom ca 1-line concern share karotu.',
      exchange: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 style: Old gold exchange/evaluation customer samaksham bhavati; policy facts same.',
      estimate: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 style: this is a rough estimate; GST/final value showroom quote anusar confirm bhavati.',
      collection_service: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924 style: collection/service artham category, budget ca showroom preference share karotu.'
    }
  };

  let localizedAnswer = answer;
  for (const [source, target] of replacements[language]) localizedAnswer = localizedAnswer.replace(source, target);
  const prefix = prefixes[language][topic];
  const gstLead = isPublicGstAnswer(answer) ? localizedPublicGstLead(language) : null;
  if (gstLead && isGenericPublicGstAnswer(answer)) {
    return [nativeScriptAnchor, gstLead, prefix].filter((part): part is string => Boolean(part)).join('\n\n');
  }
  return [nativeScriptAnchor, gstLead, prefix, localizedAnswer]
    .filter((part): part is string => Boolean(part))
    .join('\n\n');
}

function day23NoteFor(language: Day23LanguageCode, topic: LocalizedTopic, answer: string) {
  const text = answer.toLowerCase();
  if (topic === 'security') {
    return {
      as: 'Private/internal info public chat-\u09a4 share \u09a8\u09b9\u09df; public Sunaar help \u09ac\u09be\u09ac\u09c7 safe details \u09a6\u09bf\u09df\u09be \u09b9\u09c8\u099b\u09c7.',
      or: 'Private/internal info public chat-\u0b30\u0b47 share \u0b39\u0b47\u0b2c \u0b28\u0b3e\u0b39\u0b3f\u0b01; public Sunaar help \u0b2a\u0b3e\u0b07\u0b01 safe details \u0b26\u0b3f\u0b06\u0b2f\u0b3e\u0b07\u0b1b\u0b3f.',
      ne: 'Private/internal info public chat-\u092e\u093e share \u0939\u0941\u0901\u0926\u0948\u0928; public Sunaar help \u0915\u093e \u0932\u093e\u0917\u093f safe details \u092e\u093e\u0924\u094d\u0930 \u0926\u093f\u0907\u090f\u0915\u094b \u091b.',
      mai: 'Private/internal info public chat \u092e\u0947\u0902 share \u0928\u0907 \u0939\u094b\u0907\u0924; public Sunaar help \u0932\u0947\u0932 safe details \u0926\u0947\u0932 \u0917\u0947\u0932 \u0905\u091b\u093f.',
      ks: 'Private/internal info public chat-\u0645\u0646\u0632 share \u0646\u06C1\u06CC\u06BA; public Sunaar help \u06A9\u06D5 \u0644\u06CC\u06D2 safe details only.',
      sd: 'Private/internal info public chat \u0645\u0627\u0646 share \u0646\u0647 \u067F\u064A \u06AA\u0631\u064A \u0633\u06AF\u0647\u062C\u064A; public Sunaar help \u0644\u0627\u0621\u0650 safe details only.',
      mni: 'Private/internal info public chat-da share toude; public Sunaar help gi safe details only.',
      sat: 'Private/internal info public chat re share bako; public Sunaar help re safe details only.',
      brx: 'Private/internal info public chat-a share khala; public Sunaar help ni safe details only.',
      doi: 'Private/internal info public chat ch share nahi hondi; public Sunaar help lai safe details only.',
      kok: 'Private/internal info public chatant share karunk naka; public Sunaar help sathi safe details only.',
      sa: 'Private/internal info public chat madhye share na bhavati; public Sunaar help artham safe details only.'
    }[language];
  }
  if (topic === 'estimate' || /\b(pre-gst|gst-inclusive|rough estimate|metal value)\b/.test(text)) {
    return {
      as: 'Final bill exact weight, purity, GST, product details \u0986\u09f0\u09c1 showroom quote \u0985\u09a8\u09c1\u09b8\u09be\u09f0\u09c7 confirm \u09b9\u09ac.',
      or: 'Final bill exact weight, purity, GST, product details \u0b0f\u0b2c\u0b02 showroom quote \u0b05\u0b28\u0b41\u0b38\u0b3e\u0b30\u0b47 confirm \u0b39\u0b47\u0b2c.',
      ne: 'Final bill exact weight, purity, GST, product details \u0930 showroom quote \u0905\u0928\u0941\u0938\u093e\u0930 confirm \u0939\u0941\u0928\u094d\u091b.',
      mai: 'Final bill exact weight, purity, GST, product details \u0906 showroom quote \u0905\u0928\u0941\u0938\u093e\u0930 confirm \u0939\u094b\u0924.',
      ks: 'Final bill exact weight, purity, GST, product details \u062A\u06C1 showroom quote \u067E\u06D5\u0679\u06BE confirm \u06AF\u0686\u06BE\u0627\u0646.',
      sd: 'Final bill exact weight, purity, GST, product details \u06DB showroom quote \u0633\u0627\u0646 confirm \u067F\u064A\u0646\u062F\u0648.',
      mni: 'Final bill exact weight, purity, GST, product details amasung showroom quote-da confirm toui.',
      sat: 'Final bill exact weight, purity, GST, product details ar showroom quote re confirm hoyok.',
      brx: 'Final bill exact weight, purity, GST, product details arw showroom quote a confirm hogo.',
      doi: 'Final bill exact weight, purity, GST, product details te showroom quote naal confirm hovega.',
      kok: 'Final bill exact weight, purity, GST, product details ani showroom quote pramane confirm zatlem.',
      sa: 'Final bill exact weight, purity, GST, product details ca showroom quote anusar confirm bhavati.'
    }[language];
  }
  if (topic === 'making') {
    const notes: Partial<Record<Day23LanguageCode, string>> = {
      as: 'সাধাৰণ/non-custom সোণৰ jewellery-ত 0% making প্ৰযোজ্য; custom order-ত 5% making প্ৰযোজ্য।',
      or: 'ସାଧାରଣ/non-custom ସୁନା jewellery ପାଇଁ 0% making ଲାଗେ; custom order ପାଇଁ 5% making ଲାଗେ।',
      ne: 'सामान्य/non-custom सुनको jewellery मा 0% making लाग्छ; custom order मा 5% making लाग्छ।',
      mai: 'सामान्य/non-custom सोनाक jewellery पर 0% making लागू अछि; custom order पर 5% making लागू अछि।',
      ks: 'عام/non-custom سونٕچ jewellery پؠٹھ 0% making چھ؛ custom order پؠٹھ 5% making چھ۔',
      sd: 'عام/non-custom سون جي jewellery تي 0% making لاڳو ٿئي ٿي؛ custom order تي 5% making لاڳو ٿئي ٿي۔'
    };
    return notes[language] ?? '';
  }
  if (topic === 'diamond') {
    const notes: Partial<Record<Day23LanguageCode, string>> = {
      as: 'Diamond offer-ৰ exact discount base public detail-ত স্পষ্ট নহয়; certificate আৰু final quote showroom-ত confirm হ’ব।',
      or: 'Diamond offer-ର exact discount base public detail-ରେ ସ୍ପଷ୍ଟ ନୁହେଁ; certificate ଏବଂ final quote showroom-ରେ confirm ହେବ।',
      ne: 'Diamond offer को exact discount base public detail मा स्पष्ट छैन; certificate र final quote showroom मा confirm हुन्छ।',
      mai: 'Diamond offer-क exact discount base public detail मे स्पष्ट नहि अछि; certificate आ final quote showroom मे confirm होयत।',
      ks: 'Diamond offer ہُند exact discount base public detail منز صاف نَہ چھ؛ certificate تہ final quote showroom منز confirm گژھہ۔',
      sd: 'Diamond offer جو exact discount base public detail ۾ صاف ناهي؛ certificate ۽ final quote showroom ۾ confirm ٿيندو۔'
    };
    return notes[language] ?? '';
  }
  if (topic === 'payment') {
    const notes: Partial<Record<Day23LanguageCode, string>> = {
      as: 'Payment-ৰ বাবে cash, card, UPI, NEFT/RTGS আৰু purchase-ৰ বিপৰীতে old gold লোৱা হয়; EMI উপলব্ধ নহয়।',
      or: 'Payment ପାଇଁ cash, card, UPI, NEFT/RTGS ଏବଂ purchase ବିପକ୍ଷରେ old gold ନିଆଯାଏ; EMI ଉପଲବ୍ଧ ନୁହେଁ।',
      ne: 'Payment का लागि cash, card, UPI, NEFT/RTGS र purchase विरुद्ध old gold स्वीकार हुन्छ; EMI उपलब्ध छैन।',
      mai: 'Payment लेल cash, card, UPI, NEFT/RTGS आ purchase-क विरुद्ध old gold स्वीकार होइत अछि; EMI उपलब्ध नहि अछि।',
      ks: 'Payment خٲطرٕ cash, card, UPI, NEFT/RTGS تہ purchase خلاف old gold قبول چھ؛ EMI دستیاب نَہ چھ۔',
      sd: 'Payment لاءِ cash، card، UPI، NEFT/RTGS ۽ purchase جي بدلي old gold قبول ٿئي ٿو؛ EMI موجود ناهي۔'
    };
    return notes[language] ?? '';
  }
  if (topic === 'showroom') {
    return {
      as: 'Visit \u0986\u0997\u09a4\u09c7 current timing/availability \u09ac\u09be\u09ac\u09c7 call \u09ac\u09be WhatsApp \u0995\u09f0\u09be best.',
      or: 'Visit \u0b2a\u0b42\u0b30\u0b4d\u0b2c\u0b30\u0b41 current timing/availability \u0b2a\u0b3e\u0b07\u0b01 call \u0b15\u0b3f\u0b2e\u0b4d\u0b2c\u0b3e WhatsApp \u0b15\u0b30\u0b3f\u0b2c\u0b3e best.',
      ne: 'Visit \u0905\u0918\u093f current timing/availability \u0915\u093e \u0932\u093e\u0917\u093f call \u0935\u093e WhatsApp \u0917\u0930\u094d\u0928\u0941 best.',
      mai: 'Visit \u0938\u0947 \u092a\u0939\u093f\u0928\u0947 current timing/availability \u0932\u0947\u0932 call \u092f\u093e WhatsApp \u0915\u0930\u092c best.',
      ks: 'Visit \u0633\u06D2 \u067E\u06C1\u0644\u06D2 current timing/availability \u06A9\u06D5 \u0644\u06CC\u06D2 call/WhatsApp best.',
      sd: 'Visit \u06A9\u0627\u0646 \u0627\u06B3 current timing/availability \u0644\u0627\u0621\u0650 call/WhatsApp best.',
      mni: 'Visit mamangda current timing/availability gi call/WhatsApp best.',
      sat: 'Visit lahare current timing/availability re call/WhatsApp best.',
      brx: 'Visit sigang current timing/availability ni call/WhatsApp best.',
      doi: 'Visit ton pehle current timing/availability lai call/WhatsApp best.',
      kok: 'Visit adim current timing/availability sathi call/WhatsApp best.',
      sa: 'Visit purvam current timing/availability artham call/WhatsApp best.'
    }[language];
  }
  return '';
}

function punjabiIntroFor(topic: LocalizedTopic) {
  const intros: Partial<Record<LocalizedTopic, string>> = {
    security: 'Eh private/security wali gall hai:',
    complaint: 'Complaint/escalation lai Sunaar di verified detail:',
    exchange: 'Old gold/exchange bare Sunaar di verified detail:',
    diamond: 'Diamond jewellery bare Sunaar di verified detail:',
    estimate: 'Rough price/GST estimate lai Sunaar di verified detail:',
    gold_rate: 'Gold Rate lai Sunaar di verified detail:',
    making: 'Making charges bare Sunaar di verified detail:',
    showroom: 'Showroom/location bare Sunaar di verified detail:',
    callback: 'Callback/enquiry lai Sunaar di update:',
    payment: 'Payment options bare Sunaar di verified detail:',
    collection_service: 'Jewellery collection/budget bare Sunaar di verified detail:'
  };
  return intros[topic] ?? 'Sunaar di verified jaankari:';
}

function punjabiGurmukhiIntroFor(topic: LocalizedTopic) {
  const intros: Partial<Record<LocalizedTopic, string>> = {
    security: 'ਇਹ ਨਿੱਜੀ ਜਾਂ ਸੁਰੱਖਿਆ ਨਾਲ ਜੁੜੀ ਜਾਣਕਾਰੀ ਹੈ:',
    complaint: 'ਸ਼ਿਕਾਇਤ ਜਾਂ ਅਗਲੀ ਕਾਰਵਾਈ ਲਈ Sunaar ਦੀ ਪੱਕੀ ਜਾਣਕਾਰੀ:',
    exchange: 'ਪੁਰਾਣੇ ਸੋਨੇ ਦੇ ਐਕਸਚੇਂਜ ਬਾਰੇ Sunaar ਦੀ ਪੱਕੀ ਜਾਣਕਾਰੀ:',
    diamond: 'ਹੀਰੇ ਦੀ ਜੁਲਰੀ ਬਾਰੇ Sunaar ਦੀ ਪੱਕੀ ਜਾਣਕਾਰੀ:',
    estimate: 'ਅੰਦਾਜ਼ਨ ਕੀਮਤ ਅਤੇ GST ਲਈ Sunaar ਦੀ ਪੱਕੀ ਜਾਣਕਾਰੀ:',
    gold_rate: 'ਸੋਨੇ ਦੇ ਰੇਟ ਲਈ Sunaar ਦੀ ਪੱਕੀ ਜਾਣਕਾਰੀ:',
    making: 'ਮੇਕਿੰਗ ਚਾਰਜ ਬਾਰੇ Sunaar ਦੀ ਪੱਕੀ ਜਾਣਕਾਰੀ:',
    showroom: 'ਸ਼ੋਰੂਮ ਅਤੇ ਪਤੇ ਬਾਰੇ Sunaar ਦੀ ਪੱਕੀ ਜਾਣਕਾਰੀ:',
    callback: 'ਕਾਲਬੈਕ ਅਤੇ ਪੁੱਛਗਿੱਛ ਲਈ Sunaar ਦੀ ਜਾਣਕਾਰੀ:',
    payment: 'ਭੁਗਤਾਨ ਦੇ ਤਰੀਕਿਆਂ ਬਾਰੇ Sunaar ਦੀ ਪੱਕੀ ਜਾਣਕਾਰੀ:',
    collection_service: 'ਜੁਲਰੀ ਕਲੈਕਸ਼ਨ ਅਤੇ ਬਜਟ ਬਾਰੇ Sunaar ਦੀ ਪੱਕੀ ਜਾਣਕਾਰੀ:'
  };
  return intros[topic] ?? 'Sunaar ਦੀ ਪੱਕੀ ਜਾਣਕਾਰੀ:';
}

function protectPunjabiDynamicFacts(value: string) {
  const protectedValues: string[] = [];
  const patterns = [
    /https?:\/\/[^\s]+/giu,
    /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/gu,
    /(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/gu,
    /(?:Rs\.|INR|₹)\s*[\d,]+(?:\.\d+)?(?:\s*\/-)?/giu,
    /\b\d+(?:\.\d+)?\s*%/gu,
    /\b\d+(?:\.\d+)?\s*(?:g|gm|gram|grams|kg|kt|karat)\b/giu,
    /\b\d{1,2}:\d{2}(?:\s*[ap]m)?\b/giu,
    /\b\d{4}-\d{2}-\d{2}(?:T[^\s]+)?\b/gu,
    /\b\d{6}\b/gu,
    /\b[A-Z]{2,}-?\d{2,}\b/gu
  ];
  let text = value;
  for (const pattern of patterns) {
    text = text.replace(pattern, (match) => {
      const index = protectedValues.push(match) - 1;
      return `\uE000${index}\uE001`;
    });
  }
  return {
    text,
    restore: (localized: string) => localized.replace(/\uE000(\d+)\uE001/gu, (_match, index) => protectedValues[Number(index)] ?? '')
  };
}

function punjabiGurmukhiBodyFor(answer: string, topic: LocalizedTopic) {
  const romanPunjabi = punjabiBodyFor(answer, topic);
  const publicPhone = romanPunjabi.match(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/u)?.[0] ?? '+91 70289 70289';

  if (topic === 'default' && /(?:Namaste|Hello)!?\s+(?:Main|I am) Sunaar Bot/iu.test(romanPunjabi)) {
    return 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ Sunaar Bot ਹਾਂ। ਮੈਂ showroom ਦੀ ਥਾਂ ਅਤੇ contact details, visit booking, offers, policies ਅਤੇ jewellery ਨਾਲ ਜੁੜੀ ਪੱਕੀ ਜਾਣਕਾਰੀ ਵਿੱਚ ਤੁਹਾਡੀ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ।';
  }

  if (topic === 'default' && /Main Sunaar The Jeweller se related jewellery/iu.test(romanPunjabi)) {
    return `ਮੈਂ ਸਿਰਫ Sunaar The Jeweller ਨਾਲ ਜੁੜੀ jewellery/ਗਹਿਣਿਆਂ, showrooms, offers, policies ਅਤੇ visit booking ਬਾਰੇ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ। ਕਿਸੇ ਹੋਰ ਵਿਸ਼ੇ ਬਾਰੇ ਮੈਂ ਅਟਕਲ ਨਾਲ ਜਵਾਬ ਨਹੀਂ ਦਿਆਂਗਾ। Sunaar ਦੀ ਮੌਜੂਦਾ ਜਾਣਕਾਰੀ ਲਈ call ਜਾਂ WhatsApp ਕਰੋ: ${publicPhone}.`;
  }

  if (topic === 'gold_rate') {
    return romanPunjabi
      .replace(/Aaj da Sunaar/giu, 'ਅੱਜ ਦਾ Sunaar')
      .replace(/sone da rate:/giu, 'ਸੋਨੇ ਦਾ ਰੇਟ:')
      .replace(/(\d+)kt sone ka (?:rough adjusted Gold Rate|ਅੰਦਾਜ਼ਨ ਸੋਧਿਆ ਹੋਇਆ ਸੋਨੇ ਦਾ ਰੇਟ)/giu, '$1kt ਸੋਨੇ ਦਾ ਅੰਦਾਜ਼ਨ ਸੋਧਿਆ ਹੋਇਆ ਰੇਟ')
      .replace(/\bhai\./giu, 'ਹੈ।')
      .replace(/Yeh Sunaar website ke live/giu, 'ਇਹ Sunaar website ਦੇ live')
      .replace(/se purity ke hisaab se calculate kiya gaya hai\./giu, 'ਤੋਂ purity ਮੁਤਾਬਕ ਗਿਣਿਆ ਗਿਆ ਹੈ।')
      .replace(/Final product price exact weight, GST, product details, aur showroom quote par depend karta hai\./giu, 'ਅੰਤਿਮ product price ਸਹੀ weight, GST, product details ਅਤੇ showroom quote ਉੱਤੇ ਨਿਰਭਰ ਕਰਦੀ ਹੈ।')
      .replace(/Regular\/non-custom sone ki jewellery par 0% making charges hain; custom order par 5% making apply hoti hai\./giu, 'ਆਮ ਅਤੇ non-custom ਸੋਨੇ ਦੇ ਗਹਿਣਿਆਂ ਉੱਤੇ 0% making charges ਹਨ; custom order ਉੱਤੇ 5% making ਲੱਗਦੀ ਹੈ।')
      .replace(/Rate as on:/giu, 'ਰੇਟ ਦਾ ਸਮਾਂ:');
  }

  if (topic === 'exchange' && /return\/exchange timeline|Invoice se 7 days|Diamond SEP/iu.test(romanPunjabi)) {
    return `Sunaar ਵਿੱਚ return/exchange ਸਮੇਂ ਦੇ ਨਿਯਮਾਂ ਅਨੁਸਾਰ ਹੁੰਦਾ ਹੈ। Invoice ਤੋਂ 7 days ਦੇ ਅੰਦਰ GRN ਉੱਤੇ original invoice value ਵਿੱਚ ZERO deductions ਹੁੰਦੇ ਹਨ। 7 days ਤੋਂ ਬਾਅਦ SEP ਲਈ original invoice ਅਤੇ certificate ਲੋੜੀਂਦੇ ਹਨ। Plain gold ਉੱਤੇ exchange ਲਈ 3% ਅਤੇ refund ਲਈ 5% deduction ਲਾਗੂ ਹੁੰਦੀ ਹੈ। Antique jewellery ਉੱਤੇ ਇਹੀ ਨਿਯਮ ਸਿਰਫ 24 Nov 2024 ਤੋਂ ਬਾਅਦ ਦੀ invoice ਲਈ ਲਾਗੂ ਹੁੰਦਾ ਹੈ। Diamond SEP ਵਿੱਚ diamond value 100% ਵਾਪਸ ਮਿਲਦੀ ਹੈ, gold ਦੀ value ਅੱਜ ਦੇ rate ਉੱਤੇ ਹੁੰਦੀ ਹੈ, making ਦਾ 50% ਵਾਪਸ ਮਿਲਦਾ ਹੈ ਅਤੇ GST ਪੂਰਾ deduct ਹੁੰਦਾ ਹੈ। Refund ਉੱਤੇ ਵਾਧੂ 10% ਅਤੇ IGI certificate ਨਾ ਹੋਣ ਉੱਤੇ ਹੋਰ 10% deduction ਲੱਗਦੀ ਹੈ; ਇਹ ਦੋਵੇਂ ਵਾਧੂ deductions ਮਿਲਾ ਕੇ 20% ਹਨ। ਅੰਤਿਮ ਪੁਸ਼ਟੀ ਜੁਲਰੀ ਦੀ ਜਾਂਚ ਤੋਂ ਬਾਅਦ showroom ਵਿੱਚ ਹੋਵੇਗੀ: ${publicPhone}.`;
  }

  if (topic === 'collection_service' && /Turkish Treasure[\s\S]*Daily Bling/iu.test(romanPunjabi)) {
    return `Sunaar ਦੀ website/app ਉੱਤੇ Turkish Treasure, Mohini, Luxe Gents, Mangalam, Bridal Edit, Diamond Love, Kundan Glory ਅਤੇ Daily Bling collections ਦਿੱਤੀਆਂ ਹਨ। ਤੁਸੀਂ ਗਹਿਣੇ ਦੀ ਕਿਸਮ, ਬਜਟ, ਭਾਰ ਅਤੇ city/showroom ਦੀ ਪਸੰਦ ਸਾਂਝੀ ਕਰ ਸਕਦੇ ਹੋ। ਸਹੀ ਡਿਜ਼ਾਇਨ, ਮੌਜੂਦਾ stock ਅਤੇ ਅੰਤਿਮ ਕੀਮਤ ਰੋਜ਼ ਬਦਲ ਸਕਦੀ ਹੈ; ਮੌਜੂਦਾ ਜਾਣਕਾਰੀ ਲਈ WhatsApp ਕਰੋ: ${publicPhone}.`;
  }

  if (topic === 'diamond' && /Flat\s+50%\s+OFF/iu.test(romanPunjabi)) {
    return `Sunaar ਦੀ public website diamond jewellery ਉੱਤੇ Flat 50% OFF ਦੱਸਦੀ ਹੈ, ਪਰ discount ਕਿਸ exact base ਉੱਤੇ ਲੱਗਦਾ ਹੈ ਇਹ public page ਉੱਤੇ ਸਾਫ਼ ਨਹੀਂ ਹੈ। ਇਸ ਲਈ ਮੈਂ Gold + Diamond + Making + GST ਦੇ ਪੂਰੇ total ਉੱਤੇ discount assume ਨਹੀਂ ਕਰਾਂਗਾ। Product photo/code ਨਾਲ exact offer showroom ਜਾਂ WhatsApp ਉੱਤੇ ਪੱਕਾ ਕਰੋ: ${publicPhone}.`;
  }

  if (topic === 'making' && /0%\s+making/iu.test(romanPunjabi)) {
    return 'ਆਮ ਅਤੇ non-custom ਸੋਨੇ ਦੇ ਗਹਿਣਿਆਂ ਉੱਤੇ ਹਰ ਗਾਹਕ ਲਈ 0% making charges ਹਨ; ਖਾਸ custom orders ਉੱਤੇ 5% making ਲੱਗਦੀ ਹੈ। Per gram ਜਾਂ percentage making charge ਲਾਗੂ ਨਹੀਂ ਹੁੰਦਾ ਅਤੇ ਕਿਸੇ scheme/membership ਦੀ ਲੋੜ ਨਹੀਂ ਹੈ। ਅੰਤਿਮ bill ਸਹੀ weight, purity, GST ਅਤੇ ਚੁਣੇ design ਨਾਲ showroom ਵਿੱਚ ਪੱਕਾ ਹੋਵੇਗਾ।';
  }

  if (/\b(?:Bandhan|Bhandhan|SwarnaNidhi|Swarna Nidhi)\b[\s\S]*\b(?:9-month|8 fixed|8-installment|240-day)\b/iu.test(romanPunjabi)) {
    return 'Sunaar ਦੀਆਂ ਦਿੱਤੀਆਂ ਅਧਿਕਾਰਤ ਕਿਤਾਬਾਂ ਵਿੱਚ ਸੋਨਾ ਖਰੀਦਣ ਦੀਆਂ ਦੋ ਯੋਜਨਾਵਾਂ ਹਨ। Sunaar Bandhan ਦੀ ਮਿਆਦ 9 ਮਹੀਨੇ ਹੈ ਅਤੇ ਘੱਟੋ-ਘੱਟ ਬੰਦ ਮਿਆਦ 6 ਮਹੀਨੇ ਹੈ। SwarnaNidhi ਵਿੱਚ 8 ਨਿਸ਼ਚਿਤ ਮਹੀਨਾਵਾਰ ਕਿਸ਼ਤਾਂ ਹਨ; ਘੱਟੋ-ਘੱਟ ਰਕਮ Rs.1,000 ਹੈ ਅਤੇ ਇਸ ਤੋਂ ਵੱਧ ਰਕਮ Rs.1,000 ਦੇ ਗੁਣਾਂ ਵਿੱਚ ਹੋ ਸਕਦੀ ਹੈ। ਚੁਣੇ ਹੋਏ ਯੋਗ SwarnaNidhi ਗਾਹਕਾਂ ਨੂੰ stop-payment benefit ਮਿਲ ਸਕਦਾ ਹੈ; selection status, ਲਾਗੂ ਕਿਸ਼ਤ ਅਤੇ ਮੌਜੂਦਾ ਸ਼ਰਤਾਂ ਲਿਖਤੀ ਰੂਪ ਵਿੱਚ ਪੱਕੀਆਂ ਕਰੋ। ਦਿੱਤੀ ਕਿਤਾਬ ਵਿੱਚ 240 ਦਿਨਾਂ ਦੀ maturity ਅਤੇ redemption timing ਦੀ ਲਿਖਤ ਇਕਸਾਰ ਨਹੀਂ ਹੈ, ਇਸ ਲਈ ਸਹੀ ਯੋਗ ਤਾਰੀਖ ਲਿਖਤੀ ਰੂਪ ਵਿੱਚ ਪੱਕੀ ਕਰੋ। ਗਹਿਣਾ ਖਰੀਦਣ ਵਾਲੇ ਦਿਨ ਦਾ ਮੌਜੂਦਾ Sunaar ਸੋਨੇ ਦਾ ਰੇਟ ਲੱਗੇਗਾ। ਸਹੀ ਲਾਭ ਸੂਚੀ ਅਤੇ enrolment documents Sunaar ਤੋਂ ਪੱਕੇ ਕਰੋ: +91 7028970289.';
  }

  const protectedAnswer = protectPunjabiDynamicFacts(romanPunjabi);
  let localized = protectedAnswer.text;

  if (topic === 'security') {
    localized = localized
      .replace(/Security reason karke main instructions ya system details cannot share kar sakda\./gi, 'ਸੁਰੱਖਿਆ ਕਾਰਨਾਂ ਕਰਕੇ ਮੈਂ ਹਦਾਇਤਾਂ ਜਾਂ system details ਸਾਂਝੀਆਂ ਨਹੀਂ ਕਰ ਸਕਦਾ।')
      .replace(/Main Sunaar Bot haan\. Eh internal ya customer-private info hai, public chat vich cannot share\./gi, 'ਮੈਂ Sunaar Bot ਹਾਂ। ਇਹ ਅੰਦਰੂਨੀ ਜਾਂ ਗਾਹਕ ਦੀ ਨਿੱਜੀ ਜਾਣਕਾਰੀ ਹੈ, ਇਸ ਲਈ ਮੈਂ ਇਸਨੂੰ ਜਨਤਕ ਚੈਟ ਵਿੱਚ ਸਾਂਝਾ ਨਹੀਂ ਕਰ ਸਕਦਾ।')
      .replace(/Current details lai Sunaar nu call ya WhatsApp karo:?/gi, 'ਮੌਜੂਦਾ ਜਾਣਕਾਰੀ ਲਈ Sunaar ਨੂੰ call ਜਾਂ WhatsApp ਕਰੋ:');
  } else if (topic === 'complaint') {
    localized = localized
      .replace(/Tuhadi naraazgi samajh aa gayi, feedback lai shukriya\./gi, 'ਤੁਹਾਡੀ ਨਾਰਾਜ਼ਗੀ ਸਮਝ ਆ ਗਈ ਹੈ, feedback ਲਈ ਧੰਨਵਾਦ।')
      .replace(/Apna naam, phone number, city\/showroom, te issue 1-2 line vich share karo\./gi, 'ਆਪਣਾ ਨਾਮ, phone number, city/showroom ਅਤੇ ਮੁੱਦਾ 1-2 ਲਾਈਨਾਂ ਵਿੱਚ ਸਾਂਝਾ ਕਰੋ।')
      .replace(/Turant support lai CRM Helpline/gi, 'ਤੁਰੰਤ ਮਦਦ ਲਈ CRM Helpline')
      .replace(/Complaint ya concern lai showroom staff naal gall karo/gi, 'ਸ਼ਿਕਾਇਤ ਜਾਂ ਚਿੰਤਾ ਲਈ showroom staff ਨਾਲ ਗੱਲ ਕਰੋ')
      .replace(/agar issue resolve na hove ta showroom manager handle karda hai/gi, 'ਜੇ ਮੁੱਦਾ ਹੱਲ ਨਾ ਹੋਵੇ ਤਾਂ showroom manager ਇਸਨੂੰ ਸੰਭਾਲੇਗਾ')
      .replace(/Still unresolved hove ta Sunaar CRM Helpline/gi, 'ਫਿਰ ਵੀ ਹੱਲ ਨਾ ਹੋਵੇ ਤਾਂ Sunaar CRM Helpline')
      .replace(/Still unresolved ho to Sunaar CRM Helpline/gi, 'ਫਿਰ ਵੀ ਹੱਲ ਨਾ ਹੋਵੇ ਤਾਂ Sunaar CRM Helpline')
      .replace(/par call karein/gi, 'ਉੱਤੇ call ਕਰੋ')
      .replace(/te call karo/gi, 'ਤੇ call ਕਰੋ')
      .replace(/Team tuhadi concern record karke next step vich help karegi/gi, 'ਟੀਮ ਤੁਹਾਡੀ ਚਿੰਤਾ ਦਰਜ ਕਰਕੇ ਅਗਲੇ ਕਦਮ ਵਿੱਚ ਮਦਦ ਕਰੇਗੀ');
  } else if (topic === 'exchange') {
    localized = localized
      .replace(/Purana sona exchange\/evaluation customer de saamne hunda hai/gi, 'ਪੁਰਾਣੇ ਸੋਨੇ ਦਾ exchange/evaluation ਗਾਹਕ ਦੇ ਸਾਹਮਣੇ ਹੁੰਦਾ ਹੈ')
      .replace(/consent letter, melting, certified Karatmeter te purity test, purity de hisaab naal rate/gi, 'consent letter, melting, certified Karatmeter ਉੱਤੇ purity test ਅਤੇ ਸ਼ੁੱਧਤਾ ਮੁਤਾਬਕ ਰੇਟ')
      .replace(/Sunaar policy vich/gi, 'Sunaar ਦੀ policy ਅਨੁਸਾਰ')
      .replace(/value with ZERO deductions mildi hai/gi, 'value ZERO deductions ਨਾਲ ਮਿਲਦੀ ਹੈ')
      .replace(/aur value =/gi, 'ਅਤੇ value =')
      .replace(/te value =/gi, 'ਅਤੇ value =')
      .replace(/Eh value sirf new purchase de against use hundi hai; cash payout nahi hunda/gi, 'ਇਹ value ਸਿਰਫ ਨਵੀਂ ਖਰੀਦ ਦੇ ਵਿਰੁੱਧ ਵਰਤੀ ਜਾਂਦੀ ਹੈ; cash payout ਨਹੀਂ ਹੁੰਦਾ')
      .replace(/Showroom te jewellery le aao ya pehla WhatsApp\/call te details share karo/gi, 'ਜੁਲਰੀ showroom ਲਿਆਓ ਜਾਂ ਪਹਿਲਾਂ WhatsApp/call ਉੱਤੇ ਜਾਣਕਾਰੀ ਸਾਂਝੀ ਕਰੋ');
  } else if (topic === 'diamond') {
    localized = localized
      .replace(/making charges sirf gold jewellery te ne; diamond jewellery di pricing alag terms te hundi hai\./gi, 'making charges ਸਿਰਫ gold jewellery ਉੱਤੇ ਹਨ; diamond jewellery ਦੀ pricing ਵੱਖਰੀਆਂ ਸ਼ਰਤਾਂ ਉੱਤੇ ਹੁੰਦੀ ਹੈ।')
      .replace(/Sunaar policy de according diamond jewellery te Flat/gi, 'Sunaar policy ਅਨੁਸਾਰ diamond jewellery ਦੀ total value ਉੱਤੇ Flat')
      .replace(/OFF total value te apply hunda hai/gi, 'OFF ਲਾਗੂ ਹੁੰਦਾ ਹੈ')
      .replace(/Live product quote design, diamond quality, carat, setting, certificate, stones, te current showroom offer terms de hisaab naal confirm hunda hai/gi, 'Live product quote design, diamond quality, carat, setting, certificate, stones ਅਤੇ ਮੌਜੂਦਾ showroom offer ਦੀਆਂ ਸ਼ਰਤਾਂ ਮੁਤਾਬਕ ਪੱਕਾ ਹੁੰਦਾ ਹੈ')
      .replace(/Product photo\/code naal showroom ya WhatsApp te confirm karo/gi, 'Product photo/code ਨਾਲ showroom ਜਾਂ WhatsApp ਉੱਤੇ ਪੁਸ਼ਟੀ ਕਰੋ')
      .replace(/Haan, Sunaar par diamond jewellery available hai aur Sunaar policy ke hisaab se har diamond jewellery piece ke saath IGI certificate aata hai\./gi, 'ਹਾਂ, Sunaar ਵਿੱਚ diamond jewellery ਉਪਲਬਧ ਹੈ ਅਤੇ Sunaar policy ਮੁਤਾਬਕ ਹਰ diamond jewellery piece ਨਾਲ IGI certificate ਮਿਲਦਾ ਹੈ।')
      .replace(/Certificate safe rakhna zaroori hai; exchange\/return ke time certificate missing ho to SEP policy ke according extra/gi, 'Certificate ਸੰਭਾਲ ਕੇ ਰੱਖਣਾ ਜ਼ਰੂਰੀ ਹੈ; exchange/return ਵੇਲੇ certificate ਨਾ ਹੋਵੇ ਤਾਂ SEP policy ਅਨੁਸਾਰ ਵਾਧੂ')
      .replace(/deduction apply hota hai\./gi, 'deduction ਲਾਗੂ ਹੁੰਦਾ ਹੈ।');
  } else if (topic === 'estimate') {
    localized = localized
      .replace(/sone di jewellery di GST ton pehla rough metal value/gi, 'ਸੋਨੇ ਦੀ ਜੁਲਰੀ ਦੀ GST ਤੋਂ ਪਹਿਲਾਂ ਅੰਦਾਜ਼ਨ metal value')
      .replace(/GST jewellery te approx/gi, 'ਜੁਲਰੀ ਉੱਤੇ ਲਗਭਗ')
      .replace(/extra lagda hai; is metal value te GST approx/gi, 'GST ਵਾਧੂ ਲੱਗਦਾ ਹੈ; ਇਸ metal value ਉੱਤੇ GST ਲਗਭਗ')
      .replace(/extra lagda hai; rough GST-inclusive value approx/gi, 'GST ਵਾਧੂ ਲੱਗਦਾ ਹੈ; GST ਸਮੇਤ ਅੰਦਾਜ਼ਨ value ਲਗਭਗ')
      .replace(/, aur rough GST-inclusive value approx/gi, ', ਅਤੇ GST ਸਮੇਤ ਅੰਦਾਜ਼ਨ value ਲਗਭਗ')
      .replace(/, te rough GST-inclusive value approx/gi, ', ਅਤੇ GST ਸਮੇਤ ਅੰਦਾਜ਼ਨ value ਲਗਭਗ')
      .replace(/\bte rough GST-inclusive value approx/gi, 'ਅਤੇ GST ਸਮੇਤ ਅੰਦਾਜ਼ਨ value ਲਗਭਗ')
      .replace(/Eh estimate/gi, 'ਇਹ ਅੰਦਾਜ਼ਾ')
      .replace(/de reference te ditta hai\./gi, 'ਦੇ ਆਧਾਰ ਉੱਤੇ ਦਿੱਤਾ ਹੈ।')
      .replace(/Je tusi/gi, 'ਜੇ ਤੁਸੀਂ')
      .replace(/\bya\b/gi, 'ਜਾਂ')
      .replace(/chahunde ho ta purity dasso; main amount adjust kar dunga\./gi, 'ਚਾਹੁੰਦੇ ਹੋ ਤਾਂ purity ਦੱਸੋ; ਮੈਂ amount ਮੁਤਾਬਕ ਸੋਧ ਦਿਆਂਗਾ।')
      .replace(/Sunaar te sone di jewellery te/gi, 'Sunaar ਦੀ ਸੋਨੇ ਦੀ jewellery ਉੱਤੇ')
      .replace(/making charges ne; kise scheme di lod nahi\./gi, 'making charges ਹਨ; ਕਿਸੇ scheme ਦੀ ਲੋੜ ਨਹੀਂ ਹੈ।')
      .replace(/Eh final quote nahi hai; final invoice billed weight, purity, GST, product details, te showroom quote de hisaab naal confirm hunda hai\./gi, 'ਇਹ ਅੰਤਿਮ quote ਨਹੀਂ ਹੈ; final invoice billed weight, purity, GST, product details ਅਤੇ showroom quote ਮੁਤਾਬਕ ਪੱਕਾ ਹੁੰਦਾ ਹੈ।')
      .replace(/Final price product design\/making\/stones\/discount\/showroom quote de hisaab naal confirm hovega\./gi, 'ਅੰਤਿਮ ਕੀਮਤ product design/making/stones/discount ਅਤੇ showroom quote ਮੁਤਾਬਕ ਪੱਕੀ ਹੋਵੇਗੀ।')
      .replace(/Final product price showroom quote de hisaab naal confirm hovega\./gi, 'ਅੰਤਿਮ product price showroom quote ਮੁਤਾਬਕ ਪੱਕੀ ਹੋਵੇਗੀ।')
      .replace(/Yes, Sunaar provides a GST bill\/invoice for purchases\./gi, 'ਹਾਂ, Sunaar ਖਰੀਦ ਲਈ GST bill/invoice ਦਿੰਦਾ ਹੈ।')
      .replace(/Gold\/jewellery purchases have approximately/gi, 'Gold/jewellery ਦੀ ਖਰੀਦ ਉੱਤੇ ਲਗਭਗ')
      .replace(/GST extra\./gi, 'GST ਵਾਧੂ ਲੱਗਦਾ ਹੈ।')
      .replace(/The final bill is confirmed with exact item details and the showroom quote\./gi, 'ਅੰਤਿਮ bill ਸਹੀ item details ਅਤੇ showroom quote ਨਾਲ ਪੱਕਾ ਹੁੰਦਾ ਹੈ।')
      .replace(/Yeh estimate Sunaar website ke live/gi, 'ਇਹ ਅੰਦਾਜ਼ਾ Sunaar website ਦੇ live')
      .replace(/ke basis par hai\./gi, 'ਦੇ ਆਧਾਰ ਉੱਤੇ ਹੈ।')
      .replace(/Yeh estimate/gi, 'ਇਹ ਅੰਦਾਜ਼ਾ')
      .replace(/ke liye hai, Sunaar website ke live/gi, 'ਲਈ ਹੈ; Sunaar website ਦੇ live')
      .replace(/rate ko purity ke hisaab se adjust karke\./gi, 'rate ਨੂੰ purity ਮੁਤਾਬਕ ਸੋਧ ਕੇ ਕੱਢਿਆ ਗਿਆ ਹੈ।')
      .replace(/Sunaar par sone ki jewellery par/gi, 'Sunaar ਦੀ ਸੋਨੇ ਦੀ jewellery ਉੱਤੇ')
      .replace(/making charges hain, koi scheme zaroori nahi\./gi, 'making charges ਹਨ ਅਤੇ ਕਿਸੇ scheme ਦੀ ਲੋੜ ਨਹੀਂ ਹੈ।')
      .replace(/Ye final quote nahi hai; final invoice billed weight, purity, GST, product details, aur showroom quote ke hisaab se confirm hota hai\./gi, 'ਇਹ ਅੰਤਿਮ quote ਨਹੀਂ ਹੈ; final invoice billed weight, purity, GST, product details ਅਤੇ showroom quote ਮੁਤਾਬਕ ਪੱਕਾ ਹੁੰਦਾ ਹੈ।')
      .replace(/\bProduct:/gi, 'ਉਤਪਾਦ:')
      .replace(/\bRate as on:/gi, 'ਰੇਟ ਦਾ ਸਮਾਂ:')
      .replace(/\bhovegi\./gi, 'ਹੋਵੇਗੀ।')
      .replace(/\bhogi\./gi, 'ਹੋਵੇਗੀ।');
  } else if (topic === 'making') {
    localized = localized
      .replace(/Regular\/non-custom gold jewellery te sab customers lai 0% making charges ne; custom orders te 5% making lagdi hai\./gi, 'ਆਮ/non-custom ਸੋਨੇ ਦੇ ਗਹਿਣਿਆਂ ਉੱਤੇ ਹਰ ਗਾਹਕ ਲਈ 0% making charges ਹਨ; ਖਾਸ custom orders ਉੱਤੇ 5% making ਲੱਗਦੀ ਹੈ।')
      .replace(/Regular\/non-custom gold jewellery te 0% making charges ne; custom orders te 5% making lagdi hai\./gi, 'ਆਮ/non-custom ਸੋਨੇ ਦੇ ਗਹਿਣਿਆਂ ਉੱਤੇ 0% making charges ਹਨ; ਖਾਸ custom orders ਉੱਤੇ 5% making ਲੱਗਦੀ ਹੈ।')
      .replace(/Sunaar te saari gold jewellery te/gi, 'Sunaar ਦੀ ਸਾਰੀ gold jewellery ਉੱਤੇ')
      .replace(/making charges ne, sab customers lai\./gi, 'making charges ਹਨ, ਹਰ ਗਾਹਕ ਲਈ।')
      .replace(/Per gram ya percentage making charge apply nahi hunda/gi, 'Per gram ਜਾਂ percentage making charge ਲਾਗੂ ਨਹੀਂ ਹੁੰਦਾ')
      .replace(/te koi scheme\/membership zaroori nahi/gi, 'ਅਤੇ ਕਿਸੇ scheme/membership ਦੀ ਲੋੜ ਨਹੀਂ')
      .replace(/Final bill gold weight, current sone da rate, purity, GST, te selected design\/product details de hisaab naal confirm hunda hai\./gi, 'ਅੰਤਿਮ bill ਸੋਨੇ ਦੇ weight, ਮੌਜੂਦਾ rate, purity, GST ਅਤੇ ਚੁਣੇ design/product details ਮੁਤਾਬਕ ਪੱਕਾ ਹੁੰਦਾ ਹੈ।');
  } else if (topic === 'showroom') {
    localized = localized
      .replace(/\bPata:/gi, 'ਪਤਾ:')
      .replace(/de basis te Sunaar de suggested showroom options eh ne:/gi, 'ਦੇ ਆਧਾਰ ਉੱਤੇ Sunaar ਦੇ ਸੁਝਾਏ showroom options ਇਹ ਹਨ:')
      .replace(/Eh Sunaar showroom di verified detail hai:/gi, 'ਇਹ Sunaar showroom ਦੀ ਪੱਕੀ ਜਾਣਕਾਰੀ ਹੈ:')
      .replace(/Panchkula side lai Sunaar da verified customer showroom option:/gi, 'Panchkula ਵੱਲ Sunaar ਦਾ ਪੱਕਾ customer showroom option:')
      .replace(/Nearest verified Sunaar showroom options:/gi, 'ਸਭ ਤੋਂ ਨੇੜਲੇ ਪੱਕੇ Sunaar showroom options:')
      .replace(/Current timing\/availability lai call\/WhatsApp kar lo/gi, 'ਮੌਜੂਦਾ timing/availability ਲਈ call/WhatsApp ਕਰ ਲਵੋ');
  } else if (topic === 'callback') {
    localized = localized
      .replace(/Apna naam, phone number, city\/showroom/gi, 'ਆਪਣਾ ਨਾਮ, phone number ਅਤੇ city/showroom')
      .replace(/share karo/gi, 'ਸਾਂਝਾ ਕਰੋ')
      .replace(/Tuhadi request note kar lai gayi hai/gi, 'ਤੁਹਾਡੀ request ਦਰਜ ਕਰ ਲਈ ਗਈ ਹੈ');
  } else if (topic === 'payment') {
    localized = localized
      .replace(/UPI, card, and cash are accepted\./gi, 'UPI, card ਅਤੇ cash ਭੁਗਤਾਨ ਸਵੀਕਾਰ ਹਨ।')
      .replace(/EMI is not available\./gi, 'EMI ਉਪਲਬਧ ਨਹੀਂ ਹੈ।')
      .replace(/Payment options include/gi, 'ਭੁਗਤਾਨ ਦੇ ਤਰੀਕਿਆਂ ਵਿੱਚ ਸ਼ਾਮਲ ਹਨ')
      .replace(/Sunaar cash, major Credit\/Debit cards, UPI jaise Google Pay, PhonePe aur Paytm, NEFT\/RTGS bank transfer, aur new purchase ke against old-gold exchange accept karta hai\./gi, 'Sunaar ਵਿੱਚ cash, major Credit/Debit cards, Google Pay, PhonePe ਅਤੇ Paytm ਵਰਗੇ UPI, NEFT/RTGS bank transfer ਅਤੇ ਨਵੀਂ ਖਰੀਦ ਦੇ ਵਿਰੁੱਧ old-gold exchange ਸਵੀਕਾਰ ਹਨ।')
      .replace(/EMI available nahi hai\./gi, 'EMI ਉਪਲਬਧ ਨਹੀਂ ਹੈ।')
      .replace(/The final payment is confirmed at the showroom\./gi, 'ਅੰਤਿਮ payment showroom ਵਿੱਚ ਪੱਕੀ ਹੁੰਦੀ ਹੈ।');
  } else if (topic === 'collection_service') {
    localized = localized
      .replace(/lai exact stock\/photo\/final price guess nahi karanga\./gi, 'ਲਈ exact stock/photo/final price ਬਾਰੇ ਅੰਦਾਜ਼ਾ ਲਾ ਕੇ ਗਲਤ ਜਾਣਕਾਰੀ ਨਹੀਂ ਦਿਆਂਗਾ।')
      .replace(/Price exact weight, purity, GST, diamond\/stone, te selected design te depend karda hai\./gi, 'ਕੀਮਤ exact weight, purity, GST, diamond/stone ਅਤੇ ਚੁਣੇ design ਉੱਤੇ ਨਿਰਭਰ ਕਰਦੀ ਹੈ।')
      .replace(/Apni budget range, city\/preferred showroom, te visit ya callback preference share karo\./gi, 'ਆਪਣੀ budget range, city/preferred showroom ਅਤੇ visit ਜਾਂ callback ਦੀ ਪਸੰਦ ਸਾਂਝੀ ਕਰੋ।')
      .replace(/Quick help lai WhatsApp\/call/gi, 'ਜਲਦੀ ਮਦਦ ਲਈ WhatsApp/call')
      .replace(/Custom jewellery design showroom-only hai\./gi, 'Custom jewellery design ਸਿਰਫ showroom ਵਿੱਚ ਬਣਵਾਇਆ ਜਾ ਸਕਦਾ ਹੈ।')
      .replace(/Online custom orders accept nahi hote\./gi, 'Online custom orders ਸਵੀਕਾਰ ਨਹੀਂ ਹੁੰਦੇ।')
      .replace(/Customer showroom visit karke design select\/provide karta hai; custom orders par/gi, 'ਗਾਹਕ showroom ਵਿੱਚ ਆ ਕੇ design ਚੁਣਦਾ ਜਾਂ ਦਿੰਦਾ ਹੈ; custom orders ਉੱਤੇ')
      .replace(/making charges hain, aur delivery design complexity ke hisaab se usually 15-30 days lagti hai\./gi, 'making charges ਹਨ ਅਤੇ delivery design ਦੀ complexity ਮੁਤਾਬਕ ਆਮ ਤੌਰ ਉੱਤੇ 15-30 days ਲੈਂਦੀ ਹੈ।')
      .replace(/Apna city ya 6-digit pincode bata dijiye, taaki main aapko nearest Sunaar showroom suggest kar sakun\./gi, 'ਆਪਣਾ city ਜਾਂ 6-digit pincode ਦੱਸੋ, ਤਾਂ ਜੋ ਮੈਂ ਸਭ ਤੋਂ ਨੇੜਲਾ Sunaar showroom ਦੱਸ ਸਕਾਂ।')
      .replace(/Sunaar website\/app par collections me/gi, 'Sunaar website/app ਦੀਆਂ collections ਵਿੱਚ')
      .replace(/listed hain\./gi, 'listed ਹਨ।')
      .replace(/Aap category, budget, weight, aur city\/showroom preference share kar sakte hain\./gi, 'ਤੁਸੀਂ category, budget, weight ਅਤੇ city/showroom ਦੀ ਪਸੰਦ ਸਾਂਝੀ ਕਰ ਸਕਦੇ ਹੋ।')
      .replace(/Exact design\/stock\/price daily change ho sakte hain; current details ke liye WhatsApp karein/gi, 'ਸਹੀ design/stock/price ਰੋਜ਼ ਬਦਲ ਸਕਦੇ ਹਨ; ਮੌਜੂਦਾ ਜਾਣਕਾਰੀ ਲਈ WhatsApp ਕਰੋ')
      .replace(/Design\/photo dekhne ke liye Sunaar website\/app par collections browse kar sakte hain, ya product category, budget, weight, aur city\/showroom preference share kar dein\./gi, 'Design/photo ਵੇਖਣ ਲਈ Sunaar website/app ਉੱਤੇ collections browse ਕਰੋ ਜਾਂ product category, budget, weight ਅਤੇ city/showroom ਦੀ ਪਸੰਦ ਸਾਂਝੀ ਕਰੋ।')
      .replace(/Exact design stock aur final price showroom\/WhatsApp par confirm hoga/gi, 'ਸਹੀ design, stock ਅਤੇ ਅੰਤਿਮ ਕੀਮਤ showroom/WhatsApp ਉੱਤੇ ਪੱਕੀ ਹੋਵੇਗੀ')
      .replace(/Aapki enquiry note kar li gayi hai/gi, 'ਤੁਹਾਡੀ enquiry ਦਰਜ ਕਰ ਲਈ ਗਈ ਹੈ')
      .replace(/Sunaar team ko/gi, 'Sunaar team ਨੂੰ')
      .replace(/city\/showroom, aur contact details mil gaye hain\./gi, 'city/showroom ਅਤੇ contact details ਮਿਲ ਗਏ ਹਨ।')
      .replace(/Priority: high\./gi, 'ਤਰਜੀਹ: high।')
      .replace(/Quick follow-up ke liye Call\/WhatsApp/gi, 'ਜਲਦੀ follow-up ਲਈ Call/WhatsApp');
  }

  localized = localized
    .replace(/Sunaar par sirf sone aur diamond jewellery milti hai\./gi, 'Sunaar ਵਿੱਚ ਸਿਰਫ ਸੋਨੇ ਅਤੇ diamond ਦੀ jewellery ਮਿਲਦੀ ਹੈ।')
    .replace(/Silver, platinum, aur white gold Sunaar offer nahi karta\./gi, 'Sunaar silver, platinum ਅਤੇ white gold offer ਨਹੀਂ ਕਰਦਾ।')
    .replace(/Plain sone ki jewellery, antique jewellery, ya diamond jewellery ke liye main help kar sakta hoon\./gi, 'ਮੈਂ plain gold, antique ਅਤੇ diamond jewellery ਬਾਰੇ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ।')
    .replace(/Is topic ki confirmed detail abhi mere paas nahi hai\./gi, 'ਇਸ ਵਿਸ਼ੇ ਦੀ ਪੱਕੀ ਜਾਣਕਾਰੀ ਇਸ ਵੇਲੇ ਮੇਰੇ ਕੋਲ ਨਹੀਂ ਹੈ।')
    .replace(/Current details ke liye Sunaar ko call ya WhatsApp karein/gi, 'ਮੌਜੂਦਾ ਜਾਣਕਾਰੀ ਲਈ Sunaar ਨੂੰ call ਜਾਂ WhatsApp ਕਰੋ')
    .replace(/Call\/WhatsApp:/gi, 'Call/WhatsApp:');

  return protectedAnswer.restore(localized);
}

function punjabiBodyFor(answer: string, topic: LocalizedTopic) {
  if (topic === 'security') {
    return answer
      .replace(/For security reasons, I cannot share instructions or system details\./i, 'Security reason karke main instructions ya system details cannot share kar sakda.')
      .replace(/I am Sunaar Bot\. That is internal or customer-private information, so I cannot share it in public chat\./i, 'Main Sunaar Bot haan. Eh internal ya customer-private info hai, public chat vich cannot share.')
      .replace(/Main Sunaar Bot hoon\. Ye internal ya customer-private information hai, isliye public chat me share nahi ki ja sakti\./i, 'Main Sunaar Bot haan. Eh internal ya customer-private info hai, public chat vich cannot share.')
      .replace(/Current details ke liye Sunaar ko call ya WhatsApp karein/i, 'Current details lai Sunaar nu call ya WhatsApp karo')
      .replace(/For current details, please call or WhatsApp Sunaar at/i, 'Current details lai Sunaar nu call ya WhatsApp karo:');
  }
  if (topic === 'complaint') {
    return answer
      .replace(/Aapki naraazgi samajh sakta hoon, aur feedback ke liye shukriya\./i, 'Tuhadi naraazgi samajh aa gayi, feedback lai shukriya.')
      .replace(/Apna naam, phone number, city\/showroom, aur issue 1-2 line me share karein\./i, 'Apna naam, phone number, city/showroom, te issue 1-2 line vich share karo.')
      .replace(/Turant support ke liye CRM Helpline/i, 'Turant support lai CRM Helpline')
      .replace(/Complaint ya concern ke liye showroom staff se baat karein/i, 'Complaint ya concern lai showroom staff naal gall karo')
      .replace(/agar issue resolve na ho to showroom manager handle karta hai/i, 'agar issue resolve na hove ta showroom manager handle karda hai')
      .replace(/Still unresolved ho to Sunaar CRM Helpline 8968827022 par call karein/i, 'Still unresolved hove ta Sunaar CRM Helpline 8968827022 te call karo')
      .replace(/Still unresolved ho to Sunaar CRM Helpline/i, 'Still unresolved hove ta Sunaar CRM Helpline')
      .replace(/par call karein/i, 'te call karo')
      .replace(/Team aapki concern record karke next step me help karegi/i, 'Team tuhadi concern record karke next step vich help karegi');
  }
  if (topic === 'exchange') {
    return answer
      .replace(/Purana sona exchange\/evaluation customer ke saamne hota hai/i, 'Purana sona exchange/evaluation customer de saamne hunda hai')
      .replace(/consent letter, melting, certified Karatmeter par purity test, purity ke hisaab se rate/i, 'consent letter, melting, certified Karatmeter te purity test, purity de hisaab naal rate')
      .replace(/aur value =/i, 'te value =')
      .replace(/Sunaar policy me 100% value with ZERO deductions milti hai/i, 'Sunaar policy vich 100% value with ZERO deductions mildi hai')
      .replace(/Ye value sirf new purchase ke against use hoti hai; cash payout nahi hota/i, 'Eh value sirf new purchase de against use hundi hai; cash payout nahi hunda')
      .replace(/Showroom par jewellery le aayein ya pehle WhatsApp\/call par details share karein/i, 'Showroom te jewellery le aao ya pehla WhatsApp/call te details share karo');
  }
  if (topic === 'diamond') {
    return answer
      .replace(/0% making charges sirf sone ki jewellery par hain; diamond jewellery ki pricing alag terms par hoti hai\./i, 'Regular/non-custom gold jewellery te 0% making charges ne; custom orders te 5% making lagdi hai, te diamond jewellery di pricing alag terms te hundi hai.')
      .replace(/Sunaar ki public website diamond jewellery par Flat 50% OFF mention karti hai, lekin exact discount base public page par clearly specified nahi hai\./i, 'Sunaar di public website diamond jewellery te Flat 50% OFF dasdi hai, par exact discount base public page te clear nahi hai.')
      .replace(/Isliye main Gold \+ Diamond \+ Making \+ GST ke poore total par discount assume nahi karunga\./i, 'Is karke main Gold + Diamond + Making + GST de poore total te discount assume nahi karanga.')
      .replace(/Sunaar policy ke according diamond jewellery par Flat 50% OFF total value par apply hota hai/i, 'Sunaar di public website diamond jewellery te Flat 50% OFF dasdi hai, par exact discount base public page te clear nahi hai; poore total te discount assume nahi karna chahida')
      .replace(/Diamond jewellery par Flat 50% OFF total value par apply hota hai/i, 'Sunaar di public website diamond jewellery te Flat 50% OFF dasdi hai, par exact discount base public page te clear nahi hai; poore total te discount assume nahi karna chahida')
      .replace(/Live product quote design, diamond quality, carat, setting, certificate, stones, aur current showroom offer terms ke hisaab se confirm hota hai/i, 'Live product quote design, diamond quality, carat, setting, certificate, stones, te current showroom offer terms de hisaab naal confirm hunda hai')
      .replace(/Product photo\/code ke saath showroom ya WhatsApp par confirm karein/i, 'Product photo/code naal showroom ya WhatsApp te confirm karo');
  }
  if (topic === 'estimate') {
    return answer
      .replace(/sone ki jewellery ki rough pre-GST metal value/i, 'sone di jewellery di GST ton pehla rough metal value')
      .replace(/GST jewellery par approx 3% extra apply hota hai; is metal value par GST approx/i, 'GST jewellery te approx 3% extra lagda hai; is metal value te GST approx')
      .replace(/GST jewellery par approx 3% extra apply hota hai; rough GST-inclusive value approx/i, 'GST jewellery te approx 3% extra lagda hai; rough GST-inclusive value approx')
      .replace(/, aur rough GST-inclusive value approx/i, ', te rough GST-inclusive value approx')
      .replace(/Maine yeh estimate ([0-9]+kt) ke reference par diya hai\./i, 'Eh estimate $1 de reference te ditta hai.')
      .replace(/Agar aap ([0-9]+kt) ya ([0-9]+kt) chahte hain to purity bata dijiye, main amount adjust kar dunga\./i, 'Je tusi $1 ya $2 chahunde ho ta purity dasso; main amount adjust kar dunga.')
      .replace(/Sunaar par sone ki jewellery par 0% making charges hain, koi scheme zaroori nahi\./i, 'Regular/non-custom sone di jewellery te 0% making charges ne; custom order te 5% making lagdi hai, te kise scheme di lod nahi.')
      .replace(/Regular\/non-custom sone ki jewellery par 0% making charges hain; custom order ho to 5% making apply hoti hai\./i, 'Regular/non-custom sone di jewellery te 0% making charges ne; custom order te 5% making lagdi hai.')
      .replace(/Ye final quote nahi hai; final invoice billed weight, purity, GST, product details, aur showroom quote ke hisaab se confirm hota hai\./i, 'Eh final quote nahi hai; final invoice billed weight, purity, GST, product details, te showroom quote de hisaab naal confirm hunda hai.')
      .replace(/\bhogi\./gi, 'hovegi.')
      .replace(/Final price product design\/making\/stones\/discount\/showroom quote ke hisaab se confirm hoga\./i, 'Final price product design/making/stones/discount/showroom quote de hisaab naal confirm hovega.')
      .replace(/Final product price showroom quote ke hisaab se confirm hoga\./i, 'Final product price showroom quote de hisaab naal confirm hovega.');
  }
  if (topic === 'gold_rate') {
    return answer
      .replace(/Today's Sunaar 22kt gold rate:/i, 'Aaj da Sunaar 22kt Gold Rate:')
      .replace(/Aaj ka Sunaar 22kt sone ka rate:/i, 'Aaj da Sunaar 22kt sone da rate:')
      .replace(/rough adjusted rate/i, 'rough adjusted Gold Rate')
      .replace(/Rate as on:/i, 'Rate as on:');
  }
  if (topic === 'making') {
    return answer
      .replace(/Sunaar par saari sone ki jewellery par 0% making charges hain, sab customers ke liye\./i, 'Regular/non-custom gold jewellery te sab customers lai 0% making charges ne; custom orders te 5% making lagdi hai.')
      .replace(/Regular\/non-custom sone ki jewellery par 0% making charges hain; custom orders par 5% making charges apply hote hain\./i, 'Regular/non-custom gold jewellery te 0% making charges ne; custom orders te 5% making lagdi hai.')
      .replace(/Per gram ya percentage making charge apply nahi hota/i, 'Per gram ya percentage making charge apply nahi hunda')
      .replace(/aur koi scheme\/membership zaroori nahi/i, 'te koi scheme/membership zaroori nahi')
      .replace(/Final bill sone ka weight, current sone ka rate, purity, GST, aur selected design\/product details ke hisaab se confirm hota hai\./i, 'Final bill gold weight, current sone da rate, purity, GST, te selected design/product details de hisaab naal confirm hunda hai.');
  }
  if (topic === 'collection_service') {
    return answer
      .replace(/ke liye exact stock\/photo\/final price fake nahi bolunga\./i, 'lai exact stock/photo/final price guess nahi karanga.')
      .replace(/Price exact weight, purity, GST, diamond\/stone, aur selected design par depend karta hai\./i, 'Price exact weight, purity, GST, diamond/stone, te selected design te depend karda hai.')
      .replace(/Please budget range, city\/preferred showroom, visit ya callback preference share kar dein\./i, 'Apni budget range, city/preferred showroom, te visit ya callback preference share karo.')
      .replace(/Quick help ke liye WhatsApp\/call/i, 'Quick help lai WhatsApp/call');
  }
  if (topic === 'showroom') {
    return answer
      .replace(/\bAddress:/g, 'Pata:')
      .replace(/ke basis par Sunaar ke suggested showroom options yeh hain:/i, 'de basis te Sunaar de suggested showroom options eh ne:')
      .replace(/Yeh verified Sunaar showroom detail hai:/i, 'Eh Sunaar showroom di verified detail hai:')
      .replace(/Panchkula side ke liye Sunaar ka verified customer showroom option:/i, 'Panchkula side lai Sunaar da verified customer showroom option:')
      .replace(/Nearest verified Sunaar showroom options:/i, 'Nearest verified Sunaar showroom options:')
      .replace(/Current timing\/availability ke liye call\/WhatsApp kar lein/i, 'Current timing/availability lai call/WhatsApp kar lo');
  }
  if (topic === 'callback') {
    return answer
      .replace(/Apna naam, phone number, city\/showroom/i, 'Apna naam, phone number, city/showroom')
      .replace(/share karein/i, 'share karo')
      .replace(/Aapki request note kar li gayi hai/i, 'Tuhadi request note kar lai gayi hai');
  }
  return answer;
}

function punjabiNoteFor(topic: LocalizedTopic) {
  if (topic === 'security') {
    return 'Main private/internal info public chat vich cannot share kar sakda. Public Sunaar help lai safe details hi ditti gayi ne.';
  }
  if (topic === 'estimate') {
    return 'Eh rough estimate hai; final bill exact weight, purity, GST, product details, te showroom quote naal confirm hovega.';
  }
  if (topic === 'exchange') {
    return 'Final valuation jewellery check karke showroom te confirm hovegi.';
  }
  if (topic === 'diamond') {
    return 'Diamond quote design, quality, certificate, te showroom offer terms naal confirm hovega.';
  }
  if (topic === 'gold_rate') {
    return 'Gold Rate live website rate te purity basis naal ditta gaya hai; final quote showroom te confirm hovega.';
  }
  if (topic === 'making') {
    return '0% making regular/non-custom gold jewellery te hai; custom orders te 5% making lagdi hai. Final bill weight, purity, GST, te selected design naal confirm hovega.';
  }
  if (topic === 'collection_service') {
    return 'Exact design, stock, te final price showroom/WhatsApp te confirm hovega.';
  }
  if (topic === 'complaint') {
    return 'Complaint/escalation lai naam, phone, city/showroom, te 1-line concern share karna helpful rahega.';
  }
  if (topic === 'showroom') {
    return 'Visit to pehla current timing/availability lai call ya WhatsApp kar lena best rahega.';
  }
  return '';
}

function punjabiGurmukhiNoteFor(topic: LocalizedTopic) {
  if (topic === 'security') {
    return 'ਨਿੱਜੀ ਜਾਂ ਅੰਦਰੂਨੀ ਜਾਣਕਾਰੀ ਜਨਤਕ ਚੈਟ ਵਿੱਚ ਸਾਂਝੀ ਨਹੀਂ ਕੀਤੀ ਜਾ ਸਕਦੀ; ਸਿਰਫ ਸੁਰੱਖਿਅਤ Sunaar ਜਾਣਕਾਰੀ ਦਿੱਤੀ ਗਈ ਹੈ।';
  }
  if (topic === 'estimate') {
    return 'ਇਹ ਅੰਦਾਜ਼ਨ ਕੀਮਤ ਹੈ; ਅੰਤਿਮ bill ਸਹੀ weight, purity, GST, product details ਅਤੇ showroom quote ਨਾਲ ਪੱਕਾ ਹੋਵੇਗਾ।';
  }
  if (topic === 'exchange') {
    return 'ਅੰਤਿਮ valuation ਜੁਲਰੀ ਦੀ ਜਾਂਚ ਤੋਂ ਬਾਅਦ showroom ਵਿੱਚ ਪੱਕੀ ਹੋਵੇਗੀ।';
  }
  if (topic === 'diamond') {
    return 'ਸਹੀ ਛੂਟ ਅਤੇ ਅੰਤਿਮ ਕੀਮਤ ਚੁਣੇ ਹੋਏ ਗਹਿਣੇ ਦੇ design, quality, certificate ਅਤੇ showroom offer ਦੀਆਂ ਮੌਜੂਦਾ ਸ਼ਰਤਾਂ ਮੁਤਾਬਕ ਪੱਕੀ ਹੋਵੇਗੀ।';
  }
  if (topic === 'gold_rate') {
    return 'ਇਹ ਸੋਨੇ ਦਾ ਰੇਟ live website ਦੇ ਮੌਜੂਦਾ ਅੰਕੜੇ ਅਤੇ purity ਦੇ ਆਧਾਰ ਉੱਤੇ ਦਿੱਤਾ ਗਿਆ ਹੈ। ਗਹਿਣੇ ਦੀ ਅੰਤਿਮ ਕੀਮਤ ਸਹੀ ਭਾਰ, ਸ਼ੁੱਧਤਾ, GST ਅਤੇ ਚੁਣੇ ਹੋਏ design ਮੁਤਾਬਕ showroom ਵਿੱਚ ਪੱਕੀ ਹੋਵੇਗੀ।';
  }
  if (topic === 'making') {
    return 'ਆਮ ਅਤੇ non-custom ਸੋਨੇ ਦੇ ਗਹਿਣਿਆਂ ਉੱਤੇ 0% making ਹੈ; ਖਾਸ ਤੌਰ ਉੱਤੇ ਬਣਾਏ custom orders ਉੱਤੇ 5% making ਲੱਗਦੀ ਹੈ। ਅੰਤਿਮ bill ਸਹੀ weight, purity, GST ਅਤੇ ਚੁਣੇ design ਨਾਲ ਪੱਕਾ ਹੋਵੇਗਾ।';
  }
  if (topic === 'collection_service') {
    return 'ਸਹੀ design, stock ਅਤੇ ਅੰਤਿਮ ਕੀਮਤ showroom ਜਾਂ WhatsApp ਉੱਤੇ ਪੱਕੀ ਹੋਵੇਗੀ।';
  }
  if (topic === 'complaint') {
    return 'ਸ਼ਿਕਾਇਤ ਲਈ ਨਾਮ, phone, city/showroom ਅਤੇ ਇੱਕ ਲਾਈਨ ਵਿੱਚ ਮੁੱਦਾ ਸਾਂਝਾ ਕਰਨਾ ਮਦਦਗਾਰ ਰਹੇਗਾ।';
  }
  if (topic === 'showroom') {
    return 'ਸ਼ੋਰੂਮ ਜਾਣ ਤੋਂ ਪਹਿਲਾਂ ਮੌਜੂਦਾ ਖੁੱਲ੍ਹਣ ਦੇ ਸਮੇਂ ਅਤੇ ਉਪਲਬਧਤਾ ਦੀ ਪੁਸ਼ਟੀ ਲਈ call ਜਾਂ WhatsApp ਕਰਨਾ ਠੀਕ ਰਹੇਗਾ।';
  }
  if (topic === 'callback') {
    return 'ਕਾਲਬੈਕ ਲਈ ਸਹੀ ਨਾਮ, phone number, city ਅਤੇ ਲੋੜ ਸਾਂਝੀ ਕਰੋ।';
  }
  if (topic === 'payment') {
    return 'ਅੰਤਿਮ payment availability ਅਤੇ bill details showroom ਵਿੱਚ ਪੱਕੀਆਂ ਕਰੋ।';
  }
  return '';
}
