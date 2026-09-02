import { describe, expect, it } from 'vitest';
import {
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

  it('keeps diamond transitions on their intended threshold', () => {
    expect(diamondDetailPhaseAt(0.5199)).toBe('detail');
    expect(diamondDetailPhaseAt(0.52)).toBe('whole');
  });
});
