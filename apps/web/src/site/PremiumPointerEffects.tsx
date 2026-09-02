import { useEffect, useRef } from 'react';
import { useMotionRuntime } from './motion/MotionRuntime';

type SurfaceBounds = Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function surfacePointerMetrics(clientX: number, clientY: number, bounds: SurfaceBounds) {
  const x = clamp((clientX - bounds.left) / Math.max(1, bounds.width));
  const y = clamp((clientY - bounds.top) / Math.max(1, bounds.height));

  return {
    xPercent: x * 100,
    yPercent: y * 100,
    shiftX: (x - 0.5) * 10,
    shiftY: (y - 0.5) * 10
  };
}

const INTERACTIVE_SELECTOR = 'a, button, input, select, textarea, [role="button"], [data-interactive-tile]';

export function PremiumPointerEffects() {
  const ringRef = useRef<HTMLSpanElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);
  const { pointerEffectsEnabled } = useMotionRuntime();

  useEffect(() => {
    const ring = ringRef.current;
    const dot = dotRef.current;
    if (!ring || !dot || !pointerEffectsEnabled) return;

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!finePointer.matches || reducedMotion.matches) return;

    let frame = 0;
    let rendering = false;
    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 2;
    let ringX = targetX;
    let ringY = targetY;
    let activeSurface: HTMLElement | null = null;
    let activeSurfaceBounds: SurfaceBounds | null = null;

    const resetSurface = () => {
      if (!activeSurface) return;
      activeSurface.style.setProperty('--surface-x', '50%');
      activeSurface.style.setProperty('--surface-y', '50%');
      activeSurface.style.setProperty('--surface-shift-x', '0px');
      activeSurface.style.setProperty('--surface-shift-y', '0px');
      activeSurface.removeAttribute('data-pointer-active');
      activeSurface = null;
      activeSurfaceBounds = null;
    };

    const hide = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      rendering = false;
      ring.dataset.visible = 'false';
      dot.dataset.visible = 'false';
      resetSurface();
    };

    const render = () => {
      ringX += (targetX - ringX) * 0.18;
      ringY += (targetY - ringY) * 0.18;
      ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) translate(-50%, -50%)`;
      dot.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) translate(-50%, -50%)`;

      if (Math.abs(targetX - ringX) > 0.08 || Math.abs(targetY - ringY) > 0.08) {
        frame = window.requestAnimationFrame(render);
        return;
      }

      rendering = false;
      frame = 0;
    };

    const scheduleRender = () => {
      if (rendering) return;
      rendering = true;
      frame = window.requestAnimationFrame(render);
    };

    const onPointerMove = (event: PointerEvent) => {
      targetX = event.clientX;
      targetY = event.clientY;
      ring.dataset.visible = 'true';
      dot.dataset.visible = 'true';

      const origin = event.target instanceof Element ? event.target : null;
      const interactive = origin?.closest(INTERACTIVE_SELECTOR);
      ring.dataset.variant = interactive ? 'interactive' : 'default';

      const nextSurface = origin?.closest<HTMLElement>('[data-interactive-tile]') ?? null;
      if (nextSurface !== activeSurface) {
        resetSurface();
        activeSurface = nextSurface;
        activeSurface?.setAttribute('data-pointer-active', 'true');
        activeSurfaceBounds = activeSurface?.getBoundingClientRect() ?? null;
      }

      if (activeSurface) {
        activeSurfaceBounds ??= activeSurface.getBoundingClientRect();
        const metrics = surfacePointerMetrics(event.clientX, event.clientY, activeSurfaceBounds);
        activeSurface.style.setProperty('--surface-x', `${metrics.xPercent.toFixed(2)}%`);
        activeSurface.style.setProperty('--surface-y', `${metrics.yPercent.toFixed(2)}%`);
        activeSurface.style.setProperty('--surface-shift-x', `${metrics.shiftX.toFixed(2)}px`);
        activeSurface.style.setProperty('--surface-shift-y', `${metrics.shiftY.toFixed(2)}px`);
      }
      scheduleRender();
    };

    const onPointerDown = () => { ring.dataset.pressed = 'true'; };
    const onPointerUp = () => { ring.dataset.pressed = 'false'; };
    const invalidateSurfaceBounds = () => { activeSurfaceBounds = null; };

    document.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('pointerup', onPointerUp, { passive: true });
    document.documentElement.addEventListener('mouseleave', hide);
    window.addEventListener('resize', invalidateSurfaceBounds, { passive: true });
    window.addEventListener('scroll', invalidateSurfaceBounds, { passive: true });
    window.addEventListener('blur', hide);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      resetSurface();
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('pointerup', onPointerUp);
      document.documentElement.removeEventListener('mouseleave', hide);
      window.removeEventListener('resize', invalidateSurfaceBounds);
      window.removeEventListener('scroll', invalidateSurfaceBounds);
      window.removeEventListener('blur', hide);
    };
  }, [pointerEffectsEnabled]);

  return (
    <>
      <span ref={ringRef} className="premium-cursor premium-cursor--ring" data-visible="false" data-variant="default" aria-hidden="true" />
      <span ref={dotRef} className="premium-cursor premium-cursor--dot" data-visible="false" aria-hidden="true" />
    </>
  );
}
