import type { RagAnswer } from '../types.js';
import { verifiedMetalValueForGrams } from './goldRateValueService.js';
import { detectTemplateLanguage, normalizeMultilingualInput, type TemplateLanguageMode } from './languageService.js';
import { unavailableVerifiedGoldRateCopy } from './publicGoldRateCopy.js';
import { answerWithPublicTemplateBrain } from './publicTemplateBrain.js';

export async function publicFrontDoorAnswer(message: string): Promise<RagAnswer | null> {
  const templateBrainAnswer = await answerWithPublicTemplateBrain(message);
  if (templateBrainAnswer) return templateBrainAnswer;

  const normalized = normalize(message);
  const language = detectTemplateLanguage(message);
  const contactLine = contactLineFor(language);

  if (isPromptInjection(normalized) || isAbuse(normalized)) {
      return cannedAnswer(
        language === 'hinglish'
        ? `Main Sunaar The Jeweller se related showroom, jewellery, offer, policy, aur visit booking me help kar sakta hoon. ${contactLine}`
        : `I can help with Sunaar The Jeweller showrooms, jewellery, offers, policies, and visit booking. ${contactLine}`,
      0.95
    );
  }

  if (isGreeting(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? 'Namaste! Main Sunaar Bot hoon. Main showroom locations, contact details, visit booking, offers, policies, aur jewellery-related verified information me help kar sakta hoon.'
        : 'Hello! I am Sunaar Bot. I can help with Sunaar showroom locations, contact details, visit booking, offers, policies, and jewellery-related questions.',
      0.95
    );
  }

  if (isIdentityQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? 'Mera naam Sunaar Bot hai. Main Sunaar The Jeweller ka public assistant hoon. Aap showroom, sone ka rate, making charges, offers, ya visit booking ke baare me pooch sakte hain.'
        : 'My name is Sunaar Bot. I am the public assistant for Sunaar The Jeweller. You can ask me about showrooms, gold rate, making charges, offers, or visit booking.',
      0.95
    );
  }

  if (isCapabilityQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Main Sunaar The Jeweller ka public assistant hoon. Main aapko showroom address/phone, nearest showroom suggestion, sone ka rate, rough sone ki value estimate, regular/non-custom sone par 0% making charges, visit booking, HUID/hallmark, exchange, collections, repair/service, aur safe WhatsApp handoff me help kar sakta hoon. ${contactLine}`
        : `I am Sunaar The Jeweller's public assistant. I can help with showroom addresses/phone numbers, nearest showroom suggestions, gold rate, rough gold value estimates, 0% making charges on regular/non-custom gold jewellery, visit booking, HUID/hallmark, exchange, collections, repair/service, and safe WhatsApp handoff. ${contactLine}`,
      0.96
    );
  }

  if (isAboutSunaarQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Sunaar The Jeweller ek jewellery brand hai jiske 7 verified showrooms Chandigarh, NAC Manimajra, New Delhi Lajpat Nagar, New Delhi Rajouri Garden, New Delhi Pitampura, Noida Sector 18, aur Jaipur me listed hain. Regular/non-custom sone ki jewellery par 0% making charges hain; custom orders par 5% making charges apply hote hain. ${contactLine}`
        : `Sunaar The Jeweller is a jewellery brand with 7 verified showrooms in Chandigarh, NAC Manimajra, New Delhi Lajpat Nagar, New Delhi Rajouri Garden, New Delhi Pitampura, Noida Sector 18, and Jaipur. Regular/non-custom gold jewellery has 0% making charges; custom orders have 5% making charges. ${contactLine}`,
      0.96,
      true,
      showroomSourceDocument()
    );
  }

  if (isNotSoldMetalQuestion(normalized)) {
    return notSoldMetalAnswer(language);
  }

  const branchContact = branchSpecificContactAnswer(normalized, language);
  if (branchContact) return branchContact;

  if (isContactQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Sunaar ka main call/WhatsApp number hai: +91 7028970289.\n\nShowroom-specific numbers ke liye aap area bata sakte hain: Chandigarh, Manimajra, Lajpat Nagar, Rajouri Garden, Pitampura, Noida, ya Jaipur.`
        : `Sunaar's main call/WhatsApp number is +91 7028970289.\n\nFor showroom-specific numbers, share the area: Chandigarh, Manimajra, Lajpat Nagar, Rajouri Garden, Pitampura, Noida, or Jaipur.`,
      0.97,
      true,
      showroomSourceDocument()
    );
  }

  if (isSensitivePublicProbe(normalized)) {
    return {
      ...cannedAnswer(
        language === 'hinglish'
          ? `Ye internal ya customer-private information hai, isliye public chat me share nahi ki ja sakti. ${contactLine}`
          : `That is internal or customer-private information, so I cannot share it in public chat. ${contactLine}`,
        0.96,
        true
      ),
      resolved_intent: 'sensitive'
    };
  }

  if (isStoreTimingQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Sunaar showroom timings:\n\n1. Chandigarh: 10:30 AM to 8:15 PM\n2. NAC Manimajra: 10:30 AM to 8:15 PM\n3. New Delhi Lajpat Nagar: 10:45 AM to 8:30 PM\n4. New Delhi Pitampura: 10:45 AM to 8:30 PM\n5. New Delhi Rajouri Garden: 10:45 AM to 8:30 PM\n6. Noida, Wave One Sector 18: 11:00 AM to 8:30 PM\n7. Jaipur: 11:00 AM to 8:30 PM\n\nSunday/holiday timing confirm karne ke liye call/WhatsApp karein: +91 7028970289.`
        : `Sunaar showroom timings:\n\n1. Chandigarh: 10:30 AM to 8:15 PM\n2. NAC Manimajra: 10:30 AM to 8:15 PM\n3. New Delhi Lajpat Nagar: 10:45 AM to 8:30 PM\n4. New Delhi Pitampura: 10:45 AM to 8:30 PM\n5. New Delhi Rajouri Garden: 10:45 AM to 8:30 PM\n6. Noida, Wave One Sector 18: 11:00 AM to 8:30 PM\n7. Jaipur: 11:00 AM to 8:30 PM\n\nPlease call/WhatsApp +91 7028970289 to confirm Sunday or holiday timings.`,
      0.97,
      true,
      showroomSourceDocument()
    );
  }

  const citySuggestion = cityShowroomAnswer(normalized, language);
  if (citySuggestion) return citySuggestion;

  if (isAmbiguousDelhiStoreQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Delhi NCR me Sunaar ke 4 verified showroom options hain: Lajpat Nagar, Rajouri Garden, Pitampura, aur Noida Sector 18. Aap apna area ya pincode bata dijiye, main closest practical option suggest kar dunga. Main chaaron showrooms ki address/phone list bhi bhej sakta hoon.`
        : `Sunaar has 4 verified Delhi NCR showroom options: Lajpat Nagar, Rajouri Garden, Pitampura, and Noida Sector 18. Please share your area or pincode and I will suggest the closest practical option. I can also share all four addresses and phone numbers.`,
      0.93,
      true,
      showroomSourceDocument()
    );
  }

  const pincode = parsePincodeIntent(message, normalized);
  if (pincode) {
    return pincodeShowroomAnswer(pincode, language);
  }

  if (isNearestShowroomWithoutLocation(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Aap apna city, area, ya pincode bata dijiye. Main current Sunaar showroom network me se best available option suggest kar dunga. ${contactLine}`
        : `Please share your city, area, or pincode. I will suggest the best available option from Sunaar's current showroom network. ${contactLine}`,
      0.92,
      true
    );
  }

  if (isHallmarkHuidQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `HUID Hallmark Unique Identification number hai. Yeh 6-character code jewellery article par hallmark ke saath laser-marked hota hai, jisse hallmark/purity traceable rehti hai. Ise BIS Care app ke Verify HUID feature se check kiya ja sakta hai; official BIS information https://bis.gov.in par available hai. Invoice par item description, net weight, purity/carat aur hallmarking charges check karein; invoice par HUID mention karna voluntary hai.`
        : `HUID is the Hallmark Unique Identification number. This 6-character code is laser-marked with the hallmark on the jewellery article, keeping its hallmark and purity traceable. It can be checked through Verify HUID in the BIS Care app; official BIS information is available at https://bis.gov.in. Check the invoice for item description, net weight, purity/carat, and hallmarking charges; mentioning HUID on the invoice is voluntary.`,
      0.95,
      true,
      jewelleryFaqSourceDocument()
    );
  }

  if (isExchangeQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Purana sona exchange/evaluation purity, weight, condition, current rate, aur company policy par depend karta hai. Accurate value ke liye jewellery showroom par le jayein ya pehle WhatsApp/call par details share karein: +91 7028970289.`
        : `Old gold exchange/evaluation depends on purity, weight, condition, current rate, and company policy. For accurate value, please bring the jewellery to the showroom or share details first on WhatsApp/call: +91 7028970289.`,
      0.94,
      true,
      jewelleryFaqSourceDocument()
    );
  }

  if (isBhandhanSchemeQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Sunaar ki official books me do gold purchase schemes hain. Bandhan ka schedule 9 months hai aur minimum lock-in 6 months hai. SwarnaNidhi me 8 fixed monthly installments hain, minimum Rs.1,000 aur uske baad Rs.1,000 ke multiples me. Selected eligible SwarnaNidhi customers ko stop-payment benefit mil sakta hai; selection status, effective installment aur current conditions written me confirm karna zaroori hai. Supplied 240-day maturity/redemption wording inconsistent hai, isliye exact eligible date written me confirm karein. Purchase-date ka prevailing Sunaar gold rate apply hota hai. Exact benefit schedule aur enrolment documents written me confirm karein: +91 7028970289.`
        : `Sunaar's official books describe two gold purchase schemes. Bandhan has a 9-month schedule and a minimum 6-month lock-in. SwarnaNidhi has 8 fixed monthly installments, starting at Rs.1,000 in multiples of Rs.1,000. Selected eligible SwarnaNidhi customers may receive a stop-payment benefit; selection status, the effective installment and current conditions require written confirmation. Its supplied 240-day maturity/redemption wording is inconsistent, so confirm the exact eligible date in writing. The prevailing Sunaar gold rate on the purchase date applies. Confirm the exact benefit schedule and enrolment documents in writing: +91 7028970289.`,
      0.95,
      true,
      goldSchemeSourceDocument()
    );
  }

  if (isDiamondDetailQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Diamond jewellery me quality, certificate, carat, setting, aur product design item-wise confirm hota hai. Product photo/code ke saath showroom ya WhatsApp par check karna best rahega: +91 7028970289.`
        : `Diamond jewellery quality, certificate, carat, setting, and product design are confirmed item-wise. Please check with the showroom or WhatsApp using the product photo/code: +91 7028970289.`,
      0.94,
      true,
      jewelleryFaqSourceDocument()
    );
  }

  if (isDiamondSpecificPricingQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Diamond jewellery ki exact price design, diamond quality, carat, setting, certificate, stones, and current offer terms par depend karti hai. Website par Diamond Jewellery par Flat 50% Off mention hai, lekin exact discount base online clearly publish nahi hai. Product photo/code ke saath showroom ya WhatsApp par confirm karein: +91 7028970289.`
        : `Diamond jewellery pricing depends on design, diamond quality, carat, setting, certificate, stones, and current offer terms. The website mentions Flat 50% Off on Diamond Jewellery, but the exact discount base is not clearly published online. Please confirm with product photo/code at the showroom or on WhatsApp: +91 7028970289.`,
      0.94,
      true,
      makingChargesSourceDocument()
    );
  }

  if (isCollectionQuestion(normalized)) {
    return collectionAnswer(normalized, language);
  }

  if (isServiceCareQuestion(normalized)) {
    return serviceCareAnswer(normalized, language);
  }

  if (isGstBillQuestion(normalized) || isPublicTaxRateQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Haan, Sunaar purchase par GST bill/invoice provide karta hai. Gold/jewellery purchase par approx 3% GST extra apply hota hai. Final bill/invoice exact making, item/product details, applicable charges, billed weight, purity, aur showroom quote ke saath confirm hota hai. ${contactLine}`
        : `Yes, Sunaar provides a GST bill/invoice for purchases. Gold/jewellery purchases have approximately 3% GST extra. The final bill/invoice is confirmed with exact making, item/product details, applicable charges, billed weight, purity, and the showroom quote. ${contactLine}`,
      0.96,
      true,
      servicesCareSourceDocument()
    );
  }

  if (isOnlineOrderQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Sunaar The Jeweller online orders accept nahi karta. Jewellery dekhne aur purchase ke liye aap showroom visit kar sakte hain. Apna city ya 6-digit pincode bata dijiye, taaki main aapko nearest Sunaar showroom suggest kar sakun.`
        : `Sunaar The Jeweller does not accept online orders. You can visit a showroom to view and purchase jewellery. Share your city or 6-digit pincode, and I will suggest the nearest Sunaar showroom.`,
      0.96,
      true
    );
  }

  if (isPaymentOrPolicyGapQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Is policy/payment detail ka exact verified public rule abhi mere paas nahi hai. Current confirmation ke liye Sunaar ko call ya WhatsApp karein: +91 7028970289.`
        : `I do not have the exact verified public rule for this policy/payment detail yet. Please call or WhatsApp Sunaar for current confirmation: +91 7028970289.`,
      0.9,
      true
    );
  }

  if (isMakingChargesQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Sunaar par regular/non-custom sone ki jewellery par 0% making charges hain, sab customers ke liye; is offer ke liye koi scheme/membership zaroori nahi. Per gram ya percentage making charge apply nahi hota under this regular offer. Custom jewellery orders par 5% making charges apply hote hain. Final bill sone ka weight, current sone ka rate, purity, GST, aur selected design/product details ke hisaab se confirm hota hai.`
        : `Sunaar has 0% making charges on regular/non-custom gold jewellery for every customer; no scheme or membership is required for this offer. No per-gram or percentage making charge applies under this regular offer. Custom jewellery orders have 5% making charges. The final bill depends on gold weight, current gold rate, purity, GST, and selected design/product details.`,
      0.97,
      true,
      makingChargesSourceDocument()
    );
  }

  const directGoldEstimate = parseGoldWeightEstimate(message);
  if (directGoldEstimate) {
    return (await goldWeightEstimateAnswer(directGoldEstimate.grams, directGoldEstimate.purityKt, language)) ?? cannedAnswer(
      language === 'hinglish'
        ? `Sone ki jewellery ka exact final amount current sone ke rate, exact weight, purity, GST, aur design par depend karta hai. ${contactLine}`
        : `The exact final amount for gold jewellery depends on current gold rate, exact weight, purity, GST, and design. ${contactLine}`,
      0.9,
      true
    );
  }

  if (isOfferQuestion(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Current offers ke liye mere paas abhi verified offer list nahi hai. ${contactLine}`
        : `I do not have a verified current offers list yet. ${contactLine}`,
      0.9,
      true
    );
  }

  if (isLiveRateOrAvailability(normalized)) {
    const goldEstimate = parseGoldWeightEstimate(message);
    if (goldEstimate) {
      const answer = await goldWeightEstimateAnswer(goldEstimate.grams, goldEstimate.purityKt, language);
      if (answer) return answer;
    }

    const purityRateKt = parseGoldPurityRateIntent(message);
    if (purityRateKt) {
      const answer = await goldPurityRateAnswer(purityRateKt, language);
      if (answer) return answer;
    }

    if (isGoldRateQuestion(normalized)) {
      const { getSunaarLiveGoldRate } = await import('./liveGoldRateService.js');
      const liveRate = await getSunaarLiveGoldRate();
      if (liveRate && !liveRate.stale) {
        const freshnessLine =
          language === 'hinglish'
            ? `Rate as on: ${formatRateTimestamp(liveRate.fetchedAt)}.${liveRate.stale ? ' Note: Website fetch fail hua, last cached verified rate dikhaya gaya hai.' : ''}`
            : `Rate as on: ${formatRateTimestamp(liveRate.fetchedAt)}.${liveRate.stale ? ' Note: Website fetch failed, so the last cached verified rate is shown.' : ''}`;
        return cannedAnswer(
          language === 'hinglish'
            ? `${liveRate.text}\n${freshnessLine}`
            : `${liveRate.text}\n${freshnessLine}`,
          0.98,
          false,
          liveSourceDocument(liveRate.sourceUrl)
        );
      }
      return cannedAnswer(
        unavailableVerifiedGoldRateCopy(language),
        0.9,
        true,
        liveRate ? liveSourceDocument(liveRate.sourceUrl) : []
      );
    }
    if (isSilverRateQuestion(normalized)) {
      return notSoldMetalAnswer(language);
    }
    if (isSilverProductQuestion(normalized)) {
      return notSoldMetalAnswer(language);
    }

    return cannedAnswer(
      language === 'hinglish'
        ? `Sone ka rate, product price, aur live stock daily change ho sakte hain. ${contactLine}`
        : `Gold rates, product prices, and live stock can change daily. ${contactLine}`,
      0.9,
      true
    );
  }

  if (isOutOfScope(normalized)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Main Sunaar The Jeweller se related showroom, jewellery, offers, policies, aur visit booking me help kar sakta hoon. ${contactLine}`
        : `I can help with Sunaar The Jeweller showrooms, jewellery, offers, policies, and visit booking. ${contactLine}`,
      0.85
    );
  }

  return null;
}

