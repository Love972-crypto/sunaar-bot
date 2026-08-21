import { RefObject, useEffect, useMemo, useRef, useState } from 'react';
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
  stepStoreVideoTime,
  STORE_VIDEO_DESKTOP,
  STORE_VIDEO_DURATION,
  STORE_VIDEO_MOBILE,
  type StoreBeatId
} from './stores.config';

const PORTRAIT_MEDIA_QUERY = '(max-width: 767px), (max-width: 1100px) and (orientation: portrait)';

type UseVideoScrubOptions = {
  sectionRef: RefObject<HTMLElement>;
  videoRef: RefObject<HTMLVideoElement>;
};

export function useVideoScrub({ sectionRef, videoRef }: UseVideoScrubOptions) {
  const { tier } = useMotionRuntime();
  const [prefersStaticExperience, setPrefersStaticExperience] = useState(() => shouldUseStaticExperience());
  const [mobileMode, setMobileMode] = useState(() => shouldUseMobileExperience());
  const [mediaMounted, setMediaMounted] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [activeBeat, setActiveBeat] = useState<StoreBeatId | null>('intro');
  const [progress, setProgress] = useState(0);
  const previousBeatRef = useRef<StoreBeatId | null>('intro');
  const calibrationBeat = useMemo(
    () => (typeof window === 'undefined' ? null : getCalibrationBeat(window.location.search)),
    []
  );
  const [segmentIndex, setSegmentIndex] = useState(0);
  const staticMode = prefersStaticExperience || tier === 'lite' || tier === 'reduced';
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
    setProgress(0);
    setActiveBeat('intro');
    previousBeatRef.current = 'intro';
  }, [mobileMode, playbackMode]);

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

    let frameId: number | null = null;
    let targetTime = 0;
    let displayedTime = video.currentTime || 0;
    let lastWrittenTime = -1;
    let desiredBeat: StoreBeatId | null = 'intro';
    const frameDuration = 1 / 24;
    const overlaySyncTolerance = 0.9;

    const syncOverlay = () => {
      if (calibrationBeat) return;
      setActiveBeat(Math.abs(targetTime - displayedTime) <= overlaySyncTolerance ? desiredBeat : null);
    };

    const publishDecodedTime = () => {
      const decodedTime = video.currentTime;
      displayedTime = decodedTime;
      syncOverlay();
      if (Math.abs(targetTime - displayedTime) >= 0.008 && frameId === null) {
        frameId = window.requestAnimationFrame(render);
      }
    };

    const render = () => {
      frameId = null;
      if (video.seeking) return;
      if (!video.seeking && Math.abs(targetTime - displayedTime) >= 0.008) {
        displayedTime = stepStoreVideoTime(displayedTime, targetTime, 0.48);
        if (
          Math.abs(displayedTime - lastWrittenTime) >= frameDuration ||
          Math.abs(targetTime - displayedTime) < 0.008
        ) {
          lastWrittenTime = displayedTime;
          video.currentTime = Math.min(
            Math.max(displayedTime, 0),
            Math.max(0, (video.duration || STORE_VIDEO_DURATION) - 0.04)
          );
        }
      }
      if (!video.seeking && Math.abs(targetTime - displayedTime) >= 0.008) {
        frameId = window.requestAnimationFrame(render);
      }
    };

    const measure = () => {
      const duration = video.duration || STORE_VIDEO_DURATION;
      if (calibrationBeat) {
        const beat = BEATS.find((item) => item.id === calibrationBeat);
        targetTime = beat ? (beat.in + beat.out) / 2 : 15;
      } else {
        const rect = section.getBoundingClientRect();
        const travel = Math.max(1, section.offsetHeight - window.innerHeight);
        const nextProgress = Math.min(1, Math.max(0, -rect.top / travel));
        targetTime = getStoreVideoTimeForScrollProgress(nextProgress, duration);
        const nextBeat = getOverlayBeatAtProgress(nextProgress, previousBeatRef.current);
        previousBeatRef.current = nextBeat;
        desiredBeat = nextBeat;
        setProgress(nextProgress);
      }
      targetTime = Math.min(targetTime, Math.max(0, duration - 0.04));
      syncOverlay();
      if (frameId === null) frameId = window.requestAnimationFrame(render);
    };

    const handleMetadata = () => {
      video.pause();
      displayedTime = video.currentTime || 0;
      lastWrittenTime = displayedTime;
      measure();
    };

    video.addEventListener('loadedmetadata', handleMetadata);
    video.addEventListener('seeked', publishDecodedTime);
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    if (video.readyState >= 1) handleMetadata();
    else measure();

    return () => {
      video.removeEventListener('loadedmetadata', handleMetadata);
      video.removeEventListener('seeked', publishDecodedTime);
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      if (frameId !== null) window.cancelAnimationFrame(frameId);
    };
  }, [calibrationBeat, mediaMounted, mobileMode, playbackMode, sectionRef, staticMode, videoFailed, videoRef]);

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
      setProgress(nextProgress);
      setActiveBeat(nextBeat);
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
        setProgress(1);
        setActiveBeat('outro');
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
  }, [currentSegment, mediaMounted, playbackMode, sectionRef, segmentIndex, segmentedPlaybackMode, staticMode, videoRef]);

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
    progress,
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
