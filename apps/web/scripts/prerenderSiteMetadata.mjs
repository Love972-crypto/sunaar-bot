import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distRoot = path.join(appRoot, 'dist');
const publicRoot = path.join(appRoot, 'public');
const siteOrigin = 'https://sunaarbystj.com';
const manifestPath = path.join(appRoot, 'src/site/siteMetadata.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const template = await readFile(path.join(distRoot, 'index.html'), 'utf8');

const escapeAttribute = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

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
const staticOrganization = {
  '@type': 'JewelryStore',
  '@id': organizationId,
  name: 'Sunaar The Jeweller',
  url: `${siteOrigin}/`,
  image: `${siteOrigin}/site/images/editorial-hero.webp`,
  telephone: '+917028970289',
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'SCF 22, Sector 22D, Sector 22',
    addressLocality: 'Chandigarh',
    addressRegion: 'Chandigarh',
    postalCode: '160022',
    addressCountry: 'IN'
  },
  openingHours: ['Mo-Su 10:45-20:15', 'Mo-Su 11:00-20:30'],
  priceRange: 'INR',
  sameAs: [
    'https://www.instagram.com/sunaarthejeweller/',
    'https://www.facebook.com/profile.php?id=100090309297595'
  ]
};

function renderStructuredData(route, metadata, canonical, image) {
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
      '@type': route.startsWith('/collections/') ? 'CollectionPage' : 'WebPage',
      '@id': `${canonical}#webpage`,
      url: canonical,
      name: metadata.title,
      description: metadata.description,
      isPartOf: { '@id': websiteId },
      primaryImageOfPage: { '@type': 'ImageObject', url: image }
    }
  ];
  const serialized = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c');
  return `<script id="sunaar-structured-data" type="application/ld+json">${serialized}</script>`;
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
  if (includeStructuredData) {
    html = replaceRequired(
      html,
      /<\/head>/i,
      `${renderStructuredData(route, metadata, canonical, image)}\n  </head>`,
      'structured data insertion point'
    );
  }
  return html;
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

const manifestModifiedAt = (await stat(manifestPath)).mtime.toISOString().slice(0, 10);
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

console.log(`Prerendered metadata and structured data for ${Object.keys(manifest).length} public routes plus 404.html.`);
