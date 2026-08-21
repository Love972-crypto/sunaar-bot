import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { resolvePublishedImage, usePublishedCollections, useSiteContext } from './SiteContext';
import { resolveGoldSchemeFaqs } from './goldSchemeContent';
import { collectionBySlug, collections } from './siteData';
import { getStoreDirectionsUrl, STORES } from './stores/stores.config';

export const SITE_ORIGIN = 'https://sunaarbystj.com';

export type SiteMetadata = {
  title: string;
  description: string;
  image: string;
  type: 'website' | 'article';
  noIndex?: boolean;
};

const defaultMetadata: SiteMetadata = {
  title: 'Sunaar The Jeweller | Gold, Diamond & Bridal Jewellery',
  description:
    'Explore Sunaar gold, diamond and bridal jewellery, verified showroom guidance, jewellery care and stores across Chandigarh, Delhi and Jaipur.',
  image: '/site/images/editorial-hero.webp',
  type: 'website'
};

const staticMetadata: Record<string, SiteMetadata> = {
  '/': defaultMetadata,
  '/collections': {
    title: 'Jewellery Collections | Sunaar The Jeweller',
    description:
      'Explore eight authentic Sunaar jewellery collections spanning gold, diamond, bridal, kundan, everyday and men\'s designs.',
    image: '/site/images/diamond-editorial-official.webp',
    type: 'website'
  },
  '/about': {
    title: 'Our Story | Sunaar The Jeweller',
    description:
      'Discover Sunaar The Jeweller, founded around purity, pricing integrity and a personal showroom jewellery experience.',
    image: '/site/images/about-official.webp',
    type: 'website'
  },
  '/promises': {
    title: 'Purity & Value Promises | Sunaar The Jeweller',
    description:
      'Read Sunaar guidance on hallmark and HUID, verified jewellery details, current offers and showroom-confirmed pricing.',
    image: '/site/images/promises-official.webp',
    type: 'website'
  },
  '/services': {
    title: 'Jewellery Care & Services | Sunaar The Jeweller',
    description:
      'Explore showroom-led jewellery cleaning, repair, restoration, ring sizing and stone-care assessment at Sunaar.',
    image: '/site/images/service-care-action-poster.webp',
    type: 'website'
  },
  '/gold-scheme': {
    title: 'Sunaar Gold Purchase Schemes | Bandhan & SwarnaNidhi',
    description:
      'Compare the official 9-month Bandhan and 8-installment SwarnaNidhi gold purchase schemes, then confirm current benefits and redemption terms with Sunaar.',
    image: '/site/images/bandhan-hero-poster.webp',
    type: 'website'
  },
  '/trust-lab': {
    title: 'Gold Jewellery Estimate Trust Lab | Sunaar The Jeweller',
    description:
      'Explore transparent rough gold jewellery estimates using weight, purity, applicable making and approximately 3% GST, with final pricing confirmed at a Sunaar showroom.',
    image: '/site/images/promises-official.webp',
    type: 'website'
  },
  '/testimonials': {
    title: 'Customer Video Testimonials | Sunaar The Jeweller',
    description:
      'Watch official Sunaar customer video testimonials and first-hand showroom stories shared in the Happy Clients archive.',
    image: '/site/video/testimonials/story-01-poster.webp',
    type: 'website'
  },
  '/loyalty': {
    title: 'Loyalty Program | Sunaar The Jeweller',
    description:
      'Learn about the Sunaar loyalty experience and confirm current eligibility and benefits directly with the showroom team.',
    image: '/site/images/editorial-hero.webp',
    type: 'website'
  },
  '/stores': {
    title: 'Sunaar Showrooms | Chandigarh, Delhi & Jaipur',
    description:
      'Find verified Sunaar showroom addresses and contact details across Chandigarh, Delhi and Jaipur, including C Scheme.',
    image: '/site/images/showrooms-official.webp',
    type: 'website'
  },
  '/contact': {
    title: 'Contact Sunaar The Jeweller',
    description:
      'Contact Sunaar for jewellery guidance, exchange questions, showroom visits, callbacks and verified current information.',
    image: '/site/images/showrooms-official.webp',
    type: 'website'
  },
  '/blog': {
    title: 'Jewellery Journal | Sunaar The Jeweller',
    description:
      'Read Sunaar jewellery guidance on traditional styling, choosing a showroom and understanding diamond jewellery.',
    image: '/site/images/blog-01.webp',
    type: 'website'
  },
  '/privacy': {
    title: 'Privacy Policy | Sunaar The Jeweller',
    description: 'Read the official Sunaar privacy policy and information-handling guidance.',
    image: '/site/images/editorial-hero.webp',
    type: 'website'
  },
  '/terms': {
    title: 'Terms of Use | Sunaar The Jeweller',
    description: 'Read the official terms governing use of the Sunaar website and public information.',
    image: '/site/images/editorial-hero.webp',
    type: 'website'
  }
};

function normalizePath(pathname: string) {
  const normalized = pathname.replace(/\/+$/, '');
  return normalized || '/';
}

