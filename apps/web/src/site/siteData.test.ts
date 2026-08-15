import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { blogStories, collectionBySlug, collections, featuredPieces } from './siteData';

const expectedSlugs = [
  'turkish-treasure',
  'swarna-mohini',
  'luxe-gents',
  'mangalam',
  'bridal-edit',
  'diamond-love',
  'kundan-glory',
  'daily-bling'
];

function publicAssetExists(source: string) {
  return existsSync(resolve(process.cwd(), 'public', source.replace(/^\//, '')));
}

describe('premium public website data', () => {
  it('keeps all eight collection routes stable and unique', () => {
    expect(collections.map((collection) => collection.slug)).toEqual(expectedSlugs);
    expect(new Set(collections.map((collection) => collection.slug)).size).toBe(8);
    expectedSlugs.forEach((slug) => expect(collectionBySlug(slug)?.slug).toBe(slug));
    expect(collectionBySlug('not-a-collection')).toBeUndefined();
  });

  it('uses complete local imagery with explicit dimensions and alt text', () => {
    const images = [
      ...collections.flatMap((collection) => [collection.hero, ...collection.pieces]),
      ...blogStories.map((story) => story.image)
    ];

    expect(images.length).toBe(73);
    images.forEach((image) => {
      expect(image.src).toMatch(/^\/site\/images\/.+\.webp$/);
      expect(image.width).toBeGreaterThan(0);
      expect(image.height).toBeGreaterThan(0);
      expect(image.alt.trim().length).toBeGreaterThan(8);
      expect(publicAssetExists(image.src), image.src).toBe(true);
    });
  });

  it('keeps the homepage mosaic on display-ready collection heroes', () => {
    const dailyBling = collectionBySlug('daily-bling');
    const turkishTreasure = collectionBySlug('turkish-treasure');

    expect(dailyBling?.hero.src).toBe('/site/images/daily-hero.webp');
    expect((dailyBling?.hero.width ?? 0) / (dailyBling?.hero.height ?? 1)).toBeGreaterThanOrEqual(1.8);
    expect(turkishTreasure?.heroMode).toBe('portrait');
    expect(publicAssetExists('/site/images/antique-dressing-start-v2.webp')).toBe(true);
    expect(publicAssetExists('/site/media/antique-necklace-scroll.webm')).toBe(true);
    expect(publicAssetExists('/site/media/antique-necklace-scroll.mp4')).toBe(true);
  });

  it('keeps collection browsing enquiry-first without ecommerce claims', () => {
    const collectionCopy = JSON.stringify(collections);
    const galleryPieces = collections.flatMap((collection) => collection.pieces);

    expect(collectionCopy).not.toMatch(/\b(add to cart|checkout|buy now|online order)\b/i);
    expect(galleryPieces).toHaveLength(62);
    expect(new Set(galleryPieces.map((piece) => piece.src)).size).toBe(62);
    collections.forEach((collection) => {
      expect(collection.pieces.length).toBeGreaterThanOrEqual(6);
      collection.pieces.forEach((piece) => {
        expect(piece.src).toMatch(new RegExp(`^/site/images/collections/${collection.slug}/\\d{2}\\.webp$`));
        expect(piece.enquiry.trim().length).toBeGreaterThan(10);
      });
    });
    expect(featuredPieces).toHaveLength(6);
  });
});
