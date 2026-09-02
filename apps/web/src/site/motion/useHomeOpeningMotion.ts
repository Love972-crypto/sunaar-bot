import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import type { RefObject } from 'react';
import type { MotionTier } from './motionCapabilities';

type HomeOpeningMotionOptions = {
  scope: RefObject<HTMLElement | null>;
  offer: RefObject<HTMLElement | null>;
  diamond: RefObject<HTMLElement | null>;
  savingValue: RefObject<HTMLSpanElement | null>;
  savingAmount: number;
  tier: MotionTier;
};

export function openingPhaseAt(progress: number) {
  return progress < 0.08 ? 'hero' : progress < 0.34 ? 'transition' : 'offer';
}

export function diamondPhaseAt(progress: number) {
  return progress < 0.08 ? 'arrival' : progress < 0.9 ? 'reveal' : 'complete';
}

export function savingAtProgress(progress: number, amount: number) {
  const savingProgress = gsap.utils.clamp(0, 1, (progress - 0.6) / 0.21);
  return Math.round((amount * savingProgress) / 50) * 50;
}

export function diamondVisualStateForWidth(viewportWidth: number) {
  const isPhone = viewportWidth <= 560;
  return {
    startOpacity: isPhone ? 0.68 : 0.28,
    endOpacity: isPhone ? 0.94 : 0.84,
    startX: isPhone ? '0px' : '58px',
    startScale: isPhone ? 1.025 : 1.065
  };
}

export function diamondValueStartX(viewportWidth: number, viewportHeight: number) {
  return viewportWidth <= 560 || viewportHeight <= 760 ? '-12px' : '-26px';
}

