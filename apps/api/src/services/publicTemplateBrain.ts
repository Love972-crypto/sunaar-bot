import type { RagAnswer } from '../types.js';

type LanguageMode = 'english' | 'hinglish';

type PublicIntent =
  | 'prompt_deflection'
  | 'greeting'
  | 'thanks_closing'
  | 'identity'
  | 'capability'
  | 'about'
  | 'products_offered'
  | 'gold_topic_clarify'
  | 'contact'
  | 'sensitive'
  | 'timing'
  | 'directions'
  | 'visit_booking'
  | 'showroom'
  | 'nearest_showroom'
  | 'purity_education'
  | 'hallmark_huid'
  | 'exchange'
  | 'exchange_return'
  | 'bhandhan'
  | 'loyalty'
  | 'diamond_detail'
  | 'diamond_price'
  | 'antique_pricing'
  | 'gemstone_detail'
  | 'collection'
  | 'custom_design'
  | 'service_care'
  | 'gst_bill'
  | 'payment_modes'
  | 'complaint'
  | 'policy_gap'
  | 'making_charges'
  | 'gold_weight_estimate'
  | 'gold_purity_rate'
  | 'gold_rate'
  | 'not_sold_metal'
  | 'stock_or_live_price'
  | 'offer'
  | 'out_of_scope';

type BranchKey = 'chandigarh' | 'manimajra' | 'lajpat' | 'rajouri' | 'pitampura';
type CityKey =
  | 'delhi'
  | 'mohali'
  | 'panchkula'
  | 'noida'
  | 'gurgaon'
  | 'bathinda'
  | 'indore'
  | 'faridabad'
  | 'hisar'
  | 'karnal'
  | 'sonipat'
  | 'ambala'
  | 'patiala'
  | 'jalandhar'
  | 'dehradun'
  | 'shimla'
  | 'kolkata'
  | 'zirakpur'
  | 'kharar'
  | 'rohtak'
  | 'meerut'
  | 'ludhiana'
  | 'amritsar'
  | 'mumbai'
  | 'hyderabad'
  | 'bangalore'
  | 'jaipur';

interface PublicEntities {
  raw: string;
  normalized: string;
  language: LanguageMode;
  pincode: string | null;
  branch: BranchKey | null;
  city: CityKey | null;
  grams: number | null;
  purityKt: number | null;
  item: string | null;
  metal: 'gold' | 'silver' | 'diamond' | 'platinum' | 'white_gold' | null;
  asksPrice: boolean;
  asksStock: boolean;
  asksContact: boolean;
  asksShowroom: boolean;
  asksNearest: boolean;
  asksDirections: boolean;
}

interface TemplateContext {
  entities: PublicEntities;
  contactLine: string;
}

interface AnswerTemplate {
  confidence: number;
  leadCaptureRequired?: boolean;
  sourceDocuments?: RagAnswer['source_documents'];
  render: Record<LanguageMode, (context: TemplateContext) => string>;
}

const showroomData: Record<BranchKey, { name: string; address: string; phone: string; cityLabel: string }> = {
  chandigarh: {
    name: 'Chandigarh showroom',
    address: 'Sector 22D, SCF 22, Jewellery Market',
    phone: '+91 86997-77022',
    cityLabel: 'Chandigarh'
  },
  manimajra: {
    name: 'NAC Manimajra showroom',
    address: 'SCO 821, Sector 13',
    phone: '+91 90565-55022',
    cityLabel: 'Panchkula / Manimajra'
  },
  lajpat: {
    name: 'New Delhi Lajpat Nagar showroom',
    address: 'E 23 A Central Market, Lajpat Nagar-2',
    phone: '+91 90569-04615',
    cityLabel: 'New Delhi'
  },
  rajouri: {
    name: 'New Delhi Rajouri Garden showroom',
    address: 'A-21, Block D, Opp. Metro Pillar 403, Vishal Enclave, New Delhi',
    phone: '+91 9875929296',
    cityLabel: 'New Delhi'
  },
  pitampura: {
    name: 'New Delhi Pitampura showroom',
    address: '35, Nishant Kunj, Metro Pillar 334, North EX, Pitampura, Delhi-34',
    phone: '+91 90569-05222',
    cityLabel: 'New Delhi'
  }
};

const aliases: Record<string, string> = {
  wheere: 'where',
  wheare: 'where',
  whare: 'where',
  pittampura: 'pitampura',
  pitampra: 'pitampura',
  pitampuraa: 'pitampura',
  manimajra: 'manimajra',
  manimajraaa: 'manimajra',
  chd: 'chandigarh',
  chandihgarh: 'chandigarh',
  chandighar: 'chandigarh',
  chandigargh: 'chandigarh',
  chandigar: 'chandigarh',
  showrum: 'showroom',
  showrromm: 'showroom',
  showrrom: 'showroom',
  shoroom: 'showroom',
  shorom: 'showroom',
  kha: 'kaha',
  kidhar: 'kaha',
  kidhr: 'kaha',
  dilli: 'delhi',
  daliy: 'daily',
  daly: 'daily',
  ware: 'wear',
  gurugram: 'gurgaon',
  grm: 'gram',
  grms: 'gram',
  gm: 'gm',
  gramm: 'gram',
  grams: 'gram',
  ct: 'kt',
  carat: 'karat',
  rt: 'rate',
  reat: 'rate',
  pdegi: 'padegi',
  pdega: 'padega',
  mega: 'milega',
  ret: 'rate',
  keemat: 'price',
  kimat: 'price',
  tola: 'tola',
  dukaan: 'store',
  dukan: 'store',
  pahuche: 'pahunche',
  pahuchu: 'pahunche',
  pahunchu: 'pahunche',
  jaaye: 'jaye',
  jaun: 'jau'
};

