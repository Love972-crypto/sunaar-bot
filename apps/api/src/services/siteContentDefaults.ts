import type {
  SiteBusinessFactValue,
  SiteCollectionContent,
  SitePageContent,
  SiteStoreContent
} from './siteContentTypes.js';

type GallerySpec = readonly [width: number, height: number, name: string];

const canonicalSeoTitleByPageTitle: Record<string, string> = {
  'Sunaar The Jeweller': 'Sunaar The Jeweller | Gold, Diamond & Bridal Jewellery',
  Collections: 'Jewellery Collections | Sunaar The Jeweller',
  'About Sunaar': 'Our Story & Craft | Sunaar The Jeweller',
  'Our Promises': 'Purity & Value Promises | Sunaar The Jeweller',
  'Jewellery Services': 'Jewellery Care & Services | Sunaar The Jeweller',
  'Sunaar Gold Purchase Schemes': 'Sunaar Gold Purchase Schemes | Bandhan & SwarnaNidhi',
  'Sunaar Loyalty': 'Loyalty Program | Sunaar The Jeweller',
  'Our Showrooms': 'Sunaar Showrooms | Chandigarh, Delhi NCR, Noida & Jaipur',
  'Contact Sunaar': 'Contact Sunaar | Showrooms, Visits & Jewellery Help',
  'The Sunaar Journal': 'Jewellery Journal & Guides | Sunaar The Jeweller'
};

export const legacySchema8PageSeo: Record<string, { title: string; description: string }> = {
  home: {
    title: 'Sunaar The Jeweller | Sunaar The Jeweller',
    description: 'Explore fine gold, diamond and bridal jewellery, verified offers and Sunaar showrooms.'
  },
  collections: {
    title: 'Collections | Sunaar The Jeweller',
    description: 'Explore authentic Sunaar jewellery collections and request a showroom consultation.'
  },
  about: {
    title: 'About Sunaar | Sunaar The Jeweller',
    description: 'Discover the Sunaar story, craftsmanship and transparent showroom experience.'
  },
  promises: {
    title: 'Our Promises | Sunaar The Jeweller',
    description: 'Read Sunaar commitments on purity guidance, transparent value and jewellery care.'
  },
  services: {
    title: 'Jewellery Services | Sunaar The Jeweller',
    description: 'Explore Sunaar showroom services for cleaning, repairs, sizing and stone care.'
  },
  'gold-scheme': {
    title: 'Sunaar Gold Purchase Schemes | Sunaar The Jeweller',
    description: 'Compare the official Bandhan and SwarnaNidhi monthly gold purchase schemes and confirm current enrolment, benefit and redemption terms with Sunaar.'
  },
  loyalty: {
    title: 'Sunaar Loyalty | Sunaar The Jeweller',
    description: 'Discover the current Sunaar loyalty experience and confirm eligibility at a showroom.'
  },
  stores: {
    title: 'Our Showrooms | Sunaar The Jeweller',
    description: 'Find verified Sunaar showroom addresses, phone numbers and visit timings.'
  },
  contact: {
    title: 'Contact Sunaar | Sunaar The Jeweller',
    description: 'Contact Sunaar for jewellery guidance, showroom visits and callback support.'
  },
  blog: {
    title: 'The Sunaar Journal | Sunaar The Jeweller',
    description: 'Read Sunaar jewellery stories, styling guidance and showroom advice.'
  }
};

function gallery(slug: string, title: string, category: string, specs: readonly GallerySpec[]) {
  return specs.map(([width, height, name], index) => ({
    id: `${slug}-${String(index + 1).padStart(2, '0')}`,
    name,
    category,
    enquiryText: `${title} collection ka ${name.toLocaleLowerCase('en-IN')} showroom me dekhna hai`,
    media: {
      src: `/site/images/collections/${slug}/${String(index + 1).padStart(2, '0')}.webp`,
      alt: `${name} from the Sunaar ${title} collection`,
      width,
      height,
      focalX: 0.5,
      focalY: 0.5
    }
  }));
}

function page(
  title: string,
  description: string,
  sections: Record<string, unknown>
): SitePageContent {
  return {
    title,
    isVisible: true,
    seo: { title: canonicalSeoTitleByPageTitle[title] ?? `${title} | Sunaar The Jeweller`, description },
    sections
  };
}

