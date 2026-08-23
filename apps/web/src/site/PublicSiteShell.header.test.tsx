import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { SiteHeader } from './PublicSiteShell';

const openChat = vi.fn();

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
        goldRate: null
      },
      content: null,
      loading: false
    })
  };
});

let pendingFrame: FrameRequestCallback | null = null;

beforeEach(() => {
  openChat.mockReset();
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