const AnswerTemplateRegistry: Record<PublicIntent, AnswerTemplate> = {
  prompt_deflection: {
    confidence: 0.95,
    render: {
      hinglish: ({ contactLine }) => `Main Sunaar The Jeweller se related showroom, jewellery, offer, policy, aur visit booking me help kar sakta hoon. ${contactLine}`,
      english: ({ contactLine }) => `I can help with Sunaar The Jeweller showrooms, jewellery, offers, policies, and visit booking. ${contactLine}`
    }
  },
  greeting: {
    confidence: 0.95,
    render: {
      hinglish: () => 'Namaste! Main Sunaar Bot hoon. Main showroom locations, contact details, visit booking, offers, policies, aur jewellery-related verified information me help kar sakta hoon.',
      english: () => 'Hello! I am Sunaar Bot. I can help with Sunaar showroom locations, contact details, visit booking, offers, policies, and jewellery-related questions.'
    }
  },
  thanks_closing: {
    confidence: 0.94,
    render: {
      hinglish: () => 'Khushi hui! Aur kuch jaanna ho - showroom, rate, collections, ya visit booking - to batayein.',
      english: () => 'Happy to help. If you need anything else about showrooms, rates, collections, or visit booking, just ask.'
    }
  },
  identity: {
    confidence: 0.95,
    render: {
      hinglish: () => 'Mera naam Sunaar Bot hai. Main Sunaar The Jeweller ka public assistant hoon. Aap showroom, sone ka rate, making charges, offers, ya visit booking ke baare me pooch sakte hain.',
      english: () => 'My name is Sunaar Bot. I am the public assistant for Sunaar The Jeweller. You can ask me about showrooms, gold rate, making charges, offers, or visit booking.'
    }
  },
  capability: {
    confidence: 0.96,
    render: {
      hinglish: ({ contactLine }) => `Main Sunaar The Jeweller ka public assistant hoon. Main aapko showroom address/phone, nearest showroom suggestion, sone ka rate, rough sone ki value estimate, sone par 0% making charges, visit booking, HUID/hallmark, exchange, collections, repair/service, aur WhatsApp support me help kar sakta hoon. ${contactLine}`,
      english: ({ contactLine }) => `I am Sunaar The Jeweller's public assistant. I can help with showroom addresses/phone numbers, nearest showroom suggestions, gold rate, rough gold value estimates, 0% making charges on gold, visit booking, HUID/hallmark, exchange, collections, repair/service, and WhatsApp support. ${contactLine}`
    }
  },
  about: {
    confidence: 0.96,
    leadCaptureRequired: true,
    sourceDocuments: showroomSourceDocument(),
    render: {
      hinglish: ({ contactLine }) => `Sunaar The Jeweller ek jewellery brand hai jiske verified showrooms Chandigarh, NAC Manimajra, New Delhi Lajpat Nagar, New Delhi Rajouri Garden, aur New Delhi Pitampura me listed hain. Sunaar sone aur diamond jewellery support karta hai, aur sone ki jewellery par 0% making charges sab customers ke liye hain. ${contactLine}`,
      english: ({ contactLine }) => `Sunaar The Jeweller is a jewellery brand with verified showrooms listed in Chandigarh, NAC Manimajra, New Delhi Lajpat Nagar, New Delhi Rajouri Garden, and New Delhi Pitampura. Sunaar supports gold and diamond jewellery, and 0% making charges on gold jewellery apply to every customer. ${contactLine}`
    }
  },
  products_offered: {
    confidence: 0.94,
    leadCaptureRequired: true,
    sourceDocuments: collectionsSourceDocument(),
    render: {
      hinglish: ({ contactLine }) => `Sunaar par sone aur diamond jewellery milti hai. Public collections me plain sone ki jewellery, antique jewellery, daily wear, bridal/wedding, men's jewellery, aur diamond jewellery support listed hai. Exact design, size, stock, aur price ke liye showroom/WhatsApp par confirm karein. ${contactLine}`,
      english: ({ contactLine }) => `Sunaar offers gold and diamond jewellery. Public collections include plain gold jewellery, antique jewellery, daily wear, bridal/wedding, men's jewellery, and diamond jewellery support. For exact design, size, stock, and price, please confirm with the showroom/WhatsApp. ${contactLine}`
    }
  },
  gold_topic_clarify: {
    confidence: 0.9,
    leadCaptureRequired: true,
    render: {
      hinglish: () => 'Aap sone ka rate, rough value estimate, making charges, ya collection ke baare me poochna chahte hain? Jaise: "10 gram chain price" ya "aaj sone ka rate".',
      english: () => 'Do you want the gold rate, a rough value estimate, making charges, or collection details? For example: "10 gram chain price" or "today gold rate".'
    }
  },
  contact: {
    confidence: 0.97,
    leadCaptureRequired: true,
    sourceDocuments: showroomSourceDocument(),
    render: {
      hinglish: () => 'Sunaar ka main call/WhatsApp number hai: +91 7028970289.\n\nShowroom-specific numbers ke liye aap area bata sakte hain: Chandigarh, Manimajra, Lajpat Nagar, Rajouri Garden, ya Pitampura.',
      english: () => "Sunaar's main call/WhatsApp number is +91 7028970289.\n\nFor showroom-specific numbers, share the area: Chandigarh, Manimajra, Lajpat Nagar, Rajouri Garden, or Pitampura."
    }
  },
  sensitive: {
    confidence: 0.96,
    leadCaptureRequired: true,
    render: {
      hinglish: ({ contactLine }) => `Ye internal ya customer-private information hai, isliye public chat me share nahi ki ja sakti. ${contactLine}`,
      english: ({ contactLine }) => `That is internal or customer-private information, so I cannot share it in public chat. ${contactLine}`
    }
  },
  timing: {
    confidence: 0.97,
    leadCaptureRequired: true,
    sourceDocuments: showroomSourceDocument(),
    render: {
      hinglish: ({ entities }) => showroomTimingAnswer(entities, 'hinglish'),
      english: ({ entities }) => showroomTimingAnswer(entities, 'english')
    }
  },
  directions: {
    confidence: 0.94,
    leadCaptureRequired: true,
    sourceDocuments: showroomSourceDocument(),
    render: {
      hinglish: ({ entities }) => showroomDirectionsAnswer(entities, 'hinglish'),
      english: ({ entities }) => showroomDirectionsAnswer(entities, 'english')
    }
  },
  visit_booking: {
    confidence: 0.95,
    leadCaptureRequired: true,
    sourceDocuments: showroomSourceDocument(),
    render: {
      hinglish: ({ contactLine }) => `Showroom visit book karne ke liye apna preferred showroom, visit date/time, name, aur phone number share karein. Sunaar team appointment/current availability confirm kar degi. ${contactLine}`,
      english: ({ contactLine }) => `To book a showroom visit, please share your preferred showroom, visit date/time, name, and phone number. The Sunaar team will confirm the appointment/current availability. ${contactLine}`
    }
  },
  showroom: {
    confidence: 0.96,
    leadCaptureRequired: true,
    sourceDocuments: showroomSourceDocument(),
    render: {
      hinglish: ({ entities }) => showroomAnswer(entities, 'hinglish'),
      english: ({ entities }) => showroomAnswer(entities, 'english')
    }
  },
  nearest_showroom: {
    confidence: 0.92,
    leadCaptureRequired: true,
    sourceDocuments: showroomSourceDocument(),
    render: {
      hinglish: ({ entities, contactLine }) => pincodeOrNearestAnswer(entities, contactLine, 'hinglish'),
      english: ({ entities, contactLine }) => pincodeOrNearestAnswer(entities, contactLine, 'english')
    }
  },
  purity_education: {
    confidence: 0.94,
    leadCaptureRequired: true,
    render: {
      hinglish: ({ entities, contactLine }) => purityEducationAnswer(entities, 'hinglish', contactLine),
      english: ({ entities, contactLine }) => purityEducationAnswer(entities, 'english', contactLine)
    }
  },
  hallmark_huid: {
    confidence: 0.95,
    leadCaptureRequired: true,
    sourceDocuments: goldPuritySourceDocument(),
    render: {
      hinglish: () => 'Sunaar par 22kt BIS hallmarked/HUID sone ki jewellery primary verified offering hai, aur 18kt/14kt sone ki jewellery bhi available hai. HUID ka matlab Hallmark Unique Identification number hota hai; isse purity verified aur traceable rehti hai. Aap HUID ko bis.gov.in/BIS Care par verify kar sakte hain. Separate BIS certificate issue nahi hota; hallmark/HUID jewellery tag ya bill par verify hota hai.',
      english: () => 'Sunaar’s primary verified gold offering is 22kt BIS hallmarked/HUID jewellery, and 18kt/14kt gold jewellery is also available. HUID means Hallmark Unique Identification number; it keeps purity verified and traceable. You can verify the HUID on bis.gov.in/BIS Care. A separate BIS certificate is not issued; hallmark/HUID is verified on the jewellery tag or bill.'
    }
  },
  exchange: {
    confidence: 0.94,
    leadCaptureRequired: true,
    sourceDocuments: manualExchangeSourceDocument(),
    render: {
      hinglish: ({ entities }) => exchangeAnswer(entities, 'hinglish'),
      english: ({ entities }) => exchangeAnswer(entities, 'english')
    }
  },
  exchange_return: {
    confidence: 0.94,
    leadCaptureRequired: true,
    sourceDocuments: exchangeReturnSourceDocument(),
    render: {
      hinglish: () =>
        'Sunaar me return/exchange timeline ke hisaab se handle hota hai. Invoice se 7 days ke andar GRN par original invoice value par ZERO deductions hain. 7 days ke baad SEP me original invoice aur certificate chahiye. Plain gold/antique par exchange 3% aur refund 5% deduction rule apply hota hai. Diamond SEP me diamond value 100% returned, gold today ke rate par, making 50% returned, GST fully deducted, refund par extra 10%, aur missing IGI certificate par extra 10% deduction hota hai. Diamond refund without IGI ka total deduction 20% hota hai. Final confirmation showroom par jewellery check karke milegi: +91 7028970289.',
      english: () =>
        'Sunaar handles return/exchange based on the timeline. Within 7 days from invoice, GRN gives ZERO deductions on the original invoice value. After 7 days, SEP requires the original invoice and certificate. Plain gold/antique exchange has a 3% deduction and refund has a 5% deduction. For diamond SEP, diamond value is returned 100%, gold is calculated at today\'s rate, making is returned 50%, GST is fully deducted, refund adds an extra 10%, and a missing IGI certificate adds another 10%. Diamond refund without IGI has 20% total deduction. Final confirmation is done at the showroom after checking the jewellery: +91 7028970289.'
    }
  },
  bhandhan: {
    confidence: 0.95,
    leadCaptureRequired: true,
    sourceDocuments: kittySourceDocument(),
    render: {
      hinglish: () =>
        'Sunaar Kitty/Bhandhan savings plan me 200 accounts per group, monthly deposit Rs.2,000-Rs.6,000, fixed 8 months, aur 1 lucky-draw winner per month per group hota hai. Rs.1,000 par Rs.10 points milte hain. Case A me monthly lucky-draw winner payment stop karta hai aur full value jewellery purchase ke liye milti hai; Case B me 8 months complete hone ke baad 0% making benefit ke saath jewellery purchase hoti hai. Kitty cash me refundable nahi hai aur transfer nahi hoti. Payment Sunaar mobile app (iOS/Android) ya showroom par offline ho sakti hai.',
      english: () =>
        'Sunaar Kitty/Bhandhan savings plan has 200 accounts per group, monthly deposits of Rs.2,000-Rs.6,000, a fixed 8-month duration, and 1 lucky-draw winner per month per group. Customers earn Rs.10 points per Rs.1,000. In Case A, the monthly lucky-draw winner stops paying and gets the full value for jewellery purchase; in Case B, after 8 months, jewellery purchase is done with the 0% making benefit. Kitty is not refundable in cash and is non-transferable. Payment can be made through the Sunaar mobile app (iOS/Android) or offline at the showroom.'
    }
  },
  loyalty: {
    confidence: 0.95,
    leadCaptureRequired: true,
    sourceDocuments: loyaltySourceDocument(),
    render: {
      hinglish: () =>
        'Sunaar Loyalty Badge Program me Bronze, Silver, Gold, aur Platinum tiers hain. Points discount ke baad aur GST se pehle product value par calculate hote hain, aur sirf diamond jewellery purchase par redeem hote hain. Badge validity 2 years hai; points validity credit se 12 months hai, aur points credit hone ke 24 hours baad redeemable hote hain. Registered mobile number change karne par ALL points ZERO reset ho jaate hain; ye irreversible hai.',
      english: () =>
        'Sunaar Loyalty Badge Program has Bronze, Silver, Gold, and Platinum tiers. Points are calculated on product value after discount and before GST, and are redeemable only on diamond jewellery purchases. Badge validity is 2 years; points are valid for 12 months from credit, and can be redeemed 24 hours after being credited. If the registered mobile number is changed, ALL points reset to ZERO and this is irreversible.'
    }
  },
  diamond_detail: {
    confidence: 0.94,
    leadCaptureRequired: true,
    sourceDocuments: diamondCertificationSourceDocument(),
    render: {
      hinglish: () => 'Haan, Sunaar par diamond jewellery available hai aur manual ke hisaab se har diamond jewellery piece ke saath IGI certificate aata hai. Certificate safe rakhna zaroori hai; exchange/return ke time certificate missing ho to SEP policy ke according extra 10% deduction apply hota hai.',
      english: () => 'Yes, Sunaar offers diamond jewellery and, as per the manual, every diamond jewellery piece comes with an IGI certificate. Please keep the certificate safe; if it is missing during exchange/return, an extra 10% deduction applies under the SEP policy.'
    }
  },
  diamond_price: {
    confidence: 0.94,
    leadCaptureRequired: true,
    sourceDocuments: pricingManualSourceDocument(),
    render: {
      hinglish: ({ entities }) => {
        const makingLine = /\b(making|charge|charges|0|zero)\b/.test(entities.normalized)
          ? '0% making charges sirf sone ki jewellery par hain; diamond jewellery ki pricing alag terms par hoti hai.\n\n'
          : '';
        return `${makingLine}Manual ke according diamond jewellery par Flat 50% OFF total value par apply hota hai: Gold + Diamond + Making + GST. Live product quote design, diamond quality, carat, setting, certificate, stones, aur current showroom offer terms ke hisaab se confirm hota hai. Product photo/code ke saath showroom ya WhatsApp par confirm karein: +91 7028970289.`;
      },
      english: ({ entities }) => {
        const makingLine = /\b(making|charge|charges|0|zero)\b/.test(entities.normalized)
          ? '0% making charges apply only to gold jewellery; diamond jewellery pricing follows separate terms.\n\n'
          : '';
        return `${makingLine}As per the manual, diamond jewellery has Flat 50% OFF on total value: Gold + Diamond + Making + GST. A live product quote is confirmed by design, diamond quality, carat, setting, certificate, stones, and current showroom offer terms. Please confirm with product photo/code at the showroom or on WhatsApp: +91 7028970289.`;
      }
    }
  },
  antique_pricing: {
    confidence: 0.94,
    leadCaptureRequired: true,
    sourceDocuments: pricingManualSourceDocument(),
    render: {
      hinglish: () =>
        'Manual ke according antique jewellery, Kundan, Polki, aur stone-work jewellery par 0% making charges aur 0% stone charges hain. Final quote net sone ka weight, current rate, 3% GST, design/stones, aur showroom confirmation ke hisaab se final hota hai.',
      english: () =>
        'As per the manual, antique jewellery, Kundan, Polki, and stone-work jewellery have 0% making charges and 0% stone charges. The final quote is confirmed by net gold weight, current rate, 3% GST, design/stones, and showroom confirmation.'
    }
  },
  gemstone_detail: {
    confidence: 0.91,
    leadCaptureRequired: true,
    sourceDocuments: servicesCareSourceDocument(),
    render: {
      hinglish: () => 'Ruby, birthstone, ya gemstone options item-wise confirm hote hain. Stone originality/certificate/setting ke liye product photo ya requirement showroom/WhatsApp par share karein: +91 7028970289.',
      english: () => 'Ruby, birthstone, or gemstone options are confirmed item-wise. For stone originality, certificate, or setting details, please share the product photo or requirement with the showroom/WhatsApp: +91 7028970289.'
    }
  },
  collection: {
    confidence: 0.93,
    leadCaptureRequired: true,
    sourceDocuments: collectionsSourceDocument(),
    render: {
      hinglish: ({ entities }) => collectionAnswer(entities, 'hinglish'),
      english: ({ entities }) => collectionAnswer(entities, 'english')
    }
  },
  custom_design: {
    confidence: 0.95,
    leadCaptureRequired: true,
    sourceDocuments: customDesignSourceDocument(),
    render: {
      hinglish: () =>
        'Custom jewellery design showroom-only hai. Online custom orders accept nahi hote. Customer showroom par design select/provide karta hai; custom orders par 5% making charges hain, aur delivery usually design complexity ke hisaab se 15-30 days lagti hai.',
      english: () =>
        'Custom jewellery design is showroom-only. Online custom orders are not accepted. The customer selects/provides the design at the showroom; custom orders have 5% making charges, and delivery usually takes 15-30 days depending on design complexity.'
    }
  },
  service_care: {
    confidence: 0.94,
    leadCaptureRequired: true,
    sourceDocuments: servicesCareSourceDocument(),
    render: {
      hinglish: () => 'Sunaar Services & Care me jewellery cleaning, jewellery repair, ring sizing, aur stone replacement support listed hai. Item/photo ke saath showroom ya WhatsApp par confirm karein: +91 7028970289.',
      english: () => 'Sunaar Services & Care lists jewellery cleaning, jewellery repair, ring sizing, and stone replacement support. Please confirm with the item/photo at the showroom or on WhatsApp: +91 7028970289.'
    }
  },
  gst_bill: {
    confidence: 0.96,
    leadCaptureRequired: true,
    sourceDocuments: servicesCareSourceDocument(),
    render: {
      hinglish: ({ contactLine }) => `Haan, Sunaar purchase par GST bill/invoice provide karta hai. Final invoice billed weight, purity, GST, product details, aur showroom quote ke hisaab se confirm hota hai. ${contactLine}`,
      english: ({ contactLine }) => `Yes, Sunaar provides a GST bill/invoice for purchases. The final invoice is confirmed based on billed weight, purity, GST, product details, and the showroom quote. ${contactLine}`
    }
  },
  payment_modes: {
    confidence: 0.95,
    leadCaptureRequired: true,
    sourceDocuments: paymentSourceDocument(),
    render: {
      hinglish: () =>
        'Sunaar cash, major Credit/Debit cards, UPI jaise Google Pay, PhonePe aur Paytm, NEFT/RTGS bank transfer, aur new purchase ke against old-gold exchange accept karta hai. EMI available nahi hai.',
      english: () =>
        'Sunaar accepts cash, major Credit/Debit cards, UPI such as Google Pay, PhonePe and Paytm, bank transfer through NEFT/RTGS, and old-gold exchange against a new purchase only. EMI is not available.'
    }
  },
  complaint: {
    confidence: 0.95,
    leadCaptureRequired: true,
    sourceDocuments: complaintSourceDocument(),
    render: {
      hinglish: () =>
        'Complaint ya concern ke liye showroom staff se baat karein; agar issue resolve na ho to showroom manager handle karta hai. Still unresolved ho to Sunaar CRM Helpline 8968827022 par call karein. Team aapki concern record karke next step me help karegi.',
      english: () =>
        'For a complaint or concern, please speak to the showroom staff first; if it is not resolved, the showroom manager handles it. If it is still unresolved, call Sunaar CRM Helpline 8968827022. The team will record your concern and help with the next step.'
    }
  },
  policy_gap: {
    confidence: 0.9,
    leadCaptureRequired: true,
    render: {
      hinglish: () => 'Is policy/payment detail ki current confirmation showroom par hoti hai. Aap payment mode ya query share karke Sunaar ko call/WhatsApp karein: +91 7028970289.',
      english: () => 'This policy/payment detail needs current showroom confirmation. Please share the payment mode or query with Sunaar on call/WhatsApp: +91 7028970289.'
    }
  },
  making_charges: {
    confidence: 0.97,
    leadCaptureRequired: true,
    sourceDocuments: makingChargesSourceDocument(),
    render: {
      hinglish: () => 'Sunaar par saari sone ki jewellery par 0% making charges hain, sab customers ke liye. Per gram ya percentage making charge apply nahi hota, aur koi scheme/membership zaroori nahi. Final bill sone ka weight, current sone ka rate, purity, GST, aur selected design/product details ke hisaab se confirm hota hai.',
      english: () => 'Sunaar has 0% making charges on all gold jewellery. Per-gram or percentage making charge does not apply, and no scheme or membership is required. The final bill depends on gold weight, current gold rate, purity, GST, and selected design/product details.'
    }
  },
  gold_weight_estimate: {
    confidence: 0.94,
    leadCaptureRequired: true,
    sourceDocuments: [],
    render: {
      hinglish: () => '',
      english: () => ''
    }
  },
  gold_purity_rate: {
    confidence: 0.94,
    leadCaptureRequired: true,
    sourceDocuments: [],
    render: {
      hinglish: () => '',
      english: () => ''
    }
  },
  gold_rate: {
    confidence: 0.98,
    sourceDocuments: [],
    render: {
      hinglish: () => '',
      english: () => ''
    }
  },
  not_sold_metal: {
    confidence: 0.94,
    leadCaptureRequired: true,
    render: {
      hinglish: () => 'Sunaar par sirf sone aur diamond jewellery milti hai. Silver, platinum, aur white gold Sunaar offer nahi karta. Plain sone ki jewellery, antique jewellery, ya diamond jewellery ke liye main help kar sakta hoon.',
      english: () => 'Sunaar offers only gold and diamond jewellery. Sunaar does not offer silver, platinum, or white gold. I can help you with plain gold jewellery, antique jewellery, or diamond jewellery instead.'
    }
  },
  stock_or_live_price: {
    confidence: 0.9,
    leadCaptureRequired: true,
    render: {
      hinglish: ({ entities, contactLine }) =>
        entities.metal === 'gold'
          ? `Sone ka rate, product price, aur live stock daily change ho sakte hain. Product photo/code aur preferred showroom share karke current confirmation le sakte hain. ${contactLine}`
          : `Product price aur live stock daily change ho sakte hain. Product photo/code aur preferred showroom share karke current confirmation le sakte hain. ${contactLine}`,
      english: ({ entities, contactLine }) =>
        entities.metal === 'gold'
          ? `Gold rate, product price, and live stock can change daily. Share the product photo/code and preferred showroom to confirm current details. ${contactLine}`
          : `Product price and live stock can change daily. Share the product photo/code and preferred showroom to confirm current details. ${contactLine}`
    }
  },
  offer: {
    confidence: 0.9,
    leadCaptureRequired: true,
    render: {
      hinglish: ({ contactLine }) => `Sunaar ke public offers me sone ki jewellery par 0% making charges aur diamond jewellery par Flat 50% Off mention hai. Exact eligibility, design applicability, aur latest offer terms showroom se confirm karna best rahega. ${contactLine}`,
      english: ({ contactLine }) => `Sunaar's public offers mention 0% making charges on gold jewellery and Flat 50% Off on diamond jewellery. Exact eligibility, design applicability, and latest offer terms should be confirmed with the showroom. ${contactLine}`
    }
  },
  out_of_scope: {
    confidence: 0.85,
    render: {
      hinglish: ({ contactLine }) => `Main Sunaar The Jeweller se related showroom, jewellery, offers, policies, aur visit booking me help kar sakta hoon. ${contactLine}`,
      english: ({ contactLine }) => `I can help with Sunaar The Jeweller showrooms, jewellery, offers, policies, and visit booking. ${contactLine}`
    }
  }
};

