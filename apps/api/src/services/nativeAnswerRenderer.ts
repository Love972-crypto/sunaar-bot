import { EXTENDED_NATIVE_ANSWER_COPY } from "./nativeAnswerCopyExtended.js";
import { NATIVE_GST_COPY } from "./nativeAnswerGstCopy.js";
import { NATIVE_NOT_SOLD_COPY } from "./nativeAnswerNotSoldCopy.js";
import { NORTH_WEST_NATIVE_ANSWER_COPY } from "./nativeAnswerCopyNorthWest.js";
import { SOUTH_NATIVE_ANSWER_COPY } from "./nativeAnswerCopySouth.js";
import { NATIVE_VERIFIED_PUBLIC_INFO } from "./nativeVerifiedPublicInfoCopy.js";
import type {
  NativeAnswerCopyPack,
  NativeAnswerLanguage,
  NativeAnswerTopic,
} from "./nativeAnswerCopyTypes.js";

const NATIVE_ANSWER_COPY: Record<NativeAnswerLanguage, NativeAnswerCopyPack> = {
  ...NORTH_WEST_NATIVE_ANSWER_COPY,
  ...SOUTH_NATIVE_ANSWER_COPY,
  ...EXTENDED_NATIVE_ANSWER_COPY,
};
const SHOWROOM_NAMES = [
  "Chandigarh showroom",
  "NAC Manimajra showroom",
  "New Delhi Lajpat Nagar showroom",
  "New Delhi Rajouri Garden showroom",
  "New Delhi Pitampura showroom",
  "Wave One, Sector 18 showroom",
  "Jaipur showroom",
];
const PUBLIC_PHONE_DIGITS = new Set([
  "917028970289",
  "918699777022",
  "918968827022",
  "919056555022",
  "919056904615",
  "919056905222",
  "919875932144",
  "919875929296",
]);
const VERIFIED_PUBLIC_POLICY_INTENTS = new Set(["bhandhan", "loyalty", "offer"]);
const NATIVE_POLICY_CONTEXT: Partial<Record<NativeAnswerLanguage, string>> = {
  as: "\u09A4\u09B2\u09A4 \u09A6\u09BF\u09AF\u09BC\u09BE \u09A8\u09C0\u09A4\u09BF\u09B8\u09AE\u09C2\u09B9 Sunaar-\u09F0 \u09A8\u09BF\u09B6\u09CD\u099A\u09BF\u09A4 \u09F0\u09BE\u099C\u09B9\u09C1\u09F1\u09BE \u09A4\u09A5\u09CD\u09AF; \u0997\u09B9\u09A8\u09BE \u09AA\u09F0\u09C0\u0995\u09CD\u09B7\u09BE\u09F0 \u09AA\u09BF\u099B\u09A4 \u09B6\u09CD\u09AC\u2019\u09F0\u09C1\u09AE\u09C7 \u099A\u09C2\u09A1\u09BC\u09BE\u09A8\u09CD\u09A4 \u09B8\u09BF\u09A6\u09CD\u09A7\u09BE\u09A8\u09CD\u09A4 \u09A8\u09BF\u09B6\u09CD\u099A\u09BF\u09A4 \u0995\u09F0\u09BF\u09AC\u0964",
  or: "\u0B28\u0B3F\u0B2E\u0B4D\u0B28\u0B30 \u0B28\u0B40\u0B24\u0B3F\u0B17\u0B41\u0B21\u0B3C\u0B3F\u0B15 Sunaar\u0B30 \u0B2F\u0B3E\u0B1E\u0B4D\u0B1A \u0B39\u0B4B\u0B07\u0B25\u0B3F\u0B2C\u0B3E \u0B38\u0B3E\u0B30\u0B4D\u0B2C\u0B1C\u0B28\u0B3F\u0B15 \u0B38\u0B42\u0B1A\u0B28\u0B3E; \u0B17\u0B39\u0B23\u0B3E \u0B2F\u0B3E\u0B1E\u0B4D\u0B1A \u0B2A\u0B30\u0B47 \u0B36\u0B4B\u0B30\u0B41\u0B2E \u0B36\u0B47\u0B37 \u0B28\u0B3F\u0B37\u0B4D\u0B2A\u0B24\u0B4D\u0B24\u0B3F \u0B28\u0B3F\u0B36\u0B4D\u0B1A\u0B3F\u0B24 \u0B15\u0B30\u0B3F\u0B2C\u0964",
  ne: "\u0924\u0932\u0915\u093E \u0928\u0940\u0924\u093F\u0917\u0924 \u092C\u0941\u0901\u0926\u093E\u0939\u0930\u0942 Sunaar \u0915\u093E \u092A\u0941\u0937\u094D\u091F\u093F \u0917\u0930\u093F\u090F\u0915\u093E \u0938\u093E\u0930\u094D\u0935\u091C\u0928\u093F\u0915 \u091C\u093E\u0928\u0915\u093E\u0930\u0940 \u0939\u0941\u0928\u094D; \u0917\u0939\u0928\u093E \u091C\u093E\u0901\u091A\u092A\u091B\u093F \u0936\u094B\u0930\u0941\u092E\u0932\u0947 \u0905\u0928\u094D\u0924\u093F\u092E \u092A\u0941\u0937\u094D\u091F\u093F \u0917\u0930\u094D\u0928\u0947\u091B\u0964",
  mai: "\u0928\u0940\u091A\u093E\u0901 \u0926\u0947\u0932 \u0928\u0940\u0924\u093F Sunaar \u0915 \u0938\u0924\u094D\u092F\u093E\u092A\u093F\u0924 \u0938\u093E\u0930\u094D\u0935\u091C\u0928\u093F\u0915 \u091C\u093E\u0928\u0915\u093E\u0930\u0940 \u0905\u091B\u093F; \u0917\u0939\u0928\u093E \u091C\u093E\u0901\u091A\u0932\u093E\u0915 \u092C\u093E\u0926 \u0936\u094B\u0930\u0942\u092E \u0905\u0902\u0924\u093F\u092E \u092A\u0941\u0937\u094D\u091F\u093F \u0915\u0930\u0924\u0964",
  sd: "\u0647\u064A\u067A \u068F\u0646\u0644 \u0634\u0631\u0637\u0648\u0646 Sunaar \u062C\u064A \u062A\u0635\u062F\u064A\u0642 \u067F\u064A\u0644 \u0639\u0648\u0627\u0645\u064A \u0684\u0627\u06BB \u0622\u0647\u0646\u061B \u0632\u064A\u0648\u0631 \u062C\u064A \u062C\u0627\u0686 \u06A9\u0627\u0646 \u067E\u0648\u0621\u0650 \u0634\u0648\u0631\u0648\u0645 \u0622\u062E\u0631\u064A \u062A\u0635\u062F\u064A\u0642 \u06AA\u0646\u062F\u0648\u06D4",
  mni: "\uABC3\uABC8\uABE5\uABD7 \uABC4\uABE4\uABD4\uABE4\uABD5 \uABC4\uABE3\uABCF\uABDF\uABE0\uABC1\uABE4\uABE1 \uABD1\uABC1\uABE4 Sunaar-\uABD2\uABE4 \uABDA\uABE6\uABD4\uABE4\uABD0\uABE5\uABCF \uABC7\uABE7\uABD4\uABD5 \uABC4\uABD5\uABED\uABC2\uABE4\uABDB \uABC4\uABE5\uABCE\uABC5\uABE4\uABEB \uABC2\uABE9\uABC1\uABE4\uABE1 \uABCC\uABE6\uABE1\uABC2\uABD5 \uABC3\uABC7\uABE8\uABE1\uABD7 \uABC1\uABE3\uABD4\uABE8\uABDD\uABC5 \uABD1\uABD4\uABE3\uABCF\uABD5 \uABC0\uABDF\uABD0\uABE5\uABD4\uABDD \uABC7\uABE7\uABD2\uABC5\uABE4\uABEB",
  brx: "\u0917\u093E\u0939\u093E\u092F\u093E\u0935 \u0939\u094B\u0928\u093E\u092F \u0916\u093E\u0928\u094D\u0925\u093F\u092B\u094B\u0930 Sunaar \u0928\u093F \u092B\u094B\u0930\u092E\u093E\u0928\u091C\u093E\u0925\u093E\u0935 \u0930\u093E\u0907\u091C\u094B\u0928\u093F \u092B\u094B\u0930\u092E\u093E\u092F\u0925\u093F\u0939\u094B\u0917\u094D\u0930\u093E; \u091C\u094B\u092E\u0916\u094C \u0928\u093E\u092F\u0928\u093E\u092F\u0928\u093F \u0909\u0928\u093E\u0935 \u0936\u094B\u0930\u0941\u092E\u0906 \u091C\u094B\u092C\u0925\u093E \u0930\u094B\u0916\u093E \u0916\u093E\u0932\u093E\u092E\u0917\u094B\u0928\u0964",
  doi: "\u0939\u0947\u0920 \u0926\u093F\u0924\u094D\u0924\u093F\u092F\u093E\u0902 \u0928\u0940\u0924\u093F\u092F\u093E\u0902 Sunaar \u0926\u0940 \u0924\u0938\u094D\u0926\u0940\u0915\u0936\u0941\u0926\u093E \u0938\u093E\u0930\u094D\u0935\u091C\u0928\u093F\u0915 \u091C\u093E\u0928\u0915\u093E\u0930\u0940 \u0928; \u0917\u0939\u0928\u093E \u091C\u093E\u0902\u091A\u0928\u0947 \u0926\u0947 \u092C\u093E\u0926 \u0936\u094B\u0930\u0942\u092E \u0906\u0916\u0930\u0940 \u092A\u0941\u0937\u094D\u091F\u093F \u0915\u0930\u0917\u0964",
  kok: "\u0938\u0915\u092F\u0932 \u0926\u093F\u0932\u094D\u0932\u0947 \u092E\u0941\u0926\u094D\u0926\u0947 Sunaar \u091A\u0940 \u0924\u092A\u093E\u0938\u0942\u0928 \u0918\u0947\u0924\u093F\u0932\u094D\u0932\u0940 \u0938\u093E\u0930\u094D\u0935\u091C\u0928\u093F\u0915 \u092E\u094D\u0939\u093E\u092F\u0924\u0940 \u0906\u0938\u093E; \u0926\u093E\u0917\u093F\u0928\u094B \u0924\u092A\u093E\u0938\u0932\u094D\u092F\u093E \u0909\u092A\u0930\u093E\u0902\u0924 \u0936\u094B\u0930\u0942\u092E \u0905\u0902\u0924\u093F\u092E \u0916\u093E\u0924\u094D\u0930\u0940 \u0915\u0930\u0924\u0932\u094B\u0964",
  te: "\u0C15\u0C3F\u0C02\u0C26 \u0C09\u0C28\u0C4D\u0C28 \u0C35\u0C3F\u0C27\u0C3E\u0C28 \u0C35\u0C3F\u0C35\u0C30\u0C3E\u0C32\u0C41 Sunaar \u0C27\u0C43\u0C35\u0C40\u0C15\u0C30\u0C3F\u0C02\u0C1A\u0C3F\u0C28 \u0C2A\u0C4D\u0C30\u0C1C\u0C3E \u0C38\u0C2E\u0C3E\u0C1A\u0C3E\u0C30\u0C02; \u0C06\u0C2D\u0C30\u0C23\u0C3E\u0C28\u0C4D\u0C28\u0C3F \u0C2A\u0C30\u0C3F\u0C36\u0C40\u0C32\u0C3F\u0C02\u0C1A\u0C3F\u0C28 \u0C24\u0C30\u0C4D\u0C35\u0C3E\u0C24 \u0C37\u0C4B\u0C30\u0C42\u0C2E\u0C4D \u0C24\u0C41\u0C26\u0C3F \u0C28\u0C3F\u0C30\u0C4D\u0C27\u0C3E\u0C30\u0C23 \u0C1A\u0C47\u0C38\u0C4D\u0C24\u0C41\u0C02\u0C26\u0C3F.",
};
export function isNativeAnswerLanguage(language: string): language is NativeAnswerLanguage {
  return Object.prototype.hasOwnProperty.call(NATIVE_ANSWER_COPY, language);
}
export function renderNativePublicAnswer(input: {
  language: NativeAnswerLanguage;
  topic: NativeAnswerTopic;
  resolvedIntent?: string;
  answer: string;
}) {
  const pack = NATIVE_ANSWER_COPY[input.language];
  if (input.language === "hi" && input.resolvedIntent === "hallmark_huid") {
    return input.answer.trim();
  }
  if (
    input.resolvedIntent === "not_sold_metal" ||
    /(?:only|sirf).{0,40}(?:gold|sone).{0,40}(?:diamond)|does not offer.{0,60}(?:silver|platinum|white gold)/i.test(
      input.answer,
    )
  ) {
    return NATIVE_NOT_SOLD_COPY[input.language];
  }
  if (input.resolvedIntent && VERIFIED_PUBLIC_POLICY_INTENTS.has(input.resolvedIntent)) {
    return [NATIVE_VERIFIED_PUBLIC_INFO[input.language], input.answer.trim()]
      .filter((part) => part.length > 0)
      .join("\n\n");
  }
  const topic = resolveDetailedTopic(
    input.topic,
    input.resolvedIntent,
    input.answer,
  );
  const isGenericGst =
    topic === "estimate" &&
    (input.resolvedIntent === "gst_bill" ||
      (!/\b\d+(?:\.\d+)?g\b|\bpre-GST\b|\bGST-inclusive\b/i.test(
        input.answer,
      ) &&
        /\b3\s*%\s*GST|\bGST\b[\s\S]{0,40}\b3\s*%/i.test(input.answer)));
  if (isGenericGst) {
    const contacts = extractPhones(input.answer).map(
      (phone) => `Call/WhatsApp: ${phone}.`,
    );
    return [NATIVE_GST_COPY[input.language], ...contacts].join("\n\n");
  }
  const facts = localizeFactLines(input.language, renderFacts(pack, topic, input.answer));
  const policyContext = ["estimate", "exchange", "making"].includes(topic)
    ? (NATIVE_POLICY_CONTEXT[input.language] ?? "")
    : "";
  return [pack.topics[topic], policyContext, facts]
    .filter((part) => part.trim().length > 0)
    .join("\n\n");
}
function resolveDetailedTopic(
  topic: NativeAnswerTopic,
  resolvedIntent: string | undefined,
  answer: string
): NativeAnswerTopic {
  if (/\bref\s*#[a-z0-9-]+/i.test(answer)) return "lead_saved";
  if (
    ["default", "callback", "collection"].includes(topic) &&
    /permission before saving|save karne se pehle|valid 10-digit|share your name|apna naam|share the city|city ya preferred showroom|jewellery requirement/i.test(
      answer,
    )
  ) {
    return "lead_prompt";
  }
  if (topic !== "default" && topic !== "collection") return topic;
  if (
    resolvedIntent === "custom_design" ||
    /custom jewellery design|custom design/i.test(answer)
  ) {
    return "custom_design";
  }
  if (
    resolvedIntent === "design_image_request" ||
    /view designs|designs\/photos|product photo/i.test(answer)
  ) {
    return "design_image";
  }
  if (
    resolvedIntent === "collection" ||
    /lists collections|bridal edit|daily bling|turkish treasure/i.test(answer)
  ) {
    return "collection";
  }
  return topic;
}
function renderFacts(pack: NativeAnswerCopyPack, topic: NativeAnswerTopic, answer: string) {
  switch (topic) {
    case "gold_rate":
      return goldRateFacts(answer);
    case "estimate":
      return estimateFacts(answer);
    case "security":
      return securityFacts(answer);
    case "showroom":
      return showroomFacts(pack, answer);
    case "exchange":
      return exchangeFacts(answer);
    case "making":
      return makingFacts(answer);
    case "diamond":
      return diamondFacts(answer);
    case "payment":
      return paymentFacts(answer);
    case "complaint":
      return complaintFacts(answer);
    case "custom_design":
      return customDesignFacts(answer);
    case "collection":
      return collectionFacts(answer);
    case "design_image":
      return designImageFacts(answer);
    case "lead_saved":
      return leadSavedFacts(answer);
    case "lead_prompt":
      return leadPromptFacts(answer);
    case "callback":
      return callbackFacts(answer);
    default:
      return answer.trim();
  }
}

function localizeFactLines(language: NativeAnswerLanguage, facts: string) {
  if (language !== "hi" || !facts.trim()) return facts;
  return facts
    .split(/\r?\n/)
    .map((line) => localizeHindiFactLine(line))
    .join("\n");
}

function localizeHindiFactLine(line: string) {
  return line
    .replace(/^Gold Rate:/i, "सोने का रेट:")
    .replace(/^Adjusted (\d+)kt gold rate:/i, "$1kt सोने का अनुमानित adjusted rate:")
    .replace(/^Per gram:/i, "प्रति ग्राम:")
    .replace(/^Rate as on:/i, "रेट का समय:")
    .replace(/^Call\/WhatsApp:/i, "कॉल/WhatsApp:")
    .replace(/^Estimate basis:/i, "अनुमान का आधार:")
    .replace(/^Product:/i, "उत्पाद:")
    .replace(/^Pre-GST metal value:/i, "GST से पहले की अनुमानित metal value:")
    .replace(/^GST-inclusive rough value:/i, "GST सहित अनुमानित value:")
    .replace(/^Regular\/non-custom jewellery: 0% making\.$/i, "Regular/non-custom jewellery पर 0% making.")
    .replace(/^Custom order: 5% making\.$/i, "कस्टम ऑर्डर पर 5% making.")
    .replace(/^Private\/internal information: cannot share in public chat\.$/i, "निजी/internal जानकारी public chat में share नहीं की जा सकती.")
    .replace(/^Public help: call\/WhatsApp /i, "सार्वजनिक सहायता के लिए कॉल/WhatsApp: ")
    .replace(/^Evaluation is done in front of the customer\.$/i, "मूल्यांकन customer के सामने होता है.")
    .replace(/^Consent letter\.$/i, "Consent letter लिया जाता है.")
    .replace(/^Melting\.$/i, "Melting customer के सामने होती है.")
    .replace(/^Certified Karatmeter purity test\.$/i, "Certified Karatmeter से purity test होता है.")
    .replace(/^Cash payout is not available\.$/i, "Cash payout उपलब्ध नहीं है.")
    .replace(/^Value is usable against a new Sunaar purchase\.$/i, "Value केवल नई Sunaar खरीद के लिए इस्तेमाल होती है.")
    .replace(/^Regular\/non-custom gold jewellery: 0% making\.$/i, "Regular/non-custom gold jewellery पर 0% making.")
    .replace(/^Custom jewellery order: 5% making\.$/i, "कस्टम jewellery order पर 5% making.")
    .replace(/^No scheme or membership required\.$/i, "किसी scheme या membership की जरूरत नहीं है.")
    .replace(
      /^No per-gram or percentage making charge under the regular offer\.$/i,
      "Regular offer में प्रति ग्राम या percentage making charge नहीं है.",
    )
    .replace(/^Final bill: /i, "अंतिम बिल: ")
    .replace(/^Diamond offer:/i, "Diamond offer:")
    .replace(/^Every diamond jewellery piece comes with an IGI certificate\.$/i, "हर diamond jewellery piece के साथ IGI certificate मिलता है.")
    .replace(/^Diamond jewellery: IGI certificate\.$/i, "Diamond jewellery के साथ IGI certificate मिलता है.")
    .replace(/^Missing-certificate rule:/i, "Certificate missing होने का नियम:")
    .replace(/^Missing certificate during exchange\/return:/i, "Exchange/return में certificate missing होने पर:")
    .replace(/^Exact discount base:/i, "सही discount base:")
    .replace(/^Payment:/i, "भुगतान:")
    .replace(/^EMI: unavailable\.$/i, "EMI उपलब्ध नहीं है.")
    .replace(/^Old-gold exchange: new purchase only\.$/i, "Old-gold exchange केवल नई खरीद के लिए है.")
    .replace(/^Complaint\/escalation: showroom staff, then showroom manager\.$/i, "शिकायत/escalation: showroom staff, फिर सीनियर/मैनेजर.")
    .replace(/^Broken promise complaint: review the unfulfilled commitment\.$/i, "पूरा न हुए वादे की शिकायत की समीक्षा जरूरी है.")
    .replace(/^Escalation requested: senior\/manager contact\.$/i, "सीनियर/मैनेजर से संपर्क का अनुरोध दर्ज है.")
    .replace(/^Required: valid 10-digit phone number\.$/i, "जरूरी: सही 10 अंकों का फोन नंबर.")
    .replace(/^CRM Helpline:/i, "CRM हेल्पलाइन:")
    .replace(
      /^Online custom orders are not accepted; showroom visit required\.$/i,
      "Online custom orders स्वीकार नहीं होते; केवल शोरूम विज़िट पर प्रक्रिया होती है.",
    )
    .replace(/^City\/6-digit pincode: nearest showroom\.$/i, "शहर/6 अंकों का पिनकोड बताएं, ताकि nearest showroom बताया जा सके.")
    .replace(/^Timeline:/i, "समय:")
    .replace(/^Shared requirement:/i, "साझा की गई आवश्यकता:")
    .replace(/^Sunaar collections:/i, "Sunaar collections:")
    .replace(/^Sunaar collection\/category enquiry\.$/i, "Sunaar collection/category की पूछताछ.")
    .replace(/^Exact design, stock and final price: showroom confirmation\.$/i, "सही design, stock और final price की पुष्टि showroom से होगी.")
    .replace(/^Design\/photo options:/i, "Design/photo विकल्प:")
    .replace(/^Share product category, budget, weight and city\/showroom preference\.$/i, "Product category, budget, weight और city/showroom preference बताएं.")
    .replace(/^Logged(?:\s|$)/i, "Request दर्ज ")
    .replace(/^Requirement:/i, "आवश्यकता:")
    .replace(/^City\/showroom:/i, "शहर/showroom:")
    .replace(/^Priority:/i, "Priority:")
    .replace(/^Follow-up: call\/WhatsApp /i, "Follow-up के लिए कॉल/WhatsApp: ")
    .replace(/^Follow-up confirmation is pending\.$/i, "Follow-up confirmation अभी बाकी है.")
    .replace(/^Required: contact consent and missing enquiry details\.$/i, "जरूरी: contact consent और बाकी enquiry details.")
    .replace(/^Required: contact consent \(yes\/no\)\.$/i, "जरूरी: contact consent, हाँ या नहीं.")
    .replace(/^Required: name\.$/i, "जरूरी: नाम.")
    .replace(/^Required: city\/preferred showroom\.$/i, "जरूरी: शहर/preferred showroom.")
    .replace(/^Required: jewellery requirement\.$/i, "जरूरी: jewellery requirement.")
    .replace(/^Callback\/enquiry:/i, "Callback/enquiry:")
    .replace(/^Direct call\/WhatsApp:/i, "सीधे कॉल/WhatsApp:");
}

function goldRateFacts(answer: string) {
  const adjustedPurity = answer.match(/\b(14|18|22)kt\b[^\n]{0,90}\badjusted rate\b/i)?.[1] ?? "";
  const adjustedAmounts = adjustedPurity
    ? uniqueMatches(answer.split(/\r?\n/)[0] ?? answer, /(?:Rs\.|\u20b9)\s*\d[\d,]*(?:\s*\/-)?/gi).map(
        cleanCurrencyAmount,
      )
    : [];
  const quotedRate =
    answer.match(
      /(?:Rs\.|\u20b9)\s*\d[\d,]*(?:\s*\/-)?\s*\(\s*10g\s*\)\s*22kt/i,
    )?.[0] ??
    answer.match(/(?:Rs\.|\u20b9)\s*\d[\d,]*(?:\s*\/-)?/i)?.[0] ??
    "";
  const rateTime = extractLineValue(answer, /Rate as on\s*:/i);
  const phone = extractFirstPhone(answer);
  return [
    adjustedPurity && adjustedAmounts[0]
      ? `Adjusted ${adjustedPurity}kt gold rate: ${adjustedAmounts[0]} per 10g.`
      : quotedRate
        ? `Gold Rate: ${quotedRate}.`
        : "",
    adjustedPurity && adjustedAmounts[1] ? `Per gram: ${adjustedAmounts[1]}.` : "",
    rateTime ? `Rate as on: ${rateTime}.` : "",
    phone ? `Call/WhatsApp: ${phone}.` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
function estimateFacts(answer: string) {
  const weightPurity = answer.match(/\b\d+(?:\.\d+)?g\s+\d+kt\b/i)?.[0] ?? "";
  const product = answer.match(/\bProduct\s*:\s*([^\n.]+)/i)?.[1]?.trim() ?? "";
  const amounts = uniqueMatches(
    answer,
    /(?:Rs\.|\u20b9)\s*\d[\d,]*(?:\s*\/-)?/gi,
  ).map(cleanCurrencyAmount);
  const preGstAmount =
    cleanCurrencyAmount(
      answer.match(
        /\bpre-GST\b[^\n.]{0,80}?((?:Rs\.|\u20b9)\s*\d[\d,]*(?:\s*\/-)?)/i,
      )?.[1] ?? "",
    ) ||
    amounts[0] ||
    "";
  const gstInclusiveAmount =
    cleanCurrencyAmount(
      answer.match(
        /\bGST-inclusive\b[^\n.]{0,100}?((?:Rs\.|\u20b9)\s*\d[\d,]*(?:\s*\/-)?)/i,
      )?.[1] ?? "",
    ) || (amounts.length >= 3 ? amounts[2] : "");
  const explicitGstAmount =
    cleanCurrencyAmount(
      answer.match(
        /\bGST\s+(?:is|hai|hoga|would be|amount is)\s+(?:approximately|approx\.?)?\s*((?:Rs\.|\u20b9)\s*\d[\d,]*(?:\s*\/-)?)/i,
      )?.[1] ?? "",
    ) || (amounts.length >= 3 ? amounts[1] : "");
  const gstPercent = answer.match(/\b3\s*%/i)?.[0] ?? "";
  const rateTime = extractLineValue(answer, /Rate as on\s*:/i);
  const makingFacts2 = [
    /\b0%\s+making/i.test(answer)
      ? "Regular/non-custom jewellery: 0% making."
      : "",
    /\b5%\s+making/i.test(answer) || /\b0%\s+making/i.test(answer)
      ? "Custom order: 5% making."
      : "",
  ].filter(Boolean);
  return [
    weightPurity ? `Estimate basis: ${weightPurity}.` : "",
    product ? `Product: ${product}.` : "",
    preGstAmount ? `Pre-GST metal value: ${preGstAmount}.` : "",
    gstPercent
      ? `${gstPercent} GST${explicitGstAmount ? ` (${explicitGstAmount})` : ""}.`
      : "",
    gstInclusiveAmount
      ? `GST-inclusive rough value: ${gstInclusiveAmount}.`
      : "",
    ...makingFacts2,
    rateTime ? `Rate as on: ${rateTime}.` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
function securityFacts(answer: string) {
  const phones = extractPhones(answer).filter((phone) =>
    PUBLIC_PHONE_DIGITS.has(phone.replace(/\D/g, "")),
  );
  return [
    "Private/internal information: cannot share in public chat.",
    ...phones.map((phone) => `Public help: call/WhatsApp ${phone}.`),
  ].join("\n");
}
function showroomFacts(pack: NativeAnswerCopyPack, answer: string) {
  const names = SHOWROOM_NAMES.filter((name) =>
    answer.toLowerCase().includes(name.toLowerCase()),
  );
  const address = extractLineValue(
    answer,
    /(?:Address|\u092a\u0924\u093e|\u092a\u0924\u094d\u0924\u093e|\u0ab8\u0ab0\u0aa8\u0abe\u0aae\u0ac1\u0a82|\u09a0\u09bf\u0995\u09be\u09a8\u09be|\u0b20\u0b3f\u0b15\u0b23\u0b3e|\u0bae\u0bc1\u0b95\u0bb5\u0bb0\u0bbf|\u0c1a\u0c3f\u0c30\u0c41\u0c28\u0c3e\u0c2e\u0c3e|\u0cb5\u0cbf\u0cb3\u0cbe\u0cb8|\u0d35\u0d3f\u0d32\u0d3e\u0d38\u0d02|\u067e\u062a\u06c1|\u067e\u062a\u0648)\s*:/iu,
  );
  const timing = extractLineValue(answer, /(?:Regular timing|Timing)\s*:/iu);
  const phones = extractPhones(answer);
  return [
    names.join("\n"),
    address ? `${pack.labels.address}: ${address}` : "",
    timing ? `Regular timing: ${timing}` : "",
    ...phones.map((phone) => `${pack.labels.phone}: ${phone}`),
  ]
    .filter(Boolean)
    .join("\n");
}
function exchangeFacts(answer: string) {
  const facts = [
    /customer.{0,30}(?:front|samne|\u0938\u093e\u092e\u0928\u0947)|in front of the customer/iu.test(
      answer,
    )
      ? "Evaluation is done in front of the customer."
      : "",
    /\bconsent letter\b/i.test(answer) ? "Consent letter." : "",
    /\bmelting\b/i.test(answer) ? "Melting." : "",
    /\bKaratmeter\b/i.test(answer) ? "Certified Karatmeter purity test." : "",
    /\b100%\s+value\b/i.test(answer) ? "100% value." : "",
    /\bZERO deductions\b/i.test(answer) ? "ZERO deductions." : "",
    /Weight\s*x\s*rate/i.test(answer) ? "Value = Weight x rate." : "",
    /cash payout[^\n.]{0,32}(?:not available|not|nahi|nahin|\u0928\u0939\u0940\u0902)/iu.test(
      answer,
    )
      ? "Cash payout is not available."
      : "",
    /new (?:Sunaar )?purchase|new purchase ke against|\u0928\u0908 \u0916\u0930\u0940\u0926|\u0928\u0935\u0940\u0902 \u0916\u0930\u0940\u0926|\u09a8\u09a4\u09c1\u09a8 \u0995\u09c7\u09a8\u09be\u0995\u09be\u099f\u09be|\u0a28\u0a35\u064a\u06ba \u062e\u0631\u06cc\u062f|\u0a28\u0a35\u0a40\u0a02 \u0a16\u0a30\u0a40\u0a26/iu.test(
      answer,
    )
      ? "Value is usable against a new Sunaar purchase."
      : "",
  ].filter(Boolean);
  for (const phone of extractPhones(answer))
    facts.push(`Call/WhatsApp: ${phone}.`);
  return facts.join("\n");
}
function makingFacts(answer: string) {
  return [
    /\b0%\s+making/i.test(answer)
      ? "Regular/non-custom gold jewellery: 0% making."
      : "",
    /\b5%\s+making/i.test(answer) ? "Custom jewellery order: 5% making." : "",
    /scheme\/membership[^\n.]{0,50}(?:not|required nahi|required nahin|zaroori nahi|lod nahi|\u091c\u093c\u0930\u0942\u0930\u0940 \u0928\u0939\u0940\u0902|\u0932\u094b\u0921\u093c \u0928\u0939\u0940\u0902|\u0a32\u0a4b\u0a5c \u0a28\u0a39\u0a40\u0a02|\u0a32\u0a4b\u0a5c \u0a28\u0a39\u0a40\u0a02)/iu.test(
      answer,
    ) || /no scheme or membership/i.test(answer)
      ? "No scheme or membership required."
      : "",
    /(?:per gram|\u092a\u094d\u0930\u0924\u093f \u0917\u094d\u0930\u093e\u092e|percentage making charge)/iu.test(
      answer,
    )
      ? "No per-gram or percentage making charge under the regular offer."
      : "",
    /final bill/i.test(answer)
      ? "Final bill: weight, rate, purity, GST and selected product details."
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}
function diamondFacts(answer: string) {
  return [
    /\bFlat\s+50%\s+OFF\b/i.test(answer) ? "Diamond offer: Flat 50% OFF." : "",
    /(?:\bevery\b|\bhar\b|\u0939\u0930)[^\n.]{0,80}\bIGI\b/iu.test(answer)
      ? "Every diamond jewellery piece comes with an IGI certificate."
      : /\bIGI\b/i.test(answer)
        ? "Diamond jewellery: IGI certificate."
        : "",
    /\bSEP policy\b/i.test(answer)
      ? "Missing-certificate rule: SEP policy."
      : "",
    /\b10%\s+deduction\b/i.test(answer)
      ? "Missing certificate during exchange/return: 10% deduction."
      : "",
    /exact discount base/i.test(answer)
      ? "Exact discount base: confirm under current showroom terms."
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}
function paymentFacts(answer: string) {
  const accepted = [
    /\bcash\b/i.test(answer) ? "cash" : "",
    /\bCredit\/Debit cards?\b/i.test(answer) || /\bcard\b/i.test(answer)
      ? "Credit/Debit cards"
      : "",
    /\bUPI\b/i.test(answer) ? "UPI" : "",
    /\bGoogle Pay\b/i.test(answer) ? "Google Pay" : "",
    /\bPhonePe\b/i.test(answer) ? "PhonePe" : "",
    /\bPaytm\b/i.test(answer) ? "Paytm" : "",
    /\bNEFT\/RTGS\b/i.test(answer) ? "NEFT/RTGS" : "",
  ].filter(Boolean);
  return [
    accepted.length > 0 ? `Payment: ${accepted.join(" | ")}.` : "",
    /\bEMI\b[^\n.]{0,40}(?:is not available|not available|available nahi|available nahin|available \u0928\u0939\u0940\u0902|unavailable)/iu.test(
      answer,
    )
      ? "EMI: unavailable."
      : "",
    /old-gold exchange|old gold exchange|purchase ke against old-gold|new purchase ke against old-gold/iu.test(
      answer,
    )
      ? "Old-gold exchange: new purchase only."
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}
function complaintFacts(answer: string) {
  const phones = extractPhones(answer);
  return [
    "Complaint/escalation: showroom staff, then showroom manager.",
    /\b(?:false promise|broken promise|promise)\b|\u0935\u093e\u0926\u093e/iu.test(answer)
      ? "Broken promise complaint: review the unfulfilled commitment."
      : "",
    /\b(?:senior|manager)\b|\u0938\u0940\u0928\u093f\u092f\u0930|\u092e\u0948\u0928\u0947\u091c\u0930/iu.test(answer)
      ? "Escalation requested: senior/manager contact."
      : "",
    /valid 10-digit|phone number/i.test(answer)
      ? "Required: valid 10-digit phone number."
      : "",
    ...phones.map((phone) => `CRM Helpline: ${phone}.`),
  ]
    .filter(Boolean)
    .join("\n");
}
function customDesignFacts(answer: string) {
  const requirement =
    answer.match(/Shared requirement:\s*([^\n.]+)/i)?.[1]?.trim() ?? "";
  return [
    "Online custom orders are not accepted; showroom visit required.",
    "City/6-digit pincode: nearest showroom.",
    /\b5%\s+making/i.test(answer) ? "5% making." : "",
    /\b15-30 days\b/i.test(answer) ? "Timeline: 15-30 days." : "",
    requirement ? `Shared requirement: ${requirement}.` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
function collectionFacts(answer: string) {
  const names = [
    "Turkish Treasure",
    "Mohini",
    "Luxe Gents",
    "Mangalam",
    "Bridal Edit",
    "Diamond Love",
    "Kundan Glory",
    "Daily Bling",
  ].filter((name) => answer.toLowerCase().includes(name.toLowerCase()));
  const phones = extractPhones(answer);
  return [
    names.length > 0
      ? `Sunaar collections: ${names.join(", ")}.`
      : "Sunaar collection/category enquiry.",
    "Exact design, stock and final price: showroom confirmation.",
    ...phones.map((phone) => `Call/WhatsApp: ${phone}.`),
  ]
    .filter(Boolean)
    .join("\n");
}
function designImageFacts(answer: string) {
  const phones = extractPhones(answer);
  return [
    "Design/photo options: Sunaar website/app or showroom.",
    "Share product category, budget, weight and city/showroom preference.",
    ...phones.map((phone) => `Call/WhatsApp: ${phone}.`),
  ]
    .filter(Boolean)
    .join("\n");
}
function leadSavedFacts(answer: string) {
  const ref = answer.match(/\bref\s*#[a-z0-9-]+/i)?.[0] ?? "";
  const phones = extractPhones(answer);
  const requirement =
    answer
      .match(
        /(?:The\s+)?Sunaar\s+team\s+(?:\bhas\b|\bko\b|\u0915\u094b)\s+(?:your\s+)?(.+?)\s+requirement,\s+(.+?)\s+city\/showroom/iu,
      )
      ?.slice(1, 3) ?? [];
  const priority = answer.match(/\bPriority\s*:\s*([a-z]+)/i)?.[1] ?? "";
  return [
    `Logged${ref ? ` (${ref})` : ""}.`,
    requirement[0] ? `Requirement: ${requirement[0]}.` : "",
    requirement[1] ? `City/showroom: ${requirement[1]}.` : "",
    priority ? `Priority: ${priority}.` : "",
    ...phones.map((phone) => `Follow-up: call/WhatsApp ${phone}.`),
    phones.length === 0 ? "Follow-up confirmation is pending." : "",
  ]
    .filter(Boolean)
    .join("\n");
}
function leadPromptFacts(answer: string) {
  let required = "contact consent and missing enquiry details";
  if (/valid 10-digit|phone number/i.test(answer))
    required = "valid 10-digit phone number";
  else if (/share your name|apna naam/i.test(answer)) required = "name";
  else if (/share the city|city ya preferred showroom/i.test(answer))
    required = "city/preferred showroom";
  else if (/jewellery requirement/i.test(answer))
    required = "jewellery requirement";
  else if (/permission|consent/i.test(answer))
    required = "contact consent (yes/no)";
  return `Required: ${required}.`;
}
function callbackFacts(answer: string) {
  const phones = extractPhones(answer);
  return [
    "Callback/enquiry: name, valid phone number, city/showroom and requirement.",
    ...phones.map((phone) => `Direct call/WhatsApp: ${phone}.`),
  ]
    .filter(Boolean)
    .join("\n");
}
function extractFirstPhone(answer: string) {
  return extractPhones(answer)[0] ?? "";
}
function extractPhones(answer: string) {
  return uniqueMatches(answer, /\+91[\s-]?\d(?:[\s-]?\d){9}/g);
}
function extractLineValue(answer: string, label: RegExp) {
  const line = answer.split(/\r?\n/).find((candidate) => label.test(candidate));
  if (!line) return "";
  return line
    .replace(label, "")
    .trim()
    .replace(/[.。।]$/, "");
}
function uniqueMatches(value: string, pattern: RegExp) {
  return [...new Set(value.match(pattern) ?? [])];
}
function cleanCurrencyAmount(value: string) {
  return value.replace(/,+$/, "");
}