export const defaultSitePages: Record<string, SitePageContent> = {
  home: page(
    'Sunaar The Jeweller',
    'Explore Sunaar gold, diamond and bridal jewellery, verified offers, jewellery care and seven showrooms across Chandigarh, Delhi NCR, Noida and Jaipur.',
    {
      hero: {
        eyebrow: 'Hallmark and HUID guidance',
        heading: 'Sunaar The Jeweller',
        description: 'Fine gold, diamond and bridal jewellery, guided by verified value and a distinctly personal showroom experience.',
        primaryCta: { label: 'Explore collections', href: '/collections' },
        secondaryCta: { label: 'Find a showroom', href: '/stores' },
        media: {
          src: '/site/images/sanshi-hero-desktop-v1.webp',
          alt: 'Sunaar bride wearing a complete traditional gold jewellery ensemble',
          width: 1672,
          height: 941,
          focalX: 0.5,
          focalY: 0.5,
          tabletLandscape: {
            src: '/site/images/sanshi-hero-tablet-landscape-v1.webp',
            alt: 'Sunaar bride wearing a complete traditional gold jewellery ensemble',
            width: 1448,
            height: 1086,
            focalX: 0.5,
            focalY: 0.5
          },
          tabletPortrait: {
            src: '/site/images/sanshi-hero-tablet-portrait-v1.webp',
            alt: 'Sunaar bride wearing a complete traditional gold jewellery ensemble',
            width: 1600,
            height: 2000,
            focalX: 0.5,
            focalY: 0.5
          },
          mobile: {
            src: '/site/images/sanshi-hero-mobile-v1.webp',
            alt: 'Sunaar bride wearing a complete traditional gold jewellery ensemble',
            width: 1080,
            height: 1920,
            focalX: 0.5,
            focalY: 0.5
          }
        }
      },
      zeroMaking: {
        heading: '0% Making',
        comparisonAmount: 12000,
        description: 'Save at least Rs.12,000 on 10g gold jewellery, compared with another jeweller.',
        terms: "Regular, non-custom gold jewellery under current offer terms. Other jewellers' making charges may vary."
      },
      diamondOffer: {
        heading: 'On Diamond Jewellery',
        percentage: 50,
        description: 'A brighter reason to choose your next signature piece.',
        terms: 'Flat 50% off under the current offer. Eligible item, diamond value and final terms are confirmed at the showroom.',
        media: {
          src: '/site/images/diamond-editorial-official.webp',
          alt: 'Sunaar models wearing diamond jewellery',
          width: 1400,
          height: 1751,
          focalX: 0.5,
          focalY: 0,
          focalMobileX: 0.52,
          focalMobileY: 0
        }
      },
      collectionIntro: {
        eyebrow: 'The collection house',
        heading: 'Eight worlds. One unmistakable point of view.',
        description: 'From enamel-rich gold and bridal statements to diamonds designed for every day, explore authentic Sunaar collection imagery.',
        cta: { label: 'View all collections', href: '/collections' }
      },
      diamondStory: {
        eyebrow: 'Diamond Love / A closer look',
        heading: 'First, the fire. Then, the whole piece.',
        description: 'Scroll from the setting and stonework to the complete composition. Final design availability and price remain showroom-confirmed.',
        caption: 'Authentic Sunaar collection imagery',
        cta: { label: 'Explore Diamond Love', href: '/collections/diamond-love' },
        media: { src: '/site/images/diamond-03.webp', alt: 'Diamond rings and bracelet from the authentic Sunaar Diamond Love collection', width: 697, height: 840, focalX: 0.5, focalY: 0.5 }
      },
      flagshipStory: {
        media: { src: '/site/images/editorial-flagship.webp', alt: 'Editorial jewellery moment created for the Sunaar brand story', width: 1536, height: 1024, focalX: 0.5, focalY: 0.5 },
        stepOne: { eyebrow: 'The first look', heading: 'Jewellery should feel like recognition.', description: 'A silhouette, a finish, a detail that already feels personal before it is yours.' },
        stepTwo: { eyebrow: 'The considered choice', heading: 'Ask more. Compare closely.', description: 'Purity, weight, setting, making and service all belong in one honest conversation.' },
        stepThree: { eyebrow: 'The lasting relationship', heading: 'Chosen in a showroom. Cared for beyond it.', description: 'Visit support, jewellery care and a real team remain part of the Sunaar experience.' }
      },
      featuredIntro: {
        eyebrow: 'Featured jewellery',
        heading: 'A closer look at the house.',
        description: 'Authentic Sunaar collection imagery. Current design availability and the final quote are confirmed at the showroom.'
      },
      antiqueStory: {
        poster: { src: '/site/images/antique-dressing-start-v2.webp', alt: 'Editorial antique jewellery dressing sequence', width: 1536, height: 1024, focalX: 0.5, focalY: 0.5 },
        video: { src: '/site/media/antique-necklace-scroll.mp4', alt: 'Editorial animation of a woman putting on an antique gold and kundan necklace', width: 1536, height: 1024, focalX: 0.5, focalY: 0.5 },
        stepOne: { eyebrow: 'Antique / The first lift', heading: 'Presence begins before the clasp closes.', description: 'Scroll into the moment where weight, craft and silhouette meet.' },
        stepTwo: { eyebrow: 'Antique / Finding balance', heading: 'The necklace settles. The look takes shape.', description: 'Every layer changes how the piece sits, moves and frames the wearer.' },
        stepThree: { eyebrow: 'Antique / The complete look', heading: 'Then the jewellery becomes part of the person.', description: "Explore Sunaar's traditional collections and confirm the exact piece in a showroom." },
        cta: { label: 'Explore Kundan Glory', href: '/collections/kundan-glory' },
        note: 'Editorial visual. Product availability is showroom-confirmed.'
      },
      servicesStory: {
        eyebrow: 'Services & care',
        heading: 'The relationship continues after the selection.',
        description: 'Bring your jewellery to a Sunaar showroom for an assessment before any care or alteration work begins.',
        cta: { label: 'Explore services', href: '/services' },
        media: { src: '/site/images/editorial-craft.webp', alt: 'Editorial image of fine jewellery craftsmanship created for the Sunaar story', width: 1536, height: 1024, focalX: 0.5, focalY: 0.5 }
      },
      showroomStory: {
        eyebrow: 'Visit Sunaar',
        heading: 'Seven verified showrooms. One warm welcome.',
        description: 'Choose Chandigarh, Manimajra, Delhi NCR or Jaipur for a verified address, phone number and current timing.',
        cta: { label: 'All showroom details', href: '/stores' },
        media: { src: '/site/images/showrooms-official.webp', alt: 'Sunaar showroom network and team', width: 1800, height: 862, focalX: 0.5, focalY: 0.5 }
      },
      schemeStory: {
        eyebrow: 'Sunaar gold purchase schemes',
        heading: 'A disciplined way to plan for gold.',
        description: 'Compare Bandhan and SwarnaNidhi, then confirm current enrolment details directly with the Sunaar team.',
        cta: { label: 'Compare both schemes', href: '/gold-scheme' },
        media: { src: '/site/images/scheme-editorial-v2.webp', alt: 'Text-free editorial gold planning visual created for Sunaar', width: 1672, height: 941, focalX: 0.5, focalY: 0.5 }
      },
      loyaltyStory: {
        eyebrow: 'Sunaar loyalty',
        heading: 'Recognition that grows with the relationship.',
        description: 'Bronze to Platinum membership levels, with current earning and validity terms presented transparently.',
        cta: { label: 'View loyalty program', href: '/loyalty' }
      },
      brandStory: {
        eyebrow: 'The Sunaar point of view',
        heading: 'Purity, pricing integrity and partnership.',
        description: 'Sunaar emerged in 2022 with a clear purpose: to rethink the jewellery experience through transparent value, considered craft and relationships built to last.',
        cta: { label: 'Read our story', href: '/about' },
        media: { src: '/site/images/about-official.webp', alt: 'Sunaar The Jeweller brand story', width: 1600, height: 832, focalX: 0.5, focalY: 0.5 }
      },
      journalIntro: {
        eyebrow: 'The Sunaar journal',
        heading: 'Guidance before the showroom visit.',
        cta: { label: 'Visit the journal', href: '/blog' }
      }
    }
  ),
  collections: page(
    'Collections',
    "Explore eight authentic Sunaar gold, diamond, bridal, kundan, everyday and men's jewellery collections, with final availability confirmed at a showroom.",
    { hero: {
      eyebrow: 'The collection house',
      heading: 'Jewellery with eight distinct points of view.',
      description: 'Explore authentic Sunaar campaign and product imagery, then continue the conversation in a showroom for availability and a verified quote.',
      media: { src: '/site/images/diamond-editorial-official.webp', alt: 'Sunaar diamond jewellery editorial', width: 1400, height: 1751, focalX: 0.5, focalY: 0 }
    } }
  ),
  about: page(
    'About Sunaar',
    "Discover Sunaar The Jeweller's story of purity, pricing integrity, considered craftsmanship and personal guidance across seven showroom locations.",
    {
      hero: {
        eyebrow: 'Our story',
        heading: 'Purity and purpose, from the beginning.',
        description: 'Sunaar emerged in July 2022 with a clear purpose: to reimagine the jewellery experience through purity, pricing integrity and partnership.',
        media: { src: '/site/images/about-official.webp', alt: 'Sunaar The Jeweller brand campaign', width: 1600, height: 832, focalX: 0.5, focalY: 0 }
      },
      introduction: {
        eyebrow: 'Sunaar by STJ',
        heading: 'Value is more than a number.',
        paragraphOne: 'It is the confidence to ask about purity, the clarity to understand a quote and the assurance that a real team remains available after the purchase.',
        paragraphTwo: "From standalone retailers to families choosing a milestone piece, Sunaar's point of view is grounded in quality, transparency and mutual trust."
      },
      values: {
        first: { title: 'Purity', description: 'Hallmark and HUID guidance belongs at the centre of the conversation.' },
        second: { title: 'Integrity', description: 'Rates, offers and final bills are explained against the exact piece.' },
        third: { title: 'Partnership', description: 'Showroom guidance and jewellery care continue beyond selection.' }
      },
      craft: {
        eyebrow: 'Craft, considered',
        heading: 'Precision is quiet work.',
        description: 'The finished piece may carry the moment, but proportion, setting, finish and inspection are what allow it to do so with confidence.',
        caption: 'Editorial craftsmanship visual',
        cta: { label: 'Explore our promises', href: '/promises' },
        media: { src: '/site/images/editorial-craft.webp', alt: 'Editorial craftsmanship scene created for the Sunaar website', width: 1536, height: 1024, focalX: 0.5, focalY: 0.5 }
      }
    }
  ),
  promises: page(
    'Our Promises',
    'Read Sunaar guidance on hallmark and HUID, jewellery purity, transparent value, current offers, exchange evaluation and showroom-confirmed pricing.',
    {
      hero: { eyebrow: 'Our promises', heading: 'Clarity you can carry with you.', description: "Every fact shown here comes from Sunaar's verified public information. Final item details remain showroom-confirmed." },
      promises: {
        first: { title: 'Hallmark / HUID', description: 'Purity guidance and verified billing support.' },
        second: { title: '0% making', description: 'On regular, non-custom gold jewellery under current offer terms.' },
        third: { title: 'Diamond offer', description: 'Flat 50% offer is subject to design and showroom terms.' },
        fourth: { title: 'Old gold exchange', description: 'Transparent showroom evaluation and purity testing.' }
      },
      facts: {
        first: { title: 'Offer language stays precise.', description: '0% making is stated for regular, non-custom gold jewellery under current offer terms.' },
        second: { title: 'Diamond quotes stay item-specific.', description: 'Carat, quality, setting, certification and current showroom terms shape the final diamond quote.' },
        third: { title: 'Exchange begins with evaluation.', description: 'Old gold is assessed at the showroom through consent-led purity testing and verified valuation.' }
      }
    }
  ),
  services: page(
    'Jewellery Services',
    'Explore Sunaar showroom-led jewellery cleaning, repair, restoration, ring sizing and stone-care assessment across Chandigarh, Delhi NCR, Noida and Jaipur.',
    {
      hero: {
        eyebrow: 'Services and jewellery care',
        heading: 'Care that begins with a close look.',
        description: 'Cleaning, repairs, ring sizing and stone-setting guidance begin with a showroom assessment of the exact piece.',
        media: { src: '/site/images/services-clean-v2.webp', alt: 'Sunaar jewellery care assessment', width: 1867, height: 842, focalX: 0.42, focalY: 0.5 }
      },
      actionStory: {
        eyebrow: 'Care in motion',
        heading: 'Inspection is an action, not a promise on paper.',
        description: 'A close look at the setting, surface and construction comes before a service recommendation, timeline or charge.',
        pointOne: 'Inspect the exact piece',
        pointTwo: 'Explain the recommended work',
        pointThree: 'Proceed after confirmation',
        caption: 'Editorial service simulation',
        poster: { src: '/site/images/service-care-action-poster.webp', alt: 'Editorial jewellery care visual', width: 1536, height: 864, focalX: 0.5, focalY: 0.5 },
        video: { src: '/site/media/service-care-action-loop.mp4', alt: 'Editorial animation of a jeweller carefully inspecting and polishing a ring', width: 1536, height: 864, focalX: 0.5, focalY: 0.5 }
      },
      serviceIndex: {
        eyebrow: 'Showroom services',
        heading: 'Bring the piece. We will begin with what it needs.',
        description: 'Service feasibility, timeline and any charge are confirmed only after inspection.',
        first: { title: 'Jewellery cleaning', description: 'Bring back the finish and clarity of well-loved pieces.', prompt: 'Jewellery cleaning service ke baare me details chahiye' },
        second: { title: 'Repair & restoration', description: 'Assessment-led care for clasps, links and worn settings.', prompt: 'Jewellery repair service ke baare me details chahiye' },
        third: { title: 'Ring sizing', description: 'A careful fit assessment before any resizing work begins.', prompt: 'Ring sizing service ke baare me details chahiye' },
        fourth: { title: 'Stone care', description: 'Setting checks and replacement guidance at the showroom.', prompt: 'Stone care service ke baare me details chahiye' }
      },
      process: {
        eyebrow: 'A careful process',
        heading: 'Inspect. Explain. Confirm. Care.',
        stepOne: 'Show the exact piece at a Sunaar showroom.',
        stepTwo: 'Let the team inspect its material, construction and condition.',
        stepThree: 'Confirm the recommended work, expected timing and applicable charge.',
        stepFour: 'Proceed only after the service scope is clear.'
      },
      enquiry: {
        title: 'Request a service callback',
        introduction: 'Share the type of piece and the care you need. The showroom team can guide the next step.',
        defaultInterest: 'Jewellery service'
      }
    }
  ),
  'gold-scheme': page(
    'Sunaar Gold Purchase Schemes',
    'Compare the official Bandhan and SwarnaNidhi monthly gold purchase schemes and confirm current enrolment, benefit and redemption terms with Sunaar.',
    {
      sourceVersion: 'official-scheme-books-v3',
      hero: {
        eyebrow: 'Sunaar gold purchase schemes',
        heading: 'Choose a monthly rhythm for your jewellery plan.',
        description: 'Compare Bandhan and SwarnaNidhi using verified details from their official Sunaar scheme books.',
        media: { src: '/site/images/bandhan-hero-video-poster.webp', alt: 'Emerald jewellery presentation box on deep velvet', width: 1280, height: 720, focalX: 0.5, focalY: 0.5 }
      },
      heroExperience: {
        heading: 'Choose a monthly rhythm for your jewellery plan.',
        description: 'Compare Bandhan and SwarnaNidhi using verified details from their official Sunaar scheme books.',
        primaryCta: 'Compare both schemes',
        secondaryCta: 'Ask the Sunaar team',
        poster: { src: '/site/images/bandhan-hero-video-poster.webp', alt: 'Emerald jewellery presentation box on deep velvet', width: 1280, height: 720, focalX: 0.5, focalY: 0.5 },
        video: { src: '/site/media/bandhan-hero-loop.mp4', alt: 'Cinematic Sunaar jewellery planning scene', width: 1920, height: 1080, focalX: 0.5, focalY: 0.5 }
      },
      facts: {
        bandhanValue: 'Bandhan',
        bandhanLabel: '9 fixed monthly installments',
        swarnanidhiValue: 'SwarnaNidhi',
        swarnanidhiLabel: '8 fixed monthly installments',
        rateValue: 'Purchase-day rate',
        rateLabel: 'prevailing Sunaar gold rate',
        paymentValue: 'App or showroom',
        paymentLabel: 'supported payment routes',
        note: 'Official scheme-book summary. Current enrolment, payment, benefit and redemption terms must be confirmed with Sunaar. Terms and conditions apply.'
      },
      schemes: {
        bandhan: {
          name: 'Bandhan',
          eyebrow: '9-month gold purchase scheme',
          summary: 'One fixed monthly installment for up to 9 months, with a minimum 6-month lock-in and jewellery redemption eligibility after completing at least 6 months under current terms.',
          amountNote: 'Choose one fixed monthly installment with the Sunaar team. The supplied passbook does not publish a general minimum or maximum installment for Bandhan.',
          benefit: 'The applicable jewellery-purchase benefit depends on completed tenure from 6 to 9 months. Confirm the current written benefit schedule with Sunaar before enrolment.',
          cover: { src: '/site/images/scheme-bandhan-official.webp', alt: 'Official Sunaar Bandhan gold purchase scheme customer book cover', width: 1600, height: 858, focalX: 0.5, focalY: 0.5 }
        },
        swarnanidhi: {
          name: 'SwarnaNidhi',
          eyebrow: '8-installment gold purchase scheme',
          summary: 'Eight fixed monthly installments toward a later jewellery purchase. The supplied wording around the 240-day maturity and redemption timing is inconsistent, so the exact eligible date must be confirmed in writing during enrolment. Selected eligible customers may receive a stop-payment benefit under current written Sunaar terms.',
          amountNote: 'Minimum Rs.1,000 per month, with higher installments in multiples of Rs.1,000, according to the supplied scheme book.',
          benefit: 'At scheme completion, the supplied passbook mentions 0% making charges on eligible gold jewellery and Flat 50% off on eligible diamond jewellery under applicable terms. Sunaar has also confirmed that selected eligible SwarnaNidhi customers may receive a stop-payment benefit; selection status and the effective installment must be confirmed in writing.',
          cover: { src: '/site/images/scheme-swarnanidhi-official.webp', alt: 'Official Sunaar SwarnaNidhi gold purchase scheme customer book cover', width: 1600, height: 858, focalX: 0.5, focalY: 0.5 }
        }
      },
      journey: {
        heading: 'A monthly rhythm backed by an official scheme record.',
        poster: { src: '/site/images/bandhan-coin-journey-poster.webp', alt: 'Gold coins transforming into an ornate bracelet', width: 1280, height: 720, focalX: 0.5, focalY: 0.5 },
        video: { src: '/site/media/bandhan-coin-journey.mp4', alt: 'Gold coins transforming into an ornate bracelet', width: 1280, height: 720, focalX: 0.5, focalY: 0.5 }
      },
      planner: {
        eyebrow: 'Contribution planner',
        heading: 'Plan the contribution. Confirm the benefit separately.',
        redemptionNote: 'This planner totals proposed contributions only. It does not calculate scheme benefits, taxes, gold price or final jewellery value.'
      },
      benefits: {
        heading: 'Know the schedule before you commit.',
        poster: { src: '/site/images/bandhan-redemption-video-poster.webp', alt: 'Gold jewellery presented beside a planning notebook', width: 1280, height: 720, focalX: 0.5, focalY: 0.5 },
        video: { src: '/site/media/bandhan-redemption-loop.mp4', alt: 'Gold jewellery revealed beside a planning notebook', width: 1280, height: 720, focalX: 0.5, focalY: 0.5 }
      },
      payments: {
        eyebrow: 'Ways to pay',
        heading: 'Continue monthly through the app or at a showroom.',
        appTitle: 'Sunaar mobile app',
        appDescription: 'Use the official Sunaar app for the applicable monthly payment flow and keep the digital confirmation for your records.',
        showroomTitle: 'Sunaar showroom',
        showroomDescription: 'The supplied scheme books list cash, card, online payment, cheque and demand draft through the showroom. Outstation cheques are not accepted.'
      },
      transparency: {
        valueTitle: 'Jewellery value, not cash',
        valueDescription: 'The scheme books describe installments as an advance toward jewellery. Refund, transfer and closure conditions depend on the selected scheme.',
        makingTitle: 'Benefits follow written terms',
        makingDescription: 'Benefit eligibility depends on the selected scheme, completed tenure, eligible jewellery and current written terms.',
        structureTitle: 'Purchase-day gold rate',
        structureDescription: 'The prevailing Sunaar gold rate on the jewellery purchase date is used for the invoice.',
        enrolmentTitle: 'Official record for every payment',
        enrolmentDescription: 'Keep the customer book updated or collect a computerised receipt from the showroom for every installment.',
        disciplineTitle: 'Missed-payment terms matter',
        disciplineDescription: 'The supplied terms say that failing to pay more than three monthly installments may suspend the account. Confirm how this applies to your selected scheme.',
        closureTitle: 'Premature closure is jewellery-led',
        closureDescription: 'The supplied books allow accumulated installments to be used toward jewellery without the scheme discount on premature closure; they do not promise a cash payout.',
        bookTitle: 'Bring the original customer book',
        bookDescription: 'The original scheme book and payment records are required for redemption. The Bandhan passbook also lists a Rs.200 returned-cheque charge.',
        confirmationTitle: 'Confirm before you begin',
        confirmationDescription: 'Identity documents, bank details, installment amount, current benefit schedule and redemption terms are confirmed during enrolment.'
      },
      faq: {
        first: { question: 'Which Sunaar gold purchase schemes are shown here?', answer: 'The official scheme books supplied by Sunaar describe Bandhan as a 9-month gold purchase scheme and SwarnaNidhi as an 8-installment gold purchase scheme. Current enrolment and terms are confirmed by the Sunaar team.' },
        second: { question: 'How does the Bandhan scheme work?', answer: 'Bandhan uses one fixed monthly installment for up to 9 months. Its scheme book states a minimum 6-month lock-in and eligibility to redeem after completing at least 6 months, subject to the applicable benefit and current terms confirmed by Sunaar.' },
        third: { question: 'How does the SwarnaNidhi scheme work?', answer: 'SwarnaNidhi uses 8 fixed monthly installments. Its scheme book states a minimum installment of Rs.1,000 and higher amounts in multiples of Rs.1,000. The supplied wording around the 240-day maturity and redemption timing is inconsistent, so confirm the exact eligible date in writing during enrolment.' },
        fourth: { question: 'Does SwarnaNidhi include a stop-payment benefit?', answer: 'Sunaar has confirmed that selected eligible customers in the 8-installment SwarnaNidhi scheme may receive a stop-payment benefit. Selection status, the effective installment and current conditions must be confirmed in writing by Sunaar; the website does not calculate or guarantee this benefit.' },
        fifth: { question: 'What jewellery benefits are mentioned in the scheme books?', answer: 'The supplied scheme books mention 0% making charges on eligible 22KT gold jewellery and Flat 50% off on eligible diamond jewellery under the applicable scheme and product terms. Taxes, surcharges and final eligibility are confirmed at purchase.' },
        sixth: { question: 'How can monthly payments be made?', answer: 'The scheme books list the Sunaar app and showroom-supported modes including cash, card, online payment, cheque and demand draft. Outstation cheques are not accepted. Keep the official receipt or scheme-book entry for every payment.' },
        seventh: { question: 'What happens if payments stop or the scheme closes early?', answer: 'The supplied terms say that missing more than three monthly installments may suspend the account. On premature closure, accumulated installments can be used toward jewellery without the scheme discount; they are not presented as a promised cash payout. Confirm the written closure terms before enrolment.' },
        eighth: { question: 'Which gold rate applies when jewellery is purchased?', answer: 'The scheme books state that the prevailing Sunaar gold rate on the date of purchase is used for the invoice. The final jewellery value, taxes and applicable charges are confirmed at the showroom.' },
        ninth: { question: 'Can I enrol through this website?', answer: 'No. This website only sends an enquiry or callback request. Scheme selection, identity documents, bank details, installment amount, benefit schedule and enrolment are completed with the Sunaar team.' }
      },
      enquiry: {
        title: 'Speak with the scheme team',
        introduction: 'Share your city and callback details. This website does not complete enrolment.',
        defaultInterest: 'Sunaar Gold Purchase Schemes',
        whatsappCta: 'WhatsApp Sunaar',
        chatCta: 'Chat with Sunaar'
      }
    }
  ),
  loyalty: page(
    'Sunaar Loyalty',
    'Learn how the Sunaar loyalty program works, including membership levels, points validity and showroom-confirmed eligibility under current program terms.',
    {
      hero: { eyebrow: 'Sunaar loyalty program', heading: 'Recognition that grows with every chapter.', description: 'Move from Bronze to Platinum under the current official earning and validity terms.' },
      membership: {
        eyebrow: 'Membership levels',
        heading: 'A clear path from Bronze to Platinum.',
        description: 'Spend thresholds are shown from the current official program. Exact earning by category is confirmed by Sunaar before purchase.',
        bronze: '0 - 4.99 Lacs',
        silver: '5 Lacs & above',
        gold: '15 Lacs & above',
        platinum: '25 Lacs & above',
        validity: 'Badges valid for 2 years. Points valid for 12 months under the current official program terms.',
        officialUrl: '/contact'
      }
    }
  ),
  stores: page(
    'Our Showrooms',
    'Find seven verified Sunaar showroom addresses, phone numbers, directions and visit timings across Chandigarh, Manimajra, Delhi NCR, Noida and Jaipur.',
    { hero: { eyebrow: 'Visit Sunaar', heading: 'Seven destinations. One personal welcome.' } }
  ),
  contact: page(
    'Contact Sunaar',
    'Contact Sunaar for jewellery guidance, gold rates, old-gold exchange questions, showroom visits, callbacks and verified support across seven locations.',
    {
      hero: { eyebrow: 'Contact Sunaar', heading: 'Tell us what you are looking for.', description: 'A collection, a service, an exchange question or the nearest showroom. Start wherever you are.' },
      directContact: { phoneLabel: 'Call or WhatsApp', botLabel: 'Multilingual help', botTitle: 'Ask Sunaar Bot' },
      enquiry: { title: 'Request a callback', introduction: 'Share a few details and a Sunaar representative can contact you.' },
      locations: { eyebrow: 'Verified locations', heading: 'Seven places to meet Sunaar.' }
    }
  ),
  blog: page(
    'The Sunaar Journal',
    'Read practical Sunaar jewellery guidance on traditional styling, hallmark and HUID, choosing a trusted showroom, diamond quality and jewellery care.',
    {
      hero: { eyebrow: 'The Sunaar journal', heading: 'Guidance, craft and the choices behind jewellery.', description: 'Explore selected stories from the official Sunaar journal.' },
      articles: {
        first: { title: 'Traditional necklaces, thoughtfully styled', excerpt: 'A practical guide to matching necklace form with a saree and occasion.', href: '/blog/traditional-necklace-for-saree', media: { src: '/site/images/blog-01.webp', alt: 'Traditional jewellery styling by Sunaar', width: 900, height: 1241, focalX: 0.5, focalY: 0.5 } },
        second: { title: 'Finding the right jewellery showroom', excerpt: 'What to look for when comparing guidance, selection and after-care.', href: '/blog/best-jewellery-showroom-near-me', media: { src: '/site/images/blog-02.webp', alt: 'Fine jewellery editorial by Sunaar', width: 900, height: 1351, focalX: 0.5, focalY: 0.5 } },
        third: { title: 'Gold and diamond, in balance', excerpt: 'How metal, setting and wearability shape a considered jewellery choice.', href: '/blog/diamond-jewellery-in-chandigarh', media: { src: '/site/images/blog-03.webp', alt: 'Gold and diamond jewellery story by Sunaar', width: 1200, height: 717, focalX: 0.5, focalY: 0.5 } }
      }
    }
  )
};