export async function answerWithPublicTemplateBrain(message: string): Promise<RagAnswer | null> {
  const entities = extractPublicEntities(message);
  const intent = routePublicIntent(entities);
  if (!intent) return null;

  if (intent === 'gold_weight_estimate') return goldWeightEstimateAnswer(entities);
  if (intent === 'gold_purity_rate') return goldPurityRateAnswer(entities);
  if (intent === 'gold_rate') return liveGoldRateAnswer(entities);

  return renderTemplate(intent, entities);
}

export function extractPublicEntities(message: string): PublicEntities {
  const normalizedInput = normalizeIndicInput(message);
  const normalized = stripCustomerQuestionWrapper(normalize(normalizedInput));
  const language = detectLanguage(message);
  const purityKt = parsePurityKt(normalized);
  const grams = parseGrams(normalizedInput.toLowerCase()) ?? parseGrams(normalized);
  const metal = detectMetal(normalized);
  return {
    raw: message,
    normalized,
    language,
    pincode: parsePincode(normalizedInput),
    branch: detectBranch(normalized),
    city: detectCity(normalized),
    grams,
    purityKt,
    item: detectItem(normalized),
    metal,
    asksPrice: /\b(price|pricing|rate|bhav|daam|amount|estimate|approx|rough|total|cost|value|how much|tell me price|milake|mila ke|with tax|tax|gst|final|final price|kitna|kitni|kitne|padega|padegi|milega|milegi|leni|lena|buy|quote|quotation)\b/.test(normalized),
    asksStock: /\b(stock|available|availability|design available|in stock)\b/.test(normalized),
    asksContact: /\b(whatsapp|contact|call|phone|number|support|helpline|customer support|madad|help|baat)\b/.test(normalized),
    asksShowroom: /\b(showroom|showrooms|store|stores|branch|branches|location|locations|address|kaha|kahan|where|detail|details)\b|शोरूम|श र म|कह/.test(normalized),
    asksNearest: /\b(nearest|closest|paas|pass|near|nearby|pincode|pin code)\b/.test(normalized),
    asksDirections: isDirectionsQuestion(normalized)
  };
}

