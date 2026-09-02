import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { useEffect } from 'react';
import type { RefObject } from 'react';
import type { MotionTier } from './motionCapabilities';

type HomeEditorialMotionOptions = {
  scope: RefObject<HTMLElement | null>;
  flagship: RefObject<HTMLElement | null>;
  diamond: RefObject<HTMLElement | null>;
  antique: RefObject<HTMLElement | null>;
  antiqueVideo: RefObject<HTMLVideoElement | null>;
  tier: MotionTier;
  coarsePointer: boolean;
  scrollScrubEnabled: boolean;
};

type StoryStep = 'one' | 'two' | 'three';
type AntiqueStep = 'lift' | 'settle' | 'complete';

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function flagshipStepAt(progress: number): StoryStep {
  const bounded = clamp(progress);
  return bounded < 0.34 ? 'one' : bounded < 0.67 ? 'two' : 'three';
}

export function diamondDetailPhaseAt(progress: number) {
  return clamp(progress) < 0.52 ? 'detail' : 'whole';
}

export function antiqueStepAt(progress: number): AntiqueStep {
  const bounded = clamp(progress);
  return bounded < 0.34 ? 'lift' : bounded < 0.7 ? 'settle' : 'complete';
}

function scrollBounds(section: HTMLElement) {
  const sticky = section.firstElementChild as HTMLElement | null;
  const stickyTop = sticky ? Number.parseFloat(window.getComputedStyle(sticky).top) || 0 : 0;
  const travel = Math.max(1, section.offsetHeight - (sticky?.offsetHeight ?? window.innerHeight));
  return { stickyTop, travel };
}

