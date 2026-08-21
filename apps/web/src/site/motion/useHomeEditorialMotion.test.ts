import { describe, expect, it } from 'vitest';
import {
  antiqueStepAt,
  diamondDetailPhaseAt,
  flagshipStepAt
} from './useHomeEditorialMotion';

describe('homepage editorial motion phases', () => {
  it('keeps flagship chapter boundaries deterministic', () => {
    expect(flagshipStepAt(-1)).toBe('one');
    expect(flagshipStepAt(0.3399)).toBe('one');
    expect(flagshipStepAt(0.34)).toBe('two');
    expect(flagshipStepAt(0.6699)).toBe('two');
    expect(flagshipStepAt(0.67)).toBe('three');
    expect(flagshipStepAt(2)).toBe('three');
  });

  it('keeps diamond and antique transitions on their intended thresholds', () => {
    expect(diamondDetailPhaseAt(0.5199)).toBe('detail');
    expect(diamondDetailPhaseAt(0.52)).toBe('whole');
    expect(antiqueStepAt(0.3399)).toBe('lift');
    expect(antiqueStepAt(0.34)).toBe('settle');
    expect(antiqueStepAt(0.6999)).toBe('settle');
    expect(antiqueStepAt(0.7)).toBe('complete');
  });
});
