import { DependencyList, RefObject, useLayoutEffect, useRef } from 'react';

export function usePublicMotion<T extends HTMLElement>(dependencies: DependencyList = []): RefObject<T> {
  const rootRef = useRef<T>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    if (prefersReducedMotion) {
      root.classList.remove('motion-ready', 'motion-entered');
      root.querySelectorAll<HTMLElement>('[data-reveal]').forEach((item) => item.classList.remove('is-visible'));
      return;
    }

    root.classList.add('motion-ready');
    const frame = window.requestAnimationFrame(() => root.classList.add('motion-entered'));
    let observer: IntersectionObserver | undefined;
    let mutationObserver: MutationObserver | undefined;
    const revealItems = new Set<HTMLElement>();

    const register = (item: HTMLElement) => {
      if (revealItems.has(item)) return;
      revealItems.add(item);
      if (observer) observer.observe(item);
      else item.classList.add('is-visible');
    };

    const registerWithin = (node: Node) => {
      if (!(node instanceof HTMLElement)) return;
      if (node.matches('[data-reveal]')) register(node);
      node.querySelectorAll<HTMLElement>('[data-reveal]').forEach(register);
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
          threshold: 0.15,
          rootMargin: '0px 0px -10% 0px'
        }
      );
    }

    root.querySelectorAll<HTMLElement>('[data-reveal]').forEach(register);
    mutationObserver = new MutationObserver((records) => {
      records.forEach((record) => {
        if (record.type === 'attributes') registerWithin(record.target);
        record.addedNodes.forEach(registerWithin);
      });
    });
    mutationObserver.observe(root, {
      attributes: true,
      attributeFilter: ['data-reveal'],
      childList: true,
      subtree: true
    });

    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      mutationObserver?.disconnect();
      root.classList.remove('motion-ready', 'motion-entered');
      revealItems.forEach((item) => item.classList.remove('is-visible'));
    };
  }, dependencies);

  return rootRef;
}
