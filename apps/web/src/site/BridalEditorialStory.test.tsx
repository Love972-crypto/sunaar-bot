import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BRIDAL_EDITORIAL_LOOKS, BridalEditorialStory } from './BridalEditorialStory';

describe('homepage bridal editorial story', () => {
  it('uses all eleven remaining photoshoot portraits without replacing the current hero', () => {
    const ids = BRIDAL_EDITORIAL_LOOKS.flatMap((look) => look.portraits.map((portrait) => portrait.id));

    expect(ids).toHaveLength(11);
    expect(new Set(ids).size).toBe(11);
    expect(ids).not.toContain('dsc04837');
  });

  it('ships bounded desktop and mobile derivatives for every portrait', () => {
    for (const portrait of BRIDAL_EDITORIAL_LOOKS.flatMap((look) => look.portraits)) {
      for (const image of [portrait.desktop, portrait.mobile]) {
        const path = resolve(process.cwd(), 'public', image.src.replace(/^\//, ''));
        expect(existsSync(path), image.src).toBe(true);
        expect(statSync(path).size, image.src).toBeLessThan(600_000);
      }
    }
  });

  it('renders every portrait with responsive sources and internal CTAs', () => {
    const { container, getByRole } = render(
      <MemoryRouter>
        <BridalEditorialStory />
      </MemoryRouter>
    );

    expect(container.querySelectorAll('[data-media-id]')).toHaveLength(11);
    expect(container.querySelectorAll('.bridal-editorial-picture')).toHaveLength(11);
    expect(getByRole('link', { name: /Explore the Bridal Edit/i }).getAttribute('href')).toBe('/collections/bridal-edit');
    expect(getByRole('link', { name: /Experience the collection in a showroom/i }).getAttribute('href')).toBe('/stores');
  });
});