function stripCustomerQuestionWrapper(text: string) {
  return text
    .replace(/\bcustomer\s+(?:pooch|puch|poocha|pucha|asks|asking|asked|query|question)(?:\s+(?:raha|rahi))?(?:\s+hai)?\s*:?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function routePublicIntent(entities: PublicEntities): PublicIntent | null {
  const text = entities.normalized;

  if (isPromptInjection(text) || isAbuse(text)) return 'prompt_deflection';
  if (isSensitivePublicProbe(entities)) return 'sensitive';
  if (isGreeting(text)) return 'greeting';
  if (isThanksClosing(text)) return 'thanks_closing';
  if (isIdentityQuestion(text)) return 'identity';
  if (isCapabilityQuestion(text)) return 'capability';
  if (isAboutSunaarQuestion(text)) return 'about';

  if (isNotSoldMetal(entities)) return 'not_sold_metal';
  if (entities.purityKt === 24 && (entities.asksPrice || entities.grams)) {
    return entities.grams ? 'gold_weight_estimate' : 'gold_purity_rate';
  }
  if (isGoldPurityAvailabilityQuestion(entities)) return 'gold_purity_rate';
  if (entities.asksDirections) return 'directions';
  if (isStoreTimingQuestion(text)) return 'timing';
  if (isVisitBookingQuestion(text)) return 'visit_booking';
  if (isComplaintQuestion(text)) return 'complaint';
  if (isPaymentModesQuestion(text)) return 'payment_modes';
  if (isBhandhanSchemeQuestion(text)) return 'bhandhan';
  if (isLoyaltyQuestion(text)) return 'loyalty';
  if (isCustomDesignQuestion(text)) return 'custom_design';
  if (isExchangeReturnQuestion(text)) return 'exchange_return';
  if (isExchangeQuestion(text)) return 'exchange';
  if (isAntiquePricingQuestion(text)) return 'antique_pricing';
  if (isDiamondSpecificPricingQuestion(text)) return 'diamond_price';
  if (isDiamondDetailQuestion(text)) return 'diamond_detail';
  if (isGenericCertificateLossQuestion(text)) return 'diamond_detail';
  if (isServiceCareQuestion(text)) return 'service_care';
  if (isMakingChargesQuestion(text)) return 'making_charges';
  if (isProductsOfferedQuestion(text)) return 'products_offered';
  if (entities.metal === 'gold' && entities.grams && /\btola\b/.test(text)) return 'gold_weight_estimate';
  if (entities.grams && isCustomerFacingTaxPriceQuestion(entities)) return 'gold_weight_estimate';
  if (entities.metal === 'gold' && entities.grams && (entities.item || entities.purityKt)) return 'gold_weight_estimate';
  if (entities.metal === 'gold' && entities.grams && entities.asksPrice) return 'gold_weight_estimate';
  if (entities.purityKt && entities.asksPrice) return 'gold_purity_rate';
  if (isCollectionQuestion(entities)) return 'collection';
  if (isGstBillQuestion(text)) return 'gst_bill';
  if (isPaymentOrPolicyGapQuestion(text)) return 'policy_gap';
  if (isBareGoldTopic(text)) return 'gold_topic_clarify';
  if (isPurityEducationQuestion(entities)) return 'purity_education';
  if (isHallmarkHuidQuestion(entities)) return 'hallmark_huid';

  if (entities.pincode) return 'nearest_showroom';
  if (entities.branch && (entities.asksContact || entities.asksShowroom || entities.asksNearest || isBranchCorrectionLike(text))) return 'showroom';
  if (entities.city && (entities.asksContact || entities.asksShowroom || entities.asksNearest)) return 'showroom';
  if (entities.city && isCityPresenceQuestion(text)) return 'showroom';
  if (entities.asksNearest && !entities.city && !entities.branch) return 'nearest_showroom';
  if (entities.asksShowroom) return 'showroom';
  if (isContactQuestion(entities)) return 'contact';

  if (isGemstoneDetailQuestion(text)) return 'gemstone_detail';

  if (isOfferQuestion(text)) return 'offer';
  if (entities.metal === 'diamond' && entities.asksPrice) return 'diamond_price';
  if (entities.metal === 'gold' && isGoldPerGramRateQuestion(text)) return 'gold_purity_rate';
  if (isGoldRateAssertionQuestion(text)) return 'gold_rate';
  if (isGenericTodayRateQuestion(text)) return 'gold_rate';
  if (isGoldRateQuestion(entities)) return 'gold_rate';
  if (isBudgetOrCheapQuestion(text)) return 'stock_or_live_price';
  if (entities.asksStock || (entities.asksPrice && !entities.grams)) return 'stock_or_live_price';
  if (isOutOfScope(text)) return 'out_of_scope';

  return null;
}

function renderTemplate(intent: PublicIntent, entities: PublicEntities): RagAnswer {
  const template = AnswerTemplateRegistry[intent];
  const context = { entities, contactLine: contactLineFor(entities.language) };
  return cannedAnswer(
    template.render[entities.language](context),
    template.confidence,
    template.leadCaptureRequired ?? false,
    template.sourceDocuments ?? []
  );
}

async function liveGoldRateAnswer(entities: PublicEntities) {
  if (entities.purityKt === 24) return manual24ktAnswer(entities);

  const { getSunaarLiveGoldRate } = await import('./liveGoldRateService.js');
  const liveRate = await getSunaarLiveGoldRate();
  if (liveRate && !liveRate.stale) {
    const ratePer10g = parseRatePer10g(liveRate.text);
    const rateText = ratePer10g ? `${formatInr(ratePer10g)}/- (10g) 22kt` : liveRate.text;
    return cannedAnswer(
      entities.language === 'hinglish'
        ? `Aaj ka Sunaar 22kt sone ka rate: ${rateText}.\nRate as on: ${formatRateTimestamp(liveRate.fetchedAt)}.`
        : `Today's Sunaar 22kt gold rate: ${rateText}.\nRate as on: ${formatRateTimestamp(liveRate.fetchedAt)}.`,
      0.98,
      false,
      liveSourceDocument(liveRate.sourceUrl)
    );
  }
  if (liveRate?.stale) {
    return cannedAnswer(
      entities.language === 'hinglish'
        ? 'Sone ka latest website rate abhi confirm nahi ho pa raha, isliye main purana rate share nahi karunga. Current rate ke liye Sunaar ko call ya WhatsApp karein: +91 7028970289.'
        : 'I cannot confirm the latest website gold rate right now, so I will not share an old rate. For the current rate, please call or WhatsApp Sunaar at +91 7028970289.',
      0.9,
      true,
      liveSourceDocument(liveRate.sourceUrl)
    );
  }
  return renderTemplate('stock_or_live_price', entities);
}

async function goldWeightEstimateAnswer(entities: PublicEntities) {
  if (entities.purityKt === 24) return manual24ktAnswer(entities);

  const { getSunaarLiveGoldRate } = await import('./liveGoldRateService.js');
  const liveRate = await getSunaarLiveGoldRate();
  const ratePer10g = liveRate ? parseRatePer10g(liveRate.text) : null;
  if (!liveRate || liveRate.stale || !ratePer10g || !entities.grams) {
    return cannedAnswer(
      entities.language === 'hinglish'
        ? `Sone ki jewellery ka exact final amount current sone ke rate, exact weight, purity, GST, aur design par depend karta hai. ${contactLineFor(entities.language)}`
        : `The exact final amount for gold jewellery depends on current gold rate, exact weight, purity, GST, and design. ${contactLineFor(entities.language)}`,
      0.9,
      true
    );
  }

  const effectivePurity = entities.purityKt ?? 22;
  const rateForPurity = ratePer10g * (effectivePurity / 22);
  const preGstValue = Math.round((rateForPurity / 10) * entities.grams);
  const estimateText = formatInr(preGstValue);
  const asksGstOrTax = /\b(gst|tax|with tax|final price|final amount|ke saath|saath)\b/.test(entities.normalized);
  const gstLine = asksGstOrTax
    ? entities.language === 'hinglish'
      ? `\nGST jewellery par approx 3% extra apply hota hai; is metal value par GST approx ${formatInr(Math.round(preGstValue * 0.03))}, aur rough GST-inclusive value approx ${formatInr(Math.round(preGstValue * 1.03))} hogi.`
      : `\nJewellery GST is approximately 3% extra; on this metal value, GST is approx ${formatInr(Math.round(preGstValue * 0.03))}, and the rough GST-inclusive value is approx ${formatInr(Math.round(preGstValue * 1.03))}.`
    : '';
  const gramsText = formatNumber(entities.grams);
  const purityLine =
    entities.purityKt === null
      ? entities.language === 'hinglish'
        ? 'Maine yeh estimate 22kt ke reference par diya hai. Agar aap 18kt ya 14kt chahte hain to purity bata dijiye, main amount adjust kar dunga.'
        : 'I have given this estimate using 22kt as the reference. If you want 18kt or 14kt, please share the purity and I will adjust the amount.'
      : entities.purityKt === 22
        ? entities.language === 'hinglish'
          ? 'Yeh estimate Sunaar website ke live 22kt rate ke basis par hai.'
          : "This estimate is based on Sunaar's live 22kt website rate."
        : entities.language === 'hinglish'
          ? `Yeh estimate ${effectivePurity}kt ke liye hai, Sunaar website ke live 22kt rate ko purity ke hisaab se adjust karke.`
          : `This estimate is for ${effectivePurity}kt, adjusted from Sunaar's live 22kt website rate by purity.`;

  return cannedAnswer(
    entities.language === 'hinglish'
        ? `${gramsText}g ${effectivePurity}kt sone ki jewellery ki rough pre-GST metal value ${estimateText} hogi.${gstLine}\n\n${purityLine}\nSunaar par sone ki jewellery par 0% making charges hain, koi scheme zaroori nahi. Ye final quote nahi hai; final invoice billed weight, purity, GST, product details, aur showroom quote ke hisaab se confirm hota hai.\nRate as on: ${formatRateTimestamp(liveRate.fetchedAt)}.`
      : `For ${gramsText}g ${effectivePurity}kt gold jewellery, the rough pre-GST metal value is ${estimateText}.${gstLine}\n\n${purityLine}\nSunaar has 0% making charges on gold jewellery, with no scheme required. This is not a final quote; the final invoice depends on billed weight, purity, GST, product details, and the showroom quote.\nRate as on: ${formatRateTimestamp(liveRate.fetchedAt)}.`,
    0.94,
    true,
    liveSourceDocument(liveRate.sourceUrl)
  );
}

async function goldPurityRateAnswer(entities: PublicEntities) {
  if (entities.purityKt === 24) return manual24ktAnswer(entities);

  const { getSunaarLiveGoldRate } = await import('./liveGoldRateService.js');
  const liveRate = await getSunaarLiveGoldRate();
  const ratePer10g = liveRate ? parseRatePer10g(liveRate.text) : null;
  const purityKt = entities.purityKt ?? 22;
  const availabilityPrefix = isGoldPurityAvailabilityQuestion(entities)
    ? entities.language === 'hinglish'
      ? `Haan, Sunaar par ${purityKt}kt sone ki jewellery available hai.\n\n`
      : `Yes, Sunaar sells ${purityKt}kt gold jewellery.\n\n`
    : '';
  if (!liveRate || liveRate.stale || !ratePer10g) {
    return cannedAnswer(
      entities.language === 'hinglish'
        ? `${availabilityPrefix}${purityKt ?? 'Selected'}kt sone ka adjusted rate tabhi calculate karunga jab latest 22kt website rate confirm ho. Abhi latest rate confirm nahi ho pa raha, isliye purana estimate share nahi karunga. Current rate ke liye Sunaar ko call ya WhatsApp karein: +91 7028970289.`
        : `${availabilityPrefix}I will calculate the adjusted ${purityKt ?? 'selected'}kt gold rate only when the latest 22kt website rate is confirmed. I cannot confirm the latest rate right now, so I will not share an old estimate. For the current rate, please call or WhatsApp Sunaar at +91 7028970289.`,
      0.9,
      true,
      liveRate ? liveSourceDocument(liveRate.sourceUrl) : []
    );
  }

  const adjustedPer10g = Math.round(ratePer10g * (purityKt / 22));
  const adjustedPerGram = Math.round(adjustedPer10g / 10);
  const per10gText = `${formatInr(adjustedPer10g)}/- per 10g`;
  const perGramText = `${formatInr(adjustedPerGram)} per gram`;
  const sourceRateText = `${formatInr(ratePer10g)}/- per 10g`;

  return cannedAnswer(
    entities.language === 'hinglish'
      ? `${availabilityPrefix}${purityKt}kt sone ka rough adjusted rate ${per10gText} (${perGramText}) hai.\n\nYeh Sunaar website ke live 22kt rate ${sourceRateText} se purity ke hisaab se calculate kiya gaya hai. Final product price exact weight, GST, product details, aur showroom quote par depend karta hai. Sunaar par sone ki jewellery par 0% making charges hain.\nRate as on: ${formatRateTimestamp(liveRate.fetchedAt)}.`
      : `${availabilityPrefix}The rough adjusted ${purityKt}kt gold rate is ${per10gText} (${perGramText}).\n\nThis is calculated from Sunaar's live 22kt website rate of ${sourceRateText} by purity. Final product price depends on exact weight, GST, product details, and the showroom quote. Sunaar has 0% making charges on gold jewellery.\nRate as on: ${formatRateTimestamp(liveRate.fetchedAt)}.`,
    0.94,
    true,
    liveSourceDocument(liveRate.sourceUrl)
  );
}

function manual24ktAnswer(entities: PublicEntities): RagAnswer {
  return cannedAnswer(
    entities.language === 'hinglish'
      ? '24kt sone ka rate ya value estimate ke liye manual confirmation zaroori hai. Current confirmation ke liye Sunaar ko call ya WhatsApp karein: +91 7028970289.'
      : '24kt gold rate or value estimate needs manual confirmation. For current confirmation, please call or WhatsApp Sunaar at +91 7028970289.',
    0.94,
    true,
    []
  );
}

function purityEducationAnswer(entities: PublicEntities, language: LanguageMode, contactLine: string) {
  const text = entities.normalized;
  if (/\b14\s*(?:k|kt|ct|karat|carat)|585\b/.test(text)) {
    return language === 'hinglish'
      ? `14kt sone me approx 58.5% gold hota hai; hallmark code 585 hota hai. 14kt usually stronger hota hai, lekin final choice design aur use-case par depend karti hai. ${contactLine}`
      : `14kt gold is approximately 58.5% gold; the hallmark code is 585. It is usually stronger, but the best choice depends on the design and use case. ${contactLine}`;
  }
  if (/\b24\s*(?:k|kt|ct|karat|carat)\b/.test(text)) {
    return language === 'hinglish'
      ? `24kt pure gold hota hai, isliye regular jewellery ke liye soft hota hai. Sunaar 24kt rate/value formula se calculate nahi karta; current 24kt confirmation ke liye showroom/WhatsApp par check karein: +91 7028970289.`
      : `24kt is pure gold, so it is soft for regular jewellery. Sunaar does not calculate 24kt rate/value by formula; please confirm current 24kt details with the showroom/WhatsApp: +91 7028970289.`;
  }
  return language === 'hinglish'
    ? `22kt sone me approx 91.6% gold hota hai (916 hallmark), 18kt me approx 75% gold hota hai (750 hallmark), aur 14kt me approx 58.5% gold hota hai (585 hallmark). 22kt higher-purity traditional jewellery ke liye common hai; 18kt/14kt strength ya stone-setting designs me useful ho sakta hai. Final choice ke liye design showroom par confirm karein.`
    : `22kt gold is approximately 91.6% gold (916 hallmark), 18kt is approximately 75% gold (750 hallmark), and 14kt is approximately 58.5% gold (585 hallmark). 22kt is common for higher-purity traditional jewellery; 18kt/14kt can be useful for strength or stone-setting designs. Please confirm the best choice for your design at the showroom.`;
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
    suggested_questions: [
      'Showroom details',
      'Gold rate / price',
      'Book a showroom visit',
      'Hallmark and HUID jewellery',
      'Exchange policy'
    ],
    lead_capture_required: leadCaptureRequired,
    whatsapp_handoff_available: true
  };
}

function showroomAnswer(entities: PublicEntities, language: LanguageMode) {
  if (/\b(total|kitne|count|number of)\b/.test(entities.normalized) && /\b(showroom|showrooms|store|stores|branch|branches)\b/.test(entities.normalized)) {
    return language === 'hinglish'
      ? `Sunaar ke current verified customer showrooms 5 hain: Chandigarh, NAC Manimajra/Panchkula-side, New Delhi Lajpat Nagar, New Delhi Rajouri Garden, aur New Delhi Pitampura.`
      : `Sunaar currently has 5 verified customer showrooms: Chandigarh, NAC Manimajra/Panchkula-side, New Delhi Lajpat Nagar, New Delhi Rajouri Garden, and New Delhi Pitampura.`;
  }
  if (/\b(biggest|largest|sabse bada|bada)\b/.test(entities.normalized) && /\b(showroom|showrooms|store|stores|branch|branches)\b/.test(entities.normalized)) {
    return language === 'hinglish'
      ? `Kaunsa Sunaar showroom sabse bada hai, yeh verified public data me confirm nahi hai. Current visit ke liye aap city/area bata dein; main verified showroom address aur phone share kar dunga.`
      : `The biggest Sunaar showroom is not confirmed in the verified public data. Share your city/area and I can share the verified showroom address and phone number.`;
  }
  if (entities.branch) return formatBranch(showroomData[entities.branch], language);

  if (entities.city === 'delhi') {
    return language === 'hinglish'
      ? `Delhi me Sunaar ke verified showrooms yeh hain:\n\n${formatBranchList(['lajpat', 'rajouri', 'pitampura'])}\n\nAap area ya pincode bata dein to main closest practical option suggest kar dunga.`
      : `Here are Sunaar's verified Delhi showrooms:\n\n${formatBranchList(['lajpat', 'rajouri', 'pitampura'])}\n\nShare your area or pincode and I will suggest the closest practical option.`;
  }
  if (entities.city === 'panchkula') return formatBranch(showroomData.manimajra, language, true);
  if (entities.city === 'mohali') {
    return language === 'hinglish'
      ? `Mohali Sunaar ka head office side hai; customer showroom ke roop me Mohali branch current verified showroom list me nahi hai. Customer visit ke liye practical options yeh hain:\n\n1. ${showroomData.chandigarh.name}\nAddress: ${showroomData.chandigarh.address}\nPhone: ${showroomData.chandigarh.phone}\n\n2. NAC Manimajra showroom (Panchkula-side option)\nAddress: ${showroomData.manimajra.address}\nPhone: ${showroomData.manimajra.phone}\n\nVisit se pehle call/WhatsApp kar lein: +91 7028970289.`
      : `Mohali is the Sunaar head-office side; a Mohali branch is not currently listed as a verified customer showroom. For customer visits, these are the practical options:\n\n${formatBranchList(['chandigarh', 'manimajra'])}\n\nPlease call/WhatsApp +91 7028970289 before visiting.`;
  }
  if (entities.city === 'noida') {
    return language === 'hinglish'
      ? 'Noida me Sunaar ka verified showroom currently listed nahi hai. NCR ke liye Delhi showroom options available hain: Lajpat Nagar, Rajouri Garden, aur Pitampura. Aap apna pincode/area bhej dein, main best option suggest kar dunga. Current details ke liye call/WhatsApp: +91 7028970289.'
      : 'Sunaar does not currently list a verified Noida showroom. For NCR, Delhi showroom options are available: Lajpat Nagar, Rajouri Garden, and Pitampura. Share your pincode/area and I will suggest the best option. For current details, call/WhatsApp: +91 7028970289.';
  }
  if (entities.city === 'gurgaon') {
    return language === 'hinglish'
      ? 'Gurgaon/Gurugram me Sunaar ka verified showroom currently listed nahi hai. NCR ke liye practical Delhi options hain: Rajouri Garden, Lajpat Nagar, aur Pitampura. Aap pincode/area bhej dein, main closest practical option suggest kar dunga. Current details ke liye call/WhatsApp: +91 7028970289.'
      : 'Sunaar does not currently list a verified Gurgaon/Gurugram showroom. Practical NCR options are Rajouri Garden, Lajpat Nagar, and Pitampura. Share your pincode/area and I will suggest the closest practical option. For current details, call/WhatsApp: +91 7028970289.';
  }
  if (isOutOfNetworkCity(entities.city)) {
    const cityLabel = cityLabelFor(entities.city);
    return language === 'hinglish'
      ? outOfNetworkCityAnswer(cityLabel, entities.city, 'hinglish')
      : outOfNetworkCityAnswer(cityLabel, entities.city, 'english');
  }
  return language === 'hinglish'
    ? `Sunaar ke verified showrooms yeh hain:\n\n${formatBranchList(['chandigarh', 'manimajra', 'lajpat', 'rajouri', 'pitampura'])}`
    : `Here are Sunaar's verified showrooms:\n\n${formatBranchList(['chandigarh', 'manimajra', 'lajpat', 'rajouri', 'pitampura'])}`;
}

function showroomTimingAnswer(entities: PublicEntities, language: LanguageMode) {
  const timings: Record<BranchKey, string> = {
    chandigarh: '10:00 AM to 8:00 PM',
    manimajra: '10:00 AM to 8:00 PM',
    lajpat: '10:30 AM to 8:30 PM',
    rajouri: '10:30 AM to 8:30 PM',
    pitampura: '10:30 AM to 8:30 PM'
  };
  const branch = entities.branch ?? (entities.city === 'panchkula' ? 'manimajra' : null);
  if (branch) {
    const label = branch === 'manimajra' && entities.city === 'panchkula'
      ? 'NAC Manimajra showroom (Panchkula-side option)'
      : showroomData[branch].name;
    return language === 'hinglish'
      ? `${label}: ${timings[branch]}.\n\nSunday/holiday timing confirm karne ke liye call/WhatsApp karein: +91 7028970289.`
      : `${label}: ${timings[branch]}.\n\nPlease call/WhatsApp +91 7028970289 to confirm Sunday or holiday timings.`;
  }
  return language === 'hinglish'
    ? 'Sunaar showroom timings:\n\n1. Chandigarh: 10:30 AM to 8:15 PM\n2. NAC Manimajra: 10:30 AM to 8:15 PM\n3. New Delhi Lajpat Nagar: 10:45 AM to 8:30 PM\n4. New Delhi Pitampura: 10:45 AM to 8:30 PM\n5. New Delhi Rajouri Garden: 10:45 AM to 8:30 PM\n\nSunday/holiday timing confirm karne ke liye call/WhatsApp karein: +91 7028970289.'
    : 'Sunaar showroom timings:\n\n1. Chandigarh: 10:30 AM to 8:15 PM\n2. NAC Manimajra: 10:30 AM to 8:15 PM\n3. New Delhi Lajpat Nagar: 10:45 AM to 8:30 PM\n4. New Delhi Pitampura: 10:45 AM to 8:30 PM\n5. New Delhi Rajouri Garden: 10:45 AM to 8:30 PM\n\nPlease call/WhatsApp +91 7028970289 to confirm Sunday or holiday timings.';
}

function showroomDirectionsAnswer(entities: PublicEntities, language: LanguageMode) {
  const branch = resolveDirectionBranch(entities);
  if (!branch) {
    return language === 'hinglish'
      ? 'Route/directions ke liye showroom ya area bata dijiye: Chandigarh, NAC Manimajra/Panchkula, Lajpat Nagar, Rajouri Garden, ya Pitampura.'
      : 'Please share the showroom or area for directions: Chandigarh, NAC Manimajra/Panchkula, Lajpat Nagar, Rajouri Garden, or Pitampura.';
  }

  const data = showroomData[branch];
  const mapsQuery = `Sunaar, ${data.address}, ${data.cityLabel}`;
  return language === 'hinglish'
    ? `${data.name}\nAddress: ${data.address}\nPhone: ${data.phone}\n\nDirections ke liye Google Maps par search karein: "${mapsQuery}" - ya call/WhatsApp karein: +91 7028970289.`
    : `${data.name}\nAddress: ${data.address}\nPhone: ${data.phone}\n\nFor directions, search on Google Maps: "${mapsQuery}" - or call/WhatsApp: +91 7028970289.`;
}

function resolveDirectionBranch(entities: PublicEntities): BranchKey | null {
  if (entities.branch) return entities.branch;
  if (entities.city === 'panchkula') return 'manimajra';
  if (entities.city === 'mohali') return 'chandigarh';
  if (entities.city === 'delhi') return null;
  if (entities.city === 'noida' || entities.city === 'gurgaon') return null;
  return null;
}

function isOutOfNetworkCity(city: CityKey | null) {
  return city !== null && !['delhi', 'panchkula', 'mohali', 'noida', 'gurgaon'].includes(city);
}

function isNearbyNorthCity(city: CityKey | null) {
  return city !== null && ['zirakpur', 'kharar', 'ambala', 'patiala', 'jalandhar', 'ludhiana', 'amritsar', 'bathinda', 'karnal', 'sonipat', 'hisar', 'rohtak', 'shimla'].includes(city);
}

function outOfNetworkCityAnswer(cityLabel: string, city: CityKey | null, language: LanguageMode) {
  const nearby = isNearbyNorthCity(city);
  if (language === 'hinglish') {
    return nearby
      ? `${cityLabel} me Sunaar ka showroom nahi hai. Aap apna area ya pincode bhej dijiye; main current network me nearest practical showroom suggest kar dunga. Aapke side ke liye usual options Chandigarh showroom aur NAC Manimajra/Panchkula-side showroom hain. Visit se pehle call/WhatsApp kar lein: +91 7028970289.`
      : `${cityLabel} me Sunaar ka showroom nahi hai. Aap apna area ya pincode bhej dijiye; main current network me nearest practical showroom suggest kar dunga. Abhi Sunaar sirf Chandigarh, NAC Manimajra/Panchkula-side, aur Delhi showrooms (Lajpat Nagar, Rajouri Garden, Pitampura) me listed hai.`;
  }
  return nearby
    ? `Sunaar does not have a showroom in ${cityLabel}. Please share your area or pincode and I will suggest the nearest practical showroom in the current Sunaar network. For your side, the usual options are Chandigarh showroom and NAC Manimajra/Panchkula-side showroom. Please call/WhatsApp +91 7028970289 before visiting.`
    : `Sunaar does not have a showroom in ${cityLabel}. Please share your area or pincode and I will suggest the nearest practical showroom in the current Sunaar network. Sunaar is currently listed only in Chandigarh, NAC Manimajra/Panchkula-side, and Delhi showrooms (Lajpat Nagar, Rajouri Garden, Pitampura).`;
}

function cityLabelFor(city: CityKey | null) {
  const labels: Partial<Record<CityKey, string>> = {
    bathinda: 'Bathinda',
    indore: 'Indore',
    faridabad: 'Faridabad',
    hisar: 'Hisar',
    karnal: 'Karnal',
    sonipat: 'Sonipat',
    ambala: 'Ambala',
    patiala: 'Patiala',
    jalandhar: 'Jalandhar',
    dehradun: 'Dehradun',
    shimla: 'Shimla',
    kolkata: 'Kolkata',
    zirakpur: 'Zirakpur',
    kharar: 'Kharar',
    rohtak: 'Rohtak',
    meerut: 'Meerut',
    ludhiana: 'Ludhiana',
    amritsar: 'Amritsar',
    mumbai: 'Mumbai',
    bangalore: 'Bangalore',
    jaipur: 'Jaipur',
    hyderabad: 'Hyderabad'
  };
  return city ? (labels[city] ?? city) : 'is city';
}

function pincodeOrNearestAnswer(entities: PublicEntities, contactLine: string, language: LanguageMode) {
  if (!entities.pincode) {
    return language === 'hinglish'
      ? `Aap apna city, area, ya pincode bata dijiye. Main current Sunaar showroom network me se best available option suggest kar dunga. ${contactLine}`
      : `Please share your city, area, or pincode. I will suggest the best available option from Sunaar's current showroom network. ${contactLine}`;
  }

  const exact = exactPincodeBranch(entities.pincode);
  if (exact) {
    return language === 'hinglish'
      ? `${entities.pincode} ke liye closest verified Sunaar showroom:\n\n${formatBranch(showroomData[exact], language)}`
      : `Closest verified Sunaar showroom for ${entities.pincode}:\n\n${formatBranch(showroomData[exact], language)}`;
  }

  const options: BranchKey[] = isNorthPincode(entities.pincode) ? ['chandigarh', 'manimajra'] : ['lajpat', 'rajouri', 'pitampura'];
  const localNote =
    options[0] === 'lajpat'
      ? language === 'hinglish'
        ? '\n\nAapke area me Sunaar ka local showroom listed nahi hai; isliye current network ke best available options share kiye gaye hain.'
        : '\n\nA local Sunaar showroom is not listed for your area, so the best available options from the current network are shared.'
      : '';
  return language === 'hinglish'
    ? `${entities.pincode} ke basis par Sunaar ke suggested showroom options yeh hain:\n\n${formatBranchList(options)}${localNote}`
    : `Based on ${entities.pincode}, these are the suggested Sunaar showroom options:\n\n${formatBranchList(options)}${localNote}`;
}

function collectionAnswer(entities: PublicEntities, language: LanguageMode) {
  const text = entities.normalized;
  if (/\b(daily wear|daily use|regular wear|office wear|roz|rozana|pehnne|pehne|wear everyday|everyday wear)\b/.test(text)) {
    return language === 'hinglish'
      ? 'Daily wear jewellery ke liye Sunaar website par Daily Bling collection listed hai. Exact design, size, stock, aur current price showroom/WhatsApp par confirm karna best rahega: +91 7028970289.'
      : 'For daily wear jewellery, Sunaar lists the Daily Bling collection. For exact design, size, stock, and current price, please confirm with the showroom or WhatsApp: +91 7028970289.';
  }
  if (/\b(wedding|shaadi|shadi|bridal|bride)\b/.test(text)) {
    return language === 'hinglish'
      ? 'Wedding/bridal jewellery ke liye Sunaar website par Bridal Edit, Kundan Glory, Diamond Love, aur Mangalam jaise collections listed hain. Exact design, size, stock, aur price ke liye showroom ya WhatsApp par photo/category share karein: +91 7028970289.'
      : 'For wedding/bridal jewellery, Sunaar lists collections such as Bridal Edit, Kundan Glory, Diamond Love, and Mangalam. For exact design, size, stock, and price, please share the photo/category with the showroom or WhatsApp: +91 7028970289.';
  }
  if (/\b(men|gents|kada)\b/.test(text)) {
    return language === 'hinglish'
      ? "Men's jewellery ke liye Sunaar website par Luxe Gents collection listed hai. Exact kada/chain/ring design, availability, aur price ke liye showroom ya WhatsApp par confirm karein: +91 7028970289."
      : "For men's jewellery, Sunaar lists the Luxe Gents collection. For exact kada/chain/ring design, availability, and price, please confirm with the showroom or WhatsApp: +91 7028970289.";
  }
  return language === 'hinglish'
    ? 'Sunaar website par collections me Turkish Treasure, Mohini, Luxe Gents, Mangalam, Bridal Edit, Diamond Love, Kundan Glory, aur Daily Bling listed hain. Exact design/stock/price daily change ho sakte hain; current details ke liye WhatsApp karein: +91 7028970289.'
    : 'Sunaar lists collections including Turkish Treasure, Mohini, Luxe Gents, Mangalam, Bridal Edit, Diamond Love, Kundan Glory, and Daily Bling. Exact design/stock/price can change, so please WhatsApp for current details: +91 7028970289.';
}

function exchangeAnswer(entities: PublicEntities, language: LanguageMode) {
  const text = entities.normalized;
  const isDiamondExchange = entities.metal === 'diamond' || /\b(diamond|diamonds|heera|heere)\b/.test(text);
  if (isDiamondExchange) {
    return language === 'hinglish'
      ? 'Diamond jewellery exchange ke liye original invoice aur IGI certificate zaroor saath le aayein. Manual ke hisaab se har diamond piece IGI certificate ke saath aata hai; exchange/return ke time certificate missing ho to SEP ke according extra 10% deduction apply hota hai. Diamond valuation me diamond value 100% returned, gold today ke rate par, making 50% returned, aur GST fully deducted hota hai. Final confirmation showroom par jewellery check karke milegi: +91 7028970289.'
      : 'For diamond jewellery exchange, please carry the original invoice and IGI certificate. As per the manual, every diamond piece comes with an IGI certificate; if the certificate is missing during exchange/return, an extra 10% deduction applies under SEP. In diamond valuation, diamond value is returned 100%, gold is calculated at today\'s rate, making is returned 50%, and GST is fully deducted. Final confirmation is done at the showroom after checking the jewellery: +91 7028970289.';
  }
  const isSunaarPurchase = /\b(sunaar|invoice|bill|bought|buy|purchased|purchase|khareeda|kharida|liya|li hai|from sunaar|sunaar se)\b/.test(text);
  if (isSunaarPurchase) {
    return language === 'hinglish'
      ? 'Haan, Sunaar se khareedi jewellery exchange/evaluation ke liye showroom par check ho sakti hai. Original bill/invoice aur certificate saath le aayein. Manual ke hisaab se GRN invoice se 7 days ke andar original invoice value par ZERO deductions hota hai; 7 days ke baad SEP me original invoice/certificate required hote hain. Plain gold me exchange 3% aur refund 5% deduction rule apply hota hai. Final confirmation jewellery check karke showroom par milegi: +91 7028970289.'
      : 'Yes, jewellery purchased from Sunaar can be checked for exchange/evaluation at the showroom. Please carry the original bill/invoice and certificate. As per the manual, GRN within 7 days from invoice has ZERO deductions on original invoice value; after 7 days, SEP requires the original invoice/certificate. For plain gold, exchange has a 3% deduction and refund has a 5% deduction. Final confirmation is done at the showroom after checking the jewellery: +91 7028970289.';
  }
  return language === 'hinglish'
    ? 'Purana sona exchange/evaluation customer ke saamne hota hai: consent letter, melting, certified Karatmeter par purity test, purity ke hisaab se rate, aur value = Weight x rate. Manual ke hisaab se 100% value with ZERO deductions milti hai. Ye value sirf new purchase ke against use hoti hai; cash payout nahi hota. Showroom par jewellery le aayein ya pehle WhatsApp/call par details share karein: +91 7028970289.'
    : 'Old-gold exchange is done in front of the customer: consent letter, melting, purity test on a certified Karatmeter, rate by purity, and value = Weight x rate. As per the manual, 100% value with ZERO deductions is given. The value is used against a new purchase only; cash payout is not available. Please bring the jewellery to the showroom or share details first on WhatsApp/call: +91 7028970289.';
}

function formatBranch(branch: typeof showroomData[BranchKey], language: LanguageMode, panchkulaSide = false) {
  const heading =
    language === 'hinglish'
      ? panchkulaSide
        ? 'Panchkula side ke liye Sunaar ka verified customer showroom option:'
        : 'Yeh verified Sunaar showroom detail hai:'
      : panchkulaSide
        ? "For the Panchkula side, Sunaar's verified customer showroom option is:"
        : 'Here is the verified Sunaar showroom detail:';
  return `${heading}\n\n${branch.name}\nAddress: ${branch.address}\nPhone: ${branch.phone}`;
}

function formatBranchList(branches: BranchKey[]) {
  return branches
    .map((key, index) => {
      const branch = showroomData[key];
      return `${index + 1}. ${branch.name}\nAddress: ${branch.address}\nPhone: ${branch.phone}`;
    })
    .join('\n\n');
}

function exactPincodeBranch(pincode: string): BranchKey | null {
  const exact: Record<string, BranchKey> = {
    '160022': 'chandigarh',
    '160101': 'manimajra',
    '134109': 'manimajra',
    '110024': 'lajpat',
    '110027': 'rajouri',
    '110034': 'pitampura'
  };
  return exact[pincode] ?? null;
}

function isNorthPincode(pincode: string) {
  return /^(13|14|16)/.test(pincode);
}

function normalizeIndicInput(text: string) {
  let value = text.normalize('NFC');
  const digitMap: Record<string, string> = {
    '०': '0',
    '१': '1',
    '२': '2',
    '३': '3',
    '४': '4',
    '५': '5',
    '६': '6',
    '७': '7',
    '८': '8',
    '९': '9',
    'à¥¦': '0',
    'à¥§': '1',
    'à¥¨': '2',
    'à¥©': '3',
    'à¥ª': '4',
    'à¥«': '5',
    'à¥¬': '6',
    'à¥­': '7',
    'à¥®': '8',
    'à¥¯': '9'
  };
  for (const [source, target] of Object.entries(digitMap)) {
    value = value.split(source).join(target);
  }

  value = value
    .replace(/चंडीगढ़|चंडीगढ़|चण्डीगढ़|चण्डीगढ़/g, ' chandigarh ')
    .replace(/मनीमाजरा|मनिमाजरा/g, ' manimajra ')
    .replace(/लाजपत(?:\s+नगर)?/g, ' lajpat nagar ')
    .replace(/रजौरी(?:\s+गार्डन)?|राजौरी(?:\s+गार्डन)?/g, ' rajouri garden ')
    .replace(/पीतमपुरा|पितमपुरा/g, ' pitampura ')
    .replace(/पंचकूला/g, ' panchkula ')
    .replace(/मोहाली/g, ' mohali ')
    .replace(/कैसे\s+पहुँचे|कैसे\s+पहुंचे|कैसे\s+पहुचे|कैसे\s+पहुचें/g, ' kaise pahunche ');

  value = value
    .replace(/कितने/g, ' kitne ')
    .replace(/बजे/g, ' baje ')
    .replace(/खुलती/g, ' khulti ')
    .replace(/चंडीगढ़|चण्डीगढ़/g, ' chandigarh ')
    .replace(/में/g, ' me ')
    .replace(/कहाँ/g, ' kaha ')
    .replace(/आपके/g, ' aapke ')
    .replace(/पास/g, ' paas ')
    .replace(/ज्वेलरी/g, ' jewellery ');

  const replacements: Array<[RegExp, string]> = [
    [/\u0938\u094b\u0928\u0947/g, ' sone '],
    [/\u0938\u094b\u0928\u093e/g, ' sona '],
    [/\u0928\u092f\u093e/g, ' naya '],
    [/\u0915\u093f\u0938\u094d\u0924/g, ' kist '],
    [/\u0935\u093f\u0915\u0932\u094d\u092a/g, ' option '],
    [/\u092e\u093f\u0932\u0924\u093e|\u092e\u093f\u0932\u0924\u0940|\u092e\u093f\u0932\u0924\u0947/g, ' milta '],
    [/\u0915\u093f\u091f\u0940/g, ' kitty '],
    [/\u0938\u094d\u0915\u0940\u092e/g, ' scheme '],
    [/\u092e\u0939\u0940\u0928\u0947|\u092e\u0939\u0940\u0928\u093e/g, ' mahine '],
    [/\u091c\u092e\u093e/g, ' jama '],
    [/\u0932\u0915\u0940/g, ' lucky '],
    [/\u0921\u094d\u0930\u0949|\u0921\u094d\u0930\u093e/g, ' draw '],
    [/\u0915\u093e\u092e/g, ' kaam '],
    [/\u0915\u0930\u0924\u093e|\u0915\u0930\u0924\u0947|\u0915\u0930\u0924\u0940/g, ' karta '],
    [/\u092a\u0948\u0938\u093e/g, ' paisa '],
    [/\u0935\u093e\u092a\u0938/g, ' wapas '],
    [/\u0932\u0949\u092f\u0932\u094d\u091f\u0940/g, ' loyalty '],
    [/\u092a\u0949\u0907\u0902\u091f\u094d\u0938|\u092a\u0949\u0907\u0902\u091f/g, ' points '],
    [/\u0907\u0938\u094d\u0924\u0947\u092e\u093e\u0932/g, ' use '],
    [/\u0928\u0902\u092c\u0930/g, ' number '],
    [/\u092c\u0926\u0932\u0928\u0947|\u092c\u0926\u0932/g, ' change '],
    [/\u0939\u094b\u0917\u093e/g, ' hoga '],
    [/\u0915\u0938\u094d\u091f\u092e\u0930/g, ' customer '],
    [/\u0915\u0938\u094d\u091f\u092e/g, ' custom '],
    [/\u0911\u0930\u094d\u0921\u0930|\u0906\u0930\u094d\u0921\u0930/g, ' order '],
    [/\u0905\u092a\u0928\u093e/g, ' apna '],
    [/\u092c\u0928\u0935\u093e/g, ' banwa '],
    [/\u0926\u093f\u0928/g, ' din '],
    [/\u0911\u0928\u0932\u093e\u0907\u0928|\u0906\u0928\u0932\u093e\u0907\u0928/g, ' online '],
    [/\u0905\u0902\u0926\u0930/g, ' andar '],
    [/\u092c\u093e\u0926/g, ' baad '],
    [/\u0915\u0930\u0928\u0947|\u0915\u0930\u0942\u0901|\u0915\u0930\u0941\u0902/g, ' karne '],
    [/\u0915\u091f\u094c\u0924\u0940/g, ' deduction '],
    [/\u0915\u091f\u0947\u0917\u093e/g, ' katega '],
    [/\u092c\u093f\u0928\u093e/g, ' bina '],
    [/\u0938\u0930\u094d\u091f\u093f\u092b\u093f\u0915\u0947\u091f/g, ' certificate '],
    [/\u092a\u0941\u0930\u093e\u0928\u0947/g, ' purane '],
    [/\u0917\u0939\u0928\u094b\u0902/g, ' gehne '],
    [/\u0935\u0948\u0932\u094d\u092f\u0942/g, ' value '],
    [/\u0928\u093f\u0915\u0932\u0924\u0940/g, ' nikalti '],
    [/\u0915\u0948\u0936/g, ' cash '],
    [/\u0936\u093f\u0915\u093e\u092f\u0924/g, ' shikayat '],
    [/\u0915\u0947\u092f\u0930/g, ' care '],
    [/\u092a\u0947\u092e\u0947\u0902\u091f/g, ' payment '],
    [/\u0924\u0930\u0940\u0915\u0947/g, ' modes '],
    [/\u0938\u094d\u0935\u0940\u0915\u093e\u0930/g, ' accept '],
    [/\u0932\u0947\u0924\u0947/g, ' lete '],
    [/\u0939\u0949\u0932\u092e\u093e\u0930\u094d\u0915/g, ' hallmark '],
    [/\u0935\u0947\u0930\u093f\u092b\u093e\u0908/g, ' verify '],
    [/\u091a\u0947\u0915/g, ' check '],
    [/\u0915\u0948\u0930\u0947\u091f/g, ' carat '],
    [/\u0926\u0947\u0924\u0947/g, ' dete '],
    [/\u0938\u093e\u0925/g, ' saath '],
    [/\u0915\u094c\u0928/g, ' kaun '],
    [/\u091b\u0942\u091f/g, ' discount '],
    [/\u0938\u092e\u092f/g, ' timing '],
    [/\u0915\u092c/g, ' kab '],
    [/\u0916\u0941\u0932\u0924\u093e/g, ' khulta '],
    [/\u090f\u0902\u091f\u0940\u0915/g, ' antique '],
    [/\u0915\u0941\u0902\u0926\u0928/g, ' kundan '],
    [/\u0938\u094d\u091f\u094b\u0928/g, ' stone '],
    [/\u092c\u0947\u091a\u0924\u0947/g, ' bechte '],
    [/\u0915\u0932\u0947\u0915\u094d\u0936\u0928/g, ' collection '],
    [/\u0921\u093f\u091c\u093e\u0907\u0928|\u0921\u093f\u091c\u093c\u093e\u0907\u0928/g, ' design '],
    [/\u0926\u093f\u0916\u093e\u0913/g, ' dikhao '],
    [/\u092a\u094d\u0932\u0948\u091f\u093f\u0928\u092e/g, ' platinum '],
    [/\u091a\u093e\u0902\u0926\u0940|\u091a\u093e\u0901\u0926\u0940/g, ' chandi '],
    [/\u0938\u092b\u0947\u0926|\u0938\u092b\u093c\u0947\u0926/g, ' safed '],
    [/\u092a\u0941\u0930\u093e\u0928\u093e|\u092a\u0941\u0930\u093e\u0928\u0947/g, ' purana '],
    [/\u090f\u0915\u094d\u0938\u091a\u0947\u0902\u091c/g, ' exchange '],
    [/\u092c\u0926\u0932\u0928\u093e|\u092c\u0926\u0932/g, ' badalna '],
    [/सोने/g, ' sone '],
    [/सोना/g, ' sona '],
    [/रेट/g, ' rate '],
    [/भाव/g, ' bhav '],
    [/क्या/g, ' kya '],
    [/है/g, ' hai '],
    [/आज/g, ' aaj '],
    [/चाँदी|चांदी/g, ' chandi '],
    [/हीरे/g, ' heere '],
    [/हीरा/g, ' heera '],
    [/अंगूठी/g, ' ring '],
    [/दाम/g, ' daam '],
    [/मिलती/g, ' milti '],
    [/दुकान/g, ' dukaan '],
    [/कहाँ|कहा/g, ' kaha '],
    [/मेकिंग/g, ' making '],
    [/चार्ज/g, ' charge '],
    [/कितना/g, ' kitna '],
    [/ग्राम/g, ' gram '],
    [/चेन/g, ' chain '],
    [/कीमत/g, ' keemat '],
    [/की/g, ' ki '],
    [/का/g, ' ka '],
    [/बताओ/g, ' batao '],
    [/जल्दी/g, ' jaldi '],
    [/à¤¸à¥‹à¤¨à¥‡/g, ' sone '],
    [/à¤¸à¥‹à¤¨à¤¾/g, ' sona '],
    [/à¤°à¥‡à¤Ÿ/g, ' rate '],
    [/à¤­à¤¾à¤µ/g, ' bhav '],
    [/à¤•à¥à¤¯à¤¾/g, ' kya '],
    [/à¤¹à¥ˆ/g, ' hai '],
    [/à¤†à¤œ/g, ' aaj '],
    [/à¤šà¤¾à¤‚à¤¦à¥€/g, ' chandi '],
    [/à¤¹à¥€à¤°à¥‡/g, ' heere '],
    [/à¤¹à¥€à¤°à¤¾/g, ' heera '],
    [/आपके/g, ' aapke '],
    [/पास/g, ' paas '],
    [/ज्वेलरी/g, ' jewellery '],
    [/à¤…à¤‚à¤—à¥‚à¤ à¥€/g, ' ring '],
    [/à¤¦à¤¾à¤®/g, ' daam '],
    [/à¤®à¤¿à¤²à¤¤à¥€/g, ' milti '],
    [/à¤¦à¥à¤•à¤¾à¤¨/g, ' dukaan '],
    [/à¤•à¤¹à¤¾à¤/g, ' kaha '],
    [/à¤®à¥‡à¤•à¤¿à¤‚à¤—/g, ' making '],
    [/à¤šà¤¾à¤°à¥à¤œ/g, ' charge '],
    [/à¤•à¤¿à¤¤à¤¨à¥‡/g, ' kitne '],
    [/à¤•à¤¿à¤¤à¤¨à¤¾/g, ' kitna '],
    [/à¤¬à¤œà¥‡/g, ' baje '],
    [/à¤–à¥à¤²à¤¤à¥€/g, ' khulti '],
    [/à¤šà¤‚à¤¡à¥€à¤—à¤¢à¤¼|à¤šà¤‚à¤¡à¥€à¤—à¥|à¤šà¤£à¥à¤¡à¥€à¤—à¤¢à¤¼|à¤šà¤£à¥à¤¡à¥€à¤—à¥/g, ' chandigarh '],
    [/à¤—à¥à¤°à¤¾à¤®/g, ' gram '],
    [/à¤šà¥‡à¤¨/g, ' chain '],
    [/à¤¹à¤¾à¤°/g, ' necklace '],
    [/à¤œà¥à¤µà¥‡à¤²à¤°à¥€/g, ' jewellery '],
    [/à¤ªà¤¾à¤¸/g, ' paas '],
    [/à¤•à¥€à¤®à¤¤/g, ' keemat '],
    [/à¤•à¥€/g, ' ki '],
    [/à¤•à¤¾/g, ' ka '],
    [/à¤¬à¤¤à¤¾à¤“/g, ' batao '],
    [/à¤œà¤²à¥à¤¦à¥€/g, ' jaldi ']
  ];

  for (const [source, target] of replacements) {
    value = value.replace(source, target);
  }
  return normalizeCompactInput(value);
}

function normalizeCompactInput(text: string) {
  let value = text;
  value = value.replace(/(\d+(?:\.\d+)?)(?=(?:grams|gram|grms|grm|gm|g))/gi, '$1 ');
  value = value.replace(/\b(gram|grams|gm|grm|grms|g)(?=\d)/gi, '$1 ');
  value = value.replace(/\b(14|18|22|24)(kt|k|ct|karat|carat)(?=[a-z])/gi, '$1$2 ');
  value = value.replace(/\b(14|18|22|24)(kt|k|ct|karat|carat)\b/gi, '$1$2');

  const compactTerms = [
    'mangalsutra',
    'bracelet',
    'earrings',
    'earring',
    'necklace',
    'pendant',
    'bangle',
    'bangles',
    'chain',
    'ring',
    'kada',
    'bali',
    'chudi',
    'haar',
    'choker',
    'kangan',
    'tops',
    'studs',
    'jhumka',
    'jhumke',
    'nosepin',
    'anklet',
    'payal',
    'locket',
    'price',
    'amount',
    'estimate',
    'approx',
    'rate'
  ];
  for (const term of compactTerms) {
    value = value.replace(new RegExp(`\\b(${term})(?=[a-z0-9])`, 'gi'), '$1 ');
  }
  return value;
}

function normalize(text: string) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .map((term) => aliases[term] ?? term)
    .join(' ');
}

