import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GoldSchemePage, resolveMediaFirstProgress } from './InfoPages';
import {
  GOLD_SCHEME_FACTS_DISCLAIMER,
  GOLD_SCHEME_PROHIBITED_TERMS,
  GOLD_SCHEME_REDEMPTION_NOTE
} from './goldSchemeContent';

const openChat = vi.fn();

vi.mock('./ChatDockContext', () => ({
  useChatDock: () => ({ openChat })
}));

vi.mock('./SiteContext', () => ({
  focalPointStyle: () => ({}),
  resolvePublishedImage: (value: unknown) => value,
  useManagedPageHero: (_slug: string, fallback: Record<string, unknown>) => ({ ...fallback, isVisible: true }),
  usePublishedPage: () => null,
  useSiteContext: () => ({
    content: null,
    data: { whatsappUrl: 'https://wa.me/917028970289' }
  })
}));

vi.mock('./SiteComponents', () => ({
  EnquiryForm: ({ title, intro }: { title: string; intro: string }) => (
    <div data-testid="scheme-enquiry"><h2>{title}</h2><p>{intro}</p></div>
  ),
  PageHero: () => null,
  SectionHeading: () => null
}));

beforeEach(() => {
  openChat.mockReset();
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }))
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Sunaar official gold purchase schemes page', () => {
  it('finishes media before revealing story and detail copy', () => {
    expect(resolveMediaFirstProgress(-1)).toEqual({ progress: 0, mediaProgress: 0, phase: 'media' });
    expect(resolveMediaFirstProgress(0.34)).toEqual({ progress: 0.34, mediaProgress: 0.5, phase: 'media' });
    expect(resolveMediaFirstProgress(0.68)).toEqual({ progress: 0.68, mediaProgress: 1, phase: 'story' });
    expect(resolveMediaFirstProgress(0.84)).toEqual({ progress: 0.84, mediaProgress: 1, phase: 'details' });
    expect(resolveMediaFirstProgress(2)).toEqual({ progress: 1, mediaProgress: 1, phase: 'details' });
  });

  it('renders both supplied schemes without the superseded public claims', () => {
    const { container } = render(<GoldSchemePage />);
    const copy = container.textContent ?? '';

    expect(screen.getByRole('heading', { level: 1, name: 'Choose a monthly rhythm for your jewellery plan.' })).toBeTruthy();
    expect(copy).toContain('Bandhan');
    expect(copy).toContain('9 fixed monthly installments');
    expect(copy).toContain('minimum 6-month lock-in');
    expect(copy).toContain('SwarnaNidhi');
    expect(copy).toContain('8 fixed monthly installments');
    expect(copy).toMatch(/minimum installment of Rs\.1,000/i);
    expect(copy).toMatch(/240-day maturity and redemption timing is inconsistent/i);
    expect(copy).toMatch(/selected eligible customers[\s\S]*SwarnaNidhi[\s\S]*stop-payment benefit/i);
    expect(copy).toMatch(/more than three monthly installments may suspend the account/i);
    expect(copy).toMatch(/accumulated installments.*without the scheme discount/i);
    expect(copy).toContain('Rs.200 returned-cheque charge');
    expect(copy).toContain('This website does not complete enrolment.');
    expect(copy).toContain(GOLD_SCHEME_FACTS_DISCLAIMER);
    expect(copy).toContain(GOLD_SCHEME_REDEMPTION_NOTE);
    expect(container.querySelectorAll('.scheme-choice__grid article')).toHaveLength(2);
    expect(container.querySelectorAll('.scheme-choice__grid article[data-reveal]')).toHaveLength(0);
    const schemePictures = Array.from(container.querySelectorAll<HTMLPictureElement>('.scheme-choice__media'));
    expect(schemePictures).toHaveLength(2);
    expect(schemePictures.map((picture) => picture.querySelector('source')?.getAttribute('srcset'))).toEqual([
      '/site/images/scheme-bandhan-mobile-v2.webp',
      '/site/images/scheme-swarnanidhi-mobile-v2.webp'
    ]);
    expect(schemePictures.map((picture) => picture.querySelector('img')?.getAttribute('src'))).toEqual([
      '/site/images/scheme-bandhan-official.webp',
      '/site/images/scheme-swarnanidhi-official.webp'
    ]);
    expect(container.querySelectorAll('.bandhan-journey__steps li')).toHaveLength(4);
    expect(container.querySelectorAll('[data-scroll-video-section]')).toHaveLength(0);
    expect(container.querySelectorAll('.scroll-video-composition')).toHaveLength(0);
    expect(container.querySelectorAll('[data-gold-scheme-autoplay]')).toHaveLength(3);
    expect(container.querySelectorAll('video')).toHaveLength(3);
    expect(container.querySelector('video source[src="/site/media/bandhan-hero-loop.mp4"]')).toBeTruthy();
    expect(container.querySelector('video source[src="/site/media/bandhan-coin-journey.mp4"]')).toBeTruthy();
    expect(container.querySelector('video source[src="/site/media/bandhan-redemption-loop.mp4"]')).toBeTruthy();
    expect(container.querySelectorAll('video[autoplay]')).toHaveLength(3);
    expect(container.querySelectorAll('video[loop]')).toHaveLength(3);
    expect(Array.from(container.querySelectorAll('video')).every((video) => video.dataset.playbackRate === '1.2')).toBe(true);
    expect(container.querySelectorAll('.bandhan-faq details')).toHaveLength(9);
    expect(copy).not.toContain('200 accounts');
    expect(copy).not.toContain('Rs.2,000-Rs.6,000');
    expect(copy).not.toMatch(GOLD_SCHEME_PROHIBITED_TERMS);
  });

  it('calculates contributions for the selected schedule without inventing a benefit', async () => {
    const user = userEvent.setup();
    render(<GoldSchemePage />);
    const input = screen.getByLabelText('Proposed fixed monthly installment');

    expect(screen.getByText('Rs.90,000')).toBeTruthy();
    fireEvent.change(input, { target: { value: '12000' } });
    expect(screen.getByText('Rs.1,08,000')).toBeTruthy();
    expect(input.getAttribute('aria-valuetext')).toBe('Rs.12,000 per month');

    await user.click(screen.getByRole('tab', { name: /SwarnaNidhi/i }));
    expect(screen.getByText('Rs.96,000')).toBeTruthy();
    expect(screen.getByText('Rs.12,000 x 8 months')).toBeTruthy();
  });

  it('keeps all stateful scheme panels rendered while switching in both directions', async () => {
    const user = userEvent.setup();
    const { container } = render(<GoldSchemePage />);
    const panel = screen.getByRole('tabpanel');

    expect(panel.getAttribute('data-active-scheme')).toBe('bandhan');
    expect(container.querySelectorAll('[data-scheme-panel-stable]')).toHaveLength(3);
    expect(container.querySelectorAll('[data-scheme-panel-stable] [data-scheme-live][data-reveal]')).toHaveLength(0);
    expect(container.querySelectorAll('.scheme-choice__grid article[data-reveal]')).toHaveLength(0);

    await user.click(screen.getByRole('tab', { name: /SwarnaNidhi/i }));
    expect(screen.getByRole('tabpanel')).toBe(panel);
    expect(panel.getAttribute('data-active-scheme')).toBe('swarnanidhi');
    expect(screen.getByText('Rs.80,000')).toBeTruthy();
    expect(container.textContent).toMatch(/selected eligible SwarnaNidhi customers may receive a stop-payment benefit/i);
    expect(screen.getByLabelText('Selected SwarnaNidhi customer benefit')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: /Bandhan/i }));
    expect(screen.getByRole('tabpanel')).toBe(panel);
    expect(panel.getAttribute('data-active-scheme')).toBe('bandhan');
    expect(screen.getByText('Rs.90,000')).toBeTruthy();
    expect(screen.queryByLabelText('Selected SwarnaNidhi customer benefit')).toBeNull();
  });

  it('opens official FAQs and sends the selected scheme context to chat and WhatsApp', async () => {
    const user = userEvent.setup();
    render(<GoldSchemePage />);

    const summary = screen.getByText('Which Sunaar gold purchase schemes are shown here?');
    const details = summary.closest('details');
    expect(details?.open).toBe(false);
    await user.click(summary);
    expect(details?.open).toBe(true);

    await user.click(screen.getByRole('tab', { name: /SwarnaNidhi/i }));
    await user.click(screen.getByRole('button', { name: /confirm this option/i }));
    expect(openChat).toHaveBeenCalledWith(expect.stringContaining('SwarnaNidhi me Rs.10,000'));

    await user.click(screen.getByRole('button', { name: /chat with sunaar/i }));
    expect(openChat).toHaveBeenCalledWith('SwarnaNidhi gold purchase scheme ki current details chahiye');

    expect(screen.getByRole('link', { name: /whatsapp sunaar/i }).getAttribute('href'))
      .toContain('SwarnaNidhi%20gold%20purchase%20scheme%20ki%20current%20details%20chahiye');
  });
});
