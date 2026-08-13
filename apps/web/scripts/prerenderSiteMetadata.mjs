import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distRoot = path.join(appRoot, 'dist');
const siteOrigin = 'https://sunaarbystj.com';
const manifest = JSON.parse(await readFile(path.join(appRoot, 'src/site/siteMetadata.json'), 'utf8'));
const template = await readFile(path.join(distRoot, 'index.html'), 'utf8');

const escapeAttribute = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

const replaceMeta = (html, attribute, key, content) => {
  const expression = new RegExp(`<meta\\s+${attribute}="${key}"\\s+content="[^"]*"\\s*\\/?>`, 'i');
  return html.replace(expression, `<meta ${attribute}="${key}" content="${escapeAttribute(content)}" />`);
};

function renderMetadata(route, metadata) {
  const canonical = `${siteOrigin}${route === '/' ? '/' : route}`;
  const image = new URL(metadata.image, siteOrigin).toString();
  let html = template.replace(/<title>[^<]*<\/title>/i, `<title>${escapeAttribute(metadata.title)}</title>`);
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
  html = html.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${canonical}" />`);
  return html;
}

for (const [route, metadata] of Object.entries(manifest)) {
  if (route === '/') continue;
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
let notFoundHtml = renderMetadata('/404', notFound);
notFoundHtml = replaceMeta(notFoundHtml, 'name', 'robots', 'noindex, follow');
await writeFile(path.join(distRoot, '404.html'), notFoundHtml, 'utf8');

console.log(`Prerendered metadata for ${Object.keys(manifest).length - 1} public routes plus 404.html.`);