function normalizeTelephone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return digits ? `+${digits}` : phone;
}

function openingHoursFor(timing: string) {
  const match = timing.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)\s*-\s*(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return undefined;
  const to24Hour = (hourText: string, minute: string, period: string) => {
    const hour = Number(hourText) % 12 + (period.toUpperCase() === 'PM' ? 12 : 0);
    return `${String(hour).padStart(2, '0')}:${minute}`;
  };
  const [, startHour, startMinute, startPeriod, endHour, endMinute, endPeriod] = match;
  if (!startHour || !startMinute || !startPeriod || !endHour || !endMinute || !endPeriod) return undefined;
  return `Mo-Su ${to24Hour(startHour, startMinute, startPeriod)}-${to24Hour(endHour, endMinute, endPeriod)}`;
}

function postalCodeFor(address: string) {
  return address.match(/\b\d{6}\b/)?.[0];
}

function addressRegionFor(address: string, city: string) {
  if (/rajasthan|jaipur/i.test(address)) return 'Rajasthan';
  if (/chandigarh/i.test(address)) return 'Chandigarh';
  if (/delhi/i.test(address)) return 'Delhi';
  return city;
}

function addressLocalityFor(address: string, city: string) {
  if (/jaipur/i.test(address)) return 'Jaipur';
  if (/manimajra/i.test(address)) return 'Manimajra';
  return city;
}

export function resolveSiteMetadata(pathname: string): SiteMetadata {
  const path = normalizePath(pathname);
  const collectionMatch = path.match(/^\/collections\/([^/]+)$/);
  const collectionSlug = collectionMatch?.[1];
  if (collectionSlug) {
    const collection = collectionBySlug(collectionSlug);
    if (collection) {
      return {
        title: `${collection.title} Jewellery | Sunaar The Jeweller`,
        description: `${collection.shortDescription} Explore authentic Sunaar imagery and confirm availability, fit and the final quote at a showroom.`,
        image: collection.hero.src,
        type: 'website'
      };
    }
  }

  return (
    staticMetadata[path] ?? {
      title: 'Page Not Found | Sunaar The Jeweller',
      description: 'Return to Sunaar The Jeweller to explore jewellery collections, services and verified showrooms.',
      image: defaultMetadata.image,
      type: 'website',
      noIndex: true
    }
  );
}

function upsertMeta(selector: string, attributes: Record<string, string>, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (!element) {
    element = document.createElement('meta');
    Object.entries(attributes).forEach(([name, value]) => element?.setAttribute(name, value));
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let element = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!element) {
    element = document.createElement('link');
    element.rel = 'canonical';
    document.head.appendChild(element);
  }
  element.href = href;
}