export function useHomeEditorialMotion({
  scope,
  flagship,
  diamond,
  antique,
  antiqueVideo,
  tier,
  coarsePointer,
  scrollScrubEnabled
}: HomeEditorialMotionOptions) {
  useGSAP(() => {
    const flagshipSection = flagship.current;
    const diamondSection = diamond.current;
    if (!flagshipSection && !diamondSection) return;
    let activeFlagshipStep = flagshipSection?.dataset.storyStep;
    let activeDiamondPhase = diamondSection?.dataset.motionPhase;

    const applyFlagshipProgress = (progress: number) => {
      if (!flagshipSection) return;
      const bounded = clamp(progress);
      flagshipSection.style.setProperty('--story-progress', bounded.toFixed(4));
      flagshipSection.style.setProperty('--story-y', `${(bounded * -18).toFixed(2)}px`);
      flagshipSection.style.setProperty('--story-scale', (1.03 + bounded * 0.035).toFixed(4));
      flagshipSection.style.setProperty('--story-width', `${(bounded * 100).toFixed(1)}%`);
      const nextStep = flagshipStepAt(bounded);
      if (nextStep !== activeFlagshipStep) {
        activeFlagshipStep = nextStep;
        flagshipSection.dataset.storyStep = nextStep;
      }
    };

    const applyDiamondProgress = (progress: number) => {
      if (!diamondSection) return;
      const bounded = clamp(progress);
      diamondSection.style.setProperty('--diamond-scale', (1.14 - bounded * 0.14).toFixed(4));
      diamondSection.style.setProperty('--diamond-y', `${((1 - bounded) * 28).toFixed(2)}px`);
      diamondSection.style.setProperty('--diamond-progress', bounded.toFixed(4));
      const nextPhase = diamondDetailPhaseAt(bounded);
      if (nextPhase !== activeDiamondPhase) {
        activeDiamondPhase = nextPhase;
        diamondSection.dataset.motionPhase = nextPhase;
      }
    };

    if (tier === 'reduced') {
      flagshipSection?.setAttribute('data-editorial-mode', 'static');
      diamondSection?.setAttribute('data-editorial-mode', 'static');
      applyFlagshipProgress(1);
      applyDiamondProgress(1);
      return;
    }

    flagshipSection?.setAttribute('data-editorial-mode', 'scroll');
    diamondSection?.setAttribute('data-editorial-mode', 'scroll');
    const scrub = true;

    if (flagshipSection) {
      const state = { progress: 0 };
      const bounds = () => scrollBounds(flagshipSection);
      applyFlagshipProgress(0);
      gsap.to(state, {
        progress: 1,
        ease: 'none',
        onUpdate: () => applyFlagshipProgress(state.progress),
        scrollTrigger: {
          trigger: flagshipSection,
          start: () => `top top+=${bounds().stickyTop}`,
          end: () => `+=${bounds().travel}`,
          scrub,
          invalidateOnRefresh: true
        }
      });
    }

    if (diamondSection) {
      const state = { progress: 0 };
      const bounds = () => scrollBounds(diamondSection);
      applyDiamondProgress(0);
      gsap.to(state, {
        progress: 1,
        ease: 'none',
        onUpdate: () => applyDiamondProgress(state.progress),
        scrollTrigger: {
          trigger: diamondSection,
          start: () => `top top+=${bounds().stickyTop}`,
          end: () => `+=${bounds().travel}`,
          scrub,
          invalidateOnRefresh: true
        }
      });
    }

    return () => {
      flagshipSection?.removeAttribute('data-editorial-mode');
      diamondSection?.removeAttribute('data-editorial-mode');
    };
  }, { scope, dependencies: [tier], revertOnUpdate: true });

  useEffect(() => {
    const section = antique.current;
    const video = antiqueVideo.current;
    if (!section || !video) return;

    const staticMode = tier === 'reduced';
    const scrubMode = !staticMode && scrollScrubEnabled;
    const playbackMode = !staticMode && !scrubMode;
    section.dataset.antiqueMode = staticMode ? 'static' : scrubMode ? 'scrub' : 'playback';

    let mediaRequested = false;
    let mediaObserver: IntersectionObserver | undefined;
    let playbackObserver: IntersectionObserver | undefined;
    let playbackVisible = false;
    let activeAntiqueStep = section.dataset.antiqueStep;

    const applyProgress = (progress: number) => {
      const bounded = clamp(progress);
      section.style.setProperty('--antique-progress', bounded.toFixed(4));
      const nextStep = antiqueStepAt(bounded);
      if (nextStep !== activeAntiqueStep) {
        activeAntiqueStep = nextStep;
        section.dataset.antiqueStep = nextStep;
      }
    };

    const markReady = () => {
      video.dataset.mediaState = 'ready';
      if (playbackMode && playbackVisible) void video.play().catch(() => undefined);
    };
    const markError = () => {
      video.dataset.mediaState = 'error';
    };
    const requestMedia = () => {
      if (mediaRequested) return;
      mediaRequested = true;
      video.dataset.mediaState = 'loading';
      video.preload = 'auto';
      video.load();
      if (video.readyState >= 2) markReady();
    };

    video.pause();
    video.dataset.mediaState = 'waiting';

    if (staticMode) {
      applyProgress(1);
      return () => {
        video.pause();
        delete section.dataset.antiqueMode;
      };
    }

    applyProgress(0);
    video.addEventListener('canplay', markReady);
    video.addEventListener('error', markError);

    if ('IntersectionObserver' in window) {
      mediaObserver = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          requestMedia();
          mediaObserver?.disconnect();
        },
        { rootMargin: '900px 0px', threshold: 0 }
      );
      mediaObserver.observe(section);
    } else {
      requestMedia();
    }

    if (playbackMode) {
      const syncPlayback = () => {
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5.04;
        applyProgress(video.ended ? 1 : video.currentTime / duration);
      };
      const finishPlayback = () => applyProgress(1);
      const playIfVisible = () => {
        if (!playbackVisible) return;
        requestMedia();
        if (video.ended) video.currentTime = 0;
        void video.play().catch(() => undefined);
      };

      if ('IntersectionObserver' in window) {
        playbackObserver = new IntersectionObserver(
          (entries) => {
            const entry = entries[entries.length - 1];
            playbackVisible = Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.12);
            if (playbackVisible) playIfVisible();
            else video.pause();
          },
          { threshold: [0, 0.12, 0.45] }
        );
        playbackObserver.observe(section);
      } else {
        playbackVisible = true;
        playIfVisible();
      }

      video.addEventListener('loadedmetadata', syncPlayback);
      video.addEventListener('timeupdate', syncPlayback);
      video.addEventListener('ended', finishPlayback);

      return () => {
        video.pause();
        mediaObserver?.disconnect();
        playbackObserver?.disconnect();
        video.removeEventListener('loadedmetadata', syncPlayback);
        video.removeEventListener('timeupdate', syncPlayback);
        video.removeEventListener('ended', finishPlayback);
        video.removeEventListener('canplay', markReady);
        video.removeEventListener('error', markError);
        delete section.dataset.antiqueMode;
      };
    }

    const state = { progress: 0 };
    const bounds = () => scrollBounds(section);
    let targetVideoTime = 0;
    const writeTargetVideoTime = () => {
      if (video.seeking || !Number.isFinite(video.duration) || video.duration <= 0) return;
      const boundedTarget = Math.min(video.duration - 0.04, Math.max(0, targetVideoTime));
      if (Math.abs(video.currentTime - boundedTarget) > 0.035) video.currentTime = boundedTarget;
    };
    const syncScrub = () => {
      const progress = clamp(state.progress);
      applyProgress(progress);
      if (Number.isFinite(video.duration) && video.duration > 0) {
        targetVideoTime = progress * video.duration;
        writeTargetVideoTime();
      }
    };
    const scrubTween = gsap.to(state, {
      progress: 1,
      ease: 'none',
      onUpdate: syncScrub,
      scrollTrigger: {
        trigger: section,
        start: () => `top top+=${bounds().stickyTop}`,
        end: () => `+=${bounds().travel}`,
        scrub: true,
        invalidateOnRefresh: true,
        onEnter: requestMedia,
        onEnterBack: requestMedia
      }
    });

    video.addEventListener('loadedmetadata', syncScrub);
    video.addEventListener('durationchange', syncScrub);
    video.addEventListener('seeked', writeTargetVideoTime);

    return () => {
      video.pause();
      scrubTween.scrollTrigger?.kill();
      scrubTween.kill();
      mediaObserver?.disconnect();
      video.removeEventListener('loadedmetadata', syncScrub);
      video.removeEventListener('durationchange', syncScrub);
      video.removeEventListener('seeked', writeTargetVideoTime);
      video.removeEventListener('canplay', markReady);
      video.removeEventListener('error', markError);
      delete section.dataset.antiqueMode;
    };
  }, [antique, antiqueVideo, coarsePointer, scrollScrubEnabled, tier]);
}
