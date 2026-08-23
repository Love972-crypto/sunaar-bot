import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultSiteStores } from '../../api/src/services/siteContentDefaults.ts';
import {
  SEO_GUIDES,
  STORE_ROUTE_DEFINITIONS,
  storeRouteForId
} from '../src/site/seoContent.ts';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distRoot = path.join(appRoot, 'dist');
const publicRoot = path.join(appRoot, 'public');
const siteOrigin = 'https://sunaarbystj.com';
const manifestPath = path.join(appRoot, 'src/site/siteMetadata.json');
const baseManifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const localArticleManifest = {
  '/blog/traditional-necklace-for-saree': {
    title: 'Traditional Necklace for Saree Guide | Sunaar The Jeweller',
    description: 'Choose a traditional necklace by saree, neckline, occasion and comfort, then confirm the exact jewellery and quote at a Sunaar showroom.',
    image: '/site/images/blog-01.webp',
    type: 'article'
  },
  '/blog/best-jewellery-showroom-near-me': {
    title: 'How to Choose a Jewellery Showroom | Sunaar The Jeweller',
    description: 'Compare hallmark and HUID guidance, item-specific pricing, documentation and after-care before choosing a jewellery showroom.',
    image: '/site/images/blog-02.webp',
    type: 'article'
  },
  '/blog/diamond-jewellery-in-chandigarh': {
    title: 'Diamond Jewellery in Chandigarh Guide | Sunaar The Jeweller',
    description: 'Understand diamond quality, certification, setting, metal and item-specific pricing before choosing diamond jewellery in Chandigarh.',
    image: '/site/images/blog-03.webp',
    type: 'article'
  }
};
const guideManifest = Object.fromEntries(SEO_GUIDES.map((guide) => [guide.path, guide.metadata]));
const storeManifest = Object.fromEntries(STORE_ROUTE_DEFINITIONS.map((store) => [store.path, store.metadata]));
const manifest = { ...baseManifest, ...localArticleManifest, ...guideManifest, ...storeManifest };
const template = await readFile(path.join(distRoot, 'index.html'), 'utf8');

const escapeAttribute = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

const escapeHtml = escapeAttribute;

const escapeXml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

const replaceRequired = (html, expression, replacement, label) => {
  let replaced = false;
  const output = html.replace(expression, (...args) => {
    replaced = true;
    return typeof replacement === 'function' ? replacement(...args) : replacement;
  });
  if (!replaced) throw new Error(`Prerender replacement failed: ${label}`);
  return output;
};

const replaceMeta = (html, attribute, key, content) => {
  const expression = new RegExp(`<meta\\s+${attribute}="${key}"\\s+content="[^"]*"\\s*\\/?>`, 'i');
  return replaceRequired(
    html,
    expression,
    `<meta ${attribute}="${key}" content="${escapeAttribute(content)}" />`,
    `${attribute}=${key}`
  );
};

const organizationId = `${siteOrigin}/#organization`;
const websiteId = `${siteOrigin}/#website`;

const normalizeTelephone = (phone) => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return digits ? `+${digits}` : phone;
};

const openingHoursFor = (timing) => {
  const match = timing.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)\s*(?:-|to)\s*(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return undefined;
  const to24Hour = (hourText, minute, period) => {
    const hour = Number(hourText) % 12 + (period.toUpperCase() === 'PM' ? 12 : 0);
    return `${String(hour).padStart(2, '0')}:${minute}`;
  };
  const [, startHour, startMinute, startPeriod, endHour, endMinute, endPeriod] = match;
  return `Mo-Su ${to24Hour(startHour, startMinute, startPeriod)}-${to24Hour(endHour, endMinute, endPeriod)}`;
};

const postalCodeFor = (store) => store.pincode ?? store.address.match(/\b\d{6}\b/)?.[0];

const addressRegionFor = (store) => {
  const location = `${store.address} ${store.city}`;
  if (/uttar\s+pradesh|noida/i.test(location)) return 'Uttar Pradesh';
  if (/rajasthan|jaipur/i.test(location)) return 'Rajasthan';
  if (/chandigarh|manimajra/i.test(location)) return 'Chandigarh';
  if (/delhi/i.test(location)) return 'Delhi';
  return store.city;
};