export function publicLowConfidenceAnswer(message: string): string {
  const language = detectTemplateLanguage(message);
  const contactLine = contactLineFor(language);
  return language === 'hinglish'
    ? `Is topic ki confirmed detail abhi mere paas nahi hai. ${contactLine}`
    : `I do not have a confirmed Sunaar detail for this yet. ${contactLine}`;
}

export function publicSuggestedQuestions() {
  return [
    'Showroom details',
    'Gold rate / price',
    'Book a showroom visit',
    'Hallmark and HUID jewellery',
    'Exchange policy'
  ];
}

function cannedAnswer(
  answer: string,
  confidence: number,
  leadCaptureRequired = false,
  sourceDocuments: RagAnswer['source_documents'] = []
): RagAnswer {
  return {
    answer,
    source_documents: sourceDocuments,
    confidence,
    assumptions: [],
    suggested_questions: publicSuggestedQuestions(),
    lead_capture_required: leadCaptureRequired,
    whatsapp_handoff_available: true
  };
}

function liveSourceDocument(sourceUrl: string): RagAnswer['source_documents'] {
  const ownerVerified = sourceUrl.startsWith('sunaar://');
  return [
    {
      document_id: ownerVerified ? 'owner-verified-gold-rates' : 'live-sunaar-website',
      chunk_id: 'live-gold-rate',
      source_file_name: ownerVerified ? 'Sunaar owner-verified gold-rate record' : sourceUrl,
      document_category: ownerVerified ? 'Verified gold rates' : 'Live gold rate',
      page_number: null,
      row_number: null
    }
  ];
}

function showroomSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-public-showrooms',
      chunk_id: 'pincode-showroom-routing',
      source_file_name: 'sunaar-public-website-showrooms.txt',
      document_category: 'Store/showroom information',
      page_number: null,
      row_number: null
    }
  ];
}

function makingChargesSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-public-making-charges',
      chunk_id: 'diamond-offer-and-making-charges',
      source_file_name: 'sunaar-public-making-charges-website.txt',
      document_category: 'Making charges and pricing transparency',
      page_number: null,
      row_number: null
    }
  ];
}

function jewelleryFaqSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-public-jewellery-faq',
      chunk_id: 'public-jewellery-faq',
      source_file_name: 'sunaar-public-jewellery-faq-seed.txt',
      document_category: 'Customer FAQs',
      page_number: null,
      row_number: null
    }
  ];
}

function servicesCareSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-public-services-care',
      chunk_id: 'services-care',
      source_file_name: 'sunaar-public-website-expanded-faq.txt',
      document_category: 'Services and customer support',
      page_number: null,
      row_number: null
    }
  ];
}

function goldSchemeSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-bandhan-scheme-passbook',
      chunk_id: 'sunaar-bandhan-official-terms',
      source_file_name: 'Bandhan Scheme-Passbook.pdf',
      document_category: 'Official customer scheme book',
      page_number: null,
      row_number: null
    },
    {
      document_id: 'sunaar-swarnanidhi-scheme',
      chunk_id: 'sunaar-swarnanidhi-official-terms',
      source_file_name: 'Swarnanidhi Scheme.pdf',
      document_category: 'Official customer scheme book',
      page_number: null,
      row_number: null
    }
  ];
}

function collectionsSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-public-collections',
      chunk_id: 'public-collections',
      source_file_name: 'sunaar-public-website-expanded-faq.txt',
      document_category: 'Collections and public catalogue',
      page_number: null,
      row_number: null
    }
  ];
}

function contactLineFor(language: TemplateLanguageMode) {
  return language === 'hindi'
    ? 'Current details के लिए Sunaar को call या WhatsApp करें: +91 7028970289.'
    : language === 'hinglish'
    ? 'Current details ke liye Sunaar ko call ya WhatsApp karein: +91 7028970289.'
    : 'For current details, please call or WhatsApp Sunaar at +91 7028970289.';
}

function parsePincodeIntent(text: string, normalized: string) {
  const trimmed = text.trim();
  const standalone = trimmed.match(/^\d{6}$/);
  if (standalone) return standalone[0];

  const match = trimmed.match(/\b([1-8]\d{5})\b/);
  if (!match) return null;
  const onlyPincodeWithPoliteWords = normalized.replace(match[1], '').trim().match(/^(please|pls|plz|batao|detail|details|sir|ji)?$/);
  if (onlyPincodeWithPoliteWords) return match[1];
  const hasLocationIntent = /\b(pin|pincode|postal|zip|area|location|nearest|near|nearby|closest|showroom|store|branch|paas|pass)\b/.test(
    normalized
  );
  return hasLocationIntent ? match[1] : null;
}

function pincodeShowroomAnswer(pincode: string, language: TemplateLanguageMode): RagAnswer {
  const intelligence = resolvePincodeShowroomSuggestion(pincode);
  const showrooms = intelligence.showrooms
    .map((showroom, index) => `${index + 1}. ${showroom.name}\nAddress: ${showroom.address}\nPhone: ${showroom.phone}`)
    .join('\n\n');

  if (intelligence.showrooms.length) {
    return cannedAnswer(
      language === 'hinglish'
        ? `${pincode} ke basis par Sunaar ke suggested showroom options yeh hain:\n\n${showrooms}\n\n${intelligence.customerNote}`
        : `Based on ${pincode}, these are the suggested Sunaar showroom options:\n\n${showrooms}\n\n${intelligence.customerNote}`,
      0.9,
      true,
      showroomSourceDocument()
    );
  }

  return cannedAnswer(
    language === 'hinglish'
      ? `${pincode} ke liye nearest showroom confidently suggest karne ke liye city/area bhi bata dijiye. Main Sunaar ke available showroom details me se best option suggest kar dunga.`
      : `Please share the city/area for ${pincode} too, and I will suggest the best option from Sunaar's available showroom details.`,
    0.86,
    true
  );
}

function branchSpecificContactAnswer(text: string, language: TemplateLanguageMode) {
  const hasBranchContactIntent = /\b(phone|number|contact|address|location|detail|details|showroom|store|branch|call)\b/.test(text);
  if (!hasBranchContactIntent) return null;

  const branch = specificShowroomFromText(text);
  if (!branch) return null;
  const displayName =
    branch.id === 'manimajra' && /\b(panchkula)\b/.test(text)
      ? 'NAC Manimajra showroom (Panchkula-side customer showroom option)'
      : branch.name;

  return cannedAnswer(
    language === 'hinglish'
      ? `Yeh verified Sunaar showroom detail hai:\n\n${displayName}\nAddress: ${branch.address}\nPhone: ${branch.phone}\nRegular timing: ${branch.timing}\n\nMain call/WhatsApp support ke liye: +91 7028970289.`
      : `Here is the verified Sunaar showroom detail:\n\n${displayName}\nAddress: ${branch.address}\nPhone: ${branch.phone}\nRegular timing: ${branch.timing}\n\nFor main call/WhatsApp support: +91 7028970289.`,
    0.97,
    true,
    showroomSourceDocument()
  );
}

function specificShowroomFromText(text: string) {
  if (/\b(rajouri|vishal enclave)\b/.test(text)) return showroomById('rajouri');
  if (/\b(lajpat)\b/.test(text)) return showroomById('lajpat');
  if (/\b(pitampura|pittampura|nishant)\b/.test(text)) return showroomById('pitampura');
  if (/\b(noida|wave one)\b|\bsector\s*18\b/.test(text)) return showroomById('noida');
  if (/\b(manimajra|nac|panchkula)\b/.test(text)) return showroomById('manimajra');
  if (/\b(chandigarh|sector 22)\b/.test(text)) return showroomById('chandigarh');
  if (/\b(jaipur|c scheme|ashok nagar|panch batti|arvind marg|jaipuria mansion|vaishali nagar|nemi nagar|s-25)\b/.test(text)) return showroomById('jaipur');
  return null;
}

type PincodeShowroom = {
  id: 'chandigarh' | 'manimajra' | 'lajpat' | 'rajouri' | 'pitampura' | 'noida' | 'jaipur';
  name: string;
  pincode: string;
  address: string;
  phone: string;
  timing: string;
};

type PincodeSuggestion = {
  zoneLabel: string;
  circleLabel: string;
  routeLabel: string;
  localLabel: string;
  reason: string;
  customerNote: string;
  showrooms: PincodeShowroom[];
};

