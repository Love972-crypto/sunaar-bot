import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { SiteHeader } from './PublicSiteShell';

const openChat = vi.fn();
const siteContextState = vi.hoisted(() => ({
  goldRate: null as null | {
    rate22ktPerGram: number;
    rate22ktPer10g: number;
    ratesPer10g: Partial<Record<'24kt' | '22kt' | '18kt', number>>;
    displayText: string;
    fetchedAt: string;
    sourceType: 'owner_verified' | 'official_website';
  }
}));

vi.mock('./ChatDockContext', () => ({
  useChatDock: () => ({ openChat })
}));

vi.mock('./SiteContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./SiteContext')>();
  return {
    ...actual,
    usePublishedCollections: <T,>(fallback: T) => fallback,
    useSiteContext: () => ({
      data: {
        whatsappUrl: 'https://wa.me/917028970289',
        goldRate: siteContextState.goldRate
      },
      content: null,
      loading: false
    })
  };
});

let pendingFrame: FrameRequestCallback | null = null;

beforeEach(() => {
  openChat.mockReset();
  siteContextState.goldRate = null;
  pendingFrame = null;
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  Object.defineProperty(window, 'requestAnimationFrame', {
    configurable: true,
    value: vi.fn((callback: FrameRequestCallback) => {
      pendingFrame = callback;
      return 1;
    })
  });
  Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, value: vi.fn() });
});

afterEach(() => {
  cleanup();
});

describe('cinematic homepage header', () => {
  it('moves a single verified fallback rate in the right-to-left ticker', () => {
    siteContextState.goldRate = {
      rate22ktPerGram: 15_397,
      rate22ktPer10g: 153_970,
      ratesPer10g: { '22kt': 153_970 },
      displayText: 'Verified 22kt rate',
      fetchedAt: '2026-08-25T13:47:19.820Z',
      sourceType: 'official_website'
    };

    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <SiteHeader />
      </MemoryRouter>
    );

    const ticker = container.querySelector('.rate-values');
    expect(ticker?.classList.contains('is-marquee')).toBe(true);
    expect(ticker?.getAttribute('data-rate-motion')).toBe('right-to-left');
    expect(container.querySelector('.rate-values-group:not(.rate-values-group--duplicate)')?.textContent).toContain('₹1,53,970');
    expect(container.querySelectorAll('.rate-values-group')).toHaveLength(2);
  });

  it('renders every owner-published gold rate in a right-to-left ticker track', () => {
    siteContextState.goldRate = {
      rate22ktPerGram: 15_080,
      rate22ktPer10g: 150_800,
      ratesPer10g: { '24kt': 158_000, '22kt': 150_800, '18kt': 122_000 },
      displayText: 'Owner-verified rates',
      fetchedAt: '2026-08-25T12:00:00.000Z',
      sourceType: 'owner_verified'
    };

    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <SiteHeader />
      </MemoryRouter>
    );

    const ticker = container.querySelector('.rate-values');
    const primaryGroup = container.querySelector('.rate-values-group:not(.rate-values-group--duplicate)');
    expect(ticker?.getAttribute('data-rate-source')).toBe('owner_verified');
    expect(ticker?.getAttribute('data-rate-motion')).toBe('right-to-left');
    expect(ticker?.classList.contains('is-marquee')).toBe(true);
    expect(primaryGroup?.textContent).toContain('24kt');
    expect(primaryGroup?.textContent).toContain('₹1,58,000');
    expect(primaryGroup?.textContent).toContain('22kt');
    expect(primaryGroup?.textContent).toContain('₹1,50,800');
    expect(primaryGroup?.textContent).toContain('18kt');
    expect(primaryGroup?.textContent).toContain('₹1,22,000');
    expect(container.querySelectorAll('.rate-values-group')).toHaveLength(2);
    expect(container.querySelector('.rate-values-group--duplicate')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('uses the overlay state only on the homepage and compacts after scrolling', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <SiteHeader />
      </MemoryRouter>
    );

    const header = container.querySelector('header');
    expect(header?.classList.contains('is-cinematic-home')).toBe(true);
    expect(header?.classList.contains('is-at-top')).toBe(true);
    expect(header?.getAttribute('data-home-header-overlay')).toBe('true');

    Object.defineProperty(window, 'scrollY', { configurable: true, value: 96 });
    fireEvent.scroll(window);
    act(() => pendingFrame?.(performance.now()));

    expect(header?.classList.contains('is-scrolled')).toBe(true);
    expect(header?.getAttribute('data-header-state')).toBe('scrolled');
  });

  it('keeps established subpage headers out of the homepage experiment', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/stores']}>
        <SiteHeader />
      </MemoryRouter>
    );

    const header = container.querySelector('header');
    expect(header?.classList.contains('is-cinematic-home')).toBe(false);
    expect(header?.getAttribute('data-header-state')).toBe('standard');
    expect(header?.hasAttribute('data-home-header-overlay')).toBe(false);
  });
});
