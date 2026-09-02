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

  it('art-directs portrait and landscape tablets independently', () => {
    const markup = renderToStaticMarkup(
      <ResponsiveSiteImage
        desktop={{ src: '/desktop.webp', width: 1600, height: 900, alt: 'Desktop editorial' }}
        tabletLandscape={{ src: '/tablet-landscape.webp', width: 1400, height: 1050, alt: 'Tablet landscape editorial' }}
        tabletPortrait={{ src: '/tablet-portrait.webp', width: 1200, height: 1500, alt: 'Tablet portrait editorial' }}
        mobile={{ src: '/mobile.webp', width: 900, height: 1600, alt: 'Mobile editorial' }}
        loading="eager"
      />
    );

    expect(markup).toContain('media="(min-width: 621px) and (max-width: 1024px) and (orientation: portrait)"');
    expect(markup).toContain('srcSet="/tablet-portrait.webp"');
    expect(markup).toContain('media="(min-width: 621px) and (max-width: 1024px) and (orientation: landscape)"');
    expect(markup).toContain('srcSet="/tablet-landscape.webp"');
    expect(markup).toContain('data-tablet-portrait-src="/tablet-portrait.webp"');
    expect(markup).toContain('data-tablet-landscape-src="/tablet-landscape.webp"');
  });

  it('uses the Website Admin phone image embedded in the desktop record when no override prop is needed', () => {
    const markup = renderToStaticMarkup(
      <ResponsiveSiteImage
        desktop={{
          src: '/managed-pc.webp',
          width: 1600,
          height: 900,
          alt: 'Managed jewellery',
          mobile: {
            src: '/managed-phone.webp',
            width: 800,
            height: 1100,
            alt: 'Managed jewellery',
            focalX: 0.4,
            focalY: 0.35
          }
        }}
        loading="eager"
      />
    );

    expect(markup).toContain('srcSet="/managed-phone.webp"');
    expect(markup).toContain('data-mobile-src="/managed-phone.webp"');
    expect(markup).toContain('src="/managed-pc.webp"');
    expect(markup).toContain('--sunaar-mobile-focal:40% 35%');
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

  it('keeps the responsive bridal hero uncropped while preserving non-hero Diamond face safety', () => {
    const home = readFileSync(resolve(process.cwd(), 'src/site/HomePage.tsx'), 'utf8');
    const css = readFileSync(resolve(process.cwd(), 'src/site/site.css'), 'utf8');

    expect(home).toContain("src: '/site/images/sanshi-hero-desktop-v1.webp'");
    expect(home).toContain("src: '/site/images/sanshi-hero-tablet-landscape-v1.webp'");
    expect(home).toContain("src: '/site/images/sanshi-hero-tablet-portrait-v1.webp'");
    expect(home).toContain("src: '/site/images/sanshi-hero-mobile-v1.webp'");
    expect(css).toMatch(/\.home-page-editorial \.home-opening \.home-hero-image\s*\{[^}]*object-fit:\s*cover;/s);
    expect(css).toContain('--opening-image-scale: 1;');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.home-opening \.home-hero-image\s*\{[^}]*transform:\s*scale\(1\) !important;/);
    expect(home).not.toContain('opening-journey-index');
    expect(css).not.toContain('.opening-journey-index');
    expect(home).not.toContain('className="antique-motion-story"');
    expect(home).not.toContain('/site/media/antique-necklace-scroll.mp4');
    expect(home).toContain('focalX: 0.5, focalY: 0, focalMobileX: 0.52, focalMobileY: 0');
    expect(css).toMatch(/\.diamond-offer-image\s*\{[^}]*object-position:\s*50% top !important;/s);
    expect(css).toMatch(/\.collection-tile--diamond-love \.collection-art-picture img\s*\{[^}]*object-position:\s*50% top !important;/s);
  });

  it('keeps the homepage offer copy clear and the mobile header cream from first paint', () => {
    const home = readFileSync(resolve(process.cwd(), 'src/site/HomePage.tsx'), 'utf8');
    const css = readFileSync(resolve(process.cwd(), 'src/site/site.css'), 'utf8');
    const headerCss = readFileSync(resolve(process.cwd(), 'src/site/cinematicHeader.css'), 'utf8');

    expect(home).not.toContain('Hallmark and HUID guidance');
    expect(home).not.toContain('guided by verified value');
    expect(home).toContain('with personal guidance from the Sunaar showroom team');
    expect(home).toContain('amount(zeroMakingSection.comparisonAmount, 15_000)');
    expect(home).toContain('<span>Save up to</span>');
    expect(home).toContain('compared to other jewellers.');
    expect(home).toContain('<small>Flat {diamondPercentage}% off on diamond jewellery</small>');
    expect(home).not.toContain('Eligible item, diamond value and final terms');
    expect(css).toMatch(/\.diamond-offer-kicker\s*\{[^}]*font-size:\s*clamp\(14px, 1\.05vw, 16px\);/s);
    expect(headerCss).toMatch(/@media \(max-width: 860px\)[\s\S]*?\.site-header\.is-cinematic-home\.is-at-top\s*\{[^}]*background:\s*#f9f6ef;[^}]*box-shadow:\s*0 10px 28px rgba\(6, 18, 15, 0\.1\);/s);
    expect(headerCss).toMatch(/\.site-header\.is-cinematic-home\.is-scrolled,[\s\S]*?\.site-header\.is-cinematic-home\.is-expanded\s*\{[^}]*background:\s*rgba\(249, 246, 239, 0\.96\);/s);
    expect(headerCss).toMatch(/@media \(max-width: 560px\)[\s\S]*?\.public-site\.is-home-route \.chat-launcher\s*\{[^}]*top:\s*54px;/s);
  });

  it('uses the clean 0% lockup on every viewport and keeps the smaller diamond offer below faces', () => {
    const home = readFileSync(resolve(process.cwd(), 'src/site/HomePage.tsx'), 'utf8');
    const css = readFileSync(resolve(process.cwd(), 'src/site/responsiveCompatibility.css'), 'utf8');
    const siteCss = readFileSync(resolve(process.cwd(), 'src/site/site.css'), 'utf8');

    expect(home).not.toContain('zero-making-ring');
    expect(siteCss).not.toContain('.zero-making-ring');
    expect(home).toContain('<h2 id="zero-making-heading">Making Charges</h2>');
    expect(siteCss).toMatch(/\.zero-making-lockup h2\s*\{[^}]*font-size:\s*clamp\(14px, 2\.1vw, 32px\);[^}]*white-space:\s*nowrap;/s);
    expect(css).toMatch(/\.diamond-offer-scroll-story \.diamond-offer-copy\s*\{[^}]*justify-content:\s*flex-end;/s);
    expect(css).toMatch(/\.diamond-offer-scroll-story \.diamond-offer-value strong\s*\{[^}]*font-size:\s*clamp\(76px, 23vw, 92px\);/s);
  });

  it('keeps search-guide and showroom hero media recognizable before mobile copy', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/site/responsiveCompatibility.css'), 'utf8');

    expect(css).toContain('.seo-answer-hero,');
    expect(css).toContain('.showroom-page-hero {');
    expect(css).toContain('grid-template-rows: var(--answer-hero-media-height) auto');
    expect(css).toMatch(/\.seo-answer-hero > img,[\s\S]*?object-fit:\s*contain;/);
    expect(css).toMatch(/\.seo-answer-hero \.page-hero-copy,[\s\S]*?grid-row:\s*2;/);
  });
});
