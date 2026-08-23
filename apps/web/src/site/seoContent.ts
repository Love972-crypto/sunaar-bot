export type SeoRouteType = 'website' | 'article';

export type SeoRouteMetadata = {
  title: string;
  description: string;
  image: string;
  type: SeoRouteType;
  noIndex?: boolean;
};

export type SeoAnswerSection = {
  title: string;
  paragraphs: string[];
  checks?: string[];
};

export type SeoFaq = {
  question: string;
  answer: string;
};

export type SeoGuide = {
  id:
    | 'gold-rate'
    | 'old-gold-exchange'
    | 'hallmark-huid'
    | 'making-charges-gst'
    | 'diamond-buying-guide'
    | 'bandhan'
    | 'swarnanidhi'
    | 'jewellery-care';
  path: string;
  kicker: string;
  heading: string;
  summary: string;
  metadata: SeoRouteMetadata;
  sections: SeoAnswerSection[];
  faqs: SeoFaq[];
  relatedLinks: Array<{ label: string; to: string }>;
};

export type StoreRouteDefinition = {
  id: string;
  aliases: string[];
  slug: string;
  path: string;
  regionLabel: string;
  heading: string;
  metadata: SeoRouteMetadata;
};

export const STORE_ROUTE_DEFINITIONS: StoreRouteDefinition[] = [
  {
    id: 'chandigarh', aliases: ['chandigarh'], slug: 'chandigarh-sector-22', path: '/stores/chandigarh-sector-22',
    regionLabel: 'Chandigarh', heading: 'Sunaar showroom in Sector 22, Chandigarh',
    metadata: {
      title: 'Jewellery Showroom in Sector 22 Chandigarh | Sunaar',
      description: 'Visit Sunaar The Jeweller at SCF 22, Sector 22D Jewellery Market, Chandigarh. Find the verified address, phone, timing and directions.',
      image: '/site/images/showrooms-official.webp', type: 'website'
    }
  },
  {
    id: 'manimajra', aliases: ['manimajra'], slug: 'manimajra', path: '/stores/manimajra',
    regionLabel: 'Chandigarh', heading: 'Sunaar showroom in NAC Manimajra',
    metadata: {
      title: 'Jewellery Showroom in Manimajra | Sunaar The Jeweller',
      description: 'Visit Sunaar The Jeweller at SCO 821, Sector 13, NAC Manimajra. Find the verified address, phone, timing and directions.',
      image: '/site/images/showrooms-official.webp', type: 'website'
    }
  },
  {
    id: 'lajpat-nagar', aliases: ['lajpat', 'lajpat-nagar'], slug: 'lajpat-nagar', path: '/stores/lajpat-nagar',
    regionLabel: 'Delhi NCR', heading: 'Sunaar showroom in Lajpat Nagar, New Delhi',
    metadata: {
      title: 'Jewellery Showroom in Lajpat Nagar Delhi | Sunaar',
      description: 'Visit Sunaar The Jeweller at E-23A, Central Market, Lajpat Nagar II, New Delhi. Find the verified phone, timing and directions.',
      image: '/site/images/showrooms-official.webp', type: 'website'
    }
  },
  {
    id: 'rajouri-garden', aliases: ['rajouri', 'rajouri-garden'], slug: 'rajouri-garden', path: '/stores/rajouri-garden',
    regionLabel: 'Delhi NCR', heading: 'Sunaar showroom in Rajouri Garden, New Delhi',
    metadata: {
      title: 'Jewellery Showroom in Rajouri Garden Delhi | Sunaar',
      description: 'Visit Sunaar The Jeweller at A-21, Block D, Vishal Enclave, Rajouri Garden, New Delhi. Find the verified phone, timing and directions.',
      image: '/site/images/showrooms-official.webp', type: 'website'
    }
  },
  {
    id: 'pitampura', aliases: ['pitampura'], slug: 'pitampura', path: '/stores/pitampura',
    regionLabel: 'Delhi NCR', heading: 'Sunaar showroom in Pitampura, Delhi',
    metadata: {
      title: 'Jewellery Showroom in Pitampura Delhi | Sunaar',
      description: 'Visit Sunaar The Jeweller at 35 Nishant Kunj, North EX, Pitampura, Delhi. Find the verified address, phone, timing and directions.',
      image: '/site/images/showrooms-official.webp', type: 'website'
    }
  },
  {
    id: 'noida', aliases: ['noida'], slug: 'noida-sector-18', path: '/stores/noida-sector-18',
    regionLabel: 'Delhi NCR', heading: 'Sunaar showroom in Wave One, Sector 18 Noida',
    metadata: {
      title: 'Jewellery Showroom in Sector 18 Noida | Sunaar',
      description: 'Visit Sunaar The Jeweller at Wave One, Sector 18, Noida 201301. Find the verified address, phone, email, timing and directions.',
      image: '/site/images/showrooms-official.webp', type: 'website'
    }
  },
  {
    id: 'jaipur', aliases: ['jaipur'], slug: 'jaipur-c-scheme', path: '/stores/jaipur-c-scheme',
    regionLabel: 'Rajasthan', heading: 'Sunaar showroom in C Scheme, Jaipur',
    metadata: {
      title: 'Jewellery Showroom in C Scheme Jaipur | Sunaar',
      description: 'Visit Sunaar The Jeweller at Jaipuria Mansion, C Scheme, Jaipur 302001. Find the verified address, phone, timing and directions.',
      image: '/site/images/showrooms-official.webp', type: 'website'
    }
  }
];

