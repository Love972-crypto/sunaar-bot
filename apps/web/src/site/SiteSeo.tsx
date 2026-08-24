import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { resolvePublishedImage, usePublishedCollections, useSiteContext } from './SiteContext';
import type { PublicShowroom } from './SiteContext';
import { resolveGoldSchemeFaqs } from './goldSchemeContent';
import { collectionBySlug, collections } from './siteData';
import { getStoreDirectionsUrl, STORES } from './stores/stores.config';
import {
  SEO_GUIDE_BY_PATH,
  storeRouteDefinitionForPath,
  storeRouteForId
} from './seoContent';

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
    'Explore Sunaar gold, diamond and bridal jewellery, verified offers, jewellery care and seven showrooms across Chandigarh, Delhi NCR, Noida and Jaipur.',
  image: '/site/images/editorial-hero.webp',
  type: 'website'
};

const staticMetadata: Record<string, SiteMetadata> = {
  '/': defaultMetadata,
  '/collections': {
    title: 'Jewellery Collections | Sunaar The Jeweller',
    description:
      "Explore eight authentic Sunaar gold, diamond, bridal, kundan, everyday and men's jewellery collections, with final availability confirmed at a showroom.",
    image: '/site/images/diamond-editorial-official.webp',
    type: 'website'
  },
  '/about': {
    title: 'Our Story & Craft | Sunaar The Jeweller',
    description:
      "Discover Sunaar The Jeweller's story of purity, pricing integrity, considered craftsmanship and personal guidance across seven showroom locations.",
    image: '/site/images/about-official.webp',
    type: 'website'
  },
  '/promises': {
    title: 'Purity & Value Promises | Sunaar The Jeweller',
    description:
      'Read Sunaar guidance on hallmark and HUID, jewellery purity, transparent value, current offers, exchange evaluation and showroom-confirmed pricing.',
    image: '/site/images/promises-official.webp',
    type: 'website'
  },
  '/services': {
    title: 'Jewellery Care & Services | Sunaar The Jeweller',
    description:
      'Explore Sunaar showroom-led jewellery cleaning, repair, restoration, ring sizing and stone-care assessment across Chandigarh, Delhi NCR, Noida and Jaipur.',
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
      'Learn how the Sunaar loyalty program works, including membership levels, points validity and showroom-confirmed eligibility under current program terms.',
    image: '/site/images/editorial-hero.webp',
    type: 'website'
  },
  '/stores': {
    title: 'Sunaar Showrooms | Chandigarh, Delhi NCR, Noida & Jaipur',
    description:
      'Find seven verified Sunaar showroom addresses, phone numbers, directions and visit timings across Chandigarh, Manimajra, Delhi NCR, Noida and Jaipur.',
    image: '/site/images/showrooms-official.webp',
    type: 'website'
  },
  '/contact': {
    title: 'Contact Sunaar | Showrooms, Visits & Jewellery Help',
    description:
      'Contact Sunaar for jewellery guidance, gold rates, old-gold exchange questions, showroom visits, callbacks and verified support across seven locations.',
    image: '/site/images/showrooms-official.webp',
    type: 'website'
  },
  '/blog': {
    title: 'Jewellery Journal & Guides | Sunaar The Jeweller',
    description:
      'Read practical Sunaar jewellery guidance on traditional styling, hallmark and HUID, choosing a trusted showroom, diamond quality and jewellery care.',
    image: '/site/images/blog-01.webp',
    type: 'website'
  },
  '/blog/traditional-necklace-for-saree': {
    title: 'Traditional Necklace for Saree | Sunaar Jewellery Guide',
    description:
      'Explore practical Sunaar guidance for choosing a traditional necklace for a saree by neckline, drape, occasion, comfort and personal style.',
    image: '/site/images/blog-01.webp',
    type: 'article'
  },
  '/blog/best-jewellery-showroom-near-me': {
    title: 'Best Jewellery Showroom Near Me | Sunaar Guide',
    description:
      'Learn what to check when choosing a jewellery showroom, from hallmark and HUID guidance to transparent quotes, invoices and after-care.',
    image: '/site/images/blog-02.webp',
    type: 'article'
  },
  '/blog/diamond-jewellery-in-chandigarh': {
    title: 'Diamond Jewellery in Chandigarh | Sunaar Guide',
    description:
      'Explore Sunaar guidance on diamond cut, carat, certification, settings and showroom-confirmed quotes for diamond jewellery in Chandigarh.',
    image: '/site/images/blog-03.webp',
    type: 'article'
  },
  '/privacy': {
    title: 'Privacy Policy | Sunaar The Jeweller',
    description:
      'Read the official Sunaar privacy policy covering website enquiries, callback details, information collection, data handling and customer privacy guidance.',
    image: '/site/images/editorial-hero.webp',
    type: 'website'
  },
  '/terms': {
    title: 'Terms of Use | Sunaar The Jeweller',
    description:
      'Read the official terms governing use of the Sunaar website, public jewellery information, showroom-confirmed details, offers and enquiry services.',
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
  const match = timing.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)\s*(?:-|to)\s*(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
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
  if (/uttar\s+pradesh|noida/i.test(`${address} ${city}`)) return 'Uttar Pradesh';
  if (/rajasthan|jaipur/i.test(address)) return 'Rajasthan';
  if (/chandigarh/i.test(address)) return 'Chandigarh';
  if (/delhi/i.test(address)) return 'Delhi';
  return city;
}

function addressLocalityFor(address: string, city: string) {
  if (/noida/i.test(`${address} ${city}`)) return 'Noida';
  if (/jaipur/i.test(address)) return 'Jaipur';
  if (/manimajra/i.test(address)) return 'Manimajra';
  return city;
}

function fallbackStructuredShowrooms(): PublicShowroom[] {
  return STORES.map((store) => ({
    id: store.id,
    name: store.name,
    city: store.city,
    address: store.address,
    phone: store.phone,
    timing: store.hours,
    pincode: postalCodeFor(store.address),
    email: store.email,
    directionsUrl: store.directionsUrl ?? getStoreDirectionsUrl(store),
    latitude: store.coords?.lat,
    longitude: store.coords?.lng
  }));
}

function resolveStructuredShowrooms(publishedShowrooms: PublicShowroom[]) {
  const fallbackShowrooms = fallbackStructuredShowrooms();
  if (!publishedShowrooms.length) return fallbackShowrooms;

  const matchedPublishedIds = new Set<string>();
  const mergedShowrooms = fallbackShowrooms.map((fallback) => {
    const published = publishedShowrooms.find((showroom) => (
      showroom.id === fallback.id ||
      showroom.address === fallback.address ||
      showroom.name === fallback.name
    ));
    if (!published) return fallback;

    matchedPublishedIds.add(published.id);
    return {
      ...fallback,
      ...published,
      pincode: published.pincode ?? fallback.pincode,
      email: published.email ?? fallback.email,
      directionsUrl: published.directionsUrl ?? fallback.directionsUrl,
      latitude: published.latitude ?? fallback.latitude,
      longitude: published.longitude ?? fallback.longitude
    };
  });

  return [
    ...mergedShowrooms,
    ...publishedShowrooms.filter((showroom) => !matchedPublishedIds.has(showroom.id))
  ];
}

export function resolveSiteMetadata(pathname: string): SiteMetadata {
  const path = normalizePath(pathname);
  const storeRoute = storeRouteDefinitionForPath(path);
  if (storeRoute) return storeRoute.metadata;

  const guide = SEO_GUIDE_BY_PATH.get(path);
  if (guide) return guide.metadata;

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
            noIndex: publishedPage.isVisible === false || publishedPage.seo.noIndex === true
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
    upsertMeta('meta[name="author"]', { name: 'author' }, publishedPage?.seo.author?.trim() || 'Sunaar The Jeweller');
    if (publishedPage?.seo.reviewedAt) {
      upsertMeta('meta[property="article:modified_time"]', { property: 'article:modified_time' }, publishedPage.seo.reviewedAt);
    } else {
      document.querySelector('meta[property="article:modified_time"]')?.remove();
    }
    upsertCanonical(canonical);

    const structuredShowrooms = resolveStructuredShowrooms(data?.showrooms ?? []);
    const storeRoute = storeRouteDefinitionForPath(path);
    const currentShowroom = storeRoute
      ? structuredShowrooms.find((showroom) => (
          showroom.id === storeRoute.id || storeRoute.aliases.includes(showroom.id)
        ))
      : undefined;
    const guide = SEO_GUIDE_BY_PATH.get(path);
    const organizationId = `${SITE_ORIGIN}/#organization`;
    const primaryStore = structuredShowrooms.find((store) => store.id === 'chandigarh');
    const graph: Record<string, unknown>[] = [
      {
        '@type': 'Organization',
        '@id': organizationId,
        name: data?.brandName ?? 'Sunaar The Jeweller',
        url: `${SITE_ORIGIN}/`,
        logo: {
          '@type': 'ImageObject',
          url: `${SITE_ORIGIN}/site/images/sunaar-brand-lockup.png`
        },
        image: new URL(defaultMetadata.image, SITE_ORIGIN).toString(),
        contactPoint: {
          '@type': 'ContactPoint',
          telephone: normalizeTelephone(primaryStore?.phone ?? '+917028970289'),
          contactType: 'customer service',
          areaServed: 'IN',
          availableLanguage: ['English', 'Hindi', 'Punjabi']
        },
        location: structuredShowrooms.map((showroom) => ({
          '@id': `${SITE_ORIGIN}${storeRouteForId(showroom.id)}#store`
        })),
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
        '@type': collection ? 'CollectionPage' : metadata.type === 'article' ? 'Article' : 'WebPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: metadata.title,
        description: metadata.description,
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        primaryImageOfPage: { '@type': 'ImageObject', url: image },
        ...(metadata.type === 'article'
          ? {
              headline: metadata.title,
              image,
              mainEntityOfPage: canonical,
              publisher: { '@id': organizationId },
              author: { '@id': organizationId },
              dateModified: content?.publishedAt?.split('T')[0] ?? '2026-08-23'
            }
          : {}),
        ...(currentShowroom ? { mainEntity: { '@id': `${canonical}#store` } } : {}),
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

    if (path !== '/') {
      const breadcrumbItems: Array<{ name: string; item: string }> = [
        { name: 'Home', item: `${SITE_ORIGIN}/` }
      ];
      if (path.startsWith('/collections/')) breadcrumbItems.push({ name: 'Collections', item: `${SITE_ORIGIN}/collections` });
      if (path.startsWith('/stores/')) breadcrumbItems.push({ name: 'Showrooms', item: `${SITE_ORIGIN}/stores` });
      if (path.startsWith('/gold-scheme/')) breadcrumbItems.push({ name: 'Gold schemes', item: `${SITE_ORIGIN}/gold-scheme` });
      if (path.startsWith('/blog/')) breadcrumbItems.push({ name: 'Journal', item: `${SITE_ORIGIN}/blog` });
      breadcrumbItems.push({ name: metadata.title, item: canonical });
      graph.push({
        '@type': 'BreadcrumbList',
        '@id': `${canonical}#breadcrumb`,
        itemListElement: breadcrumbItems.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item.name,
          item: item.item
        }))
      });
    }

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

    if (guide?.faqs.length) {
      graph.push({
        '@type': 'FAQPage',
        '@id': `${canonical}#faq`,
        mainEntity: guide.faqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: { '@type': 'Answer', text: faq.answer }
        }))
      });
    }

    if (path === '/testimonials') {
      [
        ['story-01', 'A visit, remembered.', 'PT40S', '/site/video/testimonials/story-01.mp4', '/site/video/testimonials/story-01-poster.webp'],
        ['story-02', 'A choice made with confidence.', 'PT24S', '/site/video/testimonials/story-02.mp4', '/site/video/testimonials/story-02-poster.webp'],
        ['story-03', 'A showroom story, first-hand.', 'PT19S', '/site/video/testimonials/story-03.mp4', '/site/video/testimonials/story-03-poster.webp']
      ].forEach(([id, name, duration, contentUrl, thumbnailUrl]) => {
        graph.push({
          '@type': 'VideoObject',
          '@id': `${canonical}#${id}`,
          name,
          description: 'Official Sunaar customer showroom video testimonial.',
          duration,
          contentUrl: new URL(contentUrl ?? '', SITE_ORIGIN).toString(),
          thumbnailUrl: new URL(thumbnailUrl ?? '', SITE_ORIGIN).toString(),
          uploadDate: '2026-08-15'
        });
      });
    }

    const showroomsForPage = path === '/' || path === '/stores'
      ? structuredShowrooms
      : currentShowroom ? [currentShowroom] : [];
    showroomsForPage.forEach((showroom) => {
      const canonicalStore = STORES.find(
        (store) => store.id === showroom.id || store.name === showroom.name || store.address === showroom.address
      );
      const publishedStore = content?.stores.find(
        (store) => store.key === showroom.id || store.address === showroom.address
      );
      const latitude = showroom.latitude ?? publishedStore?.latitude ?? canonicalStore?.coords?.lat;
      const longitude = showroom.longitude ?? publishedStore?.longitude ?? canonicalStore?.coords?.lng;
      const hasMap = showroom.directionsUrl
        ?? publishedStore?.directionsUrl
        ?? (canonicalStore
          ? getStoreDirectionsUrl(canonicalStore)
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(showroom.address)}`);
      const email = showroom.email ?? publishedStore?.email ?? canonicalStore?.email;
      const postalCode = showroom.pincode
        ?? publishedStore?.pincode
        ?? postalCodeFor(showroom.address);
      const route = storeRouteForId(showroom.id);
      const storeCanonical = route === '/stores' ? `${SITE_ORIGIN}/stores` : `${SITE_ORIGIN}${route}`;
      graph.push({
        '@type': 'JewelryStore',
        '@id': `${storeCanonical}#store`,
        name: showroom.name,
        url: currentShowroom && showroom.id === currentShowroom.id ? canonical : storeCanonical,
        parentOrganization: { '@id': organizationId },
        telephone: normalizeTelephone(showroom.phone),
        address: {
          '@type': 'PostalAddress',
          streetAddress: showroom.address,
          addressLocality: addressLocalityFor(showroom.address, showroom.city),
          addressRegion: addressRegionFor(showroom.address, showroom.city),
          postalCode,
          addressCountry: 'IN'
        },
        ...(email ? { email } : {}),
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

    if (path === '/stores') {
      graph.push({
        '@type': 'ItemList',
        '@id': `${canonical}#showrooms`,
        name: 'Seven verified Sunaar showrooms',
        numberOfItems: structuredShowrooms.length,
        itemListElement: structuredShowrooms.map((showroom, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: showroom.name,
          url: `${SITE_ORIGIN}${storeRouteForId(showroom.id)}`
        }))
      });
    }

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
