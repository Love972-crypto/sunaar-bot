import { describe, expect, it } from 'vitest';
import { resolvePublicMotionTheme, shouldRevealImmediately } from './publicMotion';

describe('public motion themes', () => {
  it.each([
    ['/', 'signature'],
    ['/collections', 'gallery'],
    ['/collections/kundan-glory', 'gallery'],
    ['/services', 'craft'],
    ['/gold-scheme', 'value'],
    ['/loyalty', 'value'],
    ['/trust-lab', 'value'],
    ['/stores', 'location'],
    ['/contact', 'location'],
    ['/about', 'editorial'],
    ['/testimonials', 'editorial'],
    ['/blog', 'editorial']
  ] as const)('maps %s to the %s reveal language', (pathname, expected) => {
    expect(resolvePublicMotionTheme(pathname)).toBe(expected);
  });

  it('reveals measurable content that is already in or near the viewport', () => {
    const bounds = {
      top: 720,
      right: 980,
      bottom: 1120,
      left: 40,
      width: 940,
      height: 400
    };

    expect(shouldRevealImmediately(bounds, 900, 1024)).toBe(true);
    expect(shouldRevealImmediately({ ...bounds, top: 1300, bottom: 1700 }, 900, 1024)).toBe(false);
    expect(shouldRevealImmediately({ ...bounds, width: 0, height: 0 }, 900, 1024)).toBe(false);
  });
});
