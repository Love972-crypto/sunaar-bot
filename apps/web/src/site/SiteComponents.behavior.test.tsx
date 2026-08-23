import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CollectionDetailPage } from './CollectionsPages';
import { JewelleryGallery, StoreFinder } from './SiteComponents';
import type { Collection, JewelleryPiece } from './siteData';

const mockState = vi.hoisted(() => ({
  collections: null as unknown,
  siteContext: null as unknown,
  openChat: vi.fn()
}));

vi.mock('./SiteContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./SiteContext')>();
  return {
    ...actual,
    usePublishedCollections: (fallback: Collection[]) =>
      Array.isArray(mockState.collections) ? mockState.collections as Collection[] : fallback,
    usePublishedPage: () => null,
    useSiteContext: () => mockState.siteContext
  };
});

vi.mock('./ChatDockContext', () => ({
  useChatDock: () => ({
    open: false,
    draftRequest: { id: 0, value: '' },
    openChat: mockState.openChat,
    closeChat: vi.fn()
  })
}));

const chandigarh = {
  id: 'chandigarh',
  name: 'Chandigarh showroom',
  city: 'Chandigarh',
  address: 'Sector 22D, Chandigarh 160022',
  phone: '+91 86997 77022',
  timing: '10:45 AM - 8:15 PM'
};

const jaipur = {
  id: 'jaipur',
  name: 'Jaipur showroom',
  city: 'Jaipur',
  address: 'C Scheme, Jaipur, Rajasthan 302001',
  phone: '+91 98759 32144',
  timing: '11:00 AM - 8:30 PM'
};

function siteContext(showrooms = [chandigarh, jaipur]) {
  return {
    data: {
      brandName: 'Sunaar The Jeweller',
      whatsappUrl: 'https://wa.me/917028970289',
      goldRate: null,
      showrooms
    },
    content: null,
    loading: false,
    unavailable: false,
    contentUnavailable: false,
    previewMode: false
  };
}

const pieceOne: JewelleryPiece = {
  src: '/piece-one.webp',
  width: 600,
  height: 800,
  alt: 'Piece one',
  name: 'Piece one',
  category: 'Gold jewellery',
  enquiry: 'Ask for piece one'
};

const pieceTwo: JewelleryPiece = {
  src: '/piece-two.webp',
  width: 600,
  height: 800,
  alt: 'Piece two',
  name: 'Piece two',
  category: 'Gold jewellery',
  enquiry: 'Ask for piece two'
};

const pieces: JewelleryPiece[] = [pieceOne, pieceTwo];

beforeEach(() => {
  mockState.collections = null;
  mockState.siteContext = siteContext();
  mockState.openChat.mockReset();
  Object.defineProperty(window, 'requestAnimationFrame', { configurable: true, value: vi.fn(() => 1) });
  Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, value: vi.fn() });
});

afterEach(() => {
  cleanup();
  document.body.classList.remove('lightbox-open');
});

describe('frozen public-site recovery behaviour', () => {
  it('renders an empty-gallery collection with its hero enquiry image instead of crashing', () => {
    const emptyCollection: Collection = {
      slug: 'empty-gallery',
      title: 'Empty Gallery',
      eyebrow: 'Collection test',
      shortDescription: 'A safely rendered empty collection.',
      story: 'The gallery is intentionally empty.',
      hero: {
        src: '/empty-gallery-hero.webp',
        width: 1200,
        height: 900,
        alt: 'Empty gallery hero'
      },
      pieces: []
    };
    mockState.collections = [emptyCollection];

    const { container } = render(
      <MemoryRouter initialEntries={['/collections/empty-gallery']}>
        <Routes>
          <Route path="/collections/:slug" element={<CollectionDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Empty Gallery' })).toBeTruthy();
    expect(container.querySelector('.jewellery-grid')?.children).toHaveLength(0);
    expect(container.querySelector('.collection-enquiry-image img')?.getAttribute('data-deferred-src'))
      .toBe('/empty-gallery-hero.webp');
  });

  it('clamps an open lightbox when pieces shrink and closes it when they become empty', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<JewelleryGallery pieces={pieces} />);

    await user.click(screen.getByRole('button', { name: 'View Piece two' }));
    expect(screen.getByRole('dialog', { name: 'Piece two' })).toBeTruthy();

    rerender(<JewelleryGallery pieces={[pieceOne]} />);
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Piece one' })).toBeTruthy());

    rerender(<JewelleryGallery pieces={[]} />);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.body.classList.contains('lightbox-open')).toBe(false);
  });

  it('resets an empty showroom region to All', async () => {
    const renderFinder = () => (
      <MemoryRouter>
        <StoreFinder />
      </MemoryRouter>
    );
    const { rerender } = render(renderFinder());
    fireEvent.click(screen.getByRole('button', { name: 'Jaipur' }));
    expect(screen.getByRole('button', { name: 'Jaipur' }).getAttribute('aria-pressed')).toBe('true');

    mockState.siteContext = siteContext([chandigarh]);
    rerender(renderFinder());

    await waitFor(() => expect(screen.getByRole('button', { name: 'All showrooms' }).getAttribute('aria-pressed')).toBe('true'));
    expect(screen.getByRole('tab', { name: /Chandigarh/ })).toBeTruthy();
  });
});
