import { describe, expect, it } from 'vitest';
import { resolveSiteMetadata, SITE_ORIGIN } from './SiteSeo';
import metadataManifest from './siteMetadata.json';

describe('public site SEO metadata', () => {
  it('provides a production canonical origin and useful home metadata', () => {
    const metadata = resolveSiteMetadata('/');
    expect(SITE_ORIGIN).toBe('https://sunaarbystj.com');
    expect(metadata.title).toContain('Sunaar The Jeweller');
    expect(metadata.description.length).toBeGreaterThan(100);
    expect(metadata.description).toContain('Chandigarh');
    expect(metadata.description).toContain('Delhi NCR');
    expect(metadata.description).toContain('Noida');
    expect(metadata.description).toContain('Jaipur');
    expect(metadata.noIndex).not.toBe(true);
  });

  it('describes the complete seven-showroom network on the stores route', () => {
    const metadata = resolveSiteMetadata('/stores');
    expect(metadata.title).toBe('Sunaar Showrooms | Chandigarh, Delhi NCR, Noida & Jaipur');
    expect(metadata.description).toContain('seven verified Sunaar showroom');
  });

  it.each([
    ['/gold-rate', 'Today Gold Rate at Sunaar'],
    ['/old-gold-exchange', 'Old Gold Exchange'],
    ['/hallmark-huid', 'Hallmark'],
    ['/making-charges-gst', 'GST'],
    ['/diamond-buying-guide', 'Diamond Jewellery Buying'],
    ['/gold-scheme/bandhan', 'Bandhan'],
    ['/gold-scheme/swarnanidhi', 'SwarnaNidhi'],
    ['/jewellery-care', 'Jewellery Cleaning']
  ])('publishes an indexable customer-answer route for %s', (route, title) => {
    const metadata = resolveSiteMetadata(route);
    expect(metadata.title).toContain(title);
    expect(metadata.description.length).toBeGreaterThan(90);
    expect(metadata.type).toBe('article');
    expect(metadata.noIndex).not.toBe(true);
  });

  it('publishes unique canonical metadata for the Noida branch page', () => {
    const metadata = resolveSiteMetadata('/stores/noida-sector-18');
    expect(metadata.title).toContain('Sector 18 Noida');
    expect(metadata.description).toContain('201301');
    expect(metadata.description).toContain('verified address');
    expect(metadata.noIndex).not.toBe(true);
  });

  it('gives every collection a unique title, description and social image', () => {
    const kundan = resolveSiteMetadata('/collections/kundan-glory');
    const diamond = resolveSiteMetadata('/collections/diamond-love');
    expect(kundan.title).toContain('Kundan Glory');
    expect(diamond.title).toContain('Diamond Love');
    expect(kundan.title).not.toBe(diamond.title);
    expect(kundan.description).not.toBe(diamond.description);
    expect(kundan.image).toMatch(/\.webp$/);
  });

  it('marks unknown public routes as noindex without hiding legal pages', () => {
    expect(resolveSiteMetadata('/not-a-real-page').noIndex).toBe(true);
    expect(resolveSiteMetadata('/privacy').noIndex).not.toBe(true);
  });

  it.each([
    ['/blog/traditional-necklace-for-saree', 'Traditional Necklace for Saree', '/site/images/blog-01.webp'],
    ['/blog/best-jewellery-showroom-near-me', 'Best Jewellery Showroom Near Me', '/site/images/blog-02.webp'],
    ['/blog/diamond-jewellery-in-chandigarh', 'Diamond Jewellery in Chandigarh', '/site/images/blog-03.webp']
  ])('publishes article metadata for %s', (route, title, image) => {
    const metadata = resolveSiteMetadata(route);
    expect(metadata.title).toContain(title);
    expect(metadata.type).toBe('article');
    expect(metadata.image).toBe(image);
    expect(metadata.description.length).toBeGreaterThan(100);
    expect(metadata.noIndex).not.toBe(true);
  });

  it('keeps unaffected runtime metadata aligned with the build-time route manifest', () => {
    Object.entries(metadataManifest).forEach(([route, expected]) => {
      const actual = resolveSiteMetadata(route);
      if (route !== '/stores') expect(actual.title, route).toBe(expected.title);
      expect(actual.image, route).toBe(expected.image);
      expect(actual.description.length, route).toBeGreaterThanOrEqual(90);
      expect(actual.description.length, route).toBeLessThanOrEqual(170);
    });
  });
});
