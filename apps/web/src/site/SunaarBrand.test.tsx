import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SunaarBrand } from './SunaarBrand';

describe('Sunaar global brand lockup', () => {
  it('uses the exact official lotus lockup instead of rebuilding its mark or typography', () => {
    const markup = renderToStaticMarkup(<SunaarBrand />);

    expect(markup).toContain('src="/site/images/sunaar-brand-lockup.png"');
    expect(markup).toContain('width="324"');
    expect(markup).toContain('height="249"');
    expect(markup).toContain('alt="Sunaar The Jeweller, A STJ Venture"');
    expect(markup).not.toContain('<svg');
    expect(markup).not.toContain('sunaar-lotus-petals');
  });
});
