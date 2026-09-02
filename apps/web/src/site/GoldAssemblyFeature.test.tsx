import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import {
  GOLD_ASSEMBLY_MASTER_VIDEO,
  GOLD_ASSEMBLY_MOBILE_VIDEO,
  GOLD_ASSEMBLY_POSTER,
  GOLD_ASSEMBLY_REDUCED_POSTER,
  GOLD_ASSEMBLY_VIDEO,
  GoldAssemblyFeature,
} from './GoldAssemblyFeature';

describe('homepage gold assembly feature', () => {
  it('keeps optimized scroll media, fallback posters, and the showroom-safe CTA', () => {
    const markup = renderToStaticMarkup(
      <StaticRouter location="/">
        <GoldAssemblyFeature />
      </StaticRouter>
    );

    expect(markup).toContain('id="gold-assembly-feature"');
    expect(markup).toContain('data-flow-media="waiting"');
    expect(markup).toContain('data-flow-mode="scrub"');
    expect(markup).toContain(GOLD_ASSEMBLY_POSTER);
    expect(markup).toContain(GOLD_ASSEMBLY_REDUCED_POSTER);
    expect(markup).not.toContain(GOLD_ASSEMBLY_MASTER_VIDEO);
    expect(markup).not.toContain(GOLD_ASSEMBLY_MOBILE_VIDEO);
    expect(markup).toContain(GOLD_ASSEMBLY_VIDEO);
    expect(markup).toContain('<video');
    expect(markup).toContain('preload="none"');
    expect(markup).not.toContain('autoplay');
    expect(markup).not.toContain('<canvas');
    expect(markup).toContain('/collections/kundan-glory');
    expect(markup).toContain('Every detail finds its place.');
    expect(markup).toContain('Many details. One signature.');
    expect(markup).not.toContain('AI-generated editorial motion');
  });
});
