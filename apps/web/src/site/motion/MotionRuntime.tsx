import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PropsWithChildren, createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  allowsPointerEffects,
  allowsScrollScrub,
  resolveMotionTier
} from './motionCapabilities';
import type { MotionCapabilitySnapshot, MotionTier } from './motionCapabilities';

const hasMatchMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
let motionPluginsReady = false;

if (hasMatchMedia) {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
  ScrollTrigger.config({ ignoreMobileResize: true, limitCallbacks: true });
  motionPluginsReady = true;
}

interface NavigatorConnection extends EventTarget {
  effectiveType?: string;
  saveData?: boolean;
}

interface NavigatorWithCapabilities extends Navigator {
  connection?: NavigatorConnection;
  deviceMemory?: number;
}

interface MotionRuntimeValue {
  tier: MotionTier;
  coarsePointer: boolean;
  scrollScrubEnabled: boolean;
  pointerEffectsEnabled: boolean;
}

export type MotionRuntimeState = Pick<MotionRuntimeValue, 'tier' | 'coarsePointer'>;

const MotionRuntimeContext = createContext<MotionRuntimeValue>({
  tier: 'balanced',
  coarsePointer: false,
  scrollScrubEnabled: false,
  pointerEffectsEnabled: true
});

function readCapabilities(): MotionCapabilitySnapshot {
  const navigatorWithCapabilities = navigator as NavigatorWithCapabilities;
  const connection = navigatorWithCapabilities.connection;
  const matches = (query: string) => hasMatchMedia && window.matchMedia(query).matches;

  return {
    prefersReducedMotion: matches('(prefers-reduced-motion: reduce)'),
    prefersReducedTransparency: matches('(prefers-reduced-transparency: reduce)'),
    saveData: Boolean(connection?.saveData),
    effectiveType: connection?.effectiveType,
    deviceMemory: navigatorWithCapabilities.deviceMemory,
    hardwareConcurrency: navigator.hardwareConcurrency,
    devicePixelRatio: window.devicePixelRatio || 1,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    coarsePointer: matches('(pointer: coarse)')
  };
}

export function runtimeStateFromCapabilities(snapshot: MotionCapabilitySnapshot): MotionRuntimeState {
  return {
    tier: resolveMotionTier(snapshot),
    coarsePointer: snapshot.coarsePointer
  };
}

export function sameMotionRuntimeState(left: MotionRuntimeState, right: MotionRuntimeState) {
  return left.tier === right.tier && left.coarsePointer === right.coarsePointer;
}

export function MotionRuntimeProvider({
  children,
  pathname
}: PropsWithChildren<{ pathname: string }>) {
  const [runtimeState, setRuntimeState] = useState<MotionRuntimeState>(() => (
    typeof window === 'undefined'
      ? { tier: 'balanced', coarsePointer: false }
      : runtimeStateFromCapabilities(readCapabilities())
  ));

  useEffect(() => {
    const reducedMotion = hasMatchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    const reducedTransparency = hasMatchMedia
      ? window.matchMedia('(prefers-reduced-transparency: reduce)')
      : null;
    const coarsePointer = hasMatchMedia ? window.matchMedia('(pointer: coarse)') : null;
    const connection = (navigator as NavigatorWithCapabilities).connection;
    let resizeFrame: number | null = null;

    const update = () => {
      const nextState = runtimeStateFromCapabilities(readCapabilities());
      setRuntimeState((currentState) => (
        sameMotionRuntimeState(currentState, nextState) ? currentState : nextState
      ));
    };
    const scheduleUpdate = () => {
      if (resizeFrame !== null) return;
      resizeFrame = window.requestAnimationFrame(() => {
        resizeFrame = null;
        update();
      });
    };

    update();
    reducedMotion?.addEventListener('change', update);
    reducedTransparency?.addEventListener('change', update);
    coarsePointer?.addEventListener('change', update);
    connection?.addEventListener('change', update);
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('orientationchange', scheduleUpdate);

    return () => {
      if (resizeFrame !== null) window.cancelAnimationFrame(resizeFrame);
      reducedMotion?.removeEventListener('change', update);
      reducedTransparency?.removeEventListener('change', update);
      coarsePointer?.removeEventListener('change', update);
      connection?.removeEventListener('change', update);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('orientationchange', scheduleUpdate);
    };
  }, []);

  const { tier, coarsePointer } = runtimeState;

  useEffect(() => {
    document.documentElement.dataset.motionTier = tier;
    document.documentElement.dataset.motionPointer = coarsePointer ? 'coarse' : 'fine';

    return () => {
      delete document.documentElement.dataset.motionTier;
      delete document.documentElement.dataset.motionPointer;
    };
  }, [coarsePointer, tier]);

  useGSAP(
    () => {
      let firstFrame: number | null = null;
      let secondFrame: number | null = null;
      let orientationTimer: number | null = null;
      let active = true;

      const refresh = () => {
        if (active && motionPluginsReady) ScrollTrigger.refresh(true);
      };
      const scheduleRefresh = () => {
        if (!active) return;
        if (firstFrame !== null) window.cancelAnimationFrame(firstFrame);
        if (secondFrame !== null) window.cancelAnimationFrame(secondFrame);
        firstFrame = window.requestAnimationFrame(() => {
          secondFrame = window.requestAnimationFrame(refresh);
        });
      };
      const onOrientationChange = () => {
        if (orientationTimer !== null) window.clearTimeout(orientationTimer);
        orientationTimer = window.setTimeout(scheduleRefresh, 280);
      };

      scheduleRefresh();
      document.fonts?.ready.then(scheduleRefresh).catch(() => undefined);
      window.addEventListener('load', scheduleRefresh);
      window.addEventListener('pageshow', scheduleRefresh);
      window.addEventListener('orientationchange', onOrientationChange);

      return () => {
        active = false;
        if (firstFrame !== null) window.cancelAnimationFrame(firstFrame);
        if (secondFrame !== null) window.cancelAnimationFrame(secondFrame);
        if (orientationTimer !== null) window.clearTimeout(orientationTimer);
        window.removeEventListener('load', scheduleRefresh);
        window.removeEventListener('pageshow', scheduleRefresh);
        window.removeEventListener('orientationchange', onOrientationChange);
      };
    },
    { dependencies: [pathname, tier], revertOnUpdate: true }
  );

  const value = useMemo<MotionRuntimeValue>(() => ({
    tier,
    coarsePointer,
    scrollScrubEnabled: allowsScrollScrub(tier),
    pointerEffectsEnabled: allowsPointerEffects(tier, coarsePointer)
  }), [coarsePointer, tier]);

  return <MotionRuntimeContext.Provider value={value}>{children}</MotionRuntimeContext.Provider>;
}

export function useMotionRuntime() {
  return useContext(MotionRuntimeContext);
}