export function useHomeOpeningMotion({
  scope,
  offer,
  diamond,
  savingValue,
  savingAmount,
  tier
}: HomeOpeningMotionOptions) {
  useGSAP(() => {
    const offerSection = offer.current;
    const diamondSection = diamond.current;
    const savingLabel = savingValue.current;
    if (!offerSection && !diamondSection) return;

    const formatAmount = (value: number) => `Rs.${value.toLocaleString('en-IN')}+`;
    if (tier === 'reduced') {
      if (savingLabel) savingLabel.textContent = formatAmount(savingAmount);
      offerSection?.setAttribute('data-opening-phase', 'hero');
      diamondSection?.setAttribute('data-scroll-phase', 'complete');
      return;
    }

    const scrollBounds = (section: HTMLElement) => {
      const sticky = section.firstElementChild as HTMLElement | null;
      const stickyTop = sticky ? Number.parseFloat(window.getComputedStyle(sticky).top) || 0 : 0;
      const travel = Math.max(1, section.offsetHeight - (sticky?.offsetHeight ?? window.innerHeight));
      return { stickyTop, travel };
    };
    // Keep the rendered state locked to the actual scroll position. A numeric
    // scrub delay can leave the animation catching up after the sticky frame
    // has already released into the next section.
    const scrub = true;

    if (offerSection) {
      const bounds = () => scrollBounds(offerSection);
      let lastOpeningPhase = offerSection.dataset.openingPhase;
      let lastSavingText = savingLabel?.textContent ?? '';
      gsap.set(offerSection, {
        '--opening-hero-opacity': 1,
        '--opening-hero-y': '0px',
        '--opening-field-opacity': 0,
        '--opening-frame-opacity': 0,
        '--opening-offer-opacity': 0,
        '--opening-offer-y': '34px',
        '--opening-brand-progress': 0,
        '--opening-ring-offset': 930,
        '--opening-zero-progress': 0,
        '--opening-zero-scale': 0.72,
        '--opening-compare-progress': 0,
        '--opening-strike-progress': 0,
        '--opening-saving-progress': 0,
        '--opening-detail-progress': 0,
        '--opening-terms-progress': 0,
        '--opening-marker-progress': 0,
        '--opening-marker-scale': 0.72,
        '--opening-image-scale': 1,
        '--opening-image-x': '0%',
        '--opening-light-x': '-24vw',
        '--opening-journey-progress': 0
      });

      gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: offerSection,
          start: () => `top top+=${bounds().stickyTop}`,
          end: () => `+=${bounds().travel}`,
          scrub,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const nextOpeningPhase = openingPhaseAt(self.progress);
            if (nextOpeningPhase !== lastOpeningPhase) {
              lastOpeningPhase = nextOpeningPhase;
              offerSection.dataset.openingPhase = nextOpeningPhase;
            }
            if (savingLabel) {
              const nextSavingText = formatAmount(savingAtProgress(self.progress, savingAmount));
              if (nextSavingText !== lastSavingText) {
                lastSavingText = nextSavingText;
                savingLabel.textContent = nextSavingText;
              }
            }
          }
        }
      })
        .to(offerSection, { '--opening-hero-opacity': 0, '--opening-hero-y': '-22px', duration: 0.27 }, 0.03)
        .to(offerSection, { '--opening-field-opacity': 1, duration: 0.26 }, 0.08)
        .to(offerSection, { '--opening-frame-opacity': 1, duration: 0.27 }, 0.13)
        .to(offerSection, { '--opening-offer-opacity': 1, '--opening-offer-y': '0px', duration: 0.26 }, 0.1)
        .to(offerSection, { '--opening-brand-progress': 1, duration: 0.26 }, 0.16)
        .to(offerSection, { '--opening-ring-offset': 0, duration: 0.3 }, 0.2)
        .to(offerSection, { '--opening-zero-progress': 1, '--opening-zero-scale': 1, duration: 0.29 }, 0.26)
        .to(offerSection, { '--opening-compare-progress': 1, duration: 0.25 }, 0.42)
        .to(offerSection, { '--opening-strike-progress': 1, duration: 0.2 }, 0.52)
        .to(offerSection, { '--opening-saving-progress': 1, duration: 0.21 }, 0.6)
        .to(offerSection, { '--opening-detail-progress': 1, duration: 0.19 }, 0.69)
        .to(offerSection, { '--opening-terms-progress': 1, duration: 0.17 }, 0.77)
        .to(offerSection, { '--opening-marker-progress': 1, '--opening-marker-scale': 1, duration: 0.22 }, 0.7)
        .to(offerSection, { '--opening-image-scale': 1, '--opening-image-x': '0%', duration: 1 }, 0)
        .to(offerSection, { '--opening-light-x': '118vw', duration: 0.52 }, 0.16)
        .to(offerSection, { '--opening-journey-progress': 1, duration: 0.94 }, 0);
    }

    if (diamondSection) {
      const bounds = () => scrollBounds(diamondSection);
      const diamondVisual = diamondVisualStateForWidth(window.innerWidth);
      let lastDiamondPhase = diamondSection.dataset.scrollPhase;
      gsap.set(diamondSection, {
        '--diamond-image-opacity': diamondVisual.startOpacity,
        '--diamond-image-x': diamondVisual.startX,
        '--diamond-image-scale': diamondVisual.startScale,
        '--diamond-kicker-opacity': 0,
        '--diamond-kicker-y': '18px',
        '--diamond-value-opacity': 0,
        '--diamond-value-x': diamondValueStartX(window.innerWidth, window.innerHeight),
        '--diamond-value-scale': 0.9,
        '--diamond-heading-opacity': 0,
        '--diamond-heading-y': '22px',
        '--diamond-line-opacity': 0,
        '--diamond-line-y': '18px',
        '--diamond-action-opacity': 0,
        '--diamond-action-y': '16px',
        '--diamond-terms-opacity': 0,
        '--diamond-terms-y': '12px',
        '--diamond-index-opacity': 0,
        '--diamond-light-x': '-24vw',
        '--diamond-journey-progress': 0
      });

      gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: diamondSection,
          start: () => `top top+=${bounds().stickyTop}`,
          end: () => `+=${bounds().travel}`,
          scrub,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const nextDiamondPhase = diamondPhaseAt(self.progress);
            if (nextDiamondPhase !== lastDiamondPhase) {
              lastDiamondPhase = nextDiamondPhase;
              diamondSection.dataset.scrollPhase = nextDiamondPhase;
            }
          }
        }
      })
        .to(diamondSection, {
          '--diamond-image-opacity': diamondVisual.endOpacity,
          '--diamond-image-x': '0px',
          '--diamond-image-scale': 1,
          duration: 0.61
        }, 0.02)
        .to(diamondSection, { '--diamond-kicker-opacity': 1, '--diamond-kicker-y': '0px', duration: 0.2 }, 0.08)
        .to(diamondSection, {
          '--diamond-value-opacity': 1,
          '--diamond-value-x': '0px',
          '--diamond-value-scale': 1,
          duration: 0.31
        }, 0.17)
        .to(diamondSection, { '--diamond-heading-opacity': 1, '--diamond-heading-y': '0px', duration: 0.26 }, 0.36)
        .to(diamondSection, { '--diamond-line-opacity': 1, '--diamond-line-y': '0px', duration: 0.22 }, 0.48)
        .to(diamondSection, { '--diamond-action-opacity': 1, '--diamond-action-y': '0px', duration: 0.21 }, 0.59)
        .to(diamondSection, { '--diamond-terms-opacity': 1, '--diamond-terms-y': '0px', duration: 0.2 }, 0.68)
        .to(diamondSection, { '--diamond-index-opacity': 1, duration: 0.22 }, 0.12)
        .to(diamondSection, { '--diamond-light-x': '118vw', duration: 0.48 }, 0.12)
        .to(diamondSection, { '--diamond-journey-progress': 1, duration: 0.88 }, 0.04);
    }
  }, { scope, dependencies: [savingAmount, tier], revertOnUpdate: true });
}
