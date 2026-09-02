import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PageHero, SectionHeading } from './SiteComponents';

describe('shared editorial text motion', () => {
  it('adds a motion rule to every shared section heading', () => {
    const markup = renderToStaticMarkup(
      <StaticRouter location="/">
        <SectionHeading kicker="Collection story" title="Made to be remembered." body="A considered description." />
      </StaticRouter>
    );

    expect(markup).toContain('class="section-heading"');
    expect(markup).toContain('data-reveal="true"');
    expect(markup).toContain('class="text-motion-line"');
  });

  it('gives public page heroes an independently observed text sequence', () => {
    const markup = renderToStaticMarkup(
      <PageHero
        kicker="Sunaar story"
        title="A clear point of view."
        body="Public jewellery guidance."
        image={{ src: '/hero.webp', width: 1200, height: 800, alt: 'Editorial jewellery' }}
      />
    );

    expect(markup).toContain('class="page-hero-copy"');
    expect(markup).toContain('data-text-reveal="true"');
    expect(markup).toContain('class="text-motion-line"');
  });

  it('preserves separate desktop and mobile focal points on shared page heroes', () => {
    const markup = renderToStaticMarkup(
      <PageHero
        kicker="Sunaar story"
        title="A clear point of view."
        body="Public jewellery guidance."
        image={{
          src: '/hero.webp',
          width: 1200,
          height: 800,
          alt: 'Editorial jewellery',
          focalX: 0.7,
          focalY: 0.4,
          focalMobileX: 0.25,
          focalMobileY: 0.6
        }}
        imagePosition="72% 42%"
      />
    );

    expect(markup).toContain('object-position:72% 42%');
    expect(markup).toContain('--sunaar-mobile-focal:25% 60%');
  });
});