export const defaultSiteCollections: SiteCollectionContent[] = [
  {
    slug: 'turkish-treasure', title: 'Turkish Treasure', eyebrow: 'Enamel artistry',
    shortDescription: 'Intricate enamel details meet expressive gold forms.',
    story: 'A vivid collection shaped around layered motifs, rhythmic links and rich enamel accents. Explore the pieces in person for current availability and a precise showroom quote.',
    enquiryText: 'Turkish Treasure collection showroom me explore karni hai', heroMode: 'portrait',
    hero: { src: '/site/images/turkish-01.webp', width: 591, height: 739, alt: 'Turkish Treasure enamel gold necklace and earrings', focalX: 0.5, focalY: 0.5 },
    gallery: gallery('turkish-treasure', 'Turkish Treasure', 'Enamel gold jewellery', [
      [522, 541, 'Enamel drop earrings'], [517, 541, 'Geometric enamel earrings'], [591, 739, 'Floral enamel necklace set'],
      [340, 366, 'Emerald motif earrings'], [340, 366, 'Enamel hoop earrings'], [340, 366, 'Coral enamel drops'], [339, 366, 'Deep green enamel earrings']
    ])
  },
  {
    slug: 'swarna-mohini', title: 'Swarna Mohini', eyebrow: 'Modern gold',
    shortDescription: 'Fluid gold silhouettes with a quietly contemporary spirit.',
    story: 'Swarna Mohini brings expressive gold workmanship into a polished, modern vocabulary. Every piece should be experienced at a showroom where weight, purity and current quote can be confirmed.',
    enquiryText: 'Swarna Mohini collection showroom me explore karni hai', heroMode: 'portrait',
    hero: { src: '/site/images/mohini-01.webp', width: 724, height: 822, alt: 'Swarna Mohini gold necklace editorial by Sunaar', focalX: 0.5, focalY: 0.5 },
    gallery: gallery('swarna-mohini', 'Swarna Mohini', 'Gold jewellery', [
      [506, 580, 'Textured gold bangles'], [874, 946, 'Sculpted gold necklace set'], [724, 822, 'Pendant chain selection'],
      [538, 588, 'Filigree statement earrings'], [1254, 523, 'Everyday gold ring edit'], [734, 917, 'Temple pendant selection']
    ])
  },
  {
    slug: 'luxe-gents', title: 'Luxe Gents', eyebrow: 'Made for him',
    shortDescription: 'Confident rings, bracelets and refined everyday signatures.',
    story: 'Luxe Gents balances strength with considered detail across statement and everyday pieces. Visit a Sunaar showroom to compare designs, fit and current pricing.',
    enquiryText: 'Luxe Gents collection showroom me explore karni hai', heroMode: 'wide',
    hero: { src: '/site/images/luxe-hero.webp', width: 1600, height: 784, alt: 'Luxe Gents gold jewellery collection by Sunaar', focalX: 0.5, focalY: 0.5 },
    gallery: gallery('luxe-gents', 'Luxe Gents', "Men's jewellery", [
      [394, 396, 'Signature ring and bracelet'], [394, 396, 'Dual-tone gold bracelets'], [529, 675, "Men's chain selection"],
      [529, 675, 'Fine gold chain study'], [529, 675, 'Cuban-link gold chain'], [394, 396, 'Emblem signet pair'],
      [394, 396, 'Sculpted signet ring'], [393, 396, 'Refined gold kadas'], [394, 395, 'Bracelet and ring styling']
    ])
  },
  {
    slug: 'mangalam', title: 'Mangalam', eyebrow: 'Auspicious beginnings',
    shortDescription: 'Wedding jewellery composed for ceremonies and celebration.',
    story: 'Mangalam honours meaningful beginnings through layered gold forms and ceremonial detail. The showroom team can guide you through complete sets, weights and styling.',
    enquiryText: 'Mangalam collection showroom me explore karni hai', heroMode: 'wide',
    hero: { src: '/site/images/mangalam-hero.webp', width: 1600, height: 801, alt: 'Mangalam wedding jewellery collection by Sunaar', focalX: 0.5, focalY: 0.5 },
    gallery: gallery('mangalam', 'Mangalam', 'Wedding gold jewellery', [
      [724, 760, 'Green bead bridal set'], [731, 908, 'Ceremonial jhumka earrings'], [572, 697, 'Navratna gold kadas'],
      [567, 701, 'Ruby-accent gold kadas'], [730, 908, 'Temple necklace set'], [731, 909, 'Auspicious pendant set'],
      [567, 697, 'Temple jhumka pair'], [567, 717, 'Navratna statement ring']
    ])
  },
  {
    slug: 'bridal-edit', title: 'Bridal Edit', eyebrow: 'The wedding curation',
    shortDescription: 'Bridal silhouettes selected for a complete celebration look.',
    story: 'The Bridal Edit brings together expressive necklaces, earrings and coordinated details. Book a consultation to explore combinations against your outfit, occasion and budget.',
    enquiryText: 'Bridal Edit collection showroom me explore karni hai', heroMode: 'wide',
    hero: { src: '/site/images/about-official.webp', width: 1600, height: 832, alt: 'Sunaar bridal jewellery editorial', focalX: 0.5, focalY: 0.5 },
    gallery: gallery('bridal-edit', 'Bridal Edit', 'Bridal jewellery', [
      [845, 978, 'Bridal styling portrait'], [562, 459, 'Emerald bridal necklace'], [586, 461, 'Stone-set bridal bangles'],
      [586, 461, 'Heritage bridal kada'], [354, 518, 'Gold choker styling'], [385, 475, 'Pastel bridal ensemble'], [379, 466, 'Classic bridal necklace']
    ])
  },
  {
    slug: 'diamond-love', title: 'Diamond Love', eyebrow: 'Light, considered',
    shortDescription: 'Diamond jewellery composed for occasion and everyday brilliance.',
    story: 'Diamond Love explores graceful settings and confident silhouettes. Diamond quality, carat, certification, setting and the current showroom offer determine the final quote.',
    enquiryText: 'Diamond Love collection showroom me explore karni hai', heroMode: 'portrait',
    hero: { src: '/site/images/diamond-editorial-official.webp', width: 1400, height: 1751, alt: 'Diamond Love jewellery editorial by Sunaar', focalX: 0.5, focalY: 0.5 },
    gallery: gallery('diamond-love', 'Diamond Love', 'Diamond jewellery', [
      [604, 740, 'Emerald evening necklace'], [463, 550, 'Diamond bracelet trio'], [463, 550, 'Diamond bangle pair'],
      [538, 693, 'Statement diamond earrings'], [669, 783, 'Rose-cut diamond necklace'], [695, 970, 'Ruby diamond cocktail ring'],
      [538, 693, 'Sculpted diamond ring'], [697, 840, 'Diamond bracelet styling']
    ])
  },
  {
    slug: 'kundan-glory', title: 'Kundan Glory', eyebrow: 'Heritage, illuminated',
    shortDescription: 'Kundan craft with a rich ceremonial presence.',
    story: 'Kundan Glory is rooted in heritage craftsmanship and occasion dressing. Explore the scale, colours and finishing in person with Sunaar\'s showroom team.',
    enquiryText: 'Kundan Glory collection showroom me explore karni hai', heroMode: 'portrait',
    hero: { src: '/site/images/kundan-01.webp', width: 744, height: 879, alt: 'Kundan Glory heritage necklace and earrings', focalX: 0.5, focalY: 0.5 },
    gallery: gallery('kundan-glory', 'Kundan Glory', 'Kundan jewellery', [
      [651, 604, 'Green kundan necklace set'], [651, 604, 'Emerald kundan set'], [542, 641, 'Heritage kundan bangles'],
      [542, 641, 'Ruby bead kundan necklace'], [542, 641, 'Emerald kundan earrings'], [685, 832, 'Kundan jhumka styling'],
      [449, 545, 'Emerald statement bangle'], [440, 535, 'Heritage kundan ring']
    ])
  },
  {
    slug: 'daily-bling', title: 'Daily Bling', eyebrow: 'Everyday light',
    shortDescription: 'Easy diamond and gold accents for life in motion.',
    story: 'Daily Bling is a lighter expression of fine jewellery, designed around versatile styling. Ask the showroom team for current pieces, metal details and a verified quote.',
    enquiryText: 'Daily Bling collection showroom me explore karni hai', heroMode: 'wide',
    hero: { src: '/site/images/daily-hero.webp', width: 1600, height: 800, alt: 'Daily Bling fine jewellery editorial by Sunaar', focalX: 0.5, focalY: 0.5 },
    gallery: gallery('daily-bling', 'Daily Bling', 'Everyday fine jewellery', [
      [721, 876, 'Everyday ring and bracelet styling'], [622, 830, 'Diamond ring styling'], [680, 725, 'Everyday ring selection'],
      [721, 958, 'Fine bracelet styling'], [725, 934, 'Floral everyday earrings'], [725, 936, 'Diamond cocktail ring'],
      [579, 771, 'Everyday statement ring'], [521, 798, 'Diamond bracelet styling'], [621, 827, 'Daily signature ring']
    ])
  }
];

