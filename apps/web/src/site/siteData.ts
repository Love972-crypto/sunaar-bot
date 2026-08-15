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

export type SiteImage = {
  src: string;
  width: number;
  height: number;
  alt: string;
  focalX?: number;
  focalY?: number;
  focalMobileX?: number;
  focalMobileY?: number;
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