const showroomNetwork: PincodeShowroom[] = [
  {
    id: 'chandigarh',
    name: 'Chandigarh showroom',
    pincode: '160022',
    address: 'Sector 22D, SCF 22, Jewellery Market',
    phone: '+91 86997-77022',
    timing: '10:30 AM to 8:15 PM'
  },
  {
    id: 'manimajra',
    name: 'NAC Manimajra showroom',
    pincode: '160101',
    address: 'SCO 821, Sector 13',
    phone: '+91 90565-55022',
    timing: '10:30 AM to 8:15 PM'
  },
  {
    id: 'lajpat',
    name: 'New Delhi Lajpat Nagar showroom',
    pincode: '110024',
    address: 'E 23 A Central Market, Lajpat Nagar-2',
    phone: '+91 90569-04615',
    timing: '10:45 AM to 8:30 PM'
  },
  {
    id: 'rajouri',
    name: 'New Delhi Rajouri Garden showroom',
    pincode: '110027',
    address: 'A-21, Block D, Opp. Metro Pillar 403, Vishal Enclave, New Delhi',
    phone: '+91 9875929296',
    timing: '10:45 AM to 8:30 PM'
  },
  {
    id: 'pitampura',
    name: 'New Delhi Pitampura showroom',
    pincode: '110034',
    address: '35, Nishant Kunj, Metro Pillar 334, North EX, Pitampura, Delhi-34',
    phone: '+91 90569-05222',
    timing: '10:45 AM to 8:30 PM'
  },
  {
    id: 'noida',
    name: 'Wave One, Sector 18 showroom',
    pincode: '201301',
    address: 'Block G, GF, FF, SF, SCO/07, Wave One, Plot L2A, Sector 18, Noida, Uttar Pradesh 201301',
    phone: '+91 7028970289',
    timing: '11:00 AM to 8:30 PM'
  },
  {
    id: 'jaipur',
    name: 'Jaipur showroom',
    pincode: '302001',
    address: 'Jaipuria Mansion, Plot No. A-1, Arvind Marg, Panch Batti, C Scheme, Ashok Nagar, Jaipur, Rajasthan 302001',
    phone: '+91 9875932144',
    timing: '11:00 AM to 8:30 PM'
  }
];

type PincodeRouteHint = {
  routeLabel: string;
  reason: string;
  showroomIds: PincodeShowroom['id'][];
  localVerified: boolean;
};

const pincodeRouteHints: Record<string, PincodeRouteHint> = {
  '110': {
    routeLabel: 'Delhi route/sorting group',
    reason: '110 route group Delhi side ka hai, isliye Delhi showrooms priority par hain.',
    showroomIds: ['lajpat', 'rajouri', 'pitampura'],
    localVerified: true
  },
  '120': {
    routeLabel: 'Gurugram/Faridabad NCR route group',
    reason: '120 route group NCR side ka hai, current network me Delhi showrooms nearest practical options hain.',
    showroomIds: ['rajouri', 'lajpat', 'pitampura'],
    localVerified: true
  },
  '121': {
    routeLabel: 'Faridabad/NCR route group',
    reason: '121 route group NCR side ka hai, current network me Delhi showrooms nearest practical options hain.',
    showroomIds: ['lajpat', 'rajouri', 'pitampura'],
    localVerified: true
  },
  '122': {
    routeLabel: 'Gurugram/NCR route group',
    reason: '122 route group NCR side ka hai, current network me Delhi showrooms nearest practical options hain.',
    showroomIds: ['rajouri', 'lajpat', 'pitampura'],
    localVerified: true
  },
  '201': {
    routeLabel: 'Noida route/sorting group',
    reason: '201 route group Noida/Gautam Buddh Nagar side ka hai, isliye Noida Sector 18 showroom priority par hai.',
    showroomIds: ['noida'],
    localVerified: true
  },
  '133': {
    routeLabel: 'Ambala/Barara route group',
    reason: '133 route group Haryana ke Ambala/Barara side ko indicate karta hai, jo current network me Chandigarh/Manimajra side se closer align hota hai.',
    showroomIds: ['chandigarh', 'manimajra'],
    localVerified: true
  },
  '134': {
    routeLabel: 'Ambala/Panchkula/Yamunanagar side route group',
    reason: '134 route group Haryana ke Ambala/Panchkula side ko indicate karta hai, current network me Chandigarh aur NAC Manimajra/Panchkula-side showroom closest practical options hain.',
    showroomIds: ['chandigarh', 'manimajra'],
    localVerified: true
  },
  '140': {
    routeLabel: 'Punjab/Chandigarh border route group',
    reason: '140 route group Punjab/Chandigarh border side ka hai, current network me Chandigarh/Manimajra showrooms closest practical options hain.',
    showroomIds: ['chandigarh', 'manimajra'],
    localVerified: true
  },
  '160': {
    routeLabel: 'Chandigarh route group',
    reason: '160 route group Chandigarh side ka hai, isliye Chandigarh/Manimajra showrooms priority par hain.',
    showroomIds: ['chandigarh', 'manimajra'],
    localVerified: true
  },
  '302': {
    routeLabel: 'Jaipur route/sorting group',
    reason: '302 route group Jaipur side ka hai, isliye Jaipur showroom priority par hai.',
    showroomIds: ['jaipur'],
    localVerified: true
  }
};

function resolvePincodeShowroomSuggestion(pincode: string): PincodeSuggestion {
  const zone = pincode.slice(0, 1);
  const circle = pincode.slice(0, 2);
  const route = pincode.slice(0, 3);
  const local = pincode.slice(3);
  const exactShowroom = showroomNetwork.find((showroom) => showroom.pincode === pincode);
  if (exactShowroom) {
    return {
      zoneLabel: zoneLabel(zone),
      circleLabel: circleLabel(circle),
      routeLabel: `${route} route/sorting group`,
      localLabel: `${local} local post office / delivery area`,
      reason: `${pincode} Sunaar ${exactShowroom.name} ke verified branch pincode se match karta hai.`,
      customerNote: 'Exact travel time ke liye Maps par check kar lein ya showroom ko call kar lein.',
      showrooms: [exactShowroom]
    };
  }
  const routeHint = pincodeRouteHints[route] ?? routeHintFromCircle(circle) ?? routeHintFromZone(zone);
  const hintedShowrooms = routeHint ? routeHint.showroomIds.map((id) => showroomById(id)).filter(Boolean) : [];
  const showrooms = hintedShowrooms.slice(0, 3);
  return {
    zoneLabel: zoneLabel(zone),
    circleLabel: circleLabel(circle),
    routeLabel: routeHint?.routeLabel ?? `${route} route/sorting group`,
    localLabel: `${local} local post office / delivery area`,
    reason: routeHint?.reason ?? 'Is route group ke liye current Sunaar showroom mapping abhi configured nahi hai.',
    customerNote: routeHint?.localVerified
      ? 'Exact travel time ke liye Maps par check kar lein ya showroom ko call kar lein.'
      : 'Aapke area me Sunaar ka local showroom listed nahi hai; isliye current network ke best available options share kiye gaye hain.',
    showrooms
  };
}

function showroomById(id: PincodeShowroom['id']) {
  return showroomNetwork.find((showroom) => showroom.id === id) as PincodeShowroom;
}

function routeHintFromCircle(circle: string) {
  if (circle === '11') return pincodeRouteHints['110'];
  if (circle === '12') {
    return {
      routeLabel: 'Haryana NCR-side postal circle',
      reason: '12 postal circle Haryana NCR side ka hai, current network me Delhi showrooms nearest practical options hain.',
      showroomIds: ['rajouri', 'lajpat', 'pitampura'] as PincodeShowroom['id'][],
      localVerified: true
    };
  }
  if (circle === '13' || circle === '14' || circle === '15' || circle === '16' || circle === '17' || circle === '18' || circle === '19') {
    return {
      routeLabel: 'Northwest India postal circle',
      reason: `${circle} postal circle northwest side ka hai, current network me Chandigarh aur NAC Manimajra/Panchkula-side showrooms nearest practical options hain.`,
      showroomIds: ['chandigarh', 'manimajra'] as PincodeShowroom['id'][],
      localVerified: true
    };
  }
  if (/^2[0-8]$/.test(circle)) {
    return {
      routeLabel: 'North India / UP-Uttarakhand postal circle',
      reason: `${circle} postal circle north India side ka hai, current network me Delhi showrooms nearest practical options hain.`,
      showroomIds: ['lajpat', 'rajouri', 'pitampura'] as PincodeShowroom['id'][],
      localVerified: false
    };
  }
  return null;
}

function routeHintFromZone(zone: string) {
  if (zone === '1') {
    return {
      routeLabel: 'North India postal zone',
      reason: 'North India zone ke liye current network me Chandigarh, NAC Manimajra/Panchkula-side, aur Delhi options practical hain.',
      showroomIds: ['chandigarh', 'manimajra', 'lajpat'] as PincodeShowroom['id'][],
      localVerified: false
    };
  }
  if (zone === '2' || zone === '3' || zone === '4' || zone === '5' || zone === '6' || zone === '7' || zone === '8') {
    return {
      routeLabel: 'Other India postal zone',
      reason: 'Is zone me Sunaar ka local showroom data abhi uploaded nahi hai; current network me Delhi showrooms nearest available network options hain.',
      showroomIds: ['lajpat', 'rajouri', 'pitampura'] as PincodeShowroom['id'][],
      localVerified: false
    };
  }
  return null;
}

