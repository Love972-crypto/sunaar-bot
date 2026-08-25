import { describe, expect, it } from 'vitest';
import {
  diamondPhaseAt,
  diamondVisualStateForWidth,
  openingPhaseAt,
  savingAtProgress,
  usesStaticOfferForWidth
} from './useHomeOpeningMotion';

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

  it('keeps the phone diamond arrival visible without changing the desktop composition', () => {
    expect(diamondVisualStateForWidth(390)).toEqual({
      startOpacity: 0.68,
      endOpacity: 0.94,
      startX: '0px',
      startScale: 1.025
    });
    expect(diamondVisualStateForWidth(1440)).toEqual({
      startOpacity: 0.28,
      endOpacity: 0.84,
      startX: '58px',
      startScale: 1.065
    });
  });

  it('uses the compact static making offer only below the desktop breakpoint', () => {
    expect(usesStaticOfferForWidth(390)).toBe(true);
    expect(usesStaticOfferForWidth(860)).toBe(true);
    expect(usesStaticOfferForWidth(861)).toBe(false);
    expect(usesStaticOfferForWidth(1440)).toBe(false);
  });
});
