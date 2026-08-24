import {
  BadgePercent,
  Gem,
  HandHeart,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
  Wrench
} from 'lucide-react';
import { collectionGalleryPieces } from './collectionGalleryData';

export type SiteImageSource = {
  src: string;
  width: number;
  height: number;
  alt: string;
  focalX?: number;
  focalY?: number;
  focalMobileX?: number;
  focalMobileY?: number;
};

export type SiteImage = SiteImageSource & {
  mobile?: SiteImageSource;
};

export type JewelleryPiece = SiteImage & {
  name: string;
  category: string;
  description?: string;
  enquiry: string;
};

export type Collection = {
  slug: string;
  title: string;
  eyebrow: string;
  shortDescription: string;
  story: string;
  hero: SiteImage;
  heroMode?: 'wide' | 'portrait';
  pieces: JewelleryPiece[];
};

export type BlogArticleSection = {
  title: string;
  paragraphs: string[];
  checks?: string[];
};

export type BlogArticle = {
  slug: string;
  kicker: string;
  title: string;
  introduction: string;
  image: SiteImage;
  sections: BlogArticleSection[];
  cta: {
    label: string;
    href: string;
  };
};

export const collections: Collection[] = [
  {
    slug: 'turkish-treasure',
    title: 'Turkish Treasure',
    eyebrow: 'Enamel artistry',
    shortDescription: 'Intricate enamel details meet expressive gold forms.',
    story:
      'A vivid collection shaped around layered motifs, rhythmic links and rich enamel accents. Explore the pieces in person for current availability and a precise showroom quote.',
    hero: {
      src: '/site/images/turkish-01.webp',
      width: 591,
      height: 739,
      alt: 'Turkish Treasure enamel gold necklace and earrings'
    },
    heroMode: 'portrait',
    pieces: collectionGalleryPieces['turkish-treasure'] ?? []
  },
  {
    slug: 'swarna-mohini',
    title: 'Swarna Mohini',
    eyebrow: 'Modern gold',
    shortDescription: 'Fluid gold silhouettes with a quietly contemporary spirit.',
    story:
      'Swarna Mohini brings expressive gold workmanship into a polished, modern vocabulary. Every piece should be experienced at a showroom where weight, purity and current quote can be confirmed.',
    hero: {
      src: '/site/images/mohini-01.webp',
      width: 724,
      height: 822,
      alt: 'Swarna Mohini gold necklace editorial by Sunaar'
    },
    heroMode: 'portrait',
    pieces: collectionGalleryPieces['swarna-mohini'] ?? []
  },
  {
    slug: 'luxe-gents',
    title: 'Luxe Gents',
    eyebrow: 'Made for him',
    shortDescription: 'Confident rings, bracelets and refined everyday signatures.',
    story:
      'Luxe Gents balances strength with considered detail across statement and everyday pieces. Visit a Sunaar showroom to compare designs, fit and current pricing.',
    hero: {
      src: '/site/images/luxe-hero.webp',
      width: 1600,
      height: 784,
      alt: 'Luxe Gents gold jewellery collection by Sunaar'
    },
    pieces: collectionGalleryPieces['luxe-gents'] ?? []
  },
  {
    slug: 'mangalam',
    title: 'Mangalam',
    eyebrow: 'Auspicious beginnings',
    shortDescription: 'Wedding jewellery composed for ceremonies and celebration.',
    story:
      'Mangalam honours meaningful beginnings through layered gold forms and ceremonial detail. The showroom team can guide you through complete sets, weights and styling.',
    hero: {
      src: '/site/images/mangalam-hero.webp',
      width: 1600,
      height: 801,
      alt: 'Mangalam wedding jewellery collection by Sunaar'
    },
    pieces: collectionGalleryPieces.mangalam ?? []
  },
  {
    slug: 'bridal-edit',
    title: 'Bridal Edit',
    eyebrow: 'The wedding curation',
    shortDescription: 'Bridal silhouettes selected for a complete celebration look.',
    story:
      'The Bridal Edit brings together expressive necklaces, earrings and coordinated details. Book a consultation to explore combinations against your outfit, occasion and budget.',
    hero: {
      src: '/site/images/about-official.webp',
      width: 1600,
      height: 832,
      alt: 'Sunaar bridal jewellery editorial'
    },
    pieces: collectionGalleryPieces['bridal-edit'] ?? []
  },
  {
    slug: 'diamond-love',
    title: 'Diamond Love',
    eyebrow: 'Light, considered',
    shortDescription: 'Diamond jewellery composed for occasion and everyday brilliance.',
    story:
      'Diamond Love explores graceful settings and confident silhouettes. Diamond quality, carat, certification, setting and the current showroom offer determine the final quote.',
    hero: {
      src: '/site/images/diamond-editorial-official.webp',
      width: 1400,
      height: 1751,
      alt: 'Diamond Love jewellery editorial by Sunaar'
    },
    heroMode: 'portrait',
    pieces: collectionGalleryPieces['diamond-love'] ?? []
  },
  {
    slug: 'kundan-glory',
    title: 'Kundan Glory',
    eyebrow: 'Heritage, illuminated',
    shortDescription: 'Kundan craft with a rich ceremonial presence.',
    story:
      'Kundan Glory is rooted in heritage craftsmanship and occasion dressing. Explore the scale, colours and finishing in person with Sunaar’s showroom team.',
    hero: {
      src: '/site/images/kundan-01.webp',
      width: 744,
      height: 879,
      alt: 'Kundan Glory heritage necklace and earrings'
    },
    heroMode: 'portrait',
    pieces: collectionGalleryPieces['kundan-glory'] ?? []
  },
  {
    slug: 'daily-bling',
    title: 'Daily Bling',
    eyebrow: 'Everyday light',
    shortDescription: 'Easy diamond and gold accents for life in motion.',
    story:
      'Daily Bling is a lighter expression of fine jewellery, designed around versatile styling. Ask the showroom team for current pieces, metal details and a verified quote.',
    hero: {
      src: '/site/images/daily-hero.webp',
      width: 1600,
      height: 800,
      alt: 'Daily Bling fine jewellery editorial by Sunaar'
    },
    pieces: collectionGalleryPieces['daily-bling'] ?? []
  }
];