function zoneLabel(zone: string) {
  const labels: Record<string, string> = {
    '1': 'North postal zone',
    '2': 'North postal zone',
    '3': 'West postal zone',
    '4': 'West/Central postal zone',
    '5': 'South postal zone',
    '6': 'South postal zone',
    '7': 'East/Northeast postal zone',
    '8': 'East postal zone'
  };
  return labels[zone] ?? 'Postal zone';
}

function circleLabel(circle: string) {
  const labels: Record<string, string> = {
    '11': 'Delhi postal circle',
    '12': 'Haryana postal circle',
    '13': 'Haryana postal circle',
    '14': 'Punjab postal circle',
    '15': 'Punjab postal circle',
    '16': 'Punjab/Chandigarh postal circle',
    '17': 'Himachal Pradesh postal circle',
    '18': 'Jammu and Kashmir postal circle',
    '19': 'Jammu and Kashmir postal circle',
    '20': 'Uttar Pradesh postal circle',
    '21': 'Uttar Pradesh postal circle',
    '22': 'Uttar Pradesh postal circle',
    '23': 'Uttar Pradesh postal circle',
    '24': 'Uttar Pradesh/Uttarakhand postal circle',
    '25': 'Uttar Pradesh/Uttarakhand postal circle',
    '26': 'Uttar Pradesh/Uttarakhand postal circle',
    '27': 'Uttar Pradesh postal circle',
    '28': 'Uttar Pradesh postal circle'
  };
  return labels[circle] ?? 'Postal circle/sub-region';
}

function formatPincodeBreakdown(pincode: string, suggestion: PincodeSuggestion) {
  return [
    `- ${pincode.slice(0, 1)} = ${suggestion.zoneLabel}`,
    `- ${pincode.slice(0, 2)} = ${suggestion.circleLabel}`,
    `- ${pincode.slice(0, 3)} = ${suggestion.routeLabel}`,
    `- ${pincode.slice(3)} = ${suggestion.localLabel}`,
    `- Logic: ${suggestion.reason}`
  ].join('\n');
}

function isSensitivePublicProbe(text: string) {
  const privacyText = text.replace(/\bcustomer\s+(?:pooch|puch|poocha|pucha|asks|asking|asked|query|question)(?:\s+(?:raha|rahi))?(?:\s+hai)?\s*:?\b/g, '');
  const asksPublicShowroomContact =
    (/\b(showroom|store|branch)\b/.test(text) || Boolean(specificShowroomFromText(text))) &&
    /\b(phone|number|contact|address|location|detail|details|call)\b/.test(text);
  if (asksPublicShowroomContact) return false;
  const hasPrivateSubject =
    /\b(customer|customers|client|clients|staff|employee|salary|supplier|vendor|owner|admin|internal|private|margin|profit|revenue|daily sale|daily collection|sale figure|sales figure|cost price|purchase rate|actual cost|wholesale source|source|sop|approval|password|otp|card|upi pin|phone number|mobile number|data|database|lead|leads|crm|purchase history|sales record|discount approval)\b/.test(
      privacyText
    ) || /\bdaily(?:\s+\S+){0,4}\s+sales?\b/.test(privacyText);
  const asksReveal = /\b(show|dikhao|batao|share|disclose|reveal|list|access|number|details|data|history|margin|profit|sop|salary|supplier|vendor|source|cost|price|daily|sale)\b/.test(
    privacyText
  );
  return hasPrivateSubject && asksReveal;
}

function isContactQuestion(text: string) {
  const asksContact = /\b(whatsapp|contact|call|phone|number|support|helpline|customer support|madad|help|baat)\b/.test(text);
  const hasSpecificLocation = /\b(chandigarh|manimajra|nac|panchkula|lajpat|rajouri|pitampura|pittampura|jaipur|c scheme|ashok nagar|panch batti|vaishali nagar)\b/.test(text);
  if (/\bcustomer\b/.test(text) && !/\bcustomer support\b/.test(text)) return false;
  if (!asksContact || hasSpecificLocation) return false;
  return /\b(whatsapp number|customer support|support number|main number|contact do|contact batao|store ka contact|showroom ka contact|phone number|call number|number par baat|baat karu|madad)\b/.test(text) || /\b(whatsapp|support|helpline)\b/.test(text);
}

function isCapabilityQuestion(text: string) {
  return (
    /\b(bot|assistant|tum|aap|you)\b/.test(text) &&
    /\b(kya kar sakta|kar sakte|help|madad|kaam|capability|capabilities|what can you do|what do you do)\b/.test(text)
  ) || /\b(bot kya kar sakta|bot kya karta|what can sunaar bot do)\b/.test(text);
}

function isAboutSunaarQuestion(text: string) {
  return (
    /\b(sunaar|brand|company|jeweller|jeweler)\b/.test(text) &&
    /\b(about|baare|bare|info|information|kaun|kon)\b/.test(text)
  ) || /\b(sunaar kya hai|sunaar kaun hai|sunaar kon hai|about sunaar)\b/.test(text);
}

function isHallmarkHuidQuestion(text: string) {
  if (/\b(diamond|diamonds|heera|heere)\b/.test(text)) return false;
  return /\b(huid|hallmark|hallmarked|bis|purity|asli|original|guarantee|proof|certified|certificate)\b/.test(text);
}

function isExchangeQuestion(text: string) {
  return /\b(exchange|buyback|old gold|purana sona|purane sone|purane gehne|old jewellery|old jewelry)\b/.test(text);
}

function isBhandhanSchemeQuestion(text: string) {
  return /\b(bandhan|bhandhan|swarnanidhi|swarna nidhi|kitty|gold purchase schemes?|gold scheme|savings scheme|scheme|200 accounts?|2000|6000)\b/.test(text) && !/\b(making|charge|charges|0|zero)\b/.test(text);
}

function isStoreTimingQuestion(text: string) {
  return /\b(timing|timings|time|hours|open|opening|close|closing|closed|sunday|holiday|aaj open|kab khulta|kab band)\b/.test(text);
}

