import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SITE_ORIGIN, SiteSeo } from './SiteSeo';

const publishedSiteContext = vi.hoisted(() => ({
  data: {
    brandName: 'Sunaar The Jeweller',
    whatsappUrl: 'https://wa.me/917028970289',
    goldRate: null,
    showrooms: [
      {
        id: 'noida', name: 'Wave One, Sector 18', city: 'Noida',
        address: 'Block G, GF, FF, SF, SCO/07, Wave One, Plot L2A, Sector 18, Noida, Uttar Pradesh 201301',
        phone: '+91 7028970289', timing: '11:00 AM - 8:30 PM', pincode: '201301',
        email: 'n18.sunaar@thestjgroup.com',
        directionsUrl: 'https://maps.google.com/?q=published-noida',
        latitude: 28.5701, longitude: 77.3212
      }
    ]
  },
  content: null
}));

vi.mock('./SiteContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./SiteContext')>();
  return {
    ...actual,
    usePublishedCollections: <T,>(fallback: T) => fallback,
    useSiteContext: () => publishedSiteContext
  };
});

afterEach(() => {
  cleanup();
  document.head.querySelector('#sunaar-structured-data')?.remove();
});

describe('Sunaar Bandhan structured data', () => {
  it('publishes a complete FAQPage graph on the gold-scheme route', () => {
    render(
      <MemoryRouter initialEntries={['/gold-scheme']}>
        <SiteSeo />
      </MemoryRouter>
    );

    const script = document.head.querySelector<HTMLScriptElement>('#sunaar-structured-data');
    const structuredData = JSON.parse(script?.textContent ?? '{}') as {
      '@graph': Array<{ '@type': string; mainEntity?: unknown[] }>;
    };
    const faqPage = structuredData['@graph'].find((entry) => entry['@type'] === 'FAQPage');
    expect(faqPage?.mainEntity).toHaveLength(9);
  });

  it('publishes seven showroom entries and prioritizes Noida public fields', () => {
    render(
      <MemoryRouter initialEntries={['/stores']}>
        <SiteSeo />
      </MemoryRouter>
    );

    const script = document.head.querySelector<HTMLScriptElement>('#sunaar-structured-data');
    const structuredData = JSON.parse(script?.textContent ?? '{}') as {
      '@graph': Array<Record<string, unknown>>;
    };
    const showrooms = structuredData['@graph'].filter((entry) => (
      entry['@type'] === 'JewelryStore' &&
      typeof entry['@id'] === 'string' &&
      entry['@id'].startsWith(`${SITE_ORIGIN}/stores/`) &&
      entry['@id'].endsWith('#store')
    ));
    expect(showrooms).toHaveLength(7);

    const noida = showrooms.find((entry) => entry['@id'] === `${SITE_ORIGIN}/stores/noida-sector-18#store`) as {
      email?: string;
      hasMap?: string;
      address?: Record<string, unknown>;
      geo?: Record<string, unknown>;
    };
    expect(noida.email).toBe('n18.sunaar@thestjgroup.com');
    expect(noida.hasMap).toBe('https://maps.google.com/?q=published-noida');
    expect(noida.address).toMatchObject({
      addressLocality: 'Noida',
      addressRegion: 'Uttar Pradesh',
      postalCode: '201301'
    });
    expect(noida.geo).toMatchObject({ latitude: 28.5701, longitude: 77.3212 });
  });

  it('uses one stable branch entity on the Noida showroom page', () => {
    render(
      <MemoryRouter initialEntries={['/stores/noida-sector-18']}>
        <SiteSeo />
      </MemoryRouter>
    );

    const script = document.head.querySelector<HTMLScriptElement>('#sunaar-structured-data');
    const structuredData = JSON.parse(script?.textContent ?? '{}') as {
      '@graph': Array<Record<string, unknown>>;
    };
    const branch = structuredData['@graph'].filter((entry) => entry['@id'] === `${SITE_ORIGIN}/stores/noida-sector-18#store`);
    expect(branch).toHaveLength(1);
    expect(branch[0]).toMatchObject({
      '@type': 'JewelryStore',
      telephone: '+917028970289',
      openingHours: 'Mo-Su 11:00-20:30'
    });
    expect(structuredData['@graph']).toEqual(expect.arrayContaining([
      expect.objectContaining({ '@type': 'BreadcrumbList' })
    ]));
  });

  it('publishes answer-first FAQ schema for the public GST guide', () => {
    render(
      <MemoryRouter initialEntries={['/making-charges-gst']}>
        <SiteSeo />
      </MemoryRouter>
    );

    const script = document.head.querySelector<HTMLScriptElement>('#sunaar-structured-data');
    const structuredData = JSON.parse(script?.textContent ?? '{}') as {
      '@graph': Array<Record<string, unknown>>;
    };
    const faq = structuredData['@graph'].find((entry) => entry['@type'] === 'FAQPage') as {
      mainEntity?: Array<{ acceptedAnswer?: { text?: string } }>;
    };
    expect(faq.mainEntity?.length).toBeGreaterThanOrEqual(2);
    expect(faq.mainEntity?.map((item) => item.acceptedAnswer?.text).join(' ')).toContain('3%');
  });

  it('describes testimonial media with VideoObject entities', () => {
    render(
      <MemoryRouter initialEntries={['/testimonials']}>
        <SiteSeo />
      </MemoryRouter>
    );

    const script = document.head.querySelector<HTMLScriptElement>('#sunaar-structured-data');
    const structuredData = JSON.parse(script?.textContent ?? '{}') as {
      '@graph': Array<Record<string, unknown>>;
    };
    const videos = structuredData['@graph'].filter((entry) => entry['@type'] === 'VideoObject');
    expect(videos).toHaveLength(3);
    videos.forEach((video) => {
      expect(video.contentUrl).toMatch(/^https:\/\/sunaarbystj\.com\/site\/video\/testimonials\//);
      expect(video.thumbnailUrl).toMatch(/-poster\.webp$/);
    });
  });

  it.each([
    '/blog/traditional-necklace-for-saree',
    '/blog/best-jewellery-showroom-near-me',
    '/blog/diamond-jewellery-in-chandigarh'
  ])('uses Article structured data for %s', (route) => {
    render(
      <MemoryRouter initialEntries={[route]}>
        <SiteSeo />
      </MemoryRouter>
    );

    const script = document.head.querySelector<HTMLScriptElement>('#sunaar-structured-data');
    const structuredData = JSON.parse(script?.textContent ?? '{}') as {
      '@graph': Array<Record<string, unknown>>;
    };
    const metadata = structuredData['@graph'].find((entry) => entry['@type'] === 'Article');
    expect(metadata).toMatchObject({
      '@type': 'Article',
      url: `${SITE_ORIGIN}${route}`,
      mainEntityOfPage: `${SITE_ORIGIN}${route}`,
      publisher: { '@id': `${SITE_ORIGIN}/#organization` }
    });
    expect(metadata?.headline).toBeTruthy();
    expect(metadata?.image).toMatch(/^https:\/\/sunaarbystj\.com\//);
  });
});
