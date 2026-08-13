import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import {
  FLOW_JEWELLERY_MOBILE_VIDEO,
  FLOW_JEWELLERY_POSTER,
  FLOW_JEWELLERY_REDUCED_POSTER,
  FLOW_JEWELLERY_VIDEO,
  FlowJewelleryFeature,
} from './FlowJewelleryFeature';

describe('homepage Flow jewellery feature', () => {
  it('keeps optimized motion media on the homepage with a useful fallback and CTA', () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <FlowJewelleryFeature />
      </MemoryRouter>
    );

    expect(markup).toContain('id="antique-motion-feature"');
    expect(markup).toContain('data-flow-media="waiting"');
    expect(markup).toContain(FLOW_JEWELLERY_POSTER);
    expect(markup).toContain(FLOW_JEWELLERY_REDUCED_POSTER);
    expect(markup).toContain(FLOW_JEWELLERY_MOBILE_VIDEO);
    expect(markup).toContain(FLOW_JEWELLERY_VIDEO);
    expect(markup).toContain('<video');
    expect(markup).toContain('preload="none"');
    expect(markup).not.toContain('autoplay');
    expect(markup).not.toContain('<canvas');
    expect(markup).toContain('/collections/kundan-glory');
    expect(markup).toContain('Every detail finds its place.');
    expect(markup).toContain('Many details. One signature.');
  });
});
