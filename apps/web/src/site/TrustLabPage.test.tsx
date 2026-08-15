import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TrustLabPage, {
  calculateTrustLabEstimate,
  getTrustLabJewelleryVisual,
  TRUST_LAB_JEWELLERY_VISUALS,
  TRUST_LAB_WEIGHT_RANGE
} from './TrustLabPage';

vi.mock('./SiteContext', () => ({
  useSiteContext: () => ({
    data: null,
    content: null,
    loading: false,
    unavailable: true,
    contentUnavailable: false,
    previewMode: false
  })
}));

vi.mock('./ChatDockContext', () => ({
  useChatDock: () => ({ openChat: vi.fn() })
}));

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn(() => ({ matches: true }))
  });
  Object.defineProperty(window, 'requestAnimationFrame', { configurable: true, value: vi.fn(() => 1) });
  Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, value: vi.fn() });
});

afterEach(cleanup);

describe('Sunaar Trust Lab estimate', () => {
  it('calculates a regular 10g 22kt estimate with 0% making and 3% GST', () => {
    expect(calculateTrustLabEstimate(10_000, 10, 22, 'regular')).toEqual({
      metalValue: 100_000,
      making: 0,
      makingPercent: 0,
      gst: 3_000,
      total: 103_000
    });
  });

  it('calculates custom making before GST without changing the purity formula', () => {
    expect(calculateTrustLabEstimate(10_000, 5, 18, 'custom')).toEqual({
      metalValue: 40_909,
      making: 2_045,
      makingPercent: 5,
      gst: 1_289,
      total: 44_243
    });
  });

  it('uses the exact owner-verified purity rate when one is supplied', () => {
    expect(calculateTrustLabEstimate(13_750, 5, 18, 'custom', 112_500)).toEqual({
      metalValue: 56_250,
      making: 2_813,
      makingPercent: 5,
      gst: 1_772,
      total: 60_835
    });
  });

  it('supports the complete 0.1g to 400g calculator range', () => {
    expect(TRUST_LAB_WEIGHT_RANGE).toEqual({ min: 0.1, max: 400, step: 0.1 });
    expect(calculateTrustLabEstimate(10_000, 0.1, 22, 'regular').total).toBe(1_030);
    expect(calculateTrustLabEstimate(10_000, 400, 22, 'regular').total).toBe(4_120_000);
  });

  it.each([
    [0.1, 'gold-pin'],
    [1, 'gold-pin'],
    [1.1, 'plain-ring'],
    [4.9, 'plain-ring'],
    [5, 'antique-ring'],
    [9.9, 'antique-ring'],
    [10, 'gold-chain'],
    [19.9, 'gold-chain'],
    [20, 'antique-kada'],
    [49.9, 'antique-kada'],
    [50, 'antique-set'],
    [99.9, 'antique-set'],
    [100, 'grand-antique-set'],
    [400, 'grand-antique-set']
  ])('maps %sg to the %s visual category', (grams, expectedId) => {
    expect(getTrustLabJewelleryVisual(grams).id).toBe(expectedId);
  });

  it('keeps every generated Trust Lab visual gold-only in its accessible copy', () => {
    expect(TRUST_LAB_JEWELLERY_VISUALS).toHaveLength(7);
    for (const visual of TRUST_LAB_JEWELLERY_VISUALS) {
      expect(visual.src).toMatch(/^\/site\/images\/trust-lab\/.+\.webp$/);
      expect(visual.alt).toContain('gold');
      expect(visual.alt).not.toMatch(/diamond/i);
    }
  });

  it('allows the weight field to be cleared and typed as 0.5 grams', async () => {
    const user = userEvent.setup();
    render(<TrustLabPage />);
    const weightInput = screen.getByLabelText('Gold weight in grams') as HTMLInputElement;

    await user.clear(weightInput);
    expect(weightInput.value).toBe('');
    await user.type(weightInput, '0.5');
    expect(weightInput.value).toBe('0.5');
  });
});
