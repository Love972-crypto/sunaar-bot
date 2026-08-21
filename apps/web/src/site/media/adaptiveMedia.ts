import type { MotionTier } from '../motion/motionCapabilities';

export type MediaFocalPoint = {
  desktop: string;
  mobile: string;
};

export type AdaptiveVideoProfile = {
  master: string;
  desktopScrub: string;
  mobilePlayback: string;
  poster: string;
  reducedPoster: string;
  focalPoint: MediaFocalPoint;
};

export type EditorialVideoMode = 'scrub' | 'playback' | 'static';

export const GOLD_ASSEMBLY_MEDIA: AdaptiveVideoProfile = {
  master: '/site/media/sunaar-gold-assembly-flow.mp4',
  desktopScrub: '/site/media/sunaar-gold-assembly-flow-scrub.mp4',
  mobilePlayback: '/site/media/sunaar-gold-assembly-flow-mobile-playback.mp4',
  poster: '/site/images/sunaar-gold-assembly-start.webp',
  reducedPoster: '/site/images/sunaar-gold-assembly-complete.webp',
  focalPoint: {
    desktop: '50% 50%',
    mobile: '54% 50%'
  }
};

export type StoreFilmSegmentId =
  | 'intro'
  | 'tricity'
  | 'delhi-transition'
  | 'delhi'
  | 'jaipur-transition'
  | 'jaipur-outro';

export type StoreFilmSegment = {
  id: StoreFilmSegmentId;
  start: number;
  end: number;
  desktop: string;
  mobile: string;
};

const storeSegment = (id: StoreFilmSegmentId, start: number, end: number): StoreFilmSegment => ({
  id,
  start,
  end,
  desktop: `/site/video/stores/segments/desktop/${id}.mp4`,
  mobile: `/site/video/stores/segments/mobile/${id}.mp4`
});

export const STORE_FILM_DURATION = 40;
export const STORE_FILM_SEGMENTS: readonly StoreFilmSegment[] = [
  storeSegment('intro', 0, 8),
  storeSegment('tricity', 8, 17),
  storeSegment('delhi-transition', 17, 21),
  storeSegment('delhi', 21, 26),
  storeSegment('jaipur-transition', 26, 29),
  storeSegment('jaipur-outro', 29, 40)
];

export function selectGoldAssemblyVideo(
  tier: MotionTier,
  coarsePointer: boolean
): string | null {
  if (tier === 'reduced' || tier === 'lite') return null;
  if (coarsePointer) return GOLD_ASSEMBLY_MEDIA.mobilePlayback;
  if (tier === 'cinematic') return GOLD_ASSEMBLY_MEDIA.desktopScrub;
  return GOLD_ASSEMBLY_MEDIA.master;
}

export function selectEditorialVideoMode(
  tier: MotionTier,
  coarsePointer: boolean,
  scrollScrubEnabled: boolean
): EditorialVideoMode {
  if (tier === 'reduced' || tier === 'lite') return 'static';
  if (tier === 'cinematic' && !coarsePointer && scrollScrubEnabled) return 'scrub';
  return 'playback';
}

export function shouldUseSegmentedStorePlayback(tier: MotionTier, mobileMode: boolean) {
  if (tier === 'reduced' || tier === 'lite') return false;
  return mobileMode || tier === 'balanced';
}

export function shouldUseStorePlayback(tier: MotionTier, mobileMode: boolean) {
  return mobileMode || tier !== 'cinematic';
}

export function getStoreSegmentProgress(segment: StoreFilmSegment, currentTime: number) {
  const segmentDuration = Math.max(0, segment.end - segment.start);
  const boundedTime = Math.min(segmentDuration, Math.max(0, currentTime));
  return Math.min(1, Math.max(0, (segment.start + boundedTime) / STORE_FILM_DURATION));
}