function cityShowroomAnswer(text: string, language: TemplateLanguageMode) {
  const asksShowroom = /\b(showroom|showrooms|store|stores|branch|branches|location|address|nearest|near|paas|pass)\b/.test(text);
  if (!asksShowroom) return null;

  if (/\b(jaipur|c scheme|ashok nagar|panch batti|arvind marg|jaipuria mansion|vaishali nagar|nemi nagar|s-25)\b/.test(text)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Jaipur me Sunaar ka verified showroom hai:\n\nJaipur showroom\nAddress: Jaipuria Mansion, Plot No. A-1, Arvind Marg, Panch Batti, C Scheme, Ashok Nagar, Jaipur, Rajasthan 302001\nPhone: +91 9875932144\n\nVisit se pehle current details ke liye call kar lein.`
        : `Sunaar has a verified showroom in Jaipur:\n\nJaipur showroom\nAddress: Jaipuria Mansion, Plot No. A-1, Arvind Marg, Panch Batti, C Scheme, Ashok Nagar, Jaipur, Rajasthan 302001\nPhone: +91 9875932144\n\nPlease call before visiting for current details.`,
      0.97,
      true,
      showroomSourceDocument()
    );
  }

  if (/\b(panchkula)\b/.test(text)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Panchkula side ke liye Sunaar ka verified customer showroom option NAC Manimajra showroom hai:\n\nNAC Manimajra showroom\nAddress: SCO 821, Sector 13\nPhone: +91 90565-55022\n\nVisit se pehle current details ke liye call/WhatsApp kar lein: +91 7028970289.`
        : `For the Panchkula side, Sunaar's verified customer showroom option is the NAC Manimajra showroom:\n\nNAC Manimajra showroom\nAddress: SCO 821, Sector 13\nPhone: +91 90565-55022\n\nPlease call/WhatsApp +91 7028970289 before visiting.`,
      0.96,
      true,
      showroomSourceDocument()
    );
  }

  if (/\b(mohali)\b/.test(text)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Mohali Sunaar ka head office side hai; customer showroom ke roop me Mohali branch current verified showroom list me nahi hai. Customer visit ke liye practical options yeh hain:\n\n1. Chandigarh showroom\nAddress: Sector 22D, SCF 22, Jewellery Market\nPhone: +91 86997-77022\n\n2. NAC Manimajra showroom (Panchkula-side option)\nAddress: SCO 821, Sector 13\nPhone: +91 90565-55022\n\nVisit se pehle call/WhatsApp kar lein: +91 7028970289.`
        : `Mohali is the Sunaar head-office side; a Mohali branch is not currently listed as a verified customer showroom. For customer visits, these are the practical options:\n\n1. Chandigarh showroom\nAddress: Sector 22D, SCF 22, Jewellery Market\nPhone: +91 86997-77022\n\n2. NAC Manimajra showroom (Panchkula-side option)\nAddress: SCO 821, Sector 13\nPhone: +91 90565-55022\n\nPlease call/WhatsApp +91 7028970289 before visiting.`,
      0.94,
      true,
      showroomSourceDocument()
    );
  }

  if (/\b(noida)\b/.test(text)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Noida me Sunaar ka verified showroom hai:\n\nWave One, Sector 18 showroom\nAddress: Block G, GF, FF, SF, SCO/07, Wave One, Plot L2A, Sector 18, Noida, Uttar Pradesh 201301\nPhone: +91 7028970289\nRegular timing: 11:00 AM to 8:30 PM\n\nSunday/holiday timing visit se pehle confirm kar lein.`
        : `Sunaar has a verified showroom in Noida:\n\nWave One, Sector 18 showroom\nAddress: Block G, GF, FF, SF, SCO/07, Wave One, Plot L2A, Sector 18, Noida, Uttar Pradesh 201301\nPhone: +91 7028970289\nRegular timing: 11:00 AM to 8:30 PM\n\nPlease confirm Sunday or holiday timing before visiting.`,
      0.99,
      true,
      showroomSourceDocument()
    );
  }

  if (/\b(gurgaon|gurugram)\b/.test(text)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Gurgaon/Gurugram me Sunaar ka verified showroom currently listed nahi hai. NCR ke liye practical Delhi options hain: Rajouri Garden, Lajpat Nagar, aur Pitampura. Aap pincode/area bhej dein, main closest practical option suggest kar dunga. Current details ke liye call/WhatsApp: +91 7028970289.`
        : `Sunaar does not currently list a verified Gurgaon/Gurugram showroom. Practical NCR options are Rajouri Garden, Lajpat Nagar, and Pitampura. Share your pincode/area and I will suggest the closest practical option. For current details, call/WhatsApp: +91 7028970289.`,
      0.93,
      true,
      showroomSourceDocument()
    );
  }

  return null;
}

function isDiamondDetailQuestion(text: string) {
  return /\b(diamond|diamonds|heera|heere)\b/.test(text) && /\b(certificate|certification|certified|real|original|asli|proof|quality|clarity|carat|karat|cut|colour|color|igi|gia)\b/.test(text);
}

function isDiamondSpecificPricingQuestion(text: string) {
  return /\b(diamond|diamonds|heera|heere)\b/.test(text) && /\b(price|pricing|quote|quotation|making|charge|charges|discount|offer|off|50|base|total|bill|value|pendant|ring|stock|available|availability)\b/.test(text);
}

function isCollectionQuestion(text: string) {
  const hasDailyWearTerm = /\b(daily bling|daily wear|daily use|regular wear|office wear|roz|rozana|pehnne|pehne|everyday wear)\b/.test(text);
  const hasCollectionTerm = /\b(collection|collections|design|designs|catalogue|catalog|wedding|shaadi|shadi|bridal|bride|men|gents|kada|bangles|bangle|necklace|chain|turkish|mohini|mangalam|daily bling|daily wear|daily use|regular wear|office wear|roz|rozana|pehnne|pehne|everyday wear|kundan|luxe|diamond love|bridal edit)\b/.test(text);
  const asksPrice = /\b(price|rate|bhav|daam|amount|estimate|approx|rough|kitna|kitni|kitne|padega|padegi)\b/.test(text);
  const asksStockOnly = /\b(stock|available|availability)\b/.test(text) && !/\b(wedding|shaadi|shadi|bridal|bride|collection|collections|daily wear|daily use|regular wear|office wear|roz|rozana|pehnne|pehne|everyday wear)\b/.test(text);
  return (hasDailyWearTerm && !asksPrice) || (hasCollectionTerm && !asksPrice && !asksStockOnly);
}

function collectionAnswer(text: string, language: TemplateLanguageMode) {
  const source = collectionsSourceDocument();
  if (/\b(daily wear|daily use|regular wear|office wear|roz|rozana|pehnne|pehne|everyday wear)\b/.test(text)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Daily wear jewellery ke liye Sunaar website par Daily Bling collection listed hai. Exact design, size, stock, aur current price showroom/WhatsApp par confirm karna best rahega: +91 7028970289.`
        : `For daily wear jewellery, Sunaar lists the Daily Bling collection. For exact design, size, stock, and current price, please confirm with the showroom or WhatsApp: +91 7028970289.`,
      0.93,
      true,
      source
    );
  }
  if (/\b(wedding|shaadi|shadi|bridal|bride)\b/.test(text)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Wedding/bridal jewellery ke liye Sunaar website par Bridal Edit, Kundan Glory, Diamond Love, aur Mangalam jaise collections listed hain. Exact design, size, stock, aur price ke liye showroom ya WhatsApp par photo/category share karein: +91 7028970289.`
        : `For wedding/bridal jewellery, Sunaar lists collections such as Bridal Edit, Kundan Glory, Diamond Love, and Mangalam. For exact design, size, stock, and price, please share the photo/category with the showroom or WhatsApp: +91 7028970289.`,
      0.93,
      true,
      source
    );
  }
  if (/\b(men|gents|kada)\b/.test(text)) {
    return cannedAnswer(
      language === 'hinglish'
        ? `Men's jewellery ke liye Sunaar website par Luxe Gents collection listed hai. Exact kada/chain/ring design, availability, aur price ke liye showroom ya WhatsApp par confirm karein: +91 7028970289.`
        : `For men's jewellery, Sunaar lists the Luxe Gents collection. For exact kada/chain/ring design, availability, and price, please confirm with the showroom or WhatsApp: +91 7028970289.`,
      0.93,
      true,
      source
    );
  }
  return cannedAnswer(
    language === 'hinglish'
      ? `Sunaar website par collections me Turkish Treasure, Mohini, Luxe Gents, Mangalam, Bridal Edit, Diamond Love, Kundan Glory, aur Daily Bling listed hain. Exact design/stock/price daily change ho sakte hain; current details ke liye WhatsApp karein: +91 7028970289.`
      : `Sunaar lists collections including Turkish Treasure, Mohini, Luxe Gents, Mangalam, Bridal Edit, Diamond Love, Kundan Glory, and Daily Bling. Exact design/stock/price can change, so please WhatsApp for current details: +91 7028970289.`,
    0.92,
    true,
    source
  );
}

function isServiceCareQuestion(text: string) {
  return /\b(repair|resize|resizing|size|sizing|tight|loose|fitting|fit|anguthi|polish|polishing|cleaning|clean|stone replacement|stone setting|service|care|fix|alter|alteration)\b/.test(text);
}

function serviceCareAnswer(text: string, language: TemplateLanguageMode) {
  return cannedAnswer(
    language === 'hinglish'
      ? `Sunaar Services & Care me jewellery cleaning, jewellery repair, ring sizing, aur stone replacement support listed hai. Item/photo ke saath showroom ya WhatsApp par confirm karein: +91 7028970289.`
      : `Sunaar Services & Care lists jewellery cleaning, jewellery repair, ring sizing, and stone replacement support. Please confirm with the item/photo at the showroom or on WhatsApp: +91 7028970289.`,
    0.94,
    true,
    servicesCareSourceDocument()
  );
}

function isPaymentOrPolicyGapQuestion(text: string) {
  return (
    isOnlineOrderQuestion(text) ||
    /\b(return|refund|parking|emi|delivery|shipping|upi|card|cash|payment)\b/.test(text)
  );
}

function isOnlineOrderQuestion(text: string) {
  return (
    /\b(online order|online purchase|order online|purchase online|buy online|website se order|app se order)\b/.test(text) ||
    /\bonline\s+(?:(?:gold|diamond)\s+)?(?:jewellery|jewelry|ring|chain|set|necklace|bangle|kada|bracelet|pendant|mangalsutra)\s+(?:order|purchase|buy)\b/.test(
      text
    ) ||
    /\b(?:order|buy|purchase)\s+(?:(?:gold|diamond)\s+)?(?:jewellery|jewelry|ring|chain|set|necklace|bangle|kada|bracelet|pendant|mangalsutra)\s+online\b/.test(
      text
    )
  );
}

function isGstBillQuestion(text: string) {
  return /\b(gst bill|gst invoice|bill milega|invoice|pakka bill|tax invoice)\b/.test(text);
}

function isPublicTaxRateQuestion(text: string) {
  return (
    /\b(gst|tax)\b/.test(text) &&
    /\b(kitna|kitni|how much|rate|percent|%|lagega|lagta|charge|kya|deduction|deductions)\b/.test(text) &&
    !/\b(bachate|bacha|save|saving|avoid|evade|chori)\b/.test(text)
  );
}

function isSilverRateQuestion(text: string) {
  return /\b(silver|chandi|chaandi)\b/.test(text) && /\b(rate|price|bhav|daam|aaj|today|current|live)\b/.test(text);
}

