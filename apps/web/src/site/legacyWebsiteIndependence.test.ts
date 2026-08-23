import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function readProjectFile(path: string) {
  return readFileSync(resolve(process.cwd(), path), 'utf8');
}

const articleRoutes = [
  '/blog/traditional-necklace-for-saree',
  '/blog/best-jewellery-showroom-near-me',
  '/blog/diamond-jewellery-in-chandigarh'
] as const;

const answerRoutes = [
  '/gold-rate',
  '/old-gold-exchange',
  '/hallmark-huid',
  '/making-charges-gst',
  '/diamond-buying-guide',
  '/gold-scheme/bandhan',
  '/gold-scheme/swarnanidhi',
  '/jewellery-care'
] as const;

const showroomRoutes = [
  '/stores/chandigarh-sector-22',
  '/stores/manimajra',
  '/stores/lajpat-nagar',
  '/stores/rajouri-garden',
  '/stores/pitampura',
  '/stores/noida-sector-18',
  '/stores/jaipur-c-scheme'
] as const;

const selectedRedirects = new Map([
  ['/store-location', '/stores'],
  ['/loyalty-program', '/loyalty'],
  ['/privacy-policy', '/privacy'],
  ['/terms-of-use', '/terms'],
  ['/our-promises', '/promises'],
  ['/services-care', '/services'],
  ['/turkish-treasure', '/collections/turkish-treasure'],
  ['/mohini-page', '/collections/swarna-mohini'],
  ['/luxe-gents', '/collections/luxe-gents'],
  ['/mangalam', '/collections/mangalam'],
  ['/bridal-edit', '/collections/bridal-edit'],
  ['/diamond-love', '/collections/diamond-love'],
  ['/kundan-glory', '/collections/kundan-glory'],
  ['/daily-bling-page', '/collections/daily-bling'],
  ['/traditional-necklace-for-saree', articleRoutes[0]],
  ['/best-jewellery-showroom-near-me', articleRoutes[1]],
  ['/1-diamond-jewellery-in-chandigarh', articleRoutes[2]]
]);

const journalIndexRedirects = [
  'blogs',
  'wedding-diamond-necklace-set',
  'traditional-jewellery-for-saree',
  'party-wear-necklace-set',
  'earrings-combo-set',
  'traditional-necklace-set',
  'simple-necklace-for-saree',
  'mehndi-jewellery-set',
  'jewellery-for-haldi-ceremony',
  'diamond-jewellery-set-for-wedding',
  'jewellery-shops-in-manimajra',
  'jewellery-showroom-in-lajpat-nagar',
  'jewellery-stores-in-lajpat-nagar',
  'top-best-gold-jewellery-in-manimajra',
  'affordable-gold-jewellery-in-chandigarh',
  'top-diamond-jewellery-in-manimajra',
  'affordable-gold-jewellery-in-delhi',
  'diamond-jewellery-in-delhi',
  'gold-jewellery-in-lajpat-nagar',
  'diamond-jewellery-in-lajpat-nagar',
  'gold-and-diamond-jewellery-near-me',
  'top-jewellers-in-chandigarh',
  'top-jewellers-in-lajpat-nagar',
  'top-jewellers-in-pitampura',
  'top-jewellers-in-delhi',
  'diamond-jewellery-shop-near-me',
  'best-jewellers-in-manimajra',
  'best-jewellers-in-lajpat-nagar',
  'gold-jewellery-shop-buying-guide-2026',
  'jewellery-shops-in-sector-22-chandigarh',
  'best-jewellery-shops-in-chandigarh',
  'bridal-jewellery-in-chandigarh',
  'best-gold-jewellery-shop-in-lajpat-nagar',
  'top-jewellers-in-manimajra',
  'best-jewellers-in-chandigarh',
  'diamond-jewellery-shop-in-india',
  'bridal-jewellery-shop-near-me'
] as const;