const addressLocalityFor = (store) => {
  const location = `${store.address} ${store.city}`;
  if (/noida/i.test(location)) return 'Noida';
  if (/jaipur/i.test(location)) return 'Jaipur';
  if (/manimajra/i.test(location)) return 'Manimajra';
  return store.city;
};

const storeMapUrl = (store) => store.directionsUrl
  ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(store.address)}`;

const staticStoreIds = new Set(defaultSiteStores.map((store) => store.key));
if (defaultSiteStores.length !== 7 || staticStoreIds.size !== 7) {
  throw new Error('Prerender requires exactly seven unique canonical Sunaar showrooms.');
}
defaultSiteStores.forEach((store) => {
  if (!store.name || !store.address || !store.phone || !postalCodeFor(store) || !openingHoursFor(store.timing)) {
    throw new Error(`Prerender showroom record is incomplete: ${store.key}`);
  }
});

const defaultStoreForDefinition = (definition) => defaultSiteStores.find((store) => (
  store.key === definition.id || definition.aliases.includes(store.key)
));

STORE_ROUTE_DEFINITIONS.forEach((definition) => {
  if (!defaultStoreForDefinition(definition)) {
    throw new Error(`Prerender showroom route has no canonical store record: ${definition.path}`);
  }
});

const staticStoreNodes = defaultSiteStores.map((store) => ({
  '@type': 'JewelryStore',
  '@id': `${siteOrigin}${storeRouteForId(store.key)}#store`,
  name: store.name,
  url: `${siteOrigin}${storeRouteForId(store.key)}`,
  parentOrganization: { '@id': organizationId },
  telephone: normalizeTelephone(store.phone),
  address: {
    '@type': 'PostalAddress',
    streetAddress: store.address,
    addressLocality: addressLocalityFor(store),
    addressRegion: addressRegionFor(store),
    postalCode: postalCodeFor(store),
    addressCountry: 'IN'
  },
  ...(store.email ? { email: store.email } : {}),
  ...(typeof store.latitude === 'number' && typeof store.longitude === 'number'
    ? {
        geo: {
          '@type': 'GeoCoordinates',
          latitude: store.latitude,
          longitude: store.longitude
        }
      }
    : {}),
  openingHours: openingHoursFor(store.timing),
  hasMap: storeMapUrl(store),
  priceRange: 'INR'
}));

const staticOrganization = {
  '@type': 'Organization',
  '@id': organizationId,
  name: 'Sunaar The Jeweller',
  url: `${siteOrigin}/`,
  logo: {
    '@type': 'ImageObject',
    url: `${siteOrigin}/site/images/sunaar-brand-lockup.png`
  },
  image: `${siteOrigin}/site/images/editorial-hero.webp`,
  contactPoint: {
    '@type': 'ContactPoint',
    telephone: '+917028970289',
    contactType: 'customer service',
    areaServed: 'IN',
    availableLanguage: ['English', 'Hindi', 'Punjabi']
  },
  location: defaultSiteStores.map((store) => ({
    '@id': `${siteOrigin}${storeRouteForId(store.key)}#store`
  })),
  sameAs: [
    'https://www.instagram.com/sunaarbystj/',
    'https://www.facebook.com/profile.php?id=100090309297595'
  ]
};

const storeNodeForRoute = (store, canonical) => ({
  '@type': 'JewelryStore',
  '@id': `${canonical}#store`,
  name: store.name,
  url: canonical,
  parentOrganization: { '@id': organizationId },
  telephone: normalizeTelephone(store.phone),
  address: {
    '@type': 'PostalAddress',
    streetAddress: store.address,
    addressLocality: addressLocalityFor(store),
    addressRegion: addressRegionFor(store),
    postalCode: postalCodeFor(store),
    addressCountry: 'IN'
  },
  ...(store.email ? { email: store.email } : {}),
  ...(typeof store.latitude === 'number' && typeof store.longitude === 'number'
    ? {
        geo: {
          '@type': 'GeoCoordinates',
          latitude: store.latitude,
          longitude: store.longitude
        }
      }
    : {}),
  openingHours: openingHoursFor(store.timing),
  hasMap: storeMapUrl(store),
  priceRange: 'INR'
});