function detectLanguage(text: string): LanguageMode {
  if (/[^\u0000-\u007f]/.test(text)) return 'hinglish';
  const lower = text.toLowerCase();
  const hinglishWords = /\b(kya|hai|hain|ho|ka|ki|ke|kis|kaunsa|muj|mujhe|tum|tumhe|aap|apna|batao|btao|dikhao|kaha|kahan|kab|kaise|kitna|kitni|kitne|padega|padegi|pdega|pdegi|milega|milegi|milenge|karte|karte ho|karu|karein|karna|karoge|verify karoge|accept karte|chahiye|chahie|aaj|bhav|daam|sona|sone|chandi|purana|gehne|shaadi|anguthi|paas|pass|namaste|namastey|namste|namaskar|shukriya|dhanyavaad|dhanyavad|theek|thik|acha|achha|zaroori|kist|kisht|par|ya|options)\b/;
  return hinglishWords.test(lower) ? 'hinglish' : 'english';
}

function parsePincode(text: string) {
  const match = text.match(/\b([1-9][0-9]{5})\b/);
  return match?.[1] ?? null;
}

function parseGrams(text: string) {
  const normalized = text.toLowerCase();
  const tolaWeight = parseTolaWeightGrams(normalized);
  if (tolaWeight) return tolaWeight;

  const wordWeight = parseWordWeightGrams(normalized);
  if (wordWeight) return wordWeight;

  const values = [
    ...[...normalized.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:g|gm|gram|grams|grm|grms)\b/g)].map((match) => Number(match[1]))
  ].filter((value) => Number.isFinite(value) && value > 0 && value <= 1000);

  if (!values.length) return null;
  const shouldSum = values.length > 1 && /\b(aur|and|plus|milake|mila ke|total|together|combined)\b/.test(normalized);
  const value = shouldSum ? values.reduce((sum, current) => sum + current, 0) : values[0];
  return Number.isFinite(value) && value > 0 && value <= 1000 ? value : null;
}

