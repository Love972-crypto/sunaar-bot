import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getStoreSegmentProgress,
  GOLD_ASSEMBLY_MEDIA,
  selectEditorialVideoMode,
  selectGoldAssemblyVideo,
  shouldUseSegmentedStorePlayback,
  shouldUseStorePlayback,
  STORE_FILM_DURATION,
  STORE_FILM_SEGMENTS
} from './adaptiveMedia';

describe('adaptive media profiles', () => {
  const publicAssetExists = (source: string) => existsSync(
    resolve(process.cwd(), 'public', source.replace(/^\//, ''))
  );

  it('keeps masters separate from purpose-built playback derivatives', () => {
    expect(GOLD_ASSEMBLY_MEDIA.master).not.toBe(GOLD_ASSEMBLY_MEDIA.desktopScrub);
    expect(GOLD_ASSEMBLY_MEDIA.master).not.toBe(GOLD_ASSEMBLY_MEDIA.mobileScrub);
    expect(GOLD_ASSEMBLY_MEDIA.master).not.toBe(GOLD_ASSEMBLY_MEDIA.mobilePlayback);
    expect(GOLD_ASSEMBLY_MEDIA.desktopScrub).toMatch(/-scrub\.mp4$/);
    expect(GOLD_ASSEMBLY_MEDIA.mobileScrub).toMatch(/-mobile-scrub\.mp4$/);
    expect(GOLD_ASSEMBLY_MEDIA.mobilePlayback).toMatch(/-mobile-playback\.mp4$/);
  });

  it('uses seek-ready media on every normal device and preserves reduced motion', () => {
    expect(selectGoldAssemblyVideo('cinematic', false)).toBe(GOLD_ASSEMBLY_MEDIA.desktopScrub);
    expect(selectGoldAssemblyVideo('cinematic', true)).toBe(GOLD_ASSEMBLY_MEDIA.mobileScrub);
    expect(selectGoldAssemblyVideo('balanced', false)).toBe(GOLD_ASSEMBLY_MEDIA.desktopScrub);
    expect(selectGoldAssemblyVideo('lite', true)).toBe(GOLD_ASSEMBLY_MEDIA.mobileScrub);
    expect(selectGoldAssemblyVideo('reduced', false)).toBeNull();
  });

  it('keeps editorial films scroll-bound unless reduced motion is requested', () => {
    expect(selectEditorialVideoMode('cinematic', false, true)).toBe('scrub');
    expect(selectEditorialVideoMode('cinematic', true, true)).toBe('scrub');
    expect(selectEditorialVideoMode('balanced', false, true)).toBe('scrub');
    expect(selectEditorialVideoMode('cinematic', false, false)).toBe('scrub');
    expect(selectEditorialVideoMode('lite', false, true)).toBe('scrub');
    expect(selectEditorialVideoMode('reduced', false, true)).toBe('static');
  });

  it('covers the complete Stores film without timeline gaps', () => {
    expect(STORE_FILM_SEGMENTS[0]?.start).toBe(0);
    expect(STORE_FILM_SEGMENTS.at(-1)?.end).toBe(STORE_FILM_DURATION);
    STORE_FILM_SEGMENTS.slice(1).forEach((segment, index) => {
      expect(segment.start).toBe(STORE_FILM_SEGMENTS[index]?.end);
    });
    expect(new Set(STORE_FILM_SEGMENTS.map((segment) => segment.mobile)).size).toBe(STORE_FILM_SEGMENTS.length);
    expect(new Set(STORE_FILM_SEGMENTS.map((segment) => segment.desktop)).size).toBe(STORE_FILM_SEGMENTS.length);
  });

  it('maps decoded chapter time back onto the original 40-second journey', () => {
    const delhi = STORE_FILM_SEGMENTS.find((segment) => segment.id === 'delhi');
    expect(delhi).toBeDefined();
    if (!delhi) return;
    expect(getStoreSegmentProgress(delhi, 0)).toBe(21 / 40);
    expect(getStoreSegmentProgress(delhi, 2.5)).toBe(23.5 / 40);
    expect(getStoreSegmentProgress(delhi, 99)).toBe(26 / 40);
  });

  it('does not replace the full Stores scroll journey with autoplay chapters', () => {
    expect(shouldUseSegmentedStorePlayback('cinematic', false)).toBe(false);
    expect(shouldUseSegmentedStorePlayback('cinematic', true)).toBe(false);
    expect(shouldUseSegmentedStorePlayback('balanced', false)).toBe(false);
    expect(shouldUseSegmentedStorePlayback('balanced', true)).toBe(false);
    expect(shouldUseSegmentedStorePlayback('lite', true)).toBe(false);
  });

  it('keeps Stores tied to scroll progress on desktop, tablet, and phone', () => {
    expect(shouldUseStorePlayback('cinematic', false)).toBe(false);
    expect(shouldUseStorePlayback('cinematic', true)).toBe(false);
    expect(shouldUseStorePlayback('balanced', false)).toBe(false);
    expect(shouldUseStorePlayback('lite', false)).toBe(false);
  });

  it('ships every configured derivative and keeps all master assets available', () => {
    [
      GOLD_ASSEMBLY_MEDIA.master,
      GOLD_ASSEMBLY_MEDIA.desktopScrub,
      GOLD_ASSEMBLY_MEDIA.mobileScrub,
      GOLD_ASSEMBLY_MEDIA.mobilePlayback,
      GOLD_ASSEMBLY_MEDIA.poster,
      GOLD_ASSEMBLY_MEDIA.reducedPoster,
      '/site/media/antique-necklace-scroll.mp4',
      '/site/media/service-care-action-loop.mp4',
      '/site/media/bandhan-hero-scrub.mp4',
      '/site/media/bandhan-milestones-scrub.mp4',
      '/site/media/bandhan-redemption-scrub.mp4',
      '/site/video/stores/stores-scrub-desktop.mp4',
      '/site/video/stores/stores-scrub-mobile.mp4',
      ...STORE_FILM_SEGMENTS.flatMap((segment) => [segment.desktop, segment.mobile])
    ].forEach((source) => expect(publicAssetExists(source), source).toBe(true));
  });

  it('keeps pinned media runways and device-directed Diamond Love art in the final CSS layer', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/site/responsiveCompatibility.css'), 'utf8');
    expect(css).toContain('.scroll-video-story');
    expect(css).toContain('min-height: calc(var(--scroll-frame-height) + var(--scroll-travel))');
    expect(css).toContain('.bandhan-journey[data-scroll-video-section]');
    expect(css).toContain('.diamond-motion-picture > img');
    expect(css).toContain('object-fit: contain !important');
    expect(css).toContain('top: var(--home-header-height) !important');
    expect(css).toContain('height: calc(var(--home-frame-height) + 320svh)');
  });

  it('keeps every cinematic runtime hard-synced to scroll without catch-up delay', () => {
    const homeOpening = readFileSync(resolve(process.cwd(), 'src/site/motion/useHomeOpeningMotion.ts'), 'utf8');
    const homeEditorial = readFileSync(resolve(process.cwd(), 'src/site/motion/useHomeEditorialMotion.ts'), 'utf8');
    const assembly = readFileSync(resolve(process.cwd(), 'src/site/GoldAssemblyFeature.tsx'), 'utf8');
    const infoPages = readFileSync(resolve(process.cwd(), 'src/site/InfoPages.tsx'), 'utf8');
    const stores = readFileSync(resolve(process.cwd(), 'src/site/stores/useVideoScrub.ts'), 'utf8');

    expect(homeOpening).toContain('const scrub = true');
    expect(homeEditorial).toContain('const scrub = true');
    expect(assembly).toContain('scrub: true');
    expect(infoPages).toContain('scrub: true');
    expect(stores).toContain('scrub: true');
    expect(stores).toContain('start: () => `top top+=${scrollBounds().stickyTop}`');
  });
});