function renderStructuredData(route, metadata, canonical, image) {
  const storeDefinition = STORE_ROUTE_DEFINITIONS.find((store) => store.path === route);
  const currentStore = storeDefinition ? defaultStoreForDefinition(storeDefinition) : undefined;
  const guide = SEO_GUIDES.find((entry) => entry.path === route);
  const graph = [
    staticOrganization,
    {
      '@type': 'WebSite',
      '@id': websiteId,
      url: `${siteOrigin}/`,
      name: 'Sunaar The Jeweller',
      publisher: { '@id': organizationId }
    },
    {
      '@type': route.startsWith('/collections/') ? 'CollectionPage' : metadata.type === 'article' ? 'Article' : 'WebPage',
      '@id': `${canonical}#webpage`,
      url: canonical,
      name: metadata.title,
      description: metadata.description,
      isPartOf: { '@id': websiteId },
      primaryImageOfPage: { '@type': 'ImageObject', url: image },
      ...(metadata.type === 'article'
        ? {
            headline: metadata.title,
            image,
            mainEntityOfPage: canonical,
            author: { '@id': organizationId },
            publisher: { '@id': organizationId },
            dateModified: '2026-08-23'
          }
        : {}),
      ...(currentStore ? { mainEntity: { '@id': `${canonical}#store` } } : {})
    }
  ];

  if (route === '/' || route === '/stores') graph.push(...staticStoreNodes);
  if (currentStore) graph.push(storeNodeForRoute(currentStore, canonical));

  if (route !== '/') {
    const items = [{ name: 'Home', item: `${siteOrigin}/` }];
    if (route.startsWith('/collections/')) items.push({ name: 'Collections', item: `${siteOrigin}/collections` });
    if (route.startsWith('/stores/')) items.push({ name: 'Showrooms', item: `${siteOrigin}/stores` });
    if (route.startsWith('/gold-scheme/')) items.push({ name: 'Gold schemes', item: `${siteOrigin}/gold-scheme` });
    if (route.startsWith('/blog/')) items.push({ name: 'Journal', item: `${siteOrigin}/blog` });
    items.push({ name: metadata.title, item: canonical });
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': `${canonical}#breadcrumb`,
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem', position: index + 1, name: item.name, item: item.item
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

  if (route === '/stores') {
    graph.push({
      '@type': 'ItemList',
      '@id': `${canonical}#showrooms`,
      name: 'Seven verified Sunaar showrooms',
      numberOfItems: defaultSiteStores.length,
      itemListElement: defaultSiteStores.map((store, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: store.name,
        url: `${siteOrigin}${storeRouteForId(store.key)}`
      }))
    });
  }

  if (route === '/testimonials') {
    [
      ['story-01', 'A visit, remembered.', 'PT40S'],
      ['story-02', 'A choice made with confidence.', 'PT24S'],
      ['story-03', 'A showroom story, first-hand.', 'PT19S']
    ].forEach(([id, name, duration]) => graph.push({
      '@type': 'VideoObject',
      '@id': `${canonical}#${id}`,
      name,
      description: 'Official Sunaar customer showroom video testimonial.',
      duration,
      contentUrl: `${siteOrigin}/site/video/testimonials/${id}.mp4`,
      thumbnailUrl: `${siteOrigin}/site/video/testimonials/${id}-poster.webp`,
      uploadDate: '2026-08-15'
    }));
  }

  const serialized = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c');
  return `<script id="sunaar-structured-data" type="application/ld+json">${serialized}</script>`;
}