export const featuredPieces = [
  collections[0]?.pieces[0],
  collections[1]?.pieces[1],
  collections[2]?.pieces[0],
  collections[5]?.pieces[2],
  collections[6]?.pieces[0],
  collections[7]?.pieces[1]
].filter((piece): piece is JewelleryPiece => piece !== undefined);

export const publicPromises = [
  {
    title: 'Hallmark / HUID',
    body: 'Purity guidance and verified billing support.',
    icon: ShieldCheck
  },
  {
    title: '0% making',
    body: 'On regular, non-custom gold jewellery under current offer terms.',
    icon: BadgePercent
  },
  {
    title: 'Diamond offer',
    body: 'Flat 50% offer is subject to design and showroom terms.',
    icon: Gem
  },
  {
    title: 'Old gold exchange',
    body: 'Transparent showroom evaluation and purity testing.',
    icon: RefreshCw
  }
];

export const services = [
  {
    title: 'Jewellery cleaning',
    body: 'Bring back the finish and clarity of well-loved pieces.',
    icon: Sparkles,
    prompt: 'Jewellery cleaning service ke details chahiye'
  },
  {
    title: 'Repair & restoration',
    body: 'Assessment-led care for clasps, links and worn settings.',
    icon: Wrench,
    prompt: 'Jewellery repair service ke liye help chahiye'
  },
  {
    title: 'Ring sizing',
    body: 'A careful fit assessment before any resizing work begins.',
    icon: Scale,
    prompt: 'Ring sizing service ke baare me batao'
  },
  {
    title: 'Stone care',
    body: 'Setting checks and replacement guidance at the showroom.',
    icon: HandHeart,
    prompt: 'Stone replacement ya setting check karwani hai'
  }
];

export const blogStories = [
  {
    title: 'Traditional necklaces, thoughtfully styled',
    excerpt: 'A practical guide to matching necklace form with a saree and occasion.',
    image: {
      src: '/site/images/blog-01.webp',
      width: 900,
      height: 1241,
      alt: 'Traditional jewellery styling by Sunaar'
    },
    href: '/blog/traditional-necklace-for-saree'
  },
  {
    title: 'Finding the right jewellery showroom',
    excerpt: 'What to look for when comparing guidance, selection and after-care.',
    image: {
      src: '/site/images/blog-02.webp',
      width: 900,
      height: 1351,
      alt: 'Fine jewellery editorial by Sunaar'
    },
    href: '/blog/best-jewellery-showroom-near-me'
  },
  {
    title: 'Gold and diamond, in balance',
    excerpt: 'How metal, setting and wearability shape a considered jewellery choice.',
    image: {
      src: '/site/images/blog-03.webp',
      width: 1200,
      height: 717,
      alt: 'Gold and diamond jewellery story by Sunaar'
    },
    href: '/blog/diamond-jewellery-in-chandigarh'
  }
];

