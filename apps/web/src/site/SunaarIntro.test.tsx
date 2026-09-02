import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
    expect(html).toContain('href="/site/video/brand/sunaar-logo-reveal-desktop.mp4"');
    expect(html).toMatch(/sunaar-logo-reveal-desktop\.mp4"[^>]+media="\(min-width: 1024px\)"/);
    expect(html).toMatch(/sunaar-opening\.mp4"[^>]+media="\(max-width: 1023px\)"/);
    expect(html).not.toContain('class="sunaar-boot-lockup"');
    expect(html).not.toContain('intro-jewellery-poster');
    expect(html).not.toContain('Loading Sunaar Bot');
    expect(html).not.toContain('sunaar-boot-rule');
    expect(html).not.toMatch(/<link[^>]+rel="preload"[^>]+editorial-hero\.webp/);
  });

  it('can render the landscape desktop reveal without changing the mobile source', () => {
    const markup = renderToStaticMarkup(<SunaarIntro desktopLogoReveal overlay />);

    expect(markup).toContain('is-desktop-logo-reveal');
    expect(markup).toContain('src="/site/video/brand/sunaar-logo-reveal-desktop.mp4"');
    expect(markup).not.toContain('src="/site/video/brand/sunaar-opening.mp4"');
  });
});

describe('Sunaar intro mobile autoplay fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the existing brand animation when mobile autoplay is blocked', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new DOMException('Blocked', 'NotAllowedError'));

    const { container } = render(<SunaarIntro overlay />);

    await waitFor(() =>
      expect(container.querySelector('.sunaar-intro')?.classList.contains('is-video-failed')).toBe(true)
    );
    expect(container.querySelector('.sunaar-intro-video')).toBeNull();
    expect(container.querySelector('.sunaar-brand-lockup')).not.toBeNull();
  });
});