const prerenderStyles = `<style id="sunaar-prerender-styles">
  .sunaar-prerender{min-height:100vh;padding:42px max(24px,calc((100vw - 1120px)/2 + 24px));color:#f7f1e7;background:#071c17;font-family:Arial,sans-serif;box-sizing:border-box}
  .sunaar-prerender *{box-sizing:border-box}.sunaar-prerender a{color:#e8c87a;text-underline-offset:5px}
  .sunaar-prerender__brand{display:inline-block;margin-bottom:54px;font:400 18px Georgia,serif;letter-spacing:.14em}
  .sunaar-prerender h1{max-width:880px;margin:0 0 20px;font:400 clamp(42px,7vw,82px)/1 Georgia,serif}
  .sunaar-prerender__summary{max-width:780px;color:#c7c0b6;font-size:16px;line-height:1.75}
  .sunaar-prerender__nav{margin:32px 0;display:flex;flex-wrap:wrap;gap:18px}
  .sunaar-prerender__sections,.sunaar-prerender__stores{margin-top:48px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border-top:1px solid #806a37;border-left:1px solid #806a37}
  .sunaar-prerender article{min-width:0;padding:28px;border-right:1px solid #806a37;border-bottom:1px solid #806a37}
  .sunaar-prerender h2{margin:0 0 12px;font:400 29px/1.15 Georgia,serif}.sunaar-prerender p,.sunaar-prerender address{color:#c7c0b6;line-height:1.65;font-style:normal}
  .sunaar-prerender ul{padding-left:20px;color:#c7c0b6;line-height:1.65}.sunaar-prerender__actions{display:flex;flex-wrap:wrap;gap:16px;margin-top:18px}
  @media(max-width:720px){.sunaar-prerender{padding:34px 18px}.sunaar-prerender__sections,.sunaar-prerender__stores{grid-template-columns:1fr}.sunaar-prerender article{padding:22px}}
</style>`;

const basicRouteSections = {
  '/': [
    { title: 'Verified jewellery guidance', paragraphs: ['Explore gold, diamond and bridal collections, current public offers, jewellery care and showroom-first support.'] },
    { title: 'Seven verified showrooms', paragraphs: ['Visit Sunaar in Chandigarh, Manimajra, Lajpat Nagar, Rajouri Garden, Pitampura, Noida Sector 18 and Jaipur.'] }
  ],
  '/collections': [{ title: 'Eight Sunaar collections', paragraphs: ['Turkish Treasure, Swarna Mohini, Luxe Gents, Mangalam, Bridal Edit, Diamond Love, Kundan Glory and Daily Bling.'] }],
  '/promises': [{ title: 'Purity and value', paragraphs: ['Review hallmark and HUID guidance, current offer terms and showroom-confirmed item details.'] }],
  '/services': [{ title: 'Showroom-led assessment', paragraphs: ['Cleaning, repair, restoration, ring sizing and stone care begin with inspection of the exact piece.'] }],
  '/gold-scheme': [{ title: 'Bandhan and SwarnaNidhi', paragraphs: ['Compare the official scheme-book summaries and confirm current written enrolment, benefit and redemption terms with Sunaar.'] }],
  '/stores': [{ title: 'Choose your nearest showroom', paragraphs: ['Every address, phone number and timing below comes from the canonical Sunaar showroom directory.'] }],
  '/contact': [{ title: 'Start a verified conversation', paragraphs: ['Ask about a collection, exchange, service, callback or the nearest showroom.'] }],
  '/testimonials': [{ title: 'Official customer videos', paragraphs: ['Watch locally hosted customer showroom stories from the official Sunaar archive.'] }]
};