export const blogArticles: BlogArticle[] = [
  {
    slug: 'traditional-necklace-for-saree',
    kicker: 'Sunaar style guide',
    title: 'Choosing a traditional necklace for a saree',
    introduction:
      'A considered necklace works with the saree, blouse neckline, occasion and the time you plan to wear it. Use these practical checks to narrow the choice before comparing real pieces at a showroom.',
    image: {
      src: '/site/images/blog-01.webp',
      width: 900,
      height: 1241,
      alt: 'Traditional jewellery styling by Sunaar'
    },
    sections: [
      {
        title: 'Begin with the saree, not the display tray',
        paragraphs: [
          'Fabric, colour and zari already create a visual rhythm. A richly woven saree can carry a more detailed necklace, while a lighter drape often benefits from a cleaner silhouette.'
        ],
        checks: [
          'Compare the necklace against the saree colour in natural and indoor light.',
          'Let the occasion decide whether the look should feel ceremonial or easy to wear.',
          'Keep comfort and expected wearing time part of the selection.'
        ]
      },
      {
        title: 'Let the neckline set the proportion',
        paragraphs: [
          'The visible space around the neckline changes how a necklace reads. Try the complete combination rather than judging a piece in isolation.'
        ],
        checks: [
          'A high neckline usually needs clear separation from the necklace edge.',
          'A deeper neckline can support a longer or more layered composition.',
          'Earrings and other jewellery should support the necklace instead of competing with it.'
        ]
      },
      {
        title: 'Confirm the actual piece in person',
        paragraphs: [
          'Photos are useful for direction, but scale, weight, finish and colour can feel different in person. Current design availability, purity, weight and the final quote remain showroom-confirmed.'
        ],
        checks: [
          'Carry a saree or blouse reference when possible.',
          'Ask for purity and HUID guidance for the selected gold jewellery.',
          'Request the complete item-specific quote before deciding.'
        ]
      }
    ],
    cta: {
      label: 'Explore jewellery collections',
      href: '/collections'
    }
  },
  {
    slug: 'best-jewellery-showroom-near-me',
    kicker: 'Buying guidance',
    title: 'How to choose the right jewellery showroom',
    introduction:
      'The right showroom should make purity, pricing and after-care easier to understand. These checks help you compare the experience without relying on a single headline or offer.',
    image: {
      src: '/site/images/blog-02.webp',
      width: 900,
      height: 1351,
      alt: 'Fine jewellery editorial by Sunaar'
    },
    sections: [
      {
        title: 'Verify purity and documentation',
        paragraphs: [
          'For gold jewellery, ask to see the BIS hallmark and HUID on the actual piece. For diamond jewellery, ask what certification and item details apply to the selected design.'
        ],
        checks: [
          'Check the purity mark on the exact jewellery you are considering.',
          'Ask the team to explain the HUID and invoice details.',
          'Keep the invoice and applicable certificate with your records.'
        ]
      },
      {
        title: 'Ask for an item-specific quote',
        paragraphs: [
          'A useful quote explains the current rate, purity, net weight, applicable making, taxes and design-specific charges. Offers should be confirmed against the eligible item and current showroom terms.'
        ],
        checks: [
          'Compare like-for-like purity and weight.',
          'Ask which parts of the quote may change with the selected design.',
          'Do not treat a general promotional line as the final bill.'
        ]
      },
      {
        title: 'Look beyond the purchase moment',
        paragraphs: [
          'A showroom relationship also includes fit guidance, care assessment, repairs and clear contact routes. A considered visit should give you time to inspect and compare the real piece.'
        ],
        checks: [
          'Confirm the showroom address and contact number before travelling.',
          'Ask how future cleaning, resizing or repair assessment is handled.',
          'Choose guidance that stays clear when you ask detailed questions.'
        ]
      }
    ],
    cta: {
      label: 'Find a verified showroom',
      href: '/stores'
    }
  },
  {
    slug: 'diamond-jewellery-in-chandigarh',
    kicker: 'Diamond guidance',
    title: 'Choosing diamond jewellery in Chandigarh',
    introduction:
      'A diamond piece is best compared through its stone details, setting, metal and documentation. The final choice should balance how it looks, how it wears and what is verified for that exact item.',
    image: {
      src: '/site/images/blog-03.webp',
      width: 1200,
      height: 717,
      alt: 'Gold and diamond jewellery story by Sunaar'
    },
    sections: [
      {
        title: 'Understand the stone, not only the sparkle',
        paragraphs: [
          'Cut, colour, clarity and carat influence how a diamond looks and how it is valued. Ask the showroom team to explain these details for the exact piece in front of you.'
        ],
        checks: [
          'Compare stones under more than one lighting condition.',
          'Ask which grading or certification applies to the selected jewellery.',
          'Confirm whether the stated carat refers to one stone or the total diamond weight.'
        ]
      },
      {
        title: 'Inspect the setting and metal together',
        paragraphs: [
          'The setting protects the stones and shapes the finished silhouette. Metal purity, construction, comfort and intended frequency of wear all belong in the same conversation.'
        ],
        checks: [
          'Check the setting from the front, side and back.',
          'Ask about the metal purity and hallmark details.',
          'Try the piece for fit and movement before finalising it.'
        ]
      },
      {
        title: 'Confirm the final showroom quote',
        paragraphs: [
          'Diamond quality, carat, certification, setting, metal, making and current offer terms shape the final amount. Availability and the item-specific bill should always be confirmed at the showroom.'
        ],
        checks: [
          'Request a written breakup for the selected piece.',
          'Confirm current offer eligibility instead of assuming it applies to every design.',
          'Keep the invoice and applicable item documentation safely.'
        ]
      }
    ],
    cta: {
      label: 'Explore Diamond Love',
      href: '/collections/diamond-love'
    }
  }
];

export function blogArticleBySlug(slug: string | undefined) {
  return blogArticles.find((article) => article.slug === slug);
}

export function collectionBySlug(slug: string | undefined) {
  return collections.find((collection) => collection.slug === slug);
}
