export type CuratedJewelleryPiece = {
  src: string;
  width: number;
  height: number;
  alt: string;
  name: string;
  category: string;
  enquiry: string;
};

type PieceSpec = readonly [width: number, height: number, name: string];

function buildPieces({
  slug,
  title,
  category,
  specs
}: {
  slug: string;
  title: string;
  category: string;
  specs: readonly PieceSpec[];
}): CuratedJewelleryPiece[] {
  return specs.map(([width, height, name], index) => ({
    src: `/site/images/collections/${slug}/${String(index + 1).padStart(2, '0')}.webp`,
    width,
    height,
    alt: `${name} from the Sunaar ${title} collection`,
    name,
    category,
    enquiry: `${title} collection ka ${name.toLocaleLowerCase('en-IN')} showroom me dekhna hai`
  }));
}

export const collectionGalleryPieces: Record<string, CuratedJewelleryPiece[]> = {
  'turkish-treasure': buildPieces({
    slug: 'turkish-treasure',
    title: 'Turkish Treasure',
    category: 'Enamel gold jewellery',
    specs: [
      [522, 541, 'Enamel drop earrings'],
      [517, 541, 'Geometric enamel earrings'],
      [591, 739, 'Floral enamel necklace set'],
      [340, 366, 'Emerald motif earrings'],
      [340, 366, 'Enamel hoop earrings'],
      [340, 366, 'Coral enamel drops'],
      [339, 366, 'Deep green enamel earrings']
    ]
  }),
  'swarna-mohini': buildPieces({
    slug: 'swarna-mohini',
    title: 'Swarna Mohini',
    category: 'Gold jewellery',
    specs: [
      [506, 580, 'Textured gold bangles'],
      [874, 946, 'Sculpted gold necklace set'],
      [724, 822, 'Pendant chain selection'],
      [538, 588, 'Filigree statement earrings'],
      [1254, 523, 'Everyday gold ring edit'],
      [734, 917, 'Temple pendant selection']
    ]
  }),
  'luxe-gents': buildPieces({
    slug: 'luxe-gents',
    title: 'Luxe Gents',
    category: "Men's jewellery",
    specs: [
      [394, 396, 'Signature ring and bracelet'],
      [394, 396, 'Dual-tone gold bracelets'],
      [529, 675, "Men's chain selection"],
      [529, 675, 'Fine gold chain study'],
      [529, 675, 'Cuban-link gold chain'],
      [394, 396, 'Emblem signet pair'],
      [394, 396, 'Sculpted signet ring'],
      [393, 396, 'Refined gold kadas'],
      [394, 395, 'Bracelet and ring styling']
    ]
  }),
  mangalam: buildPieces({
    slug: 'mangalam',
    title: 'Mangalam',
    category: 'Wedding gold jewellery',
    specs: [
      [724, 760, 'Green bead bridal set'],
      [731, 908, 'Ceremonial jhumka earrings'],
      [572, 697, 'Navratna gold kadas'],
      [567, 701, 'Ruby-accent gold kadas'],
      [730, 908, 'Temple necklace set'],
      [731, 909, 'Auspicious pendant set'],
      [567, 697, 'Temple jhumka pair'],
      [567, 717, 'Navratna statement ring']
    ]
  }),
  'bridal-edit': buildPieces({
    slug: 'bridal-edit',
    title: 'Bridal Edit',
    category: 'Bridal jewellery',
    specs: [
      [845, 978, 'Bridal styling portrait'],
      [562, 459, 'Emerald bridal necklace'],
      [586, 461, 'Stone-set bridal bangles'],
      [586, 461, 'Heritage bridal kada'],
      [354, 518, 'Gold choker styling'],
      [385, 475, 'Pastel bridal ensemble'],
      [379, 466, 'Classic bridal necklace']
    ]
  }),
  'diamond-love': buildPieces({
    slug: 'diamond-love',
    title: 'Diamond Love',
    category: 'Diamond jewellery',
    specs: [
      [604, 740, 'Emerald evening necklace'],
      [463, 550, 'Diamond bracelet trio'],
      [463, 550, 'Diamond bangle pair'],
      [538, 693, 'Statement diamond earrings'],
      [669, 783, 'Rose-cut diamond necklace'],
      [695, 970, 'Ruby diamond cocktail ring'],
      [538, 693, 'Sculpted diamond ring'],
      [697, 840, 'Diamond bracelet styling']
    ]
  }),
  'kundan-glory': buildPieces({
    slug: 'kundan-glory',
    title: 'Kundan Glory',
    category: 'Kundan jewellery',
    specs: [
      [651, 604, 'Green kundan necklace set'],
      [651, 604, 'Emerald kundan set'],
      [542, 641, 'Heritage kundan bangles'],
      [542, 641, 'Ruby bead kundan necklace'],
      [542, 641, 'Emerald kundan earrings'],
      [685, 832, 'Kundan jhumka styling'],
      [449, 545, 'Emerald statement bangle'],
      [440, 535, 'Heritage kundan ring']
    ]
  }),
  'daily-bling': buildPieces({
    slug: 'daily-bling',
    title: 'Daily Bling',
    category: 'Everyday fine jewellery',
    specs: [
      [721, 876, 'Everyday ring and bracelet styling'],
      [622, 830, 'Diamond ring styling'],
      [680, 725, 'Everyday ring selection'],
      [721, 958, 'Fine bracelet styling'],
      [725, 934, 'Floral everyday earrings'],
      [725, 936, 'Diamond cocktail ring'],
      [579, 771, 'Everyday statement ring'],
      [521, 798, 'Diamond bracelet styling'],
      [621, 827, 'Daily signature ring']
    ]
  })
};
