import { DependencyList, RefObject, useLayoutEffect, useRef } from 'react';
import type { MotionTier } from '../site/motion/motionCapabilities';

export type PublicMotionTheme = 'signature' | 'gallery' | 'craft' | 'value' | 'location' | 'editorial';

const REVEAL_SELECTOR = '[data-reveal], [data-text-reveal]';

type RevealBounds = Pick<DOMRectReadOnly, 'top' | 'right' | 'bottom' | 'left' | 'width' | 'height'>;

export function shouldRevealImmediately(
  bounds: RevealBounds,
  viewportHeight: number,
  viewportWidth: number,
  overscan = 180
) {
  const hasLayout = bounds.width > 0 || bounds.height > 0;
  if (!hasLayout) return false;

  return (
    bounds.bottom >= -overscan &&
    bounds.top <= viewportHeight + overscan &&
    bounds.right >= -overscan &&
    bounds.left <= viewportWidth + overscan
  );
}

export function resolvePublicMotionTheme(pathname: string): PublicMotionTheme {
  if (pathname === '/') return 'signature';
  if (pathname === '/collections' || pathname.startsWith('/collections/')) return 'gallery';
  if (pathname === '/services') return 'craft';
  if (pathname === '/gold-scheme' || pathname === '/loyalty' || pathname === '/trust-lab') return 'value';
  if (pathname === '/stores' || pathname === '/contact') return 'location';
  if (pathname === '/testimonials') return 'editorial';
  return 'editorial';
}

export function shouldAnimatePublicReveals(tier: MotionTier, prefersReducedMotion: boolean) {
  return !prefersReducedMotion && (tier === 'cinematic' || tier === 'balanced');
}

export function usePublicMotion<T extends HTMLElement>(
  dependencies: DependencyList = [],
  tier: MotionTier = 'balanced'
): RefObject<T> {
  const rootRef = useRef<T>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    root.dataset.motionTheme = resolvePublicMotionTheme(window.location.pathname);

    if (!shouldAnimatePublicReveals(tier, prefersReducedMotion)) {
      root.classList.remove('motion-ready', 'motion-entered');
      root.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach((item) => item.classList.remove('is-visible'));
      return () => {
        delete root.dataset.motionTheme;
      };
    }

    root.classList.add('motion-ready');
    const frame = window.requestAnimationFrame(() => root.classList.add('motion-entered'));
    let observer: IntersectionObserver | undefined;
    let mutationObserver: MutationObserver | undefined;
    const revealItems = new Set<HTMLElement>();

    const register = (item: HTMLElement) => {
      const revealIfNearViewport = () => {
        if (!shouldRevealImmediately(
          item.getBoundingClientRect(),
          window.innerHeight,
          window.innerWidth
        )) return false;

        item.classList.add('is-visible');
        observer?.unobserve(item);
        return true;
      };

      if (revealItems.has(item)) {
        revealIfNearViewport();
        return;
      }
      revealItems.add(item);
      if (revealIfNearViewport()) return;
      if (observer) observer.observe(item);
      else item.classList.add('is-visible');
    };

    const registerWithin = (node: Node) => {
      if (!(node instanceof HTMLElement)) return;
      if (node.matches(REVEAL_SELECTOR)) register(node);
      node.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach(register);
    };

    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const item = entry.target as HTMLElement;
            item.classList.add('is-visible');
            observer?.unobserve(item);
          });
        },
        {
          threshold: 0.01,
          rootMargin: '0px 0px -4% 0px'
        }
      );
    }

    root.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach(register);
    mutationObserver = new MutationObserver((records) => {
      records.forEach((record) => {
        if (record.type === 'attributes') registerWithin(record.target);
        record.addedNodes.forEach(registerWithin);
      });
    });
    mutationObserver.observe(root, {
      attributes: true,
      attributeFilter: ['data-reveal', 'data-text-reveal'],
      childList: true,
      subtree: true
    });

    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      mutationObserver?.disconnect();
      root.classList.remove('motion-ready', 'motion-entered');
      delete root.dataset.motionTheme;
      revealItems.forEach((item) => item.classList.remove('is-visible'));
    };
  }, dependencies);

  return rootRef;
}