export function SiteSeo() {
  const location = useLocation();
  const { data, content } = useSiteContext();
  const activeCollections = usePublishedCollections(collections);

  useEffect(() => {
    const path = normalizePath(location.pathname);
    const collection = path.startsWith('/collections/')
      ? activeCollections.find((item) => item.slug === path.split('/').pop())
      : undefined;
    const pageSlugByPath: Record<string, string> = {
      '/': 'home', '/collections': 'collections', '/about': 'about', '/promises': 'promises',
      '/services': 'services', '/gold-scheme': 'gold-scheme', '/trust-lab': 'trust-lab',
      '/loyalty': 'loyalty', '/stores': 'stores', '/contact': 'contact', '/blog': 'blog',
      '/privacy': 'privacy', '/terms': 'terms'
    };
    const pageSlug = pageSlugByPath[path];
    const publishedPage = pageSlug ? content?.pages[pageSlug] : undefined;
    const fallbackMetadata = resolveSiteMetadata(path);
    const publishedSeoIsCanonical = path !== '/gold-scheme' || (
      /\bBandhan\b/i.test(publishedPage?.seo.title ?? '') &&
      /\bSwarnaNidhi\b/i.test(publishedPage?.seo.title ?? '')
    );
    const shareImage = publishedPage?.seo.shareImage && content
      ? resolvePublishedImage(publishedPage.seo.shareImage, content).src
      : fallbackMetadata.image;
    const metadata: SiteMetadata = collection
      ? {
          title: `${collection.title} Jewellery | Sunaar The Jeweller`,
          description: `${collection.shortDescription} Explore authentic Sunaar imagery and confirm availability, fit and the final quote at a showroom.`,
          image: collection.hero.src,
          type: 'website'
        }
      : publishedPage && publishedSeoIsCanonical
        ? {
            title: publishedPage.seo.title,
            description: publishedPage.seo.description,
            image: shareImage,
            type: 'website',
            noIndex: publishedPage.isVisible === false
          }
        : fallbackMetadata;
    const canonical = `${SITE_ORIGIN}${path === '/' ? '/' : path}`;
    const image = new URL(metadata.image, SITE_ORIGIN).toString();

    document.title = metadata.title;
    upsertMeta('meta[name="description"]', { name: 'description' }, metadata.description);
    upsertMeta('meta[name="robots"]', { name: 'robots' }, metadata.noIndex ? 'noindex, follow' : 'index, follow');
    upsertMeta('meta[property="og:title"]', { property: 'og:title' }, metadata.title);
    upsertMeta('meta[property="og:description"]', { property: 'og:description' }, metadata.description);
    upsertMeta('meta[property="og:type"]', { property: 'og:type' }, metadata.type);
    upsertMeta('meta[property="og:url"]', { property: 'og:url' }, canonical);
    upsertMeta('meta[property="og:image"]', { property: 'og:image' }, image);
    upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name' }, 'Sunaar The Jeweller');
    upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card' }, 'summary_large_image');
    upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, metadata.title);
    upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, metadata.description);
    upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, image);
    upsertCanonical(canonical);

    const organizationId = `${SITE_ORIGIN}/#organization`;
    const primaryStore = STORES.find((store) => store.id === 'chandigarh');
    const organizationOpeningHours = Array.from(
      new Set(STORES.map((store) => openingHoursFor(store.hours)).filter((value): value is string => Boolean(value)))
    );
    const graph: Record<string, unknown>[] = [
      {
        '@type': 'JewelryStore',
        '@id': organizationId,
        name: data?.brandName ?? 'Sunaar The Jeweller',
        url: `${SITE_ORIGIN}/`,
        image: new URL(defaultMetadata.image, SITE_ORIGIN).toString(),
        telephone: '+917028970289',
        ...(primaryStore
          ? {
              address: {
                '@type': 'PostalAddress',
                streetAddress: primaryStore.address,
                addressLocality: primaryStore.city,
                addressRegion: 'Chandigarh',
                postalCode: postalCodeFor(primaryStore.address),
                addressCountry: 'IN'
              }
            }
          : {}),
        openingHours: organizationOpeningHours,
        priceRange: 'INR',
        sameAs: [
          'https://www.instagram.com/sunaarbystj/',
          'https://www.facebook.com/profile.php?id=100090309297595'
        ]
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        url: `${SITE_ORIGIN}/`,
        name: 'Sunaar The Jeweller',
        publisher: { '@id': organizationId }
      },
      {
        '@type': collection ? 'CollectionPage' : 'WebPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: metadata.title,
        description: metadata.description,
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        primaryImageOfPage: { '@type': 'ImageObject', url: image },
        ...(collection
          ? {
              mainEntity: {
                '@type': 'ItemList',
                name: `${collection.title} jewellery`,
                itemListElement: collection.pieces.map((piece, index) => ({
                  '@type': 'ListItem',
                  position: index + 1,
                  name: piece.name,
                  image: new URL(piece.src, SITE_ORIGIN).toString()
                }))
              }
            }
          : {})
      }
    ];

    const structuredShowrooms = data?.showrooms.length
      ? data.showrooms
      : STORES.map((store) => ({
          id: store.id,
          name: store.name,
          city: store.city,
          address: store.address,
          phone: store.phone,
          timing: store.hours
      }));

    if (path === '/gold-scheme') {
      const schemeFaqs = resolveGoldSchemeFaqs(content?.pages['gold-scheme']?.sections.faq);
      graph.push({
        '@type': 'FAQPage',
        '@id': `${canonical}#faq`,
        mainEntity: schemeFaqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer
          }
        }))
      });
    }

    structuredShowrooms.forEach((showroom) => {
      const canonicalStore = STORES.find(
        (store) => store.id === showroom.id || store.name === showroom.name || store.address === showroom.address
      );
      const publishedStore = content?.stores.find(
        (store) => store.key === showroom.id || store.address === showroom.address
      );
      const latitude = publishedStore?.latitude ?? canonicalStore?.coords?.lat;
      const longitude = publishedStore?.longitude ?? canonicalStore?.coords?.lng;
      const hasMap = publishedStore?.directionsUrl
        ?? (canonicalStore
          ? getStoreDirectionsUrl(canonicalStore)
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(showroom.address)}`);
      graph.push({
        '@type': 'JewelryStore',
        '@id': `${SITE_ORIGIN}/stores#${showroom.id}`,
        name: showroom.name,
        parentOrganization: { '@id': organizationId },
        telephone: normalizeTelephone(showroom.phone),
        address: {
          '@type': 'PostalAddress',
          streetAddress: showroom.address,
          addressLocality: addressLocalityFor(showroom.address, showroom.city),
          addressRegion: addressRegionFor(showroom.address, showroom.city),
          postalCode: postalCodeFor(showroom.address),
          addressCountry: 'IN'
        },
        ...(typeof latitude === 'number' && typeof longitude === 'number'
          ? {
              geo: {
                '@type': 'GeoCoordinates',
                latitude,
                longitude
              }
            }
          : {}),
        openingHours: openingHoursFor(showroom.timing),
        hasMap,
        priceRange: 'INR'
      });
    });

    let script = document.head.querySelector<HTMLScriptElement>('script#sunaar-structured-data');
    if (!script) {
      script = document.createElement('script');
      script.id = 'sunaar-structured-data';
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
  }, [activeCollections, content, data, location.pathname]);

  return null;
}