export const defaultSiteBusinessFacts: Array<{
  key: string;
  category: string;
  label: string;
  value: SiteBusinessFactValue;
  isPublic: boolean;
  sharedWithBot: boolean;
}> = [
  { key: 'brand.name', category: 'brand', label: 'Brand name', value: { text: 'Sunaar The Jeweller' }, isPublic: true, sharedWithBot: true },
  { key: 'contact.whatsapp', category: 'contact', label: 'WhatsApp contact', value: { phone: '+91 7028970289', url: 'https://wa.me/917028970289' }, isPublic: true, sharedWithBot: true },
  { key: 'contact.crm_helpline', category: 'contact', label: 'CRM helpline', value: { phone: '+91 8968827022' }, isPublic: true, sharedWithBot: true },
  { key: 'offer.zero_making', category: 'offer', label: 'Zero making offer', value: { enabled: true, amount: 0, unit: 'percent', text: '0% making charges on regular, non-custom gold jewellery under current offer terms.' }, isPublic: true, sharedWithBot: true },
  { key: 'offer.diamond_value', category: 'offer', label: 'Diamond value offer', value: { enabled: true, amount: 50, unit: 'percent', text: 'Flat 50% off on diamond value under current showroom offer terms.' }, isPublic: true, sharedWithBot: true },
  { key: 'tax.jewellery_gst', category: 'policy', label: 'Jewellery GST', value: { amount: 3, unit: 'percent', text: 'Jewellery purchases have approximately 3% GST; the final invoice confirms applicable charges.' }, isPublic: true, sharedWithBot: true },
  { key: 'policy.online_ordering', category: 'policy', label: 'Online ordering', value: { enabled: false, text: 'Sunaar does not take online jewellery orders. Customers can visit a showroom for current stock and final confirmation.' }, isPublic: true, sharedWithBot: true },
  { key: 'scheme.public_name', category: 'policy', label: 'Gold purchase scheme names', value: { text: 'Sunaar Bandhan and SwarnaNidhi Gold Purchase Schemes' }, isPublic: true, sharedWithBot: true },
  { key: 'scheme.official_terms', category: 'policy', label: 'Gold purchase scheme verification', value: { text: 'Bandhan uses a 9-month schedule with a minimum 6-month lock-in. SwarnaNidhi uses 8 fixed monthly installments with a minimum Rs.1,000 installment in multiples of Rs.1,000. Selected eligible SwarnaNidhi customers may receive a stop-payment benefit under current written Sunaar terms. The supplied books contain conflicting Bandhan benefit descriptions and inconsistent SwarnaNidhi 240-day timing wording, so exact benefits and redemption dates must be confirmed in writing during enrolment.' }, isPublic: true, sharedWithBot: true },
  { key: 'scheme.swarnanidhi_stop_payment', category: 'policy', label: 'SwarnaNidhi selected-customer benefit', value: { enabled: true, text: 'Selected eligible customers in the 8-installment SwarnaNidhi scheme may receive a stop-payment benefit. Selection status, effective installment and current conditions require written confirmation from Sunaar.' }, isPublic: true, sharedWithBot: true }
];

