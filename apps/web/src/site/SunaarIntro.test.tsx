import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SunaarIntro } from './SunaarIntro';

describe('Sunaar cold-start intro', () => {
  it('renders the shared brand animation with an accessible official-logo fallback', () => {
    const markup = renderToStaticMarkup(<SunaarIntro overlay />);

    expect(markup).toContain('Sunaar The Jeweller, A STJ Venture');
    expect(markup).toContain('role="status"');
    expect(markup).toContain('src="/site/images/sunaar-brand-lockup.png"');
    expect(markup).toContain('<video');
    expect(markup).toContain('src="/site/video/brand/sunaar-opening.mp4"');
    expect(markup).toContain('muted=""');
    expect(markup).not.toContain('Loading');
    expect(markup).not.toContain('sunaar-intro-rule');
  });

  it('preloads the intro film and keeps the pre-React screen free of duplicate branding', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

    expect(html).toContain('href="/site/video/brand/sunaar-opening.mp4"');
    expect(html).not.toContain('class="sunaar-boot-lockup"');
    expect(html).not.toContain('intro-jewellery-poster');
    expect(html).not.toContain('Loading Sunaar Bot');
    expect(html).not.toContain('sunaar-boot-rule');
  });
});
