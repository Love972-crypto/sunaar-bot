import { describe, expect, it } from 'vitest';
import { runtimeStateFromCapabilities, sameMotionRuntimeState } from './MotionRuntime';
import type { MotionCapabilitySnapshot } from './motionCapabilities';

const desktopCapabilities: MotionCapabilitySnapshot = {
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

describe('motion runtime state stability', () => {
  it('does not treat resize noise as a runtime change when the tier stays the same', () => {
    const initial = runtimeStateFromCapabilities(desktopCapabilities);
    const resized = runtimeStateFromCapabilities({
      ...desktopCapabilities,
      viewportWidth: 1432,
      viewportHeight: 892
    });

    expect(sameMotionRuntimeState(initial, resized)).toBe(true);
  });

  it('publishes meaningful tier and pointer changes', () => {
    const initial = runtimeStateFromCapabilities(desktopCapabilities);
    const constrained = runtimeStateFromCapabilities({
      ...desktopCapabilities,
      saveData: true
    });
    const coarse = runtimeStateFromCapabilities({
      ...desktopCapabilities,
      coarsePointer: true
    });

    expect(sameMotionRuntimeState(initial, constrained)).toBe(false);
    expect(sameMotionRuntimeState(initial, coarse)).toBe(false);
  });
});