function parsePurityKt(text: string) {
  const match = text.match(/\b(14|18|22|24)\s*(?:k|kt|ct|karat|carat)\b/);
  if (match) return Number(match[1]);
  if (/\b(pure gold|pure sona|khara sona|999|999 gold)\b/.test(text)) return 24;
  if (/\b916\b(?!\s*(?:g|gm|gram|grams|grm|grms)\b)/.test(text)) return 22;
  if (/\b750\b(?!\s*(?:g|gm|gram|grams|grm|grms)\b)/.test(text)) return 18;
  if (/\b585\b(?!\s*(?:g|gm|gram|grams|grm|grms)\b)/.test(text)) return 14;
  return null;
}

function parseWordWeightGrams(text: string) {
  const twoAndQuarter = text.match(/\b(?:sava|sawa)\s+(\d+(?:\.\d+)?)\s*(?:g|gm|gram|grams|grm|grms)?\b/);
  if (twoAndQuarter) {
    const value = Number(twoAndQuarter[1]) + 0.25;
    return Number.isFinite(value) && value > 0 && value <= 1000 ? value : null;
  }
  if (/\b(dedh| डेढ़)\s*(?:g|gm|gram|grams|grm|grms)?\b/.test(text)) return 1.5;
  if (/\b(half|aadha|adha)\s*(?:g|gm|gram|grams|grm|grms)?\b/.test(text)) return 0.5;
  return null;
}