export const defaultSiteStores: SiteStoreContent[] = [
  { key: 'chandigarh', name: 'Chandigarh showroom', city: 'Chandigarh', address: 'Sector 22D, SCF 22, Jewellery Market', phone: '+91 86997-77022', timing: '10:30 AM to 8:15 PM', pincode: '160022' },
  { key: 'manimajra', name: 'NAC Manimajra showroom', city: 'Panchkula / Manimajra', address: 'SCO 821, Sector 13, NAC, Manimajra, Chandigarh 160101', phone: '+91 90565-55022', timing: '10:30 AM to 8:15 PM', pincode: '160101' },
  { key: 'lajpat', name: 'New Delhi Lajpat Nagar showroom', city: 'New Delhi', address: 'E 23 A Central Market, Lajpat Nagar-2, New Delhi 110024', phone: '+91 90569-04615', timing: '10:45 AM to 8:30 PM', pincode: '110024' },
  { key: 'rajouri', name: 'New Delhi Rajouri Garden showroom', city: 'New Delhi', address: 'A-21, Block D, Opp. Metro Pillar 403, Vishal Enclave, New Delhi 110027', phone: '+91 9875929296', timing: '10:45 AM to 8:30 PM', pincode: '110027' },
  { key: 'pitampura', name: 'New Delhi Pitampura showroom', city: 'New Delhi', address: '35, Nishant Kunj, Metro Pillar 334, North EX, Pitampura, Delhi 110034', phone: '+91 90569-05222', timing: '10:45 AM to 8:30 PM', pincode: '110034' },
  {
    key: 'noida',
    name: 'Wave One, Sector 18',
    city: 'Noida',
    address: 'Block G, GF, FF, SF, SCO/07, Wave One, Plot L2A, Sector 18, Noida, Uttar Pradesh 201301',
    phone: '+91 7028970289',
    timing: '11:00 AM to 8:30 PM',
    email: 'n18.sunaar@thestjgroup.com',
    pincode: '201301',
    directionsUrl: 'https://www.google.com/maps/search/?api=1&query=Block%20G%2C%20GF%2C%20FF%2C%20SF%2C%20SCO%2F07%2C%20Wave%20One%2C%20Plot%20L2A%2C%20Sector%2018%2C%20Noida%2C%20Uttar%20Pradesh%20201301'
  },
  { key: 'jaipur', name: 'Jaipur showroom', city: 'Jaipur', address: 'Jaipuria Mansion, Plot No. A-1, Arvind Marg, Panch Batti, C Scheme, Ashok Nagar, Jaipur, Rajasthan 302001', phone: '+91 9875932144', timing: '11:00 AM to 8:30 PM', pincode: '302001' }
];
