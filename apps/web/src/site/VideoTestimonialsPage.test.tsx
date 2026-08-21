import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VideoTestimonialsPage, { videoCustomerStories } from './VideoTestimonialsPage';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('VideoTestimonialsPage', () => {
  it('renders the official Sunaar customer video set without an eager autoplay attribute', () => {
    const { container } = render(
      <MemoryRouter>
        <VideoTestimonialsPage />
      </MemoryRouter>
    );

    const videos = Array.from(container.querySelectorAll('video'));
    expect(videos).toHaveLength(videoCustomerStories.length);

    videos.forEach((video, index) => {
      expect(video.hasAttribute('autoplay')).toBe(false);
      expect(video.hasAttribute('controls')).toBe(true);
      expect(video.hasAttribute('playsinline')).toBe(true);
      expect(video.getAttribute('preload')).toBe('metadata');
      expect(video.getAttribute('poster')).toBe(videoCustomerStories[index]?.poster);
      expect(video.querySelector('source')?.getAttribute('src')).toBe(videoCustomerStories[index]?.video);
    });
  });

  it('autoplays the muted featured story in view and pauses it after it leaves', async () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    let triggerIntersection: ((isIntersecting: boolean) => void) | undefined;

    class IntersectionObserverMock {
      constructor(callback: IntersectionObserverCallback) {
        triggerIntersection = (isIntersecting) => callback(
          [{ isIntersecting } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver
        );
      }

      observe = observe;
      disconnect = disconnect;
      unobserve = vi.fn();
      takeRecords = () => [];
    }

    vi.stubGlobal('IntersectionObserver', IntersectionObserverMock);
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);

    const { container } = render(
      <MemoryRouter>
        <VideoTestimonialsPage />
      </MemoryRouter>
    );
    const featuredVideo = container.querySelector('video');
    expect(featuredVideo).toBeTruthy();
    if (!featuredVideo) throw new Error('Expected the featured customer video.');

    const pause = vi.fn();
    Object.defineProperty(featuredVideo, 'paused', { configurable: true, get: () => false });
    Object.defineProperty(featuredVideo, 'pause', { configurable: true, value: pause });

    expect(observe).toHaveBeenCalledWith(featuredVideo);
    await act(async () => {
      triggerIntersection?.(true);
      await Promise.resolve();
    });

    expect(play).toHaveBeenCalledOnce();
    expect(featuredVideo.muted).toBe(true);

    act(() => triggerIntersection?.(false));
    expect(pause).toHaveBeenCalledOnce();
  });

  it('identifies the source archive and provides showroom follow-through', () => {
    render(
      <MemoryRouter>
        <VideoTestimonialsPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Sunaar Customer Stories' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /official Happy Clients archive/i }).getAttribute('href')).toContain('instagram.com');
    expect(screen.getByRole('link', { name: /find a showroom/i }).getAttribute('href')).toBe('/stores');
  });

  it('pauses an earlier story when another customer video starts', () => {
    const { container } = render(
      <MemoryRouter>
        <VideoTestimonialsPage />
      </MemoryRouter>
    );
    const [firstVideo, secondVideo] = Array.from(container.querySelectorAll('video'));
    expect(firstVideo).toBeTruthy();
    expect(secondVideo).toBeTruthy();
    if (!firstVideo || !secondVideo) throw new Error('Expected at least two customer videos.');

    const pauseFirst = vi.fn();
    Object.defineProperty(firstVideo, 'paused', { configurable: true, get: () => false });
    Object.defineProperty(firstVideo, 'pause', { configurable: true, value: pauseFirst });

    fireEvent.play(secondVideo);
    expect(pauseFirst).toHaveBeenCalledOnce();
  });
});
