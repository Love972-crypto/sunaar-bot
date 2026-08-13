import { describe, expect, it } from 'vitest';
import { resolveSiteMetadata, SITE_ORIGIN } from './SiteSeo';
import metadataManifest from './siteMetadata.json';

describe('public site SEO metadata', () => {
  it('provides a production canonical origin and useful home metadata', () => {
    const metadata = resolveSiteMetadata('/');
    expect(SITE_ORIGIN).toBe('https://sunaarbystj.com');
    expect(metadata.title).toContain('Sunaar The Jeweller');
    expect(metadata.description.length).toBeGreaterThan(100);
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

  it('keeps runtime metadata aligned with the build-time route manifest', () => {
    Object.entries(metadataManifest).forEach(([route, expected]) => {
      const actual = resolveSiteMetadata(route);
      expect(actual.title, route).toBe(expected.title);
      expect(actual.image, route).toBe(expected.image);
      expect(actual.description.length, route).toBeGreaterThan(60);
    });
  });
});
