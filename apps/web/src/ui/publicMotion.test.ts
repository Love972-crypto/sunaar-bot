import { describe, expect, it } from 'vitest';
import { resolvePublicMotionTheme } from './publicMotion';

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
    ['/blog', 'editorial']
  ] as const)('maps %s to the %s reveal language', (pathname, expected) => {
    expect(resolvePublicMotionTheme(pathname)).toBe(expected);
  });
});
