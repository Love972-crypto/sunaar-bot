import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ResponsiveSiteImage, resolveCollectionDeviceImage } from './ResponsiveSiteImage';
import { collections, type Collection } from './siteData';

describe('responsive public-site imagery', () => {
  it('serves explicit phone and tablet sources while preserving the desktop source', () => {
    const markup = renderToStaticMarkup(
      <ResponsiveSiteImage
        desktop={{ src: '/desktop.webp', width: 1600, height: 900, alt: 'Desktop editorial' }}
        tablet={{ src: '/tablet.webp', width: 900, height: 1100, alt: 'Tablet jewellery' }}
        mobile={{ src: '/mobile.webp', width: 720, height: 960, alt: 'Mobile jewellery' }}
        loading="eager"
      />
    );

    expect(markup).toContain('media="(max-width: 620px)"');
    expect(markup).toContain('srcSet="/mobile.webp"');
    expect(markup).toContain('media="(max-width: 1024px)"');
    expect(markup).toContain('srcSet="/tablet.webp"');
    expect(markup).toContain('src="/desktop.webp"');
    expect(markup).toContain('data-mobile-src="/mobile.webp"');
  });

  it('chooses a real portrait-safe gallery photograph for every collection', () => {
    const expectedSources: Record<string, string> = {
      'turkish-treasure': '/site/images/collections/turkish-treasure/03.webp',
      'swarna-mohini': '/site/images/collections/swarna-mohini/02.webp',
      'luxe-gents': '/site/images/collections/luxe-gents/03.webp',
      mangalam: '/site/images/collections/mangalam/06.webp',
      'bridal-edit': '/site/images/collections/bridal-edit/01.webp',
      'diamond-love': '/site/images/collections/diamond-love/05.webp',
      'kundan-glory': '/site/images/collections/kundan-glory/01.webp',
      'daily-bling': '/site/images/collections/daily-bling/04.webp'
    };

    collections.forEach((collection) => {
      const selected = resolveCollectionDeviceImage(collection);
      expect(collection.pieces.some((piece) => piece.src === selected.src), collection.slug).toBe(true);
      expect(selected.src, collection.slug).toBe(expectedSources[collection.slug]);
      expect(selected.src).toMatch(new RegExp(`^/site/images/collections/${collection.slug}/`));
      expect(selected.width / selected.height, collection.slug).toBeLessThanOrEqual(1.2);
    });
  });

  it('falls back to the hero when Website Admin publishes an empty gallery', () => {
    const collection: Collection = {
      ...collections[0]!,
      pieces: []
    };
    expect(resolveCollectionDeviceImage(collection)).toBe(collection.hero);
  });

  it('keeps phone, tablet, short-landscape, desktop and ultra-wide policies explicit', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/site/responsiveCompatibility.css'), 'utf8');
    expect(css).toContain('@media (max-width: 620px)');
    expect(css).toContain('@media (min-width: 621px) and (max-width: 1024px)');
    expect(css).toContain('@media (max-width: 1024px) and (max-height: 620px) and (orientation: landscape)');
    expect(css).toContain('@media (min-width: 1920px)');
    expect(css).toContain('object-fit: contain !important');
  });

  it('keeps Gold Scheme autoplay media fully visible in normal mobile and tablet flow', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/site/responsiveCompatibility.css'), 'utf8');

    expect(css).toContain('Gold Scheme autoplay: ordinary page scrolling, with no pinned video runway.');
    expect(css).toContain('.bandhan-page [data-gold-scheme-autoplay]');
    expect(css).toContain('grid-template-rows: auto auto !important');
    expect(css).toContain('aspect-ratio: 16 / 9');
    expect(css).toContain('object-fit: contain !important');
  });

  it('keeps the original Diamond Love product photograph on every device at a compact phone size', () => {
    const home = readFileSync(resolve(process.cwd(), 'src/site/HomePage.tsx'), 'utf8');
    const css = readFileSync(resolve(process.cwd(), 'src/site/responsiveCompatibility.css'), 'utf8');

    expect(home).toContain("src: '/site/images/diamond-03.webp'");
    expect(home).toContain('tablet={diamondStoryImage}');
    expect(home).toContain('mobile={diamondStoryImage}');
    expect(css).toContain('height: clamp(268px, 39svh, 328px)');
    expect(css).toContain('max-width: min(76vw, 310px)');
  });
});