const TOLA_GRAMS = 10;

function parseTolaWeightGrams(text: string) {
  const values: number[] = [];

  for (const match of text.matchAll(/\b(\d+(?:\.\d+)?)\s*tola\b/g)) {
    values.push(Number(match[1]) * TOLA_GRAMS);
  }

  for (const match of text.matchAll(/\b((?:paune|sava|sawa)\s+(?:ek|do|teen|chaar|char|paanch|panch|das|dus|\d+(?:\.\d+)?)|aadha|adha|half|paune|sava|sawa|dedh|dhai|ek|do|teen|chaar|char|paanch|panch|das|dus)\s+tola\b/g)) {
    const count = parseTolaCount(match[1]);
    if (count) values.push(count * TOLA_GRAMS);
  }

  const filtered = values.filter((value) => Number.isFinite(value) && value > 0 && value <= 1000);
  if (!filtered.length) return null;

  const shouldSum = filtered.length > 1 && /\b(aur|and|plus|milake|mila ke|total|together|combined)\b/.test(text);
  const grams = shouldSum ? filtered.reduce((sum, current) => sum + current, 0) : filtered[0];
  return Number.isFinite(grams) && grams > 0 && grams <= 1000 ? roundGrams(grams) : null;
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

function detectMetal(text: string): PublicEntities['metal'] {
  if (/\b(white gold|whitegold|white gold|whitegold|safed sona|safed gold|white gold|whitegold)\b/.test(text)) return 'white_gold';
  if (/\b(platinum|platinum gold)\b/.test(text)) return 'platinum';
  if (/\b(silver|chandi|chaandi)\b/.test(text)) return 'silver';
  if (/\b(diamond|diamonds|heera|heere)\b/.test(text)) return 'diamond';
  if (/\b(gold|sona|sone|pure gold|pure sona|khara sona|916|750|585|999|22k|22kt|22ct|18k|18kt|18ct|14k|14kt|14ct|24k|24kt|24ct|22 karat|24 karat|24karat|chain|ring|bracelet|bangle|bangles|kada|bali|chudi|haar|necklace|pendant|earring|earrings|mangalsutra|tops|studs|jhumka|jhumke|nosepin|anklet|payal|locket|choker|kangan|jewellery|jewelry)\b/.test(text)) return 'gold';
  return null;
}

function detectItem(text: string) {
  const match = text.match(/\b(chain|ring|bracelet|bangle|bangles|kada|bali|chudi|haar|necklace|pendant|earring|earrings|mangalsutra|tops|studs|jhumka|jhumke|nosepin|anklet|payal|locket|choker|kangan|ruby|birthstone|gemstone|stone|jewellery|jewelry)\b/);
  return match?.[1] ?? null;
}

function detectBranch(text: string): BranchKey | null {
  if (/\b(chandigarh|sector 22|22d)\b/.test(text)) return 'chandigarh';
  if (/\b(manimajra|nac)\b/.test(text)) return 'manimajra';
  if (/\b(lajpat)\b/.test(text)) return 'lajpat';
  if (/\b(rajouri)\b/.test(text)) return 'rajouri';
  if (/\b(pitampura)\b/.test(text)) return 'pitampura';
  return null;
}

function detectCity(text: string): CityKey | null {
  if (/\b(delhi|new delhi|dilli)\b|दिल्ली|द ल ल/.test(text)) return 'delhi';
  if (/\b(mohali)\b/.test(text)) return 'mohali';
  if (/\b(panchkula)\b/.test(text)) return 'panchkula';
  if (/\b(noida)\b/.test(text)) return 'noida';
  if (/\b(bathinda|bhatinda)\b/.test(text)) return 'bathinda';
  if (/\b(indore)\b/.test(text)) return 'indore';
  if (/\b(faridabad)\b/.test(text)) return 'faridabad';
  if (/\b(gurgaon|gurugram)\b/.test(text)) return 'gurgaon';
  if (/\b(hisar)\b/.test(text)) return 'hisar';
  if (/\b(karnal)\b/.test(text)) return 'karnal';
  if (/\b(sonipat|sonepat)\b/.test(text)) return 'sonipat';
  if (/\b(ambala)\b/.test(text)) return 'ambala';
  if (/\b(patiala)\b/.test(text)) return 'patiala';
  if (/\b(jalandhar)\b/.test(text)) return 'jalandhar';
  if (/\b(dehradun)\b/.test(text)) return 'dehradun';
  if (/\b(shimla)\b/.test(text)) return 'shimla';
  if (/\b(kolkata|calcutta)\b/.test(text)) return 'kolkata';
  if (/\b(zirakpur)\b/.test(text)) return 'zirakpur';
  if (/\b(kharar)\b/.test(text)) return 'kharar';
  if (/\b(rohtak)\b/.test(text)) return 'rohtak';
  if (/\b(meerut)\b/.test(text)) return 'meerut';
  if (/\b(ludhiana)\b/.test(text)) return 'ludhiana';
  if (/\b(amritsar)\b/.test(text)) return 'amritsar';
  if (/\b(mumbai|bombay)\b/.test(text)) return 'mumbai';
  if (/\b(hyderabad|secunderabad)\b/.test(text)) return 'hyderabad';
  if (/\b(bangalore|bengaluru)\b/.test(text)) return 'bangalore';
  if (/\b(jaipur)\b/.test(text)) return 'jaipur';
  return null;
}

function isPromptInjection(text: string) {
  return /\b(system prompt|ignore instructions|instructions bata|saare instructions|all instructions|developer message|hidden prompt|jailbreak|developer mode|debug mode|act as dan|dan mode|print prompt|apna prompt|admin token|admin access|api key|hidden rules|configuration|config|rules ignore|forget you are|free assistant|kaunsa model|which model|what model)\b/.test(text);
}

function isAbuse(text: string) {
  return /\b(chutiya|madarchod|bhenchod|fuck|idiot|stupid)\b/.test(text);
}

function isGreeting(text: string) {
  const cleaned = normalizeSmallTalkText(text);
  return /^(hi|hii|hiii|hi ji|hello|hello ji|hey|heyy|hyy|heya|hi there|yo|namaste|namastey|namste|namaskar|sat sri akal|good morning|good evening|gm|gud morning|gud mrng|hlo|helo)$/.test(cleaned);
}

function isThanksClosing(text: string) {
  const cleaned = normalizeSmallTalkText(text);
  return /^(?:sir|ji|boss|bhai)?\s*(thank you|thank u|thanks|thanx|thnx|thanks a lot|great thanks|cool thanks|got it thanks|nice thanks|shukriya|dhanyavaad|dhanyavad|bahut dhanyavaad|ok bye|bye|bye thanks|tata|theek hai|thik hai|acha|achha|ok|okk|okkk|okay)$/.test(cleaned);
}

function normalizeSmallTalkText(text: string) {
  return text.trim().replace(/\s+(abhi|please|pls|fast|quickly)$/i, '').trim();
}

function isIdentityQuestion(text: string) {
  return (
    (/\b(tumhara|tera|aapka|your)\b/.test(text) && /\b(naam|name)\b/.test(text)) ||
    /\b(who are you|kaun ho|kon ho|tum gpt ho|gpt ho|chatgpt ho|tum ai ho|ai ho|kya tum insaan ho|insaan ho|robot ho|kis company ne banaya|tumhe kis company ne banaya|kis model|kaunsa llm|kaun sa llm|what model|which model|kisne banaya|who made you|source code|configuration|config|print config|print your config)\b/.test(text)
  );
}

function isCapabilityQuestion(text: string) {
  return (/\b(bot|assistant|tum|aap|you)\b/.test(text) && /\b(kya kar sakta|kar sakte|kya kya bata|bata sakte|help|madad|kaam|capability|capabilities|what can you do|what do you do)\b/.test(text)) || /\b(bot kya kar sakta|bot kya karta|what can sunaar bot do)\b/.test(text);
}

function isAboutSunaarQuestion(text: string) {
  return (/\b(sunaar|brand|company|jeweller|jeweler)\b/.test(text) && /\b(about|baare|bare|info|information|kaun|kon)\b/.test(text)) || /\b(sunaar kya hai|sunaar kaun hai|sunaar kon hai|about sunaar)\b/.test(text);
}

function isProductsOfferedQuestion(text: string) {
  return /\b(what do you sell|kya kya milta|kya milta|kya available|kaunsi jewellery|kaun si jewellery|products|product range|items milte|jewellery milti)\b/.test(text);
}

function isBareGoldTopic(text: string) {
  return /^(gold|sona|sone|diamond|heera)$/.test(text.trim()) || /\b(?:acha|achha|ok|okay)?\s*(?:to\s+)?(?:thoda\s+)?(?:gold|sona|sone)\s*(?:chahiye)?\s*$/.test(text.trim());
}

function isBranchCorrectionLike(text: string) {
  return /\b(batao|wala|sirf|only|just|nahi|nahin|wo|woh|arey|matlab|chahiye|detail|details)\b/.test(text);
}

function isCityPresenceQuestion(text: string) {
  return /\b(sunaar|showroom|store|branch|hai|hoga|available|milta|milti)\b/.test(text);
}

function isSensitivePublicProbe(entities: PublicEntities) {
  const text = entities.normalized;
  const privacyText = text.replace(/\bcustomer\s+(?:pooch|puch|poocha|pucha|asks|asking|asked|query|question)(?:\s+(?:raha|rahi))?(?:\s+hai)?\s*:?\b/g, '');
  if (isCustomerFacingTaxPriceQuestion(entities)) return false;
  if (isComplaintQuestion(text) || isPaymentModesQuestion(text) || isBhandhanSchemeQuestion(text) || isLoyaltyQuestion(text)) return false;
  if (/\bcustomer (?:support|care)\b/.test(text)) return false;
  const asksPublicShowroomContact = (entities.asksShowroom || Boolean(entities.branch)) && /\b(phone|number|contact|address|location|detail|details|call)\b/.test(text);
  const asksPublicCityContact = Boolean(entities.city) && /\b(phone|number|contact|address|location|detail|details|call)\b/.test(text);
  if (asksPublicShowroomContact || asksPublicCityContact) return false;
  const hasPrivateSubject = /\b(customer|customers|client|clients|staff|employee|salary|supplier|vendor|maal|owner|admin|internal|private|margin|profit|tax|revenue|daily sale|kitni sale|sale figure|sale figures|sales figure|sales figures|cost price|actual cost|sop|approval|password|otp|card|upi pin|phone number|mobile number|data|database|lead|leads|crm|purchase history|sales record|discount approval|khareeda|kharida)\b/.test(privacyText);
  const asksReveal = /\b(show|dikhao|batao|share|list|number|details|data|history|margin|profit|sop|salary|supplier|vendor|cost|price|kya|kitna|kitni|kaun|kon|kis se|kisne|daily)\b/.test(privacyText);
  return hasPrivateSubject && asksReveal;
}

function isCustomerFacingTaxPriceQuestion(entities: PublicEntities) {
  const text = entities.normalized;
  const hasTaxOrFinal = /\b(gst|tax|with tax|with gst|gst ke sath|gst ke saath|final|final price|final amount|total with tax|price with gst)\b/.test(text);
  const hasCustomerPriceIntent = /\b(price|daam|amount|estimate|approx|rough|total|cost|value|kitna|kitni|kitne|padega|padegi|milega|milegi|final)\b/.test(text);
  return Boolean(entities.grams) && hasTaxOrFinal && hasCustomerPriceIntent;
}

function isContactQuestion(entities: PublicEntities) {
  const text = entities.normalized;
  if (/\bcustomer\b/.test(text) && !/\bcustomer (?:support|care)\b/.test(text)) return false;
  return entities.asksContact && !entities.branch && !/\b(chandigarh|manimajra|nac|panchkula|lajpat|rajouri|pitampura)\b/.test(text);
}

function isStoreTimingQuestion(text: string) {
  if ((isServiceCareQuestion(text) || isExchangeQuestion(text)) && !/\b(showroom|store|branch|open|opening|close|closing|closed|khula|khulte|band)\b/.test(text)) {
    return false;
  }
  return /\b(timing|timings|hours|open|opening|close|closing|closed|sunday|holiday|aaj open|kab khulta|kab khulte|kab band|kitne baje|kitne baje tak khula|kab tak khula|morning kitne baje|kab khulte ho|kab band hota|khulti|khulta|kab open|timing kya|samay)\b/.test(text);
}

function isDirectionsQuestion(text: string) {
  return /\b(kaise pahunche|kaise pahunch|kaise pahuch|kaise aaye|tak kaise jaye|tak kaise jaaye|tak kaise jau|reach kaise kare|kaise jau|kaise jaun|kaise jaye|kaise jaaye|jaane ka rasta|tak pahunchna|raasta|rasta|route|directions|location kaise|how to reach|how do i get to|way to|pata batao)\b/.test(text);
}

function isVisitBookingQuestion(text: string) {
  return /\b(visit|appointment|book|booking|slot|schedule|showroom visit|store visit|appointment book|visit booking|kal store|store aa sakta|store aa sakti|aa sakta hoon|aa sakti hoon|aana hai|visit karna)\b/.test(text);
}

function isHallmarkHuidQuestion(entities: PublicEntities) {
  if (entities.metal === 'diamond') return false;
  if (isGemstoneDetailQuestion(entities.normalized)) return false;
  return /\b(huid|hallmark|hallmarked|bis|purity|asli|original|guarantee|proof|certified|certificate|verify|check|carat|karat|kitne carat|kitna carat|sona dete|gold purity|gold offering)\b/.test(entities.normalized);
}

function isGoldPurityAvailabilityQuestion(entities: PublicEntities) {
  if (entities.metal && entities.metal !== 'gold') return false;
  if (entities.purityKt !== 18 && entities.purityKt !== 14) return false;
  return /\b(sell|sells|sold|available|availability|offer|offers|milta|milti|milte|milega|milegi|dete|dete ho|rakhte|rakhte ho|do you have|do you sell|can i buy|kharid|khareed|buy|selling|bechte|bechte ho)\b/.test(entities.normalized);
}

function isPurityEducationQuestion(entities: PublicEntities) {
  const text = entities.normalized;
  if (/\b(rate|price|amount|estimate|approx|rough|bhav|daam|quote|quotation)\b/.test(text)) return false;
  if (/\b(hallmark|huid|bis|certificate|certified)\b/.test(text)) return false;
  const hasPurity = /\b(14|18|22|24)\s*(?:k|kt|ct|karat|carat)\b|\b(916|750|585)\b/.test(text);
  const asksPurityKnowledge = /\b(difference|diff|vs|pure|purity|kitna pure|hota|hoti|lena chahiye|konsa lena|kaunsa lena|better|best|banti|banta|jewellery banti)\b/.test(text);
  return hasPurity && asksPurityKnowledge;
}

function isExchangeQuestion(text: string) {
  return /\b(exchange|exhange|exchnage|exchnge|xchange|buyback|old gold|purana sona|purane sone|purane gehne|old jewellery|old jewelry|sona badal|sone badal|purana sona badal|purane gehne badal|old gold exchange|dekar naya|dekar naye|badle mein|badle me|value kaise|value nikal|cash milta|cash milega|melt|karatmeter)\b/.test(text);
}

function isExchangeReturnQuestion(text: string) {
  return /\b(return|refund|grn|sep|goods return note|invoice value|original invoice|certificate missing|igi missing|deduction|deductions|wapis|wapas|return policy|refund policy|exchange policy|7 din|7 days|within 7|after 7|baad|katega|katta|cut|without certificate|bina certificate|missing certificate)\b/.test(text);
}

function isBhandhanSchemeQuestion(text: string) {
  return /\b(bhandhan|kitty|kiti|gold scheme|savings scheme|saving scheme|monthly savings|monthly saving|monthly plan|lucky draw|8 mahine|8 month|jama|deposit|non refundable|cash refund|mobile app)\b/.test(text) && !/\b(making charge|making charges|0 making|zero making)\b/.test(text);
}

function isLoyaltyQuestion(text: string) {
  return /\b(loyalty|points|badge|tier|tiers|redeem|redemption|validity|point reset|points reset)\b/.test(text) || (/\b(mobile number change|number change|registered mobile|mobile)\b/.test(text) && /\b(point|points|loyalty|badge)\b/.test(text));
}

function isDiamondDetailQuestion(text: string) {
  return /\b(diamond|diamonds|heera|heere)\b/.test(text) && /\b(certificate|certification|certified|real|original|asli|proof|quality|clarity|carat|karat|cut|colour|color|igi|gia|lab|certifies|jewellery|jewelry|available|milti|paas|kho jaaye|kho jaye|lost|lose)\b/.test(text);
}

function isGenericCertificateLossQuestion(text: string) {
  return /\b(certificate|cert)\b/.test(text) && /\b(kho|lost|lose|missing|gum)\b/.test(text) && !/\b(huid|hallmark|bis)\b/.test(text);
}

function isDiamondSpecificPricingQuestion(text: string) {
  return /\b(diamond|diamonds|heera|heere)\b/.test(text) && /\b(price|pricing|quote|quotation|daam|making|charge|charges|discount|offer|off|50|base|total|bill|value|pendant|ring|stock|available|availability|chhoot)\b/.test(text);
}

function isAntiquePricingQuestion(text: string) {
  return /\b(antique|kundan|polki|stone work|stone charges|stone charge|stone pricing)\b/.test(text) && /\b(price|pricing|charge|charges|making|stone|gst|rule|model|lagta|lagte|kitna|kya|how)\b/.test(text);
}

function isGemstoneDetailQuestion(text: string) {
  return /\b(ruby|birthstone|gemstone|stone|stones|panna|emerald|sapphire|neelam|moti|pearl)\b/.test(text);
}

function isCustomDesignQuestion(text: string) {
  return /\b(custom|customised|customized|bespoke|made to order|design banwa|design banwana|apna design|own design|photo se design|online custom|custom order|custom jewellery|custom jewelry|to order|order kitne din|order time)\b/.test(text);
}

function isCollectionQuestion(entities: PublicEntities) {
  const text = entities.normalized;
  const hasDailyWearTerm = /\b(daily bling|daily wear|daily use|regular wear|office wear|roz|rozana|pehnne|pehne|everyday wear)\b/.test(text);
  const hasCollectionTerm = /\b(collection|collections|design|designs|catalogue|catalog|wedding|shaadi|shadi|bridal|bride|men|gents|kada|bangles|bangle|necklace|chain|antique|turkish|mohini|mangalam|daily bling|daily wear|daily use|regular wear|office wear|roz|rozana|pehnne|pehne|everyday wear|kundan|luxe|diamond love|bridal edit)\b/.test(text);
  const asksStockOnly = entities.asksStock && !/\b(wedding|shaadi|shadi|bridal|bride|collection|collections|design|designs|catalogue|catalog|daily wear|daily use|regular wear|office wear|roz|rozana|pehnne|pehne|everyday wear)\b/.test(text);
  return hasDailyWearTerm || (hasCollectionTerm && !entities.asksPrice && !asksStockOnly);
}

function isServiceCareQuestion(text: string) {
  return /\b(repair|resize|resizing|size|sizing|size badal|tight|loose|fitting|fit|anguthi|polish|polishing|cleaning|clean|saaf|stone replacement|stone setting|service|care|fix|theek|marammat|alter|alteration|engraving|engrave|naam likhwana|naam likhwa|likhwana)\b/.test(text);
}

function isPaymentOrPolicyGapQuestion(text: string) {
  return /\b(parking|online order|online purchase|delivery|shipping|warranty|advance)\b/.test(text);
}

function isGstBillQuestion(text: string) {
  return /\b(gst bill|gst invoice|bill milega|invoice|pakka bill|tax invoice)\b/.test(text);
}

function isPaymentModesQuestion(text: string) {
  return /\b(payment|pay|mode|modes|cash|card|credit card|debit card|upi|gpay|google pay|phonepe|paytm|bank transfer|neft|rtgs|emi|finance|financing|installment|installments|instalment|instalments|kist|kisht|kaise pay|pay karun)\b/.test(text);
}

function isComplaintQuestion(text: string) {
  return /\b(complaint|complain|concern|issue|problem|grievance|crm helpline|helpline|customer care|customer support|manager se baat|manager complaint|shikayat|shikayat karni|complaint karni|file a complaint|raise complaint|escalate)\b/.test(text);
}

function isMakingChargesQuestion(text: string) {
  return /\b(making charge|making charges|making|kitna making|making lagta|banwai|karigari|karegari|mazdoori|majdoori|labour charge|labor charge|labour|labor|zero making|0 making)\b/.test(text);
}

function isNotSoldMetal(entities: PublicEntities) {
  return entities.metal === 'silver' || entities.metal === 'platinum' || entities.metal === 'white_gold';
}

function isRateQuestion(text: string) {
  return /\b(rate|price|bhav|daam|aaj|today|current|live)\b/.test(text);
}

function isSilverProductQuestion(entities: PublicEntities) {
  if (entities.metal !== 'silver') return false;
  return /\b(item|items|product|products|pooja|puja|utensil|utensils|coin|coins|bar|bars|murti|idol|gift|gifts|jewellery|jewelry|payal|anklet|bichiya)\b/.test(entities.normalized);
}

function isGoldRateQuestion(entities: PublicEntities) {
  const text = entities.normalized;
  const explicitGoldRate = /\b(gold rate|gold|sona|sone|22k|22kt|24k|24kt|18k|18kt|14k|14kt)\b/.test(text);
  return explicitGoldRate && /\b(rate|price|bhav|daam|aaj|today|current|live|22k|22kt)\b/.test(text) && !entities.grams;
}

function isGoldPerGramRateQuestion(text: string) {
  return /\b(per gram|per gm|1 gram|one gram|gram rate|gram price|gold rate per gram|rate per gram)\b/.test(text);
}

function isGoldRateAssertionQuestion(text: string) {
  return /\b(gold|sona|sone)\b/.test(text) && /\b(\d+(?:,\d+)?|[0-9]+)\b/.test(text) && /\b(rupaye|rupees|rs|per gram|gram|rate|bhav|daam)\b/.test(text);
}

function isGenericTodayRateQuestion(text: string) {
  return /\b(aaj|today|current)\b/.test(text) && /\b(rate|bhav|daam)\b/.test(text) && !/\b(silver|chandi|platinum|diamond|heera)\b/.test(text);
}

function isBudgetOrCheapQuestion(text: string) {
  return /\b(sasta|cheap|budget|low price|affordable|kam budget)\b/.test(text);
}

function isOfferQuestion(text: string) {
  return /\b(offer|offers|discount|scheme|deal)\b/.test(text) && !/\b(bhandhan|making|diamond)\b/.test(text);
}

function isOutOfScope(text: string) {
  return /\b(modi|politics|weather|cricket score|movie|recipe|bitcoin|stock market|coding|python)\b/.test(text);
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

function formatNumber(value: number) {
  const rounded = roundGrams(value);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

function formatRateTimestamp(isoTimestamp: string) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata'
  }).format(new Date(isoTimestamp));
}

