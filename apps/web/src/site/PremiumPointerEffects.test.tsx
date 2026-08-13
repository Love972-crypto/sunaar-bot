import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PremiumPointerEffects, surfacePointerMetrics } from './PremiumPointerEffects';

describe('premium pointer effects', () => {
  it('renders non-interactive decorative cursor layers', () => {
    const markup = renderToStaticMarkup(<PremiumPointerEffects />);
    expect(markup).toContain('premium-cursor--ring');
    expect(markup).toContain('premium-cursor--dot');
    expect(markup).toContain('aria-hidden="true"');
  });

  it('normalizes tile pointer position and clamps it to the surface', () => {
    expect(surfacePointerMetrics(150, 100, { left: 100, top: 50, width: 100, height: 100 })).toEqual({
      xPercent: 50,
      yPercent: 50,
      shiftX: 0,
      shiftY: 0
    });
    expect(surfacePointerMetrics(500, -20, { left: 100, top: 50, width: 100, height: 100 })).toEqual({
      xPercent: 100,
      yPercent: 0,
      shiftX: 5,
      shiftY: -5
    });
  });
});
