import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SunaarIntro } from './SunaarIntro';

describe('Sunaar cold-start intro', () => {
  it('renders only the brand and accessible status', () => {
    const markup = renderToStaticMarkup(<SunaarIntro overlay />);

    expect(markup).toContain('SUNAAR');
    expect(markup).toContain('THE JEWELLER');
    expect(markup).toContain('role="status"');
    expect(markup).not.toContain('<img');
    expect(markup).not.toContain('<video');
    expect(markup).not.toContain('Loading');
  });

  it('keeps the pre-React cold-start screen branded instead of showing loading copy', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

    expect(html).toContain('SUNAAR');
    expect(html).toContain('THE JEWELLER');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('intro-jewellery-poster');
    expect(html).not.toContain('Loading Sunaar Bot');
  });
});