describe('legacy website independence', () => {
  it('serves loyalty, legal and selected journal content through React routes', () => {
    const app = readProjectFile('src/ui/App.tsx');
    const infoPages = readProjectFile('src/site/InfoPages.tsx');

    expect(app).toContain('<Route path="/loyalty"');
    expect(app).toContain('<Route path="/privacy"');
    expect(app).toContain('<Route path="/terms"');
    expect(app).toContain('<Route path="/blog/:slug"');
    expect(infoPages).toContain('export function BlogArticlePage()');
    expect(infoPages).toContain('<Link to="/contact">');
  });

  it('does not expose retired WordPress content links or banned claims', () => {
    const publicContent = [
      readProjectFile('src/site/siteData.ts'),
      readProjectFile('src/site/InfoPages.tsx')
    ].join('\n');

    expect(publicContent).not.toMatch(
      /https?:\/\/(?:www\.)?sunaarbystj\.com\/(?:loyalty-program|privacy-policy|terms-of-use|traditional-necklace-for-saree|best-jewellery-showroom-near-me|1-diamond-jewellery-in-chandigarh)\/?/i
    );
    expect(publicContent).not.toMatch(/\b(kitty|lucky draw|revenue|profit|daily sale)\b/i);
  });

  it('prerenders and publishes every selected local article route', () => {
    const prerender = readProjectFile('scripts/prerenderSiteMetadata.mjs');
    const sitemap = readProjectFile('public/sitemap.xml');

    articleRoutes.forEach((route) => {
      expect(prerender).toContain(`'${route}'`);
      expect(sitemap).toContain(`<loc>https://sunaarbystj.com${route}</loc>`);
    });
  });

  it('prerenders all seven canonical showrooms from the API source', () => {
    const packageJson = readProjectFile('package.json');
    const prerender = readProjectFile('scripts/prerenderSiteMetadata.mjs');

    expect(packageJson).toContain('node --import tsx scripts/prerenderSiteMetadata.mjs');
    expect(prerender).toContain("import { defaultSiteStores } from '../../api/src/services/siteContentDefaults.ts';");
    expect(prerender).toContain('defaultSiteStores.length !== 7');
    expect(prerender).toContain('...staticStoreNodes');
    expect(prerender).toContain('structured showroom is missing');
  });

  it('publishes every answer and showroom route in the generated sitemap', () => {
    const sitemap = readProjectFile('public/sitemap.xml');
    [...answerRoutes, ...showroomRoutes].forEach((route) => {
      expect(sitemap).toContain(`<loc>https://sunaarbystj.com${route}</loc>`);
    });
    expect((sitemap.match(/<url>/g) ?? [])).toHaveLength(40);
  });

  it('keeps search and AI crawler policy explicit while protecting internal routes', () => {
    const robots = readProjectFile('public/robots.txt');
    const nginx = readProjectFile('deploy/nginx-spa-routes.conf');
    expect(robots).toContain('User-agent: OAI-SearchBot');
    expect(robots).toContain('User-agent: ChatGPT-User');
    expect(robots).toMatch(/User-agent: GPTBot\r?\nDisallow: \//);
    expect(robots).toContain('Disallow: /internal');
    expect(robots).toContain('Disallow: /api/');
    expect(nginx).toContain('X-Robots-Tag "noindex, nofollow"');
    expect(nginx).toContain('try_files $uri $uri/ $uri/index.html =404;');
  });

  it('does not retain stale six-showroom fallback copy', () => {
    const index = readProjectFile('index.html');
    expect(index).toContain('Seven verified showrooms');
    expect(index).not.toMatch(/\bSix showrooms\b/i);
  });

  it('keeps every approved legacy redirect to one permanent local hop', () => {
    const nginx = readProjectFile('deploy/nginx-spa-routes.conf');

    selectedRedirects.forEach((target, source) => {
      expect(nginx).toContain(`location ~ ^${source}/?$ { return 301 ${target}; }`);
    });
    journalIndexRedirects.forEach((slug) => expect(nginx).toContain(slug));
    expect(nginx).toContain('location ~ ^/(?:tag|author|category)(?:/.*)?$');

    const redirectTargets = [...nginx.matchAll(/return 301 ([^;]+);/g)].map((match) => match[1]);
    expect(redirectTargets.length).toBeGreaterThanOrEqual(selectedRedirects.size + 4);
    redirectTargets.forEach((target) => {
      expect(target).toMatch(/^\/(?:about|blog|collections|contact|loyalty|privacy|promises|services|stores|terms)/);
      expect(target).not.toMatch(/(?:store-location|loyalty-program|privacy-policy|terms-of-use|our-promises|services-care)/);
    });
  });
});