const renderSections = (sections) => sections.length
  ? `<section class="sunaar-prerender__sections">${sections.map((section) => `<article><h2>${escapeHtml(section.title)}</h2>${section.paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('')}${section.checks?.length ? `<ul>${section.checks.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}</article>`).join('')}</section>`
  : '';

const renderStores = (stores) => `<section class="sunaar-prerender__stores" aria-label="Verified Sunaar showroom directory">${stores.map((store) => `<article><h2><a href="${escapeAttribute(storeRouteForId(store.key))}">${escapeHtml(store.name)}</a></h2><address>${escapeHtml(store.address)}</address><p>${escapeHtml(store.timing)}</p>${store.email ? `<p><a href="mailto:${escapeAttribute(store.email)}">${escapeHtml(store.email)}</a></p>` : ''}<div class="sunaar-prerender__actions"><a href="tel:${escapeAttribute(normalizeTelephone(store.phone))}">${escapeHtml(store.phone)}</a><a href="${escapeAttribute(storeMapUrl(store))}">Directions</a></div></article>`).join('')}</section>`;

function renderPrerenderBody(route, metadata) {
  const guide = SEO_GUIDES.find((entry) => entry.path === route);
  const storeDefinition = STORE_ROUTE_DEFINITIONS.find((entry) => entry.path === route);
  const currentStore = storeDefinition ? defaultStoreForDefinition(storeDefinition) : undefined;
  const heading = guide?.heading
    ?? storeDefinition?.heading
    ?? (route === '/' ? 'Sunaar The Jeweller' : metadata.title.split('|')[0].trim());
  const summary = guide?.summary ?? metadata.description;
  const sections = guide?.sections ?? basicRouteSections[route] ?? [];
  const stores = route === '/' || route === '/stores' || route === '/contact'
    ? defaultSiteStores
    : currentStore ? [currentStore] : [];
  const relatedLinks = guide?.relatedLinks ?? [
    { label: 'Jewellery collections', to: '/collections' },
    { label: 'Verified showrooms', to: '/stores' },
    { label: 'Contact Sunaar', to: '/contact' }
  ];
  return `<main class="sunaar-prerender"><a class="sunaar-prerender__brand" href="/">SUNAAR THE JEWELLER</a><h1>${escapeHtml(heading)}</h1><p class="sunaar-prerender__summary">${escapeHtml(summary)}</p><nav class="sunaar-prerender__nav" aria-label="Related Sunaar pages">${relatedLinks.map((link) => `<a href="${escapeAttribute(link.to)}">${escapeHtml(link.label)}</a>`).join('')}</nav>${renderSections(sections)}${renderStores(stores)}</main>`;
}

function injectPrerenderBody(html, route, metadata) {
  html = replaceRequired(
    html,
    /<div\s+id="root">\s*<div\s+class="sunaar-boot-intro"[^>]*><\/div>\s*<\/div>/i,
    `<div id="root"><div class="sunaar-boot-intro" role="status" aria-label="Opening Sunaar The Jeweller"></div>${renderPrerenderBody(route, metadata)}</div>`,
    'crawler-visible route body'
  );
  return replaceRequired(
    html,
    /<noscript>[\s\S]*?<\/noscript>/i,
    '<noscript><style>.sunaar-boot-intro{display:none!important}</style></noscript>',
    'noscript fallback'
  );
}

function renderMetadata(route, metadata, includeStructuredData = true) {
  const canonical = `${siteOrigin}${route === '/' ? '/' : route}`;
  const image = new URL(metadata.image, siteOrigin).toString();
  let html = replaceRequired(
    template,
    /<title>[^<]*<\/title>/i,
    `<title>${escapeAttribute(metadata.title)}</title>`,
    'title'
  );
  html = replaceMeta(html, 'name', 'description', metadata.description);
  html = replaceMeta(html, 'name', 'robots', 'index, follow');
  html = replaceMeta(html, 'property', 'og:title', metadata.title);
  html = replaceMeta(html, 'property', 'og:description', metadata.description);
  html = replaceMeta(html, 'property', 'og:type', metadata.type);
  html = replaceMeta(html, 'property', 'og:url', canonical);
  html = replaceMeta(html, 'property', 'og:image', image);
  html = replaceMeta(html, 'name', 'twitter:title', metadata.title);
  html = replaceMeta(html, 'name', 'twitter:description', metadata.description);
  html = replaceMeta(html, 'name', 'twitter:image', image);
  html = replaceRequired(
    html,
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${canonical}" />`,
    'canonical link'
  );
  const headPayload = `${prerenderStyles}${includeStructuredData ? renderStructuredData(route, metadata, canonical, image) : ''}`;
  html = replaceRequired(
    html,
    /<\/head>/i,
    `${headPayload}\n  </head>`,
    'prerender head insertion point'
  );
  return injectPrerenderBody(html, route, metadata);
}

