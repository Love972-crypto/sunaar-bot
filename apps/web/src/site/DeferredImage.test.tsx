import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DeferredImage } from './DeferredImage';

describe('DeferredImage', () => {
  it('keeps below-fold media out of the initial request while preserving dimensions and alt text', () => {
    const markup = renderToStaticMarkup(
      <DeferredImage src="/site/images/example.webp" width={1200} height={800} alt="Example jewellery" />
    );
    expect(markup).toContain('data-deferred-src="/site/images/example.webp"');
    expect(markup).toContain('data-deferred-state="waiting"');
    expect(markup).toContain('width="1200"');
    expect(markup).toContain('height="800"');
    expect(markup).toContain('alt="Example jewellery"');
    expect(markup).not.toMatch(/\ssrc="\/site\/images\/example\.webp"/);
  });
});
