import { existsSync } from 'node:fs';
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
    expect(GOLD_ASSEMBLY_MEDIA.master).not.toBe(GOLD_ASSEMBLY_MEDIA.mobilePlayback);
    expect(GOLD_ASSEMBLY_MEDIA.desktopScrub).toMatch(/-scrub\.mp4$/);
    expect(GOLD_ASSEMBLY_MEDIA.mobilePlayback).toMatch(/-mobile-playback\.mp4$/);
  });

  it('uses seek-ready media only for capable fine-pointer experiences', () => {
    expect(selectGoldAssemblyVideo('cinematic', false)).toBe(GOLD_ASSEMBLY_MEDIA.desktopScrub);
    expect(selectGoldAssemblyVideo('cinematic', true)).toBe(GOLD_ASSEMBLY_MEDIA.mobilePlayback);
    expect(selectGoldAssemblyVideo('balanced', false)).toBe(GOLD_ASSEMBLY_MEDIA.master);
    expect(selectGoldAssemblyVideo('lite', false)).toBeNull();
    expect(selectGoldAssemblyVideo('reduced', false)).toBeNull();
  });

  it('reserves editorial per-pixel seeking for cinematic fine-pointer devices', () => {
    expect(selectEditorialVideoMode('cinematic', false, true)).toBe('scrub');
    expect(selectEditorialVideoMode('cinematic', true, true)).toBe('playback');
    expect(selectEditorialVideoMode('balanced', false, true)).toBe('playback');
    expect(selectEditorialVideoMode('cinematic', false, false)).toBe('playback');
    expect(selectEditorialVideoMode('lite', false, true)).toBe('static');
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

  it('uses chapter playback for mobile and balanced desktop experiences', () => {
    expect(shouldUseSegmentedStorePlayback('cinematic', false)).toBe(false);
    expect(shouldUseSegmentedStorePlayback('cinematic', true)).toBe(true);
    expect(shouldUseSegmentedStorePlayback('balanced', false)).toBe(true);
    expect(shouldUseSegmentedStorePlayback('balanced', true)).toBe(true);
    expect(shouldUseSegmentedStorePlayback('lite', true)).toBe(false);
  });

  it('reserves per-pixel seeking for cinematic desktop only', () => {
    expect(shouldUseStorePlayback('cinematic', false)).toBe(false);
    expect(shouldUseStorePlayback('cinematic', true)).toBe(true);
    expect(shouldUseStorePlayback('balanced', false)).toBe(true);
    expect(shouldUseStorePlayback('lite', false)).toBe(true);
  });

  it('ships every configured derivative and keeps all master assets available', () => {
    [
      GOLD_ASSEMBLY_MEDIA.master,
      GOLD_ASSEMBLY_MEDIA.desktopScrub,
      GOLD_ASSEMBLY_MEDIA.mobilePlayback,
      GOLD_ASSEMBLY_MEDIA.poster,
      GOLD_ASSEMBLY_MEDIA.reducedPoster,
      ...STORE_FILM_SEGMENTS.flatMap((segment) => [segment.desktop, segment.mobile])
    ].forEach((source) => expect(publicAssetExists(source), source).toBe(true));
  });
});