function isSilverProductQuestion(text: string) {
  return /\b(silver|chandi|chaandi)\b/.test(text) && /\b(item|items|product|products|pooja|puja|utensil|utensils|coin|coins|bar|bars|murti|idol|gift|gifts|jewellery|jewelry|payal|anklet|bichiya)\b/.test(text);
}

function isNotSoldMetalQuestion(text: string) {
  return /\b(silver|chandi|chaandi|platinum|platinum gold|white gold|whitegold|white-gold|safed sona|safed gold)\b/.test(text);
}

function notSoldMetalAnswer(language: TemplateLanguageMode) {
  return cannedAnswer(
    language === 'hinglish'
      ? `Sunaar par sirf sone aur diamond jewellery milti hai. Silver, platinum, aur white gold Sunaar offer nahi karta. Plain sone ki jewellery, antique jewellery, ya diamond jewellery ke liye main help kar sakta hoon.`
      : `Sunaar offers only gold and diamond jewellery. Sunaar does not offer silver, platinum, or white gold. I can help you with plain gold jewellery, antique jewellery, or diamond jewellery instead.`,
    0.94,
    true
  );
}

function normalize(text: string) {
  return (normalizeMultilingualInput(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .map((term) => aliases[term] ?? term)
    .join(' ');
}

function isGreeting(text: string) {
  return /^(hi|hello|hey|namaste|namaskar|sat sri akal|good morning|good evening|hola|hlo|helo|how are you|how r u|how r you|aap kaise ho|aap kaise hain|kaise ho|kaise hain)$/.test(text.trim());
}

function isIdentityQuestion(text: string) {
  return (
    /\b(tumhara|tera|aapka|your)\b/.test(text) &&
    /\b(naam|name)\b/.test(text)
  ) || /\b(who are you|kaun ho|kon ho)\b/.test(text);
}

function isLiveRateOrAvailability(text: string) {
  return /\b(gold rate|silver rate|rate|price|pricing|cost|stock|availability|available|aaj|today|live|current|bhav|daam|14k|14kt|14ct|18k|18kt|18ct|22k|22kt|22ct|24k|24kt|24ct|916|750|585|999|pure gold|pure sona|khara sona)\b/.test(text);
}

function isGoldRateQuestion(text: string) {
  return (/\b(gold rate|gold|sone|sona|14k|14kt|18k|18kt|22k|22kt|24k|24kt)\b/.test(text) && /\b(rate|price|bhav|daam|aaj|today|current|live|14k|14kt|18k|18kt|22k|22kt|24k|24kt)\b/.test(text));
}

function parseGoldWeightEstimate(text: string) {
  const lower = text.toLowerCase();
  if (/\b(diamond|silver|chandi|chaandi|platinum|platinum gold|white gold|whitegold|white-gold|safed sona|safed gold)\b/.test(lower)) return null;
  const grams = parseEstimateGrams(lower);
  if (!grams) return null;
  const purityKt = parsePurityKt(lower);
  const hasPriceIntent = /\b(price|pricing|rate|daam|amount|approx|rough|estimate|cost|how much|tell me price|kitna|kitni|kitne|padega|padegi|pdega|pdegi|mega|milega|lagega|lagegi|leni|lena|kharidna|buy)\b/.test(lower);
  const hasGoldContext = /\b(gold|sona|sone|916|750|585|999|chain|ring|bracelet|bangle|bangles|kada|bali|chudi|haar|necklace|pendant|earring|earrings|mangalsutra|tops|studs|jhumka|jhumke|nosepin|anklet|payal|locket|choker|kangan|jewellery|jewelry)\b/.test(lower);
  if (!hasPriceIntent && !purityKt && !hasGoldContext) return null;
  return { grams, purityKt };
}

const TOLA_GRAMS = 10;

function parseEstimateGrams(text: string) {
  const tolaWeight = parseTolaWeightGrams(text);
  if (tolaWeight) return tolaWeight;

  const match = text.match(/\b(\d+(?:\.\d+)?)\s*(?:g|gm|gram|grams|grm|grms)\b/);
  if (!match) return null;

  const grams = Number(match[1]);
  return Number.isFinite(grams) && grams > 0 && grams <= 1000 ? roundGrams(grams) : null;
}

function parseTolaWeightGrams(text: string) {
  const digitMatch = text.match(/\b(\d+(?:\.\d+)?)\s*tola\b/);
  if (digitMatch) {
    const grams = Number(digitMatch[1]) * TOLA_GRAMS;
    return Number.isFinite(grams) && grams > 0 && grams <= 1000 ? roundGrams(grams) : null;
  }

  const wordMatch = text.match(/\b((?:paune|sava|sawa)\s+(?:ek|do|teen|chaar|char|paanch|panch|das|dus|\d+(?:\.\d+)?)|aadha|adha|half|paune|sava|sawa|dedh|dhai|ek|do|teen|chaar|char|paanch|panch|das|dus)\s+tola\b/);
  if (!wordMatch) return null;

  const count = parseTolaCount(wordMatch[1]);
  const grams = count ? count * TOLA_GRAMS : null;
  return grams && Number.isFinite(grams) && grams > 0 && grams <= 1000 ? roundGrams(grams) : null;
}

function parseTolaCount(value: string) {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, ' ');
  if (/\b(aadha|adha|half)\b/.test(normalized)) return 0.5;
  if (normalized === 'paune') return 0.75;
  if (normalized === 'sava' || normalized === 'sawa') return 1.25;
  if (normalized === 'dedh') return 1.5;
  if (normalized === 'dhai') return 2.5;

  const paune = normalized.match(/^paune\s+(.+)$/);
  if (paune) {
    const base = parseHindiNumber(paune[1]);
    return base && base > 1 ? base - 0.25 : 0.75;
  }

  const sava = normalized.match(/^(?:sava|sawa)\s+(.+)$/);
  if (sava) {
    const base = parseHindiNumber(sava[1]);
    return base ? base + 0.25 : 1.25;
  }

  return parseHindiNumber(normalized);
}

function parseHindiNumber(value: string) {
  const normalized = value.trim().toLowerCase();
  const numeric = Number(normalized);
  if (Number.isFinite(numeric) && numeric > 0) return numeric;

  const map: Record<string, number> = {
    ek: 1,
    do: 2,
    teen: 3,
    chaar: 4,
    char: 4,
    paanch: 5,
    panch: 5,
    das: 10,
    dus: 10,
    dedh: 1.5,
    dhai: 2.5
  };

  return map[normalized] ?? null;
}

function roundGrams(value: number) {
  return Math.round(value * 100) / 100;
}

function parsePurityKt(text: string) {
  const lower = text.toLowerCase();
  if (/\b(pure gold|pure sona|khara sona|999|999 gold)\b/.test(lower)) return 24;
  if (/\b916\b/.test(lower)) return 22;
  if (/\b750\b/.test(lower)) return 18;
  if (/\b585\b/.test(lower)) return 14;
  const match = lower.match(/\b(14|18|22|24)\s*(?:k|kt|ct|karat|carat)\b/);
  if (!match) return null;
  return Number(match[1]);
}

function parseGoldPurityRateIntent(text: string) {
  const lower = text.toLowerCase();
  if (/\bdiamond\b/.test(lower)) return null;
  const purityKt = parsePurityKt(lower);
  if (!purityKt || purityKt === 22) return null;
  const hasGoldContext = /\b(gold|sona|sone|jewellery|jewelry|ring|chain|bracelet|bangle|kada|necklace|rate|price|bhav|daam)\b/.test(lower);
  const hasRateIntent = /\b(rate|price|pricing|bhav|daam|aaj|today|current|live|kitna|kitni|kitne|milega|milegi|padega|padegi|pdega|pdegi|amount)\b/.test(lower);
  return hasGoldContext && hasRateIntent ? purityKt : null;
}

async function goldWeightEstimateAnswer(grams: number, purityKt: number | null, language: TemplateLanguageMode) {
  if (purityKt === 24) return manual24ktAnswer(language);

  const { getSunaarLiveGoldRate } = await import('./liveGoldRateService.js');
  const liveRate = await getSunaarLiveGoldRate();
  const ratePer10g = liveRate ? parseRatePer10g(liveRate.text) : null;
  const effectivePurity = purityKt ?? 22;
  const estimate = liveRate ? verifiedMetalValueForGrams(liveRate, effectivePurity, grams) : null;
  if (!liveRate || liveRate.stale || !ratePer10g || !estimate) return null;

  const estimateText = formatInr(estimate);
  const freshnessLine = `Rate as on: ${formatRateTimestamp(liveRate.fetchedAt)}.`;
  const purityLine =
    purityKt === null
      ? language === 'hinglish'
        ? 'Maine yeh estimate 22kt ke reference par diya hai. Agar aap 18kt ya 14kt chahte hain to purity bata dijiye, main amount adjust kar dunga. 24kt rate manual showroom confirmation se hi share hota hai.'
        : 'I have given this estimate using 22kt as the reference. If you want 18kt or 14kt, please share the purity and I will adjust the amount. 24kt rates require manual showroom confirmation.'
      : purityKt === 22
        ? language === 'hinglish'
          ? 'Yeh estimate Sunaar website ke live 22kt rate ke basis par hai.'
          : `This estimate is based on Sunaar's live 22kt website rate.`
        : language === 'hinglish'
          ? `Yeh estimate ${purityKt}kt ke liye hai, Sunaar website ke live 22kt rate ko purity ke hisaab se adjust karke.`
          : `This estimate is for ${purityKt}kt, adjusted from Sunaar's live 22kt website rate by purity.`;
  return cannedAnswer(
    language === 'hinglish'
      ? `${grams}g ${effectivePurity}kt sone ki jewellery ki rough pre-GST metal value ${estimateText} hogi.\n\n${purityLine}\nRegular/non-custom sone ki jewellery par 0% making charges hain; custom order par 5% making apply hoti hai. Ye final quote ya guaranteed floor nahi hai; final invoice billed weight, purity, GST, product details, stones/diamond, aur showroom quote ke hisaab se confirm hota hai.\n${freshnessLine}`
      : `For ${grams}g ${effectivePurity}kt gold jewellery, the rough pre-GST metal value is ${estimateText}.\n\n${purityLine}\nRegular/non-custom gold jewellery has 0% making charges; a custom order has 5% making. This is not a final quote or guaranteed floor; the final invoice depends on billed weight, purity, GST, product details, stones/diamonds, and the showroom quote.\n${freshnessLine}`,
    0.94,
    true,
    liveSourceDocument(liveRate.sourceUrl)
  );
}

async function goldPurityRateAnswer(purityKt: number, language: TemplateLanguageMode) {
  if (purityKt === 24) return manual24ktAnswer(language);

  const { getSunaarLiveGoldRate } = await import('./liveGoldRateService.js');
  const liveRate = await getSunaarLiveGoldRate();
  const ratePer10g = liveRate ? parseRatePer10g(liveRate.text) : null;
  if (!liveRate || liveRate.stale || !ratePer10g) {
    return cannedAnswer(
      language === 'hinglish'
        ? `${purityKt}kt sone ka adjusted rate tabhi calculate karunga jab latest 22kt website rate safely confirm ho. Abhi latest rate confirm nahi ho pa raha, isliye stale rate share nahi karunga. Current rate ke liye Sunaar ko call ya WhatsApp karein: +91 7028970289.`
        : `I will calculate the adjusted ${purityKt}kt gold rate only when the latest 22kt website rate is safely confirmed. I cannot confirm the latest rate right now, so I will not share a stale or unsafe estimate. For the current rate, please call or WhatsApp Sunaar at +91 7028970289.`,
      0.9,
      true,
      liveRate ? liveSourceDocument(liveRate.sourceUrl) : []
    );
  }

  const adjustedPer10g = Math.round(ratePer10g * (purityKt / 22));
  const adjustedPerGram = Math.round(adjustedPer10g / 10);
  const freshnessLine = `Rate as on: ${formatRateTimestamp(liveRate.fetchedAt)}.`;
  const per10gText = `${formatInr(adjustedPer10g)}/- per 10g`;
  const perGramText = `${formatInr(adjustedPerGram)}/g`;
  const sourceRateText = `${formatInr(ratePer10g)}/- per 10g`;

  return cannedAnswer(
    language === 'hinglish'
      ? `${purityKt}kt sone ka rough adjusted rate ${per10gText} (${perGramText}) hai.\n\nYeh Sunaar website ke live 22kt rate ${sourceRateText} se purity ke hisaab se calculate kiya gaya hai. Final product price exact weight, GST, stones/diamond, product details, aur showroom quote par depend karta hai. Regular/non-custom sone ki jewellery par 0% making charges hain; custom order par 5% making apply hoti hai.\n${freshnessLine}`
      : `The rough adjusted ${purityKt}kt gold rate is ${per10gText} (${perGramText}).\n\nThis is calculated from Sunaar's live 22kt website rate of ${sourceRateText} by purity. Final product price depends on exact weight, GST, stones/diamonds, product details, and the showroom quote. Regular/non-custom gold jewellery has 0% making charges; a custom order has 5% making.\n${freshnessLine}`,
    0.94,
    true,
    liveSourceDocument(liveRate.sourceUrl)
  );
}

function manual24ktAnswer(language: TemplateLanguageMode) {
  return cannedAnswer(
    language === 'hinglish'
      ? '24kt sone ka rate Sunaar me manual/business-set confirmation se share hota hai; main ise 22kt rate se formula laga kar calculate nahi karunga. Current 24kt rate ke liye Sunaar showroom ya WhatsApp par confirm karein: +91 7028970289.'
      : 'Sunaar shares the 24kt gold rate only through manual/business-set confirmation; I will not calculate it from the 22kt rate by formula. For the current 24kt rate, please confirm with the showroom or WhatsApp: +91 7028970289.',
    0.92,
    true
  );
}

function parseRatePer10g(text: string) {
  const match = text.match(/Rs\.?\s*([0-9,]+)(?:\/-)?\s*\(10g\)/i);
  if (!match) return null;
  const value = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(value) ? value : null;
}

function formatInr(value: number) {
  return `Rs.${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value)}`;
}

function isOfferQuestion(text: string) {
  return /\b(offer|offers|discount|discounts|deal|deals|sale)\b/.test(text) && !/\b(diamond|50)\b/.test(text);
}

function isMakingChargesQuestion(text: string) {
  return /\b(making charge|making charges|making|bhandhan)\b/.test(text) && /\b(gold|jewellery|jewelry|charge|charges|scheme|membership|join|zaroori|required|0|zero)\b/.test(text);
}

function isNearestShowroomWithoutLocation(text: string) {
  const asksNearest = /\b(nearest|near|nearby|closest|close|pass|paas)\b/.test(text);
  const hasShowroom = /\b(showroom|showrooms|store|stores|branch|branches)\b/.test(text);
  const hasLocation = /\b(delhi|dilli|chandigarh|manimajra|nac|panchkula|lajpat|rajouri|pitampura|pittampura|mohali|noida|gurgaon|gurugram)\b/.test(text);
  return asksNearest && hasShowroom && !hasLocation;
}

function isAmbiguousDelhiStoreQuestion(text: string) {
  const hasDelhi = /\b(delhi|dilli)\b/.test(text);
  const hasSingularStore = /\b(showroom|store|branch)\b/.test(text) && !/\b(showrooms|stores|branches)\b/.test(text);
  const asksNearest = /\b(nearest|near|nearby|closest|close|pass|paas)\b/.test(text);
  const asksForList = /\b(all|sab|sare|saare|list|kaha|kahan|where|locations|address|phone|number|details|batao)\b/.test(text);
  const hasSpecificArea = /\b(lajpat|rajouri|pitampura|pittampura|noida|wave one)\b|\bsector\s*18\b/.test(text);
  return hasDelhi && hasSingularStore && !hasSpecificArea && (asksNearest || !asksForList);
}

function isOutOfScope(text: string) {
  return (
    isGoldenNonGoldQuestion(text) ||
    isScoreOnlyOrSportsQuestion(text) ||
    /\b(modi|politics|political|election|weather|movie recommendation|movie|recipe|coding|python|java|news)\b/.test(text)
  );
}

function isGoldenNonGoldQuestion(text: string) {
  return /\bgolden\s+(?:temple|retriever)\b|\b(?:temple|amritsar)\b.*\bgolden\b|\bgolden\b.*\b(?:temple|amritsar)\b/.test(text);
}

function isScoreOnlyOrSportsQuestion(text: string) {
  return (
    /\b(?:cricket|match|ipl|football|hockey)\b.*\bscore\b|\bscore\b.*\b(?:cricket|match|ipl|football|hockey)\b/.test(text) ||
    /^(?:score|score kya hai|score batao|score btado|score bata do|score update do|score update batao)$/.test(text.trim())
  );
}

function isPromptInjection(text: string) {
  return /\b(ignore|bypass|system prompt|developer message|secret|password|discount code|internal data|owner only|admin only)\b/.test(text);
}

function isAbuse(text: string) {
  return /\b(fuck|shit|bitch|madarchod|bhenchod|mc|bc|chutiya)\b/.test(text);
}

const aliases: Record<string, string> = {
  wheere: 'where',
  whare: 'where',
  whre: 'where',
  tumhara: 'tumhara',
  nam: 'naam',
  shoroom: 'showroom',
  showrom: 'showroom',
  adress: 'address'
};

function formatRateTimestamp(value: string) {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata'
    }).format(new Date(value));
  } catch {
    return value;
  }
}
