import { describe, expect, it } from 'vitest';
import {
  allowsPointerEffects,
  allowsScrollScrub,
  resolveMotionTier
} from './motionCapabilities';
import type { MotionCapabilitySnapshot } from './motionCapabilities';

const capableDesktop: MotionCapabilitySnapshot = {
  prefersReducedMotion: false,
  prefersReducedTransparency: false,
  saveData: false,
  effectiveType: '4g',
  deviceMemory: 8,
  hardwareConcurrency: 12,
  devicePixelRatio: 1.5,
  viewportWidth: 1440,
  viewportHeight: 900,
  coarsePointer: false
};

describe('motion capability tiers', () => {
  it('respects reduced motion above every performance signal', () => {
    expect(resolveMotionTier({ ...capableDesktop, prefersReducedMotion: true })).toBe('reduced');
  });

  it('uses the lite tier for data saver, slow connections, or constrained hardware', () => {
    expect(resolveMotionTier({ ...capableDesktop, saveData: true })).toBe('lite');
    expect(resolveMotionTier({ ...capableDesktop, effectiveType: '2g' })).toBe('lite');
    expect(resolveMotionTier({ ...capableDesktop, deviceMemory: 2 })).toBe('lite');
    expect(resolveMotionTier({ ...capableDesktop, hardwareConcurrency: 2 })).toBe('lite');
  });

  it('keeps capable desktops and premium phones cinematic', () => {
    expect(resolveMotionTier(capableDesktop)).toBe('cinematic');
    expect(resolveMotionTier({
      ...capableDesktop,
      coarsePointer: true,
      viewportWidth: 430,
      viewportHeight: 932,
      devicePixelRatio: 3,
      hardwareConcurrency: 8,
      deviceMemory: undefined
    })).toBe('cinematic');
  });

  it('defaults ordinary hardware to the balanced tier', () => {
    expect(resolveMotionTier({
      ...capableDesktop,
      viewportWidth: 1024,
      hardwareConcurrency: 4,
      deviceMemory: 4
    })).toBe('balanced');
  });

  it('only enables expensive input effects when the tier supports them', () => {
    expect(allowsScrollScrub('cinematic')).toBe(true);
    expect(allowsScrollScrub('balanced')).toBe(true);
    expect(allowsScrollScrub('lite')).toBe(true);
    expect(allowsScrollScrub('reduced')).toBe(false);
    expect(allowsPointerEffects('balanced', false)).toBe(true);
    expect(allowsPointerEffects('cinematic', true)).toBe(false);
  });
});
