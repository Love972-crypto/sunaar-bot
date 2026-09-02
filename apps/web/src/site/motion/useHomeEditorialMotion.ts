import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import type { RefObject } from 'react';
import type { MotionTier } from './motionCapabilities';

type HomeEditorialMotionOptions = {
  scope: RefObject<HTMLElement | null>;
  flagship: RefObject<HTMLElement | null>;
  diamond: RefObject<HTMLElement | null>;
  tier: MotionTier;
};

type StoryStep = 'one' | 'two' | 'three';

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function flagshipStepAt(progress: number): StoryStep {
  const bounded = clamp(progress);
  return bounded < 0.34 ? 'one' : bounded < 0.67 ? 'two' : 'three';
}

export function diamondDetailPhaseAt(progress: number) {
  return clamp(progress) < 0.52 ? 'detail' : 'whole';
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
  tier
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

}
