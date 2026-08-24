import { describe, expect, it } from 'vitest';
import {
  mapPublishedCollections,
  resolveManagedHeroImage,
  resolvePublishedImage,
  type PublishedSiteSnapshot
} from './SiteContext';
import type { Collection } from './siteData';

const fallback: Collection[] = [{
  slug: 'fallback',
  title: 'Fallback',
  eyebrow: 'Fallback',
  shortDescription: 'Fallback collection',
  story: 'Fallback story',
  heroMode: 'wide',
  hero: { src: '/fallback.webp', width: 1600, height: 900, alt: 'Fallback jewellery' },
  pieces: []
}];

describe('published Website Admin content adapters', () => {
  it('uses fallback collections only when the content API is unavailable', () => {
    expect(mapPublishedCollections(null, fallback)).toBe(fallback);
  });

  it('honours published order, hidden state, uploaded media URLs, and focal points', () => {
    const snapshot = siteSnapshot();
    const mapped = mapPublishedCollections(snapshot, fallback);

    expect(mapped.map((collection) => collection.slug)).toEqual(['visible-first']);
    expect(mapped[0]?.hero).toMatchObject({
      src: '/api/public/site-media/media-1/primary',
      width: 1200,
      height: 1500,
      focalX: 0.2,
      focalY: 0.7
    });
    expect(mapped[0]?.hero.mobile).toMatchObject({
      src: '/api/public/site-media/media-2/primary',
      width: 900,
      height: 1200
    });
    expect(mapped[0]?.pieces).toHaveLength(1);
    expect(mapped[0]?.pieces[0]).toMatchObject({
      name: 'Published piece',
      description: 'Shared product description',
      enquiry: 'Ask for published piece',
      mobile: { src: '/api/public/site-media/media-3/primary', width: 800, height: 1100 }
    });
  });

  it('does not resurrect fallback collections when every published collection is intentionally hidden', () => {
    const snapshot = siteSnapshot();
    snapshot.collections = snapshot.collections.map((collection) => ({ ...collection, isVisible: false }));
    expect(mapPublishedCollections(snapshot, fallback)).toEqual([]);
  });

  it('resolves a safe built-in source when no uploaded asset is referenced', () => {
    const image = resolvePublishedImage(
      { src: '/site/images/editorial-hero.webp', alt: 'Sunaar editorial', width: 1600, height: 900, focalX: 0.5, focalY: 0.4 },
      siteSnapshot()
    );
    expect(image).toMatchObject({ src: '/site/images/editorial-hero.webp', width: 1600, height: 900 });
  });

  it('preserves the page fallback focal points when published hero media leaves them unset', () => {
    const image = resolveManagedHeroImage(
      { src: '/site/images/about-official.webp', alt: 'Managed about hero' },
      siteSnapshot(),
      {
        src: '/site/images/about-official.webp',
        alt: 'Fallback about hero',
        width: 1600,
        height: 832,
        focalX: 0.68,
        focalY: 0.34,
        focalMobileX: 0.72,
        focalMobileY: 0.3
      }
    );

    expect(image).toMatchObject({
      focalX: 0.68,
      focalY: 0.34,
      focalMobileX: 0.72,
      focalMobileY: 0.3
    });
  });
});

function siteSnapshot(): PublishedSiteSnapshot {
  const collection = {
    slug: 'visible-first',
    title: 'Visible First',
    displayOrder: 0,
    isVisible: true,
    eyebrow: 'Published',
    shortDescription: 'Published collection',
    story: 'Published story',
    enquiryText: 'Ask about published collection',
    heroMode: 'portrait' as const,
    hero: { assetId: 'media-1', alt: 'Managed hero', focalX: 0.2, focalY: 0.7 },
    heroMobile: { assetId: 'media-2', alt: 'Managed hero', focalX: 0.5, focalY: 0.4 },
    gallery: [{
      id: 'piece-1',
      name: 'Published piece',
      category: 'Gold jewellery',
      description: 'Shared product description',
      enquiryText: 'Ask for published piece',
      media: { src: '/piece.webp', alt: 'Published gold piece', focalX: 0.5, focalY: 0.5 },
      mobileMedia: { assetId: 'media-3', alt: 'Published gold piece', focalX: 0.5, focalY: 0.45 }
    }, {
      id: 'piece-hidden',
      name: 'Hidden piece',
      category: 'Gold jewellery',
      description: 'Should not reach the website',
      enquiryText: 'Hidden enquiry',
      isVisible: false,
      media: { src: '/hidden.webp', alt: 'Hidden gold piece', focalX: 0.5, focalY: 0.5 }
    }]
  };
  return {
    schemaVersion: 1,
    version: 2,
    publishedAt: '2026-08-14T12:00:00.000Z',
    pages: {},
    collections: [
      { ...collection, slug: 'hidden', title: 'Hidden', displayOrder: 1, isVisible: false },
      collection
    ],
    businessFacts: {},
    stores: [],
    media: {
      'media-1': {
        id: 'media-1',
        mediaType: 'image',
        mimeType: 'image/webp',
        width: 1200,
        height: 1500,
        durationSeconds: null,
        altText: 'Uploaded Sunaar jewellery',
        focalX: 0.5,
        focalY: 0.5,
        url: '/api/public/site-media/media-1/primary',
        thumbnailUrl: '/api/public/site-media/media-1/thumbnail',
        posterUrl: null
      },
      'media-2': {
        id: 'media-2',
        mediaType: 'image',
        mimeType: 'image/webp',
        width: 900,
        height: 1200,
        durationSeconds: null,
        altText: 'Uploaded phone hero',
        focalX: 0.5,
        focalY: 0.4,
        url: '/api/public/site-media/media-2/primary',
        thumbnailUrl: '/api/public/site-media/media-2/thumbnail',
        posterUrl: null
      },
      'media-3': {
        id: 'media-3',
        mediaType: 'image',
        mimeType: 'image/webp',
        width: 800,
        height: 1100,
        durationSeconds: null,
        altText: 'Uploaded phone product',
        focalX: 0.5,
        focalY: 0.45,
        url: '/api/public/site-media/media-3/primary',
        thumbnailUrl: '/api/public/site-media/media-3/thumbnail',
        posterUrl: null
      }
    }
  };
}
