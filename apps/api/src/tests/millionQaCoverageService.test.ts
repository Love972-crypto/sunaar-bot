import { describe, expect, it } from 'vitest';
import {
  minimumMillionQaAggregateRouteCount,
  minimumMillionQaBatchRouteCount
} from '../services/millionQaCoverageService.js';

describe('million QA route coverage thresholds', () => {
  it('keeps the 100k per-batch route floor below the aggregate 1M floor', () => {
    expect(minimumMillionQaBatchRouteCount(100_000)).toBe(50);
    expect(minimumMillionQaAggregateRouteCount(1_000_000)).toBe(100);
  });

  it('still requires every route at least once in small batches', () => {
    expect(minimumMillionQaBatchRouteCount(100)).toBe(1);
    expect(minimumMillionQaBatchRouteCount(1_999)).toBe(1);
    expect(minimumMillionQaBatchRouteCount(2_000)).toBe(1);
  });

  it.each([0, -1, 1.5])('rejects invalid batch sizes: %s', (value) => {
    expect(() => minimumMillionQaBatchRouteCount(value)).toThrow('positive integer');
  });
});
