import { CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { useSiteContext } from '../SiteContext';
import { PhoneStoreCards } from './PhoneStoreCards';
import { StoreOverlay } from './StoreOverlay';
import { StoresStatic } from './StoresStatic';
import {
  STORES,
  STORE_VIDEO_POSTER,
  STORE_VIDEO_POSTER_MOBILE
} from './stores.config';
import { useVideoScrub } from './useVideoScrub';
import './stores.css';

type VideoFrame = { left: number; top: number; width: number; height: number };

export function StoresSection() {
  const { content } = useSiteContext();
  const stores = useMemo(() => {
    if (!content) return STORES;
    const publishedByKey = new Map(content.stores.map((store) => [store.key, store]));
    const keyByStoreId: Record<(typeof STORES)[number]['id'], string> = {
      chandigarh: 'chandigarh',
      manimajra: 'manimajra',
      'lajpat-nagar': 'lajpat',
      'rajouri-garden': 'rajouri',
      pitampura: 'pitampura',
      noida: 'noida',
      jaipur: 'jaipur'
    };
    return STORES.flatMap((store) => {
      const published = publishedByKey.get(keyByStoreId[store.id]);
      if (!published || published.isVisible === false) return [];
      return [{
        ...store,
        city: published.city,
        name: published.name,
        address: published.address,
        phone: published.phone,
        hours: published.timing,
        email: published.email ?? store.email,
        directionsUrl: published.directionsUrl ?? undefined,
        coords: typeof published.latitude === 'number' && typeof published.longitude === 'number'
          ? { lat: published.latitude, lng: published.longitude }
          : store.coords
      }];
    });
  }, [content]);
  const sectionRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [frame, setFrame] = useState<VideoFrame>({ left: 0, top: 0, width: 1280, height: 720 });
  const scrub = useVideoScrub({ sectionRef, videoRef, progressTargetRef: viewportRef });
  const posterSource = scrub.mobileMode ? STORE_VIDEO_POSTER_MOBILE : STORE_VIDEO_POSTER;
  const sourceSize = scrub.mobileMode ? { width: 540, height: 960 } : { width: 1280, height: 720 };

  useEffect(() => {
    const section = sectionRef.current;
    const header = document.querySelector<HTMLElement>('.site-header');
    if (!section || !header) return;

    const syncHeaderHeight = () => {
      section.style.setProperty('--stores-header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
    };

    syncHeaderHeight();
    const ResizeObserverConstructor = (window as unknown as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
    const observer = ResizeObserverConstructor ? new ResizeObserverConstructor(syncHeaderHeight) : null;
    observer?.observe(header);
    window.addEventListener('resize', syncHeaderHeight, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', syncHeaderHeight);
    };
  }, []);

  useEffect(() => {
    if (scrub.staticMode || scrub.videoFailed) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const updateFrame = () => {
      const width = viewport.clientWidth;
      const height = viewport.clientHeight;
      const scale = Math.max(width / sourceSize.width, height / sourceSize.height);
      const renderedWidth = sourceSize.width * scale;
      const renderedHeight = sourceSize.height * scale;
      setFrame({
        left: (width - renderedWidth) / 2,
        top: (height - renderedHeight) / 2,
        width: renderedWidth,
        height: renderedHeight
      });
    };
    updateFrame();
    const ResizeObserverConstructor = (window as unknown as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
    if (ResizeObserverConstructor) {
      const observer = new ResizeObserverConstructor(updateFrame);
      observer.observe(viewport);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateFrame);
    return () => window.removeEventListener('resize', updateFrame);
  }, [scrub.mobileMode, scrub.staticMode, scrub.videoFailed, sourceSize.height, sourceSize.width]);

  if (scrub.staticMode || scrub.videoFailed) return <StoresStatic stores={stores} />;

  const frameStyle: CSSProperties = {
    left: frame.left,
    top: frame.top,
    width: frame.width,
    height: frame.height
  };
  const visibleBeat = scrub.calibrationBeat ?? scrub.activeBeat;

  return (
    <section
      ref={sectionRef}
      className="cinematic-stores"
      data-media-mode={scrub.segmentedPlaybackMode ? 'segmented-playback' : scrub.playbackMode ? 'playback' : 'scrub'}
      aria-labelledby="cinematic-stores-title"
    >
      <div ref={viewportRef} className="cinematic-stores-viewport">
        <div className="cinematic-stores-frame" style={frameStyle}>
          <img
            className="cinematic-stores-poster"
            src={posterSource}
            alt=""
            width={sourceSize.width}
            height={sourceSize.height}
          />
          {scrub.mediaMounted ? (
            <>
              <video
                key={scrub.videoSource}
                ref={videoRef}
                className={`cinematic-stores-video${scrub.videoReady ? ' is-ready' : ''}`}
                src={scrub.videoSource}
                poster={posterSource}
                muted
                playsInline
                preload="auto"
                aria-hidden="true"
                tabIndex={-1}
                onCanPlay={scrub.markVideoReady}
                onError={scrub.markVideoFailed}
              />
              {scrub.nextVideoSource ? (
                <video
                  key={scrub.nextVideoSource}
                  className="cinematic-stores-video is-preload"
                  src={scrub.nextVideoSource}
                  muted
                  playsInline
                  preload="auto"
                  aria-hidden="true"
                  tabIndex={-1}
                />
              ) : null}
            </>
          ) : null}
          <StoreOverlay
            stores={stores}
            activeBeat={scrub.activeBeat}
            calibrationBeat={scrub.calibrationBeat}
            mobileMode={scrub.mobileMode}
          />
        </div>
        <div className={`cinematic-stores-intro${visibleBeat === 'intro' ? ' is-active' : ''}`}>
          <p>Our stores</p>
          <h1>Seven showrooms. One standard.</h1>
          <span>Scroll to follow the journey</span>
        </div>
        <div className={`cinematic-stores-outro${visibleBeat === 'outro' ? ' is-active' : ''}`}>
          <p>Sunaar The Jeweller</p>
          <h2>Wherever you find us, you find the same promise.</h2>
          <span>Chandigarh / Manimajra / Delhi NCR / Noida / Jaipur</span>
        </div>
        <PhoneStoreCards stores={stores} visibleBeat={visibleBeat} />
        <div className="cinematic-stores-progress" aria-hidden="true">
          <span />
        </div>
      </div>

      <h2 id="cinematic-stores-title" className="cinematic-sr-only">
        Seven showrooms. One standard.
      </h2>
    </section>
  );
}
