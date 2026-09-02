import gsap from 'gsap';
import { RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getStoreSegmentProgress,
  shouldUseSegmentedStorePlayback,
  shouldUseStorePlayback,
  STORE_FILM_SEGMENTS
} from '../media/adaptiveMedia';
import { useMotionRuntime } from '../motion/MotionRuntime';
import {
  BEATS,
  getCalibrationBeat,
  getOverlayBeatAtProgress,
  getStoreVideoTimeForScrollProgress,
  STORE_VIDEO_DESKTOP,
  STORE_VIDEO_DURATION,
  STORE_VIDEO_MOBILE,
  type StoreBeatId
} from './stores.config';

const PORTRAIT_MEDIA_QUERY = '(max-width: 767px), (max-width: 1100px) and (orientation: portrait)';

type UseVideoScrubOptions = {
  sectionRef: RefObject<HTMLElement>;
  videoRef: RefObject<HTMLVideoElement>;
  progressTargetRef: RefObject<HTMLElement>;
};

export function useVideoScrub({ sectionRef, videoRef, progressTargetRef }: UseVideoScrubOptions) {
  const { tier } = useMotionRuntime();
  const [prefersStaticExperience, setPrefersStaticExperience] = useState(() => shouldUseStaticExperience());
  const [mobileMode, setMobileMode] = useState(() => shouldUseMobileExperience());
  const [mediaMounted, setMediaMounted] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [activeBeat, setActiveBeat] = useState<StoreBeatId | null>('intro');
  const publishedBeatRef = useRef<StoreBeatId | null>('intro');
  const previousBeatRef = useRef<StoreBeatId | null>('intro');
  const calibrationBeat = useMemo(
    () => (typeof window === 'undefined' ? null : getCalibrationBeat(window.location.search)),
    []
  );
  const [segmentIndex, setSegmentIndex] = useState(0);
  const staticMode = prefersStaticExperience || tier === 'reduced';
  const playbackMode = shouldUseStorePlayback(tier, mobileMode) && !calibrationBeat;
  const segmentedPlaybackMode = shouldUseSegmentedStorePlayback(tier, mobileMode) && !calibrationBeat;
  const currentSegment = STORE_FILM_SEGMENTS[segmentIndex] ?? STORE_FILM_SEGMENTS[0];
  const nextSegment = STORE_FILM_SEGMENTS[segmentIndex + 1] ?? null;
  const videoSource = segmentedPlaybackMode && currentSegment
    ? currentSegment[mobileMode ? 'mobile' : 'desktop']
    : mobileMode ? STORE_VIDEO_MOBILE : STORE_VIDEO_DESKTOP;
  const nextVideoSource = segmentedPlaybackMode && nextSegment
    ? nextSegment[mobileMode ? 'mobile' : 'desktop']
    : null;

  const publishActiveBeat = useCallback((nextBeat: StoreBeatId | null) => {
    if (publishedBeatRef.current === nextBeat) return;
    publishedBeatRef.current = nextBeat;
    setActiveBeat(nextBeat);
  }, []);

  const writeProgress = useCallback((nextProgress: number) => {
    progressTargetRef.current?.style.setProperty('--stores-progress', nextProgress.toFixed(4));
  }, [progressTargetRef]);

  useEffect(() => {
    const widthQuery = window.matchMedia(PORTRAIT_MEDIA_QUERY);
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setMobileMode(widthQuery.matches);
      setPrefersStaticExperience(motionQuery.matches);
    };
    widthQuery.addEventListener('change', update);
    motionQuery.addEventListener('change', update);
    return () => {
      widthQuery.removeEventListener('change', update);
      motionQuery.removeEventListener('change', update);
    };
  }, []);

  useEffect(() => {
    setVideoReady(false);
    setVideoFailed(false);
    setSegmentIndex(0);
    writeProgress(0);
    publishedBeatRef.current = 'intro';
    setActiveBeat('intro');
    previousBeatRef.current = 'intro';
  }, [mobileMode, playbackMode, writeProgress]);

  useEffect(() => {
    if (staticMode) return;
    const section = sectionRef.current;
    if (!section) return;
    if (!('IntersectionObserver' in window)) {
      setMediaMounted(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setMediaMounted(true);
        observer.disconnect();
      },
      { rootMargin: '150% 0px', threshold: 0 }
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, [sectionRef, staticMode]);

  useEffect(() => {
    if (staticMode || playbackMode || !mediaMounted) return;
    const section = sectionRef.current;
    const video = videoRef.current;
    if (!section || !video) return;

    let targetTime = 0;
    let desiredBeat: StoreBeatId | null = 'intro';
    let lastPublishedProgress = -1;
    const overlaySyncTolerance = 0.9;
    const progressState = { value: 0 };
    const stickyViewport = section.firstElementChild as HTMLElement | null;

    const scrollBounds = () => {
      const stickyTop = stickyViewport
        ? Number.parseFloat(window.getComputedStyle(stickyViewport).top) || 0
        : 0;
      const viewportHeight = stickyViewport?.offsetHeight ?? Math.max(1, window.innerHeight - stickyTop);
      return {
        stickyTop,
        travel: Math.max(1, section.offsetHeight - viewportHeight)
      };
    };

    const syncOverlay = () => {
      if (calibrationBeat) return;
      publishActiveBeat(Math.abs(targetTime - video.currentTime) <= overlaySyncTolerance ? desiredBeat : null);
    };

    const writeTargetTime = () => {
      if (video.seeking) return;
      const duration = video.duration || STORE_VIDEO_DURATION;
      const boundedTarget = Math.min(targetTime, Math.max(0, duration - 0.04));
      if (Math.abs(video.currentTime - boundedTarget) > 0.018) video.currentTime = boundedTarget;
      syncOverlay();
    };

    const publishProgress = () => {
      const duration = video.duration || STORE_VIDEO_DURATION;
      const nextProgress = Math.min(1, Math.max(0, progressState.value));
      targetTime = getStoreVideoTimeForScrollProgress(nextProgress, duration);
      const nextBeat = getOverlayBeatAtProgress(nextProgress, previousBeatRef.current);
      previousBeatRef.current = nextBeat;
      desiredBeat = nextBeat;
      if (
        Math.abs(nextProgress - lastPublishedProgress) >= 0.002 ||
        nextProgress === 0 ||
        nextProgress === 1
      ) {
        lastPublishedProgress = nextProgress;
        writeProgress(nextProgress);
      }
      writeTargetTime();
    };

    const handleMetadata = () => {
      video.pause();
      publishProgress();
    };

    video.addEventListener('loadedmetadata', handleMetadata);
    video.addEventListener('seeked', writeTargetTime);

    let scrubTween: gsap.core.Tween | null = null;
    if (calibrationBeat) {
      const beat = BEATS.find((item) => item.id === calibrationBeat);
      targetTime = beat ? (beat.in + beat.out) / 2 : 15;
      publishActiveBeat(calibrationBeat);
      writeTargetTime();
    } else {
      scrubTween = gsap.to(progressState, {
        value: 1,
        ease: 'none',
        onUpdate: publishProgress,
        scrollTrigger: {
          trigger: section,
          start: () => `top top+=${scrollBounds().stickyTop}`,
          end: () => `+=${scrollBounds().travel}`,
          scrub: true,
          invalidateOnRefresh: true,
          onRefresh: publishProgress
        }
      });
    }

    if (video.readyState >= 1) handleMetadata();

    return () => {
      video.removeEventListener('loadedmetadata', handleMetadata);
      video.removeEventListener('seeked', writeTargetTime);
      scrubTween?.scrollTrigger?.kill();
      scrubTween?.kill();
    };
  }, [
    calibrationBeat,
    mediaMounted,
    mobileMode,
    playbackMode,
    publishActiveBeat,
    sectionRef,
    staticMode,
    videoFailed,
    videoRef,
    writeProgress
  ]);

  useEffect(() => {
    if (staticMode || !playbackMode || !mediaMounted || !currentSegment) return;
    const section = sectionRef.current;
    const video = videoRef.current;
    if (!section || !video) return;

    let visible = false;
    let observer: IntersectionObserver | undefined;

    const publishProgress = () => {
      const nextProgress = segmentedPlaybackMode
        ? getStoreSegmentProgress(currentSegment, video.currentTime)
        : Math.min(1, Math.max(0, video.currentTime / STORE_VIDEO_DURATION));
      const nextBeat = getOverlayBeatAtProgress(nextProgress, previousBeatRef.current);
      previousBeatRef.current = nextBeat;
      writeProgress(nextProgress);
      publishActiveBeat(nextBeat);
    };
    const playIfVisible = () => {
      if (!visible || video.ended) return;
      void video.play().catch(() => undefined);
    };
    const handleCanPlay = () => {
      setVideoReady(true);
      playIfVisible();
    };
    const handleEnded = () => {
      publishProgress();
      if (segmentedPlaybackMode && segmentIndex < STORE_FILM_SEGMENTS.length - 1) {
        setSegmentIndex((current) => Math.min(STORE_FILM_SEGMENTS.length - 1, current + 1));
      } else {
        writeProgress(1);
        publishActiveBeat('outro');
      }
    };

    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          visible = Boolean(entry?.isIntersecting && entry.intersectionRatio > 0);
          if (visible) playIfVisible();
          else video.pause();
        },
        { rootMargin: '20% 0px', threshold: [0, 0.01] }
      );
      observer.observe(section);
    } else {
      visible = true;
    }

    video.addEventListener('loadedmetadata', publishProgress);
    video.addEventListener('timeupdate', publishProgress);
    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('ended', handleEnded);
    if (video.readyState >= 2) handleCanPlay();
    else video.load();
    publishProgress();

    return () => {
      video.pause();
      observer?.disconnect();
      video.removeEventListener('loadedmetadata', publishProgress);
      video.removeEventListener('timeupdate', publishProgress);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('ended', handleEnded);
    };
  }, [
    currentSegment,
    mediaMounted,
    playbackMode,
    publishActiveBeat,
    sectionRef,
    segmentIndex,
    segmentedPlaybackMode,
    staticMode,
    videoRef,
    writeProgress
  ]);

  useEffect(() => {
    if (staticMode || !mediaMounted || !isIosLikeDevice()) return;
    const unlock = () => {
      const video = videoRef.current;
      if (!video) return;
      const playback = video.play();
      if (playback) playback.then(() => video.pause()).catch(() => undefined);
      document.removeEventListener('pointerdown', unlock, true);
    };
    document.addEventListener('pointerdown', unlock, true);
    return () => document.removeEventListener('pointerdown', unlock, true);
  }, [mediaMounted, mobileMode, staticMode, videoRef]);

  return {
    activeBeat,
    calibrationBeat,
    mediaMounted,
    mobileMode,
    nextVideoSource,
    playbackMode,
    segmentedPlaybackMode,
    staticMode,
    videoFailed,
    videoReady,
    videoSource,
    markVideoFailed: () => setVideoFailed(true),
    markVideoReady: () => setVideoReady(true)
  };
}

function shouldUseStaticExperience() {
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function shouldUseMobileExperience() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(PORTRAIT_MEDIA_QUERY).matches;
}

function isIosLikeDevice() {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
