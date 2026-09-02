import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('short viewport compatibility', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/site/responsiveCompatibility.css'), 'utf8');
  const home = readFileSync(resolve(process.cwd(), 'src/site/HomePage.tsx'), 'utf8');
  const siteCss = readFileSync(resolve(process.cwd(), 'src/site/site.css'), 'utf8');

  it('shows the complete portrait intro film at a restrained desktop size', () => {
    expect(css).toMatch(/@media \(min-width: 701px\)[\s\S]*?\.sunaar-intro-video\s*\{[^}]*height:\s*min\(84svh, 820px\);[^}]*object-fit:\s*contain;/s);
    expect(css).toMatch(/@media \(min-width: 701px\) and \(max-height: 760px\)[\s\S]*?\.sunaar-intro-video\s*\{[^}]*height:\s*min\(76svh, 560px\);/s);
  });

  it('crossfades the desktop logo reveal into the ready homepage', () => {
    expect(css).toMatch(/body\.sunaar-logo-reveal-active \.public-site\s*\{[^}]*opacity:\s*0;[^}]*filter:[^}]*blur\(7px\);[^}]*transform:\s*scale\(1\.025\);/s);
    expect(css).toMatch(/body\.sunaar-logo-reveal-active\.sunaar-logo-reveal-leaving \.public-site\s*\{[^}]*opacity:\s*1;[^}]*filter:\s*none;[^}]*transform:\s*scale\(1\);/s);
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce\)[\s\S]*?body\.sunaar-logo-reveal-active \.public-site\s*\{[^}]*transition:\s*none;/s);
  });

  it('uses the phone-style plain 0% treatment on every screen', () => {
    expect(home).not.toContain('zero-making-ring');
    expect(home).toContain('Making Charges');
    expect(siteCss).not.toContain('.zero-making-ring');
    expect(css).toMatch(/@media \(max-height: 620px\)[\s\S]*?\.home-page-editorial \.zero-making-comparison,[\s\S]*?display:\s*none;/s);
  });

  it('compacts the opening and diamond stories on shallow landscape viewports', () => {
    expect(css).toMatch(/@media \(max-height: 620px\) and \(orientation: landscape\)[\s\S]*?\.home-page-editorial \.home-hero-details > p\s*\{[^}]*display:\s*none;/s);
    expect(css).toMatch(/@media \(max-height: 620px\) and \(orientation: landscape\)[\s\S]*?\.diamond-offer-scroll-story \.diamond-offer-copy\s*\{[^}]*width:\s*min\(48%, 480px\);/s);
  });

  it('keeps the animated diamond value clear of compact viewport edges', () => {
    expect(css).toMatch(/@media \(max-width: 560px\), \(max-height: 760px\)[\s\S]*?\.diamond-offer-scroll-story \.diamond-offer-value\s*\{[^}]*margin-left:\s*10px;/s);
  });
});