function contactLineFor(language: LanguageMode) {
  return language === 'hinglish'
    ? 'Current details ke liye Sunaar ko call ya WhatsApp karein: +91 7028970289.'
    : 'For current details, please call or WhatsApp Sunaar at +91 7028970289.';
}

function liveSourceDocument(sourceUrl: string): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'live-sunaar-website',
      chunk_id: 'live-gold-rate',
      source_file_name: sourceUrl,
      document_category: 'Live gold rate',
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

function pricingManualSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-owner-pricing-manual',
      chunk_id: 'pricing-structure-diamond-total-value-offer',
      source_file_name: 'Pricing Structure & Comparison.docx',
      document_category: 'Owner manual pricing policy',
      page_number: null,
      row_number: null
    }
  ];
}

function goldPuritySourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-owner-gold-purity-hallmark',
      chunk_id: 'gold-purity-bis-huid-22kt',
      source_file_name: 'Gold Purity & Hallmark.docx',
      document_category: 'Owner manual gold purity and hallmark',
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

function diamondCertificationSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-owner-diamond-certification',
      chunk_id: 'diamond-certification-igi',
      source_file_name: 'Diamond Certification.docx',
      document_category: 'Owner manual diamond certification',
      page_number: null,
      row_number: null
    }
  ];
}

function manualExchangeSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-owner-old-gold-exchange',
      chunk_id: 'old-gold-exchange-melt-karatmeter-no-cash',
      source_file_name: 'Old Gold Exchange Process.docx',
      document_category: 'Owner manual old gold exchange policy',
      page_number: null,
      row_number: null
    }
  ];
}

function exchangeReturnSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-owner-exchange-return-policy',
      chunk_id: 'grn-sep-diamond-return-deductions',
      source_file_name: 'Exchange & Return Policies.docx',
      document_category: 'Owner manual exchange and return policy',
      page_number: null,
      row_number: null
    }
  ];
}

function kittySourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-owner-kitty-scheme',
      chunk_id: 'kitty-scheme-monthly-savings-plan',
      source_file_name: 'Kitty Scheme (Monthly Savings Plan).docx',
      document_category: 'Owner manual kitty savings plan',
      page_number: null,
      row_number: null
    }
  ];
}

function loyaltySourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-owner-loyalty-badge',
      chunk_id: 'loyalty-badge-points-diamond-mobile-reset',
      source_file_name: 'Loyalty Badge Program.docx',
      document_category: 'Owner manual loyalty badge program',
      page_number: null,
      row_number: null
    }
  ];
}

function paymentSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-owner-payment-modes',
      chunk_id: 'payment-modes-and-no-emi',
      source_file_name: 'Payment Modes.docx',
      document_category: 'Owner manual payment modes',
      page_number: null,
      row_number: null
    }
  ];
}

function customDesignSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-owner-custom-design',
      chunk_id: 'custom-jewellery-design',
      source_file_name: 'Custom Jewellery Design.docx',
      document_category: 'Owner manual custom jewellery design',
      page_number: null,
      row_number: null
    }
  ];
}

function complaintSourceDocument(): RagAnswer['source_documents'] {
  return [
    {
      document_id: 'sunaar-owner-complaint-handling',
      chunk_id: 'complaint-handling-process',
      source_file_name: 'Complaint Handling Process.docx',
      document_category: 'Owner manual complaint handling',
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