function routePatternMatches(routePattern, manifestRoute) {
  const pattern = routePattern
    .split('/')
    .map((segment) => (segment.startsWith(':') ? '[^/]+' : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('/');
  return new RegExp(`^${pattern}$`).test(manifestRoute);
}

async function assertRouteCoverage() {
  const appSource = await readFile(path.join(appRoot, 'src/ui/App.tsx'), 'utf8');
  if (/<Route\s+index\b/.test(appSource) && !manifest['/']) {
    throw new Error('siteMetadata.json is missing the index route /.');
  }
  const routePaths = [...appSource.matchAll(/<Route\s+path="([^"]+)"/g)].map((match) => match[1]);
  const manifestRoutes = Object.keys(manifest);
  const specialRoutes = new Set(['/internal', '*']);

  for (const routePath of routePaths) {
    if (specialRoutes.has(routePath)) continue;
    const covered = routePath.includes(':')
      ? manifestRoutes.some((manifestRoute) => routePatternMatches(routePath, manifestRoute))
      : Boolean(manifest[routePath]);
    if (!covered) throw new Error(`siteMetadata.json does not cover App route ${routePath}.`);
  }
}

await assertRouteCoverage();

for (const [route, metadata] of Object.entries(manifest)) {
  if (route === '/') {
    await writeFile(path.join(distRoot, 'index.html'), renderMetadata(route, metadata), 'utf8');
    continue;
  }
  const targetDirectory = path.join(distRoot, ...route.split('/').filter(Boolean));
  await mkdir(targetDirectory, { recursive: true });
  await writeFile(path.join(targetDirectory, 'index.html'), renderMetadata(route, metadata), 'utf8');
}

const notFound = {
  title: 'Page Not Found | Sunaar The Jeweller',
  description: 'Return to Sunaar The Jeweller to explore jewellery collections, services and verified showrooms.',
  image: '/site/images/editorial-hero.webp',
  type: 'website'
};
let notFoundHtml = renderMetadata('/404', notFound, false);
notFoundHtml = replaceMeta(notFoundHtml, 'name', 'robots', 'noindex, follow');
notFoundHtml = replaceRequired(
  notFoundHtml,
  /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>\s*/i,
  '',
  '404 canonical removal'
);
notFoundHtml = replaceRequired(
  notFoundHtml,
  /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>\s*/i,
  '',
  '404 og:url removal'
);
await writeFile(path.join(distRoot, '404.html'), notFoundHtml, 'utf8');

const sourceModifiedAt = Math.max(
  (await stat(manifestPath)).mtimeMs,
  (await stat(fileURLToPath(import.meta.url))).mtimeMs
);
const manifestModifiedAt = new Date(sourceModifiedAt).toISOString().slice(0, 10);
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...Object.keys(manifest).map((route) => `  <url><loc>${escapeXml(`${siteOrigin}${route}`)}</loc><lastmod>${manifestModifiedAt}</lastmod></url>`),
  '</urlset>',
  ''
].join('\n');
await writeFile(path.join(publicRoot, 'sitemap.xml'), sitemap, 'utf8');
await writeFile(path.join(distRoot, 'sitemap.xml'), sitemap, 'utf8');

const storesHtml = await readFile(path.join(distRoot, 'stores', 'index.html'), 'utf8');
if (!storesHtml.includes('Sunaar Showrooms')) {
  throw new Error('Prerender smoke test failed: dist/stores/index.html is missing Sunaar Showrooms.');
}
defaultSiteStores.forEach((store) => {
  const structuredStoreId = `\"@id\":\"${siteOrigin}${storeRouteForId(store.key)}#store\"`;
  if (!storesHtml.includes(structuredStoreId)) {
    throw new Error(`Prerender smoke test failed: structured showroom is missing: ${store.key}`);
  }
});

const goldRateHtml = await readFile(path.join(distRoot, 'gold-rate', 'index.html'), 'utf8');
if (!goldRateHtml.includes('<main class="sunaar-prerender">') || !goldRateHtml.includes('"@type":"FAQPage"')) {
  throw new Error('Prerender smoke test failed: gold-rate route is missing semantic HTML or FAQ schema.');
}

const noidaHtml = await readFile(path.join(distRoot, 'stores', 'noida-sector-18', 'index.html'), 'utf8');
if (!noidaHtml.includes('Wave One, Sector 18') || !noidaHtml.includes('201301') || !noidaHtml.includes('"addressLocality":"Noida"')) {
  throw new Error('Prerender smoke test failed: Noida branch page is incomplete.');
}

if (notFoundHtml.includes('rel="canonical"') || !notFoundHtml.includes('content="noindex, follow"')) {
  throw new Error('Prerender smoke test failed: 404 indexing policy is invalid.');
}

console.log(`Prerendered metadata and structured data for ${Object.keys(manifest).length} public routes plus 404.html.`);