export const SEO_GUIDES: SeoGuide[] = [
  {
    id: 'gold-rate', path: '/gold-rate', kicker: 'Owner-verified rate',
    heading: 'Today\'s Sunaar gold rate',
    summary: 'Sunaar publishes owner-verified 24kt, 22kt and 18kt gold rates per 10 grams. The page shows a number only while the verified rate is available; otherwise it asks you to confirm the current rate with Sunaar.',
    metadata: {
      title: 'Today Gold Rate at Sunaar | 24kt, 22kt & 18kt',
      description: 'Check Sunaar owner-verified 24kt, 22kt and 18kt gold rates per 10 grams, with the verification time and clear final-bill guidance.',
      image: '/site/images/trust-lab/plain-gold-ring.webp', type: 'article'
    },
    sections: [
      {
        title: 'How to read the rate',
        paragraphs: [
          'The displayed rate is the verified gold rate per 10 grams for the stated purity. A 22kt jewellery estimate uses the 22kt rate, while 18kt jewellery uses the 18kt rate.',
          'The gold rate is only one part of a jewellery invoice. Weight, purity, eligible making charges, stones or diamonds, approximately 3% GST and item-specific details affect the final bill.'
        ]
      },
      {
        title: 'What Sunaar confirms at the showroom',
        paragraphs: ['For an exact item, Sunaar confirms the billed weight, purity, product details, applicable offers and final invoice at the showroom.'],
        checks: ['Ask for the exact purity and billed weight.', 'Check hallmark and HUID details where applicable.', 'Use the final showroom invoice as the confirmed amount.']
      }
    ],
    faqs: [
      { question: 'Is the displayed gold rate a final jewellery price?', answer: 'No. It is the verified gold-rate component. The final item price also depends on weight, purity, applicable making, stones or diamonds, GST and the exact product.' },
      { question: 'What happens if a verified rate is unavailable?', answer: 'The website does not invent a number. It asks you to contact Sunaar for the current verified rate.' }
    ],
    relatedLinks: [{ label: 'Estimate jewellery value', to: '/trust-lab' }, { label: 'Find a showroom', to: '/stores' }]
  },
  {
    id: 'old-gold-exchange', path: '/old-gold-exchange', kicker: 'Showroom evaluation',
    heading: 'Old gold exchange at Sunaar',
    summary: 'Old gold exchange is evaluated at a Sunaar showroom. Purity, weight, condition, the current applicable rate and company policy determine the confirmed value, and old-gold exchange is available against a new purchase.',
    metadata: {
      title: 'Old Gold Exchange at Sunaar | Process & Showrooms',
      description: 'Understand Sunaar old-gold exchange: showroom purity and weight evaluation, current-rate confirmation and exchange against a new purchase.',
      image: '/site/images/editorial-craft.webp', type: 'article'
    },
    sections: [
      {
        title: 'What to expect',
        paragraphs: ['Bring the jewellery to a Sunaar showroom for an item-specific assessment. The team confirms the applicable process before evaluation.'],
        checks: ['Purity is checked at the showroom.', 'Weight and condition are recorded for the exact piece.', 'The applicable rate and exchange value are confirmed before the new purchase.']
      },
      {
        title: 'What this website does not promise',
        paragraphs: ['A photo or chat message cannot produce a final exchange value. Cash payout is not presented as the public exchange route; confirm the written terms for the proposed new purchase.']
      }
    ],
    faqs: [
      { question: 'Can jewellery bought elsewhere be evaluated?', answer: 'Sunaar can assess external jewellery manually at the showroom. The confirmed value depends on the item-specific evaluation and current policy.' },
      { question: 'Can I get the final exchange value online?', answer: 'No. The exact value requires physical purity, weight and condition checks at a showroom.' }
    ],
    relatedLinks: [{ label: 'Find a showroom', to: '/stores' }, { label: 'Ask for a callback', to: '/contact' }]
  },
  {
    id: 'hallmark-huid', path: '/hallmark-huid', kicker: 'Purity guidance',
    heading: 'Hallmark and HUID jewellery guidance',
    summary: 'HUID is the Hallmark Unique Identification number. The six-character code is laser-marked with the hallmark on a jewellery article and can be checked through Verify HUID in the BIS Care app.',
    metadata: {
      title: 'Hallmark & HUID Jewellery Guide | Sunaar The Jeweller',
      description: 'Learn what HUID means, how the six-character hallmark identifier can be checked and what jewellery invoice details to review at Sunaar.',
      image: '/site/images/promises-official.webp', type: 'article'
    },
    sections: [
      {
        title: 'What to check on the jewellery and invoice',
        paragraphs: ['Check the hallmark and HUID on the article where applicable. On the invoice, review the item description, net weight, purity or carat and hallmarking charges.'],
        checks: ['Match the purity stated for the exact item.', 'Use Verify HUID in the BIS Care app.', 'Keep the final invoice with your jewellery records.']
      },
      {
        title: 'Verified guidance, not a replacement certificate',
        paragraphs: ['A separate BIS certificate is not issued for the HUID itself. Sunaar can guide you through the marks and invoice details for the selected item.']
      }
    ],
    faqs: [
      { question: 'What does HUID stand for?', answer: 'HUID stands for Hallmark Unique Identification number.' },
      { question: 'How can I verify an HUID?', answer: 'Use the Verify HUID feature in the BIS Care app and compare the result with the exact jewellery article.' }
    ],
    relatedLinks: [{ label: 'Read Sunaar promises', to: '/promises' }, { label: 'Visit a showroom', to: '/stores' }]
  },
  {
    id: 'making-charges-gst', path: '/making-charges-gst', kicker: 'Transparent billing',
    heading: 'Making charges and GST at Sunaar',
    summary: 'Sunaar states 0% making charges on regular, non-custom gold jewellery under current offer terms. Custom jewellery orders have 5% making charges. Jewellery purchases have approximately 3% GST, confirmed on the final invoice.',
    metadata: {
      title: 'Making Charges & GST on Jewellery | Sunaar Guide',
      description: 'Understand Sunaar 0% making on eligible regular gold jewellery, 5% making on custom orders and approximately 3% GST on jewellery purchases.',
      image: '/site/images/sunaar-gold-assembly-complete.webp', type: 'article'
    },
    sections: [
      {
        title: 'The public offer in plain language',
        paragraphs: ['The 0% making offer applies to regular, non-custom gold jewellery under current offer terms. It does not require a savings scheme or loyalty membership. Custom jewellery orders have 5% making charges.']
      },
      {
        title: 'How the final bill is formed',
        paragraphs: ['The exact invoice depends on gold weight, current rate, purity, eligible making, stones or diamonds, approximately 3% GST and item-specific details. The showroom invoice is the final confirmation.'],
        checks: ['Confirm whether the selected item is regular or custom.', 'Check billed weight and purity.', 'Review GST and every applicable line on the invoice.']
      }
    ],
    faqs: [
      { question: 'How much GST applies to jewellery?', answer: 'Sunaar public guidance states approximately 3% GST on jewellery purchases. The final invoice confirms the applicable amount and item details.' },
      { question: 'Is 0% making available on every order?', answer: 'It applies to eligible regular, non-custom gold jewellery under current offer terms. Custom orders have 5% making charges.' }
    ],
    relatedLinks: [{ label: 'Use the Trust Lab', to: '/trust-lab' }, { label: 'Check today\'s gold rate', to: '/gold-rate' }]
  },
  {
    id: 'diamond-buying-guide', path: '/diamond-buying-guide', kicker: 'Diamond guidance',
    heading: 'How to choose diamond jewellery',
    summary: 'Diamond jewellery should be confirmed item by item. Design, diamond quality, carat, setting, certificate, stones and current showroom offer terms determine the final quote.',
    metadata: {
      title: 'Diamond Jewellery Buying Guide | Sunaar The Jeweller',
      description: 'Compare diamond quality, carat, setting, certification and item-specific pricing, then confirm the exact Sunaar diamond jewellery quote.',
      image: '/site/images/diamond-editorial-official.webp', type: 'article'
    },
    sections: [
      {
        title: 'Four details to confirm',
        paragraphs: ['Ask for the exact diamond quality, carat, setting and certificate for the selected piece. These details, along with the design and metal, shape the item-specific quote.'],
        checks: ['Inspect the complete piece, not only the centre stone.', 'Keep the IGI certificate supplied with Sunaar diamond jewellery.', 'Confirm the exact discount base and final offer at the showroom.']
      },
      {
        title: 'Current diamond offer',
        paragraphs: ['Sunaar states Flat 50% off on diamond value under current showroom offer terms. Eligible item, diamond value and the final terms are confirmed for the exact piece at the showroom.']
      }
    ],
    faqs: [
      { question: 'Does Sunaar diamond jewellery include a certificate?', answer: 'Under Sunaar policy, every diamond jewellery piece comes with an IGI certificate. Keep it safe for future exchange or return processing.' },
      { question: 'Can the final diamond price be confirmed from a generic photo?', answer: 'No. The exact quote depends on the selected design, diamond details, setting, certificate and current offer terms.' }
    ],
    relatedLinks: [{ label: 'Explore Diamond Love', to: '/collections/diamond-love' }, { label: 'Find a showroom', to: '/stores' }]
  },
  {
    id: 'bandhan', path: '/gold-scheme/bandhan', kicker: 'Official scheme-book summary',
    heading: 'Sunaar Bandhan Gold Purchase Scheme',
    summary: 'Bandhan uses one fixed monthly installment for up to nine months. The supplied scheme book states a minimum six-month lock-in and redemption eligibility after completing at least six months, subject to current written terms.',
    metadata: {
      title: 'Bandhan Gold Purchase Scheme | Sunaar The Jeweller',
      description: 'Read a clear summary of the Sunaar Bandhan 9-month schedule, minimum 6-month lock-in, payment records and showroom-confirmed redemption terms.',
      image: '/site/images/scheme-bandhan-official.webp', type: 'article'
    },
    sections: [
      { title: 'Before enrolment', paragraphs: ['Confirm the fixed monthly installment, current benefit schedule, identity and bank-document requirements, accepted payment modes and the exact eligible redemption date in writing.'] },
      { title: 'Payment and redemption records', paragraphs: ['Keep the original customer book and an official receipt or recorded entry for each installment. The prevailing Sunaar gold rate on the date of jewellery purchase is used for the invoice.'] }
    ],
    faqs: [
      { question: 'Can Bandhan enrolment be completed online?', answer: 'No. The website can send an enquiry, but enrolment and document confirmation happen with the Sunaar team.' },
      { question: 'Is the exact benefit guaranteed by this page?', answer: 'No. Confirm the current written benefit schedule and redemption terms before enrolment.' }
    ],
    relatedLinks: [{ label: 'Compare both schemes', to: '/gold-scheme' }, { label: 'Contact the scheme team', to: '/contact' }]
  },
  {
    id: 'swarnanidhi', path: '/gold-scheme/swarnanidhi', kicker: 'Official scheme-book summary',
    heading: 'Sunaar SwarnaNidhi Gold Purchase Scheme',
    summary: 'SwarnaNidhi uses eight fixed monthly installments. The supplied scheme book states a minimum Rs.1,000 installment, with higher amounts in multiples of Rs.1,000. Exact maturity and redemption timing must be confirmed in writing.',
    metadata: {
      title: 'SwarnaNidhi Gold Purchase Scheme | Sunaar',
      description: 'Read a clear summary of the Sunaar SwarnaNidhi 8-installment schedule, minimum contribution, stop-payment benefit and written confirmation requirements.',
      image: '/site/images/scheme-swarnanidhi-official.webp', type: 'article'
    },
    sections: [
      { title: 'Selected-customer stop-payment benefit', paragraphs: ['Selected eligible customers may receive a stop-payment benefit under current written Sunaar terms. Selection status, the effective installment and all conditions must be confirmed in writing; the website does not calculate or guarantee it.'] },
      { title: 'Before enrolment', paragraphs: ['Confirm the installment amount, exact payment schedule, maturity and redemption date, current benefit terms, required documents and accepted payment modes with the Sunaar team.'] }
    ],
    faqs: [
      { question: 'How many installments are in SwarnaNidhi?', answer: 'The supplied scheme book describes eight fixed monthly installments.' },
      { question: 'Does every customer receive the stop-payment benefit?', answer: 'No such guarantee is made. It applies only to selected eligible customers under current written terms confirmed by Sunaar.' }
    ],
    relatedLinks: [{ label: 'Compare both schemes', to: '/gold-scheme' }, { label: 'Contact the scheme team', to: '/contact' }]
  },
  {
    id: 'jewellery-care', path: '/jewellery-care', kicker: 'Showroom-led care',
    heading: 'Jewellery cleaning, repair and care',
    summary: 'Sunaar showroom teams can assess jewellery cleaning, repair and restoration, ring sizing and stone-care requirements. Feasibility, timing and any charge are confirmed after inspecting the exact piece.',
    metadata: {
      title: 'Jewellery Cleaning, Repair & Care | Sunaar Services',
      description: 'Learn how Sunaar showroom-led jewellery cleaning, repair, restoration, ring sizing and stone-care assessment works before booking a visit.',
      image: '/site/images/service-care-action-poster.webp', type: 'article'
    },
    sections: [
      { title: 'Bring the exact piece for assessment', paragraphs: ['Photos can help explain the issue, but service feasibility requires inspection. The showroom confirms the proposed work, timeline and any applicable charge before the service begins.'] },
      { title: 'Care before your visit', paragraphs: ['Keep loose stones or broken components together, avoid further force on damaged clasps or links, and bring any relevant invoice or certificate that belongs to the piece.'] }
    ],
    faqs: [
      { question: 'Can a repair price be confirmed online?', answer: 'No. The exact work and any charge are confirmed after the showroom inspects the piece.' },
      { question: 'Does Sunaar offer ring sizing?', answer: 'Sunaar can assess ring sizing at the showroom. Feasibility depends on the exact ring, metal, design and setting.' }
    ],
    relatedLinks: [{ label: 'Explore all services', to: '/services' }, { label: 'Find a showroom', to: '/stores' }]
  }
];

export const SEO_GUIDE_BY_PATH = new Map(SEO_GUIDES.map((guide) => [guide.path, guide]));
export const SEO_GUIDE_BY_ID = new Map(SEO_GUIDES.map((guide) => [guide.id, guide]));

export function storeRouteForId(id: string) {
  const normalized = id.trim().toLowerCase();
  return STORE_ROUTE_DEFINITIONS.find((store) => store.id === normalized || store.aliases.includes(normalized))?.path ?? '/stores';
}

export function storeRouteDefinitionForPath(pathname: string) {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return STORE_ROUTE_DEFINITIONS.find((store) => store.path === normalized);
}

export function storeRouteDefinitionForSlug(slug: string | undefined) {
  return STORE_ROUTE_DEFINITIONS.find((store) => store.slug === slug);
}

