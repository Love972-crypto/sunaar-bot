import { describe, expect, it } from 'vitest';
import { diamondPhaseAt, openingPhaseAt, savingAtProgress } from './useHomeOpeningMotion';

describe('home opening motion phases', () => {
  it('keeps opening and diamond phases deterministic at their boundaries', () => {
    expect(openingPhaseAt(0.079)).toBe('hero');
    expect(openingPhaseAt(0.08)).toBe('transition');
    expect(openingPhaseAt(0.34)).toBe('offer');
    expect(diamondPhaseAt(0.079)).toBe('arrival');
    expect(diamondPhaseAt(0.08)).toBe('reveal');
    expect(diamondPhaseAt(0.9)).toBe('complete');
  });

  it('animates the saving without overshooting the verified comparison amount', () => {
    expect(savingAtProgress(0.59, 15_000)).toBe(0);
    expect(savingAtProgress(0.705, 15_000)).toBe(7_500);
    expect(savingAtProgress(1, 15_000)).toBe(15_000);
  });
});
