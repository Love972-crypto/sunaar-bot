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

export type SiteImage = {
  src: string;
  width: number;
  height: number;
  alt: string;
};

export type JewelleryPiece = SiteImage & {
  name: string;
  category: string;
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
    pieces: [
      {
        src: '/site/images/turkish-01.webp',
        width: 591,
        height: 739,
        alt: 'Turkish enamel gold necklace and earrings',
        name: 'Enamel necklace set',
        category: 'Gold jewellery',
        enquiry: 'Turkish Treasure enamel necklace set ki details chahiye'
      },
      {
        src: '/site/images/turkish-02.webp',
        width: 340,
        height: 366,
        alt: 'Turkish inspired gold jewellery detail',
        name: 'Turkish motif edit',
        category: 'Gold jewellery',
        enquiry: 'Turkish Treasure motif gold jewellery dekhni hai'
      },
      {
        src: '/site/images/turkish-03.webp',
        width: 340,
        height: 366,
        alt: 'Sunaar Turkish Treasure gold jewellery',
        name: 'Artisan enamel piece',
        category: 'Gold jewellery',
        enquiry: 'Turkish Treasure artisan enamel piece ke baare me batao'
      }
    ]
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
    pieces: [
      {
        src: '/site/images/mohini-01.webp',
        width: 724,
        height: 822,
        alt: 'Swarna Mohini gold necklace',
        name: 'Sculpted gold necklace',
        category: 'Gold jewellery',
        enquiry: 'Swarna Mohini sculpted gold necklace dekhni hai'
      },
      {
        src: '/site/images/mohini-02.webp',
        width: 724,
        height: 822,
        alt: 'Swarna Mohini statement jewellery',
        name: 'Mohini statement set',
        category: 'Gold jewellery',
        enquiry: 'Swarna Mohini statement set ki showroom availability batao'
      },
      {
        src: '/site/images/mohini-03.webp',
        width: 724,
        height: 821,
        alt: 'Swarna Mohini artisan gold design',
        name: 'Artisan gold edit',
        category: 'Gold jewellery',
        enquiry: 'Swarna Mohini artisan gold edit ke details chahiye'
      }
    ]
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
    pieces: [
      {
        src: '/site/images/luxe-01.webp',
        width: 394,
        height: 396,
        alt: 'Gold ring and bracelet for men',
        name: 'Signature ring and bracelet',
        category: 'Men’s jewellery',
        enquiry: 'Luxe Gents signature ring aur bracelet dekhna hai'
      },
      {
        src: '/site/images/luxe-02.webp',
        width: 394,
        height: 396,
        alt: 'Sunaar men gold jewellery',
        name: 'Modern gold accents',
        category: 'Men’s jewellery',
        enquiry: 'Luxe Gents modern gold designs ki details chahiye'
      },
      {
        src: '/site/images/luxe-03.webp',
        width: 529,
        height: 675,
        alt: 'Luxe Gents statement gold ring',
        name: 'Statement gold ring',
        category: 'Men’s jewellery',
        enquiry: 'Luxe Gents statement gold ring available hai?'
      }
    ]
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
    pieces: [
      {
        src: '/site/images/mangalam-01.webp',
        width: 731,
        height: 908,
        alt: 'Mangalam bridal gold necklace',
        name: 'Ceremonial gold necklace',
        category: 'Wedding jewellery',
        enquiry: 'Mangalam ceremonial gold necklace ke options chahiye'
      },
      {
        src: '/site/images/mangalam-02.webp',
        width: 731,
        height: 909,
        alt: 'Mangalam wedding gold jewellery',
        name: 'Wedding statement set',
        category: 'Wedding jewellery',
        enquiry: 'Mangalam wedding statement set showroom me dekhna hai'
      },
      {
        src: '/site/images/mangalam-03.webp',
        width: 567,
        height: 717,
        alt: 'Mangalam traditional gold set',
        name: 'Traditional gold edit',
        category: 'Wedding jewellery',
        enquiry: 'Mangalam traditional gold edit ki details batao'
      }
    ]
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
    pieces: [
      {
        src: '/site/images/bridal-01.webp',
        width: 900,
        height: 439,
        alt: 'Sunaar bridal jewellery editorial',
        name: 'Bridal statement curation',
        category: 'Bridal jewellery',
        enquiry: 'Bridal Edit statement jewellery consultation book karni hai'
      },
      {
        src: '/site/images/bridal-02.webp',
        width: 354,
        height: 518,
        alt: 'Bridal gold jewellery set',
        name: 'Bridal gold ensemble',
        category: 'Bridal jewellery',
        enquiry: 'Bridal Edit gold ensemble ki details chahiye'
      },
      {
        src: '/site/images/bridal-03.webp',
        width: 385,
        height: 475,
        alt: 'Sunaar bridal necklace design',
        name: 'Wedding necklace edit',
        category: 'Bridal jewellery',
        enquiry: 'Bridal Edit wedding necklace showroom me dekhni hai'
      }
    ]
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
    pieces: [
      {
        src: '/site/images/diamond-01.webp',
        width: 661,
        height: 889,
        alt: 'Sunaar diamond jewellery design',
        name: 'Diamond statement piece',
        category: 'Diamond jewellery',
        enquiry: 'Diamond Love statement piece ki quality aur quote chahiye'
      },
      {
        src: '/site/images/diamond-02.webp',
        width: 313,
        height: 313,
        alt: 'Diamond jewellery detail',
        name: 'Diamond design detail',
        category: 'Diamond jewellery',
        enquiry: 'Diamond Love design details aur certification batao'
      },
      {
        src: '/site/images/diamond-03.webp',
        width: 697,
        height: 840,
        alt: 'Diamond Love necklace by Sunaar',
        name: 'Diamond necklace edit',
        category: 'Diamond jewellery',
        enquiry: 'Diamond Love necklace options dekhni hain'
      }
    ]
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
    pieces: [
      {
        src: '/site/images/kundan-01.webp',
        width: 744,
        height: 879,
        alt: 'Kundan necklace and earrings',
        name: 'Heritage kundan set',
        category: 'Kundan jewellery',
        enquiry: 'Kundan Glory heritage set ke details chahiye'
      },
      {
        src: '/site/images/kundan-02.webp',
        width: 900,
        height: 927,
        alt: 'Kundan Glory statement jewellery',
        name: 'Kundan statement edit',
        category: 'Kundan jewellery',
        enquiry: 'Kundan Glory statement edit showroom me dekhna hai'
      },
      {
        src: '/site/images/kundan-03.webp',
        width: 697,
        height: 789,
        alt: 'Sunaar kundan jewellery design',
        name: 'Ceremonial kundan piece',
        category: 'Kundan jewellery',
        enquiry: 'Kundan Glory ceremonial piece ki availability batao'
      }
    ]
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
    pieces: [
      {
        src: '/site/images/daily-01.webp',
        width: 661,
        height: 1194,
        alt: 'Everyday diamond bracelet',
        name: 'Everyday diamond accent',
        category: 'Daily wear',
        enquiry: 'Daily Bling everyday diamond design dekhna hai'
      },
      {
        src: '/site/images/daily-02.webp',
        width: 579,
        height: 771,
        alt: 'Daily wear fine jewellery',
        name: 'Quiet luxury edit',
        category: 'Daily wear',
        enquiry: 'Daily Bling quiet luxury edit available hai?'
      },
      {
        src: '/site/images/daily-03.webp',
        width: 621,
        height: 827,
        alt: 'Sunaar daily wear jewellery',
        name: 'Daily signature piece',
        category: 'Daily wear',
        enquiry: 'Daily Bling signature jewellery ke current options batao'
      }
    ]
  }
];

export const featuredPieces = [
  collections[0].pieces[0],
  collections[1].pieces[1],
  collections[2].pieces[0],
  collections[5].pieces[2],
  collections[6].pieces[0],
  collections[7].pieces[1]
];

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
    href: 'https://sunaarbystj.com/traditional-necklace-for-saree/'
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
    href: 'https://sunaarbystj.com/best-jewellery-showroom-near-me/'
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
    href: 'https://sunaarbystj.com/1-diamond-jewellery-in-chandigarh/'
  }
];

export function collectionBySlug(slug: string | undefined) {
  return collections.find((collection) => collection.slug === slug);
}
