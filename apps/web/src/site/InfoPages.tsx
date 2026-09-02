import {
  ArrowRight,
  ArrowUpRight,
  BadgePercent,
  CalendarDays,
  Check,
  Gem,
  HandHeart,
  MapPin,
  MessageCircle,
  Minus,
  PhoneCall,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  WalletCards,
  Wrench
} from 'lucide-react';
import gsap from 'gsap';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useChatDock } from './ChatDockContext';
import { DeferredImage } from './DeferredImage';
import { selectEditorialVideoMode } from './media/adaptiveMedia';
import { useMotionRuntime } from './motion/MotionRuntime';
import {
  focalPointStyle,
  resolvePublishedImage,
  useManagedPageHero,
  usePublishedPage,
  useSiteContext,
  type PublishedMediaReference,
  type PublishedSiteSnapshot
} from './SiteContext';
import { EnquiryForm, PageHero, SectionHeading } from './SiteComponents';
import {
  calculateGoldSchemeTotal,
  formatGoldSchemeAmount,
  GOLD_SCHEME_FACTS_DISCLAIMER,
  GOLD_SCHEME_REDEMPTION_NOTE,
  normalizeGoldSchemeContribution,
  resolveGoldSchemeFaqs,
  safeGoldSchemeText,
  type GoldSchemeId
} from './goldSchemeContent';
import { blogArticleBySlug, blogStories, publicPromises, services } from './siteData';
import { StoresSection } from './stores/StoresSection';
import { storeRouteForId } from './seoContent';

type ScrollScrubVideoProps = {
  poster: string;
  webmSrc: string;
  mp4Src: string;
  scrubSrc?: string;
  label: string;
  managedSrc?: string;
  managedMimeType?: string;
  mediaFirst?: boolean;
  autoPlay?: boolean;
  playbackRate?: number;
};

export type MediaFirstPhase = 'media' | 'story' | 'details';

export function resolveMediaFirstProgress(progress: number): {
  progress: number;
  mediaProgress: number;
  phase: MediaFirstPhase;
} {
  const bounded = Math.min(1, Math.max(0, progress));
  return {
    progress: bounded,
    mediaProgress: Math.min(1, bounded / 0.68),
    phase: bounded < 0.68 ? 'media' : bounded < 0.84 ? 'story' : 'details'
  };
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function managedText(value: unknown, fallback: string) {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function managedImage(
  value: unknown,
  content: PublishedSiteSnapshot | null,
  fallback: { src: string; width: number; height: number; alt: string; focalX?: number; focalY?: number }
) {
  const candidate = record(value);
  if (!content || (!candidate.assetId && !candidate.src)) return fallback;
  const resolved = resolvePublishedImage({
    assetId: typeof candidate.assetId === 'string' ? candidate.assetId : null,
    src: typeof candidate.src === 'string' ? candidate.src : null,
    alt: managedText(candidate.alt, fallback.alt),
    width: typeof candidate.width === 'number' ? candidate.width : fallback.width,
    height: typeof candidate.height === 'number' ? candidate.height : fallback.height,
    focalX: typeof candidate.focalX === 'number' ? candidate.focalX : fallback.focalX ?? 0.5,
    focalY: typeof candidate.focalY === 'number' ? candidate.focalY : fallback.focalY ?? 0.5,
    focalMobileX: typeof candidate.focalMobileX === 'number' ? candidate.focalMobileX : undefined,
    focalMobileY: typeof candidate.focalMobileY === 'number' ? candidate.focalMobileY : undefined
  } satisfies PublishedMediaReference, content);
  return resolved.src ? resolved : fallback;
}

function managedVideo(value: unknown, content: PublishedSiteSnapshot | null, fallbackSrc: string) {
  const candidate = record(value);
  const asset = content && typeof candidate.assetId === 'string' ? content.media[candidate.assetId] : null;
  return {
    src: asset?.url ?? (typeof candidate.src === 'string' ? candidate.src : fallbackSrc),
    mimeType: asset?.mimeType ?? 'video/mp4',
    label: managedText(candidate.alt, '')
  };
}

function ScrollScrubVideo({
  poster,
  webmSrc,
  mp4Src,
  scrubSrc,
  label,
  managedSrc,
  managedMimeType,
  mediaFirst = false,
  autoPlay = false,
  playbackRate = 1
}: ScrollScrubVideoProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const { tier, coarsePointer, scrollScrubEnabled } = useMotionRuntime();
  const requestedVideoMode = selectEditorialVideoMode(tier, coarsePointer, scrollScrubEnabled);
  const videoMode = autoPlay && requestedVideoMode !== 'static' ? 'autoplay' : requestedVideoMode;
  const safePlaybackRate = Math.min(2, Math.max(0.5, playbackRate));

  useEffect(() => {
    if (videoMode === 'static' || videoFailed) return;
    const container = containerRef.current;
    const video = videoRef.current;
    if (!container || !video) return;

    if (autoPlay) {
      let isInView = false;
      let mediaRequested = false;
      let mediaObserver: IntersectionObserver | undefined;

      const requestMedia = () => {
        if (mediaRequested) return;
        mediaRequested = true;
        video.dataset.mediaState = 'loading';
        video.preload = 'auto';
        video.load();
      };
      const playWhenVisible = () => {
        if (!isInView || document.hidden) return;
        video.defaultPlaybackRate = safePlaybackRate;
        video.playbackRate = safePlaybackRate;
        void video.play().catch(() => {
          video.dataset.mediaState = 'blocked';
        });
      };
      const markMediaReady = () => {
        video.dataset.mediaState = 'ready';
        playWhenVisible();
      };
      const enforceViewportPlayback = () => {
        if (!isInView || document.hidden) video.pause();
      };
      const handleVisibilityChange = () => {
        if (document.hidden) video.pause();
        else playWhenVisible();
      };

      container.dataset.videoMode = 'autoplay';
      video.dataset.mediaState = 'waiting';
      video.muted = true;
      video.loop = true;
      video.defaultPlaybackRate = safePlaybackRate;
      video.playbackRate = safePlaybackRate;
      video.addEventListener('canplay', markMediaReady);
      video.addEventListener('play', enforceViewportPlayback);
      document.addEventListener('visibilitychange', handleVisibilityChange);

      if ('IntersectionObserver' in window) {
        mediaObserver = new IntersectionObserver(
          (entries) => {
            const entry = entries.find((candidate) => candidate.target === container);
            if (!entry) return;
            isInView = entry.isIntersecting;
            if (isInView) {
              requestMedia();
              playWhenVisible();
            } else {
              video.pause();
            }
          },
          { rootMargin: '160px 0px', threshold: [0, 0.12, 0.35] }
        );
        mediaObserver.observe(container);
      } else {
        isInView = true;
        requestMedia();
        playWhenVisible();
      }

      return () => {
        isInView = false;
        video.pause();
        mediaObserver?.disconnect();
        video.removeEventListener('canplay', markMediaReady);
        video.removeEventListener('play', enforceViewportPlayback);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        delete container.dataset.videoMode;
      };
    }

    const scrollSection = container.closest<HTMLElement>('[data-scroll-video-section]');
    const siteHeader = document.querySelector<HTMLElement>('.site-header');
    let mediaRequested = false;
    let mediaObserver: IntersectionObserver | undefined;
    let scrubTween: gsap.core.Tween | null = null;
    const scrubState = { progress: 0 };
    let targetVideoTime = 0;
    let headerObserver: ResizeObserver | undefined;
    let pinOffsetFrame: number | null = null;
    let lastHeaderHeight = -1;

    const applyPinOffset = () => {
      if (!scrollSection) return;
      const headerHeight = Math.ceil(siteHeader?.getBoundingClientRect().height ?? 0);
      if (headerHeight === lastHeaderHeight) return;
      lastHeaderHeight = headerHeight;
      scrollSection.style.setProperty('--scroll-pin-top', `${headerHeight}px`);
      scrubTween?.scrollTrigger?.refresh();
    };
    const syncPinOffset = () => {
      if (pinOffsetFrame !== null) return;
      pinOffsetFrame = window.requestAnimationFrame(() => {
        pinOffsetFrame = null;
        applyPinOffset();
      });
    };
    const clearPinOffset = () => {
      window.removeEventListener('resize', syncPinOffset);
      headerObserver?.disconnect();
      if (pinOffsetFrame !== null) window.cancelAnimationFrame(pinOffsetFrame);
      scrollSection?.style.removeProperty('--scroll-pin-top');
    };

    applyPinOffset();
    window.addEventListener('resize', syncPinOffset, { passive: true });
    if (siteHeader && typeof ResizeObserver !== 'undefined') {
      headerObserver = new ResizeObserver(syncPinOffset);
      headerObserver.observe(siteHeader);
    }

    const requestMedia = () => {
      if (mediaRequested) return;
      mediaRequested = true;
      video.dataset.mediaState = 'loading';
      video.preload = 'auto';
      video.load();
    };

    const markMediaReady = () => {
      video.dataset.mediaState = 'ready';
    };

    container.dataset.videoMode = videoMode;
    if (scrollSection) scrollSection.dataset.mediaMotion = videoMode;
    video.dataset.mediaState = 'waiting';
    video.pause();
    video.loop = false;
    video.addEventListener('canplay', markMediaReady);

    if ('IntersectionObserver' in window) {
      mediaObserver = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          requestMedia();
          mediaObserver?.disconnect();
        },
        { rootMargin: '800px 0px', threshold: 0 }
      );
      mediaObserver.observe(container);
    } else {
      requestMedia();
    }

    const writeTargetVideoTime = () => {
      if (video.seeking || !Number.isFinite(video.duration) || video.duration <= 0) return;
      const boundedTarget = Math.min(video.duration - 0.04, Math.max(0, targetVideoTime));
      if (Math.abs(video.currentTime - boundedTarget) > 0.035) video.currentTime = boundedTarget;
    };
    const publishProgress = (progress: number) => {
      const mediaState = resolveMediaFirstProgress(progress);
      const bounded = mediaState.progress;
      const mediaProgress = mediaFirst ? mediaState.mediaProgress : bounded;
      container.style.setProperty('--scroll-video-progress', mediaProgress.toFixed(3));
      if (scrollSection) {
        scrollSection.style.setProperty('--scroll-video-progress', bounded.toFixed(3));
        if (mediaFirst && scrollSection.dataset.scrollVideoPhase !== mediaState.phase) {
          scrollSection.dataset.scrollVideoPhase = mediaState.phase;
        }
      }
      if (Number.isFinite(video.duration) && video.duration > 0) {
        targetVideoTime = mediaProgress * video.duration;
        writeTargetVideoTime();
      }
    };

    const trigger = scrollSection ?? container;
    const pinOffset = () => Number.parseFloat(
      scrollSection ? window.getComputedStyle(scrollSection).getPropertyValue('--scroll-pin-top') : '0'
    ) || 0;
    const syncScrub = () => publishProgress(scrubState.progress);
    scrubTween = gsap.to(scrubState, {
      progress: 1,
      ease: 'none',
      onUpdate: syncScrub,
      scrollTrigger: {
        trigger,
        start: scrollSection ? () => `top top+=${pinOffset()}` : 'top bottom',
        end: scrollSection
          ? () => `+=${Math.max(1, scrollSection.offsetHeight - (window.innerHeight - pinOffset()))}`
          : 'bottom top',
        scrub: true,
        invalidateOnRefresh: true,
        onEnter: requestMedia,
        onEnterBack: requestMedia,
        onRefresh: syncScrub
      }
    });
    video.addEventListener('loadedmetadata', syncScrub);
    video.addEventListener('durationchange', syncScrub);
    video.addEventListener('seeked', writeTargetVideoTime);

    return () => {
      video.pause();
      scrubTween?.scrollTrigger?.kill();
      scrubTween?.kill();
      mediaObserver?.disconnect();
      clearPinOffset();
      video.removeEventListener('loadedmetadata', syncScrub);
      video.removeEventListener('durationchange', syncScrub);
      video.removeEventListener('seeked', writeTargetVideoTime);
      video.removeEventListener('canplay', markMediaReady);
      delete container.dataset.videoMode;
      if (scrollSection) {
        delete scrollSection.dataset.mediaMotion;
        delete scrollSection.dataset.scrollVideoPhase;
        scrollSection.style.removeProperty('--scroll-video-progress');
      }
    };
  }, [autoPlay, mediaFirst, safePlaybackRate, videoFailed, videoMode]);

  if (videoMode === 'static' || videoFailed) {
    return (
      <DeferredImage
        className="editorial-loop-fallback"
        src={poster}
        width={1536}
        height={864}
        alt={label}
        rootMargin="800px 0px"
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className={`editorial-loop editorial-loop--${videoMode}`}
      data-video-mode={videoMode}
      role="img"
      aria-label={label}
    >
      <DeferredImage
        className="editorial-loop-poster"
        src={poster}
        width={1536}
        height={864}
        alt=""
        rootMargin="800px 0px"
        aria-hidden="true"
      />
      <video
        ref={videoRef}
        muted
        playsInline
        autoPlay={autoPlay}
        loop={autoPlay}
        preload={autoPlay ? 'metadata' : 'none'}
        data-playback-rate={autoPlay ? safePlaybackRate : undefined}
        aria-hidden="true"
        onError={() => setVideoFailed(true)}
      >
        {managedSrc && managedSrc !== webmSrc && managedSrc !== mp4Src
          ? <source src={managedSrc} type={managedMimeType} />
          : null}
        {autoPlay ? <source src={webmSrc} type="video/webm" /> : null}
        <source src={autoPlay ? mp4Src : (scrubSrc ?? mp4Src)} type="video/mp4" />
      </video>
      {autoPlay ? null : <span className="editorial-scroll-progress" aria-hidden="true" />}
    </div>
  );
}

function useSchemeCountUp(target: number) {
  const { tier } = useMotionRuntime();
  const [value, setValue] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    if (tier !== 'cinematic') {
      currentRef.current = target;
      setValue(target);
      return;
    }

    const startValue = currentRef.current;
    const startedAt = performance.now();
    let frameId = 0;
    const update = (timestamp: number) => {
      const progress = Math.min(1, (timestamp - startedAt) / 520);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startValue + (target - startValue) * eased);
      currentRef.current = next;
      setValue(next);
      if (progress < 1) frameId = window.requestAnimationFrame(update);
    };
    frameId = window.requestAnimationFrame(update);
    return () => window.cancelAnimationFrame(frameId);
  }, [target, tier]);

  return value;
}

export function AboutPage() {
  const { content } = useSiteContext();
  const hero = useManagedPageHero('about', {
    kicker: 'Our story',
    title: 'Purity and purpose, from the beginning.',
    body: 'Sunaar emerged in July 2022 with a clear purpose: to reimagine the jewellery experience through purity, pricing integrity and partnership.',
    image: {
      src: '/site/images/about-official.webp', width: 1600, height: 832,
      alt: 'Sunaar The Jeweller brand campaign', focalX: 0.68, focalY: 0.34,
      focalMobileX: 0.72, focalMobileY: 0.3
    },
    imagePosition: 'center top'
  });
  const sections = content?.pages.about?.sections ?? {};
  const introduction = record(sections.introduction);
  const values = record(sections.values);
  const craft = record(sections.craft);
  const valueItems = [record(values.first), record(values.second), record(values.third)];
  const craftImage = managedImage(craft.media, content, {
    src: '/site/images/editorial-craft.webp', width: 1536, height: 1024,
    alt: 'Editorial craftsmanship scene created for the Sunaar website'
  });
  if (!hero.isVisible) return <NotFoundPage />;
  return (
    <>
      <PageHero
        kicker={hero.kicker}
        title={hero.title}
        body={hero.body}
        className="page-hero--about"
        image={hero.image}
        imagePosition={hero.imagePosition}
      />

      <section className="site-section about-intro">
        <div data-reveal>
          <p className="section-kicker">{managedText(introduction.eyebrow, 'Sunaar by STJ')}</p>
          <h2>{managedText(introduction.heading, 'Value is more than a number.')}</h2>
        </div>
        <div data-reveal>
          <p>{managedText(introduction.paragraphOne, 'It is the confidence to ask about purity, the clarity to understand a quote and the assurance that a real team remains available after the purchase.')}</p>
          <p>{managedText(introduction.paragraphTwo, "From standalone retailers to families choosing a milestone piece, Sunaar's point of view is grounded in quality, transparency and mutual trust.")}</p>
        </div>
      </section>

      <section className="about-values">
        {valueItems.map((item, index) => (
          <article key={managedText(item.title, String(index))} data-reveal>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <h2>{managedText(item.title, ['Purity', 'Integrity', 'Partnership'][index] ?? '')}</h2>
            <p>{managedText(item.description, [
              'Hallmark and HUID guidance belongs at the centre of the conversation.',
              'Rates, offers and final bills are explained against the exact piece.',
              'Showroom guidance and jewellery care continue beyond selection.'
            ][index] ?? '')}</p>
          </article>
        ))}
      </section>

      <section className="craft-section">
        <div data-reveal>
          <DeferredImage
            src={craftImage.src}
            width={craftImage.width}
            height={craftImage.height}
            alt={craftImage.alt}
            style={focalPointStyle(craftImage)}
            rootMargin="700px 0px"
          />
          <small>{managedText(craft.caption, 'Editorial craftsmanship visual')}</small>
        </div>
        <div data-reveal>
          <p className="section-kicker">{managedText(craft.eyebrow, 'Craft, considered')}</p>
          <h2>{managedText(craft.heading, 'Precision is quiet work.')}</h2>
          <p>{managedText(craft.description, 'The finished piece may carry the moment, but proportion, setting, finish and inspection are what allow it to do so with confidence.')}</p>
          <Link to={managedText(record(craft.cta).href, '/promises')}>
            {managedText(record(craft.cta).label, 'Explore our promises')} <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </>
  );
}

export function PromisesPage() {
  const { content } = useSiteContext();
  const hero = useManagedPageHero('promises', {
    kicker: 'Our promises',
    title: 'Clarity you can carry with you.',
    body: "Every fact shown here comes from Sunaar's verified public information. Final item details remain showroom-confirmed.",
    image: {
      src: '/site/images/editorial-craft.webp', width: 1536, height: 1024,
      alt: 'Editorial Sunaar craftsmanship scene focused on careful jewellery inspection',
      focalX: 0.48, focalY: 0.5, focalMobileX: 0.42, focalMobileY: 0.48
    },
    imagePosition: 'center'
  });
  const sections = content?.pages.promises?.sections ?? {};
  const promiseContent = record(sections.promises);
  const factContent = record(sections.facts);
  const managedPromises = [record(promiseContent.first), record(promiseContent.second), record(promiseContent.third), record(promiseContent.fourth)];
  const managedFacts = [record(factContent.first), record(factContent.second), record(factContent.third)];
  const factIcons = [BadgePercent, Gem, RefreshCw];
  if (!hero.isVisible) return <NotFoundPage />;
  return (
    <>
      <PageHero
        kicker={hero.kicker}
        title={hero.title}
        body={hero.body}
        className="page-hero--promises"
        image={hero.image}
        imagePosition={hero.imagePosition}
      />

      <section className="site-section promise-detail-list">
        {publicPromises.map((promise, index) => {
          const Icon = promise.icon;
          const copy = record(managedPromises[index]);
          return (
            <article key={managedText(copy.title, promise.title)} data-reveal>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <Icon />
              <div>
                <h2>{managedText(copy.title, promise.title)}</h2>
                <p>{managedText(copy.description, promise.body)}</p>
              </div>
            </article>
          );
        })}
      </section>

      <section className="fact-band">
        {managedFacts.map((item, index) => {
          const Icon = factIcons[index] ?? Gem;
          return <div key={index} data-reveal>
            <Icon />
            <h2>{managedText(item.title, ['Offer language stays precise.', 'Diamond quotes stay item-specific.', 'Exchange begins with evaluation.'][index] ?? '')}</h2>
            <p>{managedText(item.description, [
              '0% making is stated for regular, non-custom gold jewellery under current offer terms.',
              'Carat, quality, setting, certification and current showroom terms shape the final diamond quote.',
              'Old gold is assessed at the showroom through consent-led purity testing and verified valuation.'
            ][index] ?? '')}</p>
          </div>;
        })}
      </section>
    </>
  );
}

export function ServicesPage() {
  const { openChat } = useChatDock();
  const { content } = useSiteContext();
  const hero = useManagedPageHero('services', {
    kicker: 'Services & jewellery care',
    title: 'Care that begins with a close look.',
    body: 'Cleaning, repairs, ring sizing and stone-setting guidance begin with a showroom assessment of the exact piece.',
    image: {
      src: '/site/images/services-clean-v2.webp', width: 1867, height: 842,
      alt: 'Text-free editorial jewellery care visual created for Sunaar',
      focalX: 0.32, focalY: 0.5, focalMobileX: 0.26, focalMobileY: 0.5
    },
    imagePosition: 'center'
  });
  const sections = content?.pages.services?.sections ?? {};
  const actionStory = record(sections.actionStory);
  const serviceIndex = record(sections.serviceIndex);
  const process = record(sections.process);
  const enquiry = record(sections.enquiry);
  const managedServices = [record(serviceIndex.first), record(serviceIndex.second), record(serviceIndex.third), record(serviceIndex.fourth)];
  const processSteps = [process.stepOne, process.stepTwo, process.stepThree, process.stepFour];
  const actionPoster = managedImage(actionStory.poster, content, {
    src: '/site/images/service-care-action-poster.webp', width: 1536, height: 864,
    alt: 'Editorial jewellery care visual'
  });
  const actionVideo = managedVideo(actionStory.video, content, '/site/media/service-care-action-loop.mp4');
  if (!hero.isVisible) return <NotFoundPage />;
  return (
    <>
      <PageHero
        kicker={hero.kicker}
        title={hero.title}
        body={hero.body}
        className="page-hero--copy-right page-hero--services"
        image={hero.image}
        imagePosition={hero.imagePosition}
      />

      <section className="service-action-feature scroll-video-story" data-scroll-video-section>
        <div className="service-action-composition scroll-video-composition">
          <div className="service-action-copy" data-reveal>
            <p className="section-kicker">{managedText(actionStory.eyebrow, 'Care in motion')}</p>
            <h2>{managedText(actionStory.heading, 'Inspection is an action, not a promise on paper.')}</h2>
            <p>{managedText(actionStory.description, 'A close look at the setting, surface and construction comes before a service recommendation, timeline or charge.')}</p>
            <div className="service-action-points">
              <span>{managedText(actionStory.pointOne, 'Inspect the exact piece')}</span>
              <span>{managedText(actionStory.pointTwo, 'Explain the recommended work')}</span>
              <span>{managedText(actionStory.pointThree, 'Proceed after confirmation')}</span>
            </div>
          </div>
          <div className="service-action-media" data-reveal>
            <ScrollScrubVideo
              poster={actionPoster.src}
              webmSrc="/site/media/service-care-action-loop.webm"
              mp4Src="/site/media/service-care-action-loop.mp4"
              scrubSrc="/site/media/service-care-action-loop.mp4"
              managedSrc={actionVideo.src}
              managedMimeType={actionVideo.mimeType}
              label={actionVideo.label || 'Editorial animation of a jeweller carefully inspecting and polishing a ring'}
            />
            <small>{managedText(actionStory.caption, 'Editorial service simulation')}</small>
          </div>
        </div>
      </section>

      <section className="site-section service-index">
        <SectionHeading
          kicker={managedText(serviceIndex.eyebrow, 'Showroom services')}
          title={managedText(serviceIndex.heading, 'Bring the piece. We will begin with what it needs.')}
          body={managedText(serviceIndex.description, 'Service feasibility, timeline and any charge are confirmed only after inspection.')}
        />
        <div className="service-index-grid">
          {services.map((service, index) => {
            const Icon = service.icon;
            const copy = managedServices[index] ?? {};
            return (
              <article key={managedText(copy.title, service.title)} data-reveal>
                <div className={`service-card-visual service-card-visual--${index + 1}`} aria-hidden="true">
                  <DeferredImage
                    src="/site/images/service-care-action-poster.webp"
                    width={1536}
                    height={864}
                    alt=""
                    rootMargin="700px 0px"
                  />
                </div>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <Icon />
                <h2>{managedText(copy.title, service.title)}</h2>
                <p>{managedText(copy.description, service.body)}</p>
                <button type="button" onClick={() => openChat(managedText(copy.prompt, service.prompt))}>
                  Ask about service <ArrowRight size={15} />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="service-process">
        <div data-reveal>
          <p className="section-kicker">{managedText(process.eyebrow, 'A careful process')}</p>
          <h2>{managedText(process.heading, 'Inspect. Explain. Confirm. Care.')}</h2>
        </div>
        <ol>
          {processSteps.map((step, index) => (
            <li key={index} data-reveal>
              <span>{index + 1}</span>
              <p>{managedText(step, [
                'Show the exact piece at a Sunaar showroom.',
                'Let the team inspect its material, construction and condition.',
                'Confirm the recommended work, expected timing and applicable charge.',
                'Proceed only after the service scope is clear.'
              ][index] ?? '')}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="page-form-band">
        <EnquiryForm
          defaultInterest={managedText(enquiry.defaultInterest, 'Jewellery service')}
          title={managedText(enquiry.title, 'Request a service callback')}
          intro={managedText(enquiry.introduction, 'Share the type of piece and the care you need. The showroom team can guide the next step.')}
        />
      </section>
    </>
  );
}

export function GoldSchemePage() {
  const { openChat } = useChatDock();
  const { content, data } = useSiteContext();
  const hero = useManagedPageHero('gold-scheme', {
    kicker: 'Sunaar gold purchase schemes',
    title: 'Choose a monthly rhythm for your jewellery plan.',
    body: 'Compare Bandhan and SwarnaNidhi using verified details from their official Sunaar scheme books.',
    image: { src: '/site/images/bandhan-hero-video-poster.webp', width: 1280, height: 720, alt: 'Emerald jewellery presentation box on deep velvet' },
    imagePosition: 'center center'
  });
  const publishedSections = content?.pages['gold-scheme']?.sections ?? {};
  const sections = publishedSections.sourceVersion === 'official-scheme-books-v3'
    ? publishedSections
    : {};
  const heroExperience = record(sections.heroExperience);
  const facts = record(sections.facts);
  const schemes = record(sections.schemes);
  const bandhanContent = record(schemes.bandhan);
  const swarnanidhiContent = record(schemes.swarnanidhi);
  const journey = record(sections.journey);
  const planner = record(sections.planner);
  const benefits = record(sections.benefits);
  const payments = record(sections.payments);
  const transparency = record(sections.transparency);
  const enquiry = record(sections.enquiry);
  const faqs = resolveGoldSchemeFaqs(sections.faq);
  const heroPoster = managedImage(heroExperience.poster, content, {
    src: '/site/images/bandhan-hero-video-poster.webp', width: 1280, height: 720,
    alt: 'Emerald jewellery presentation box on deep velvet'
  });
  const heroVideo = managedVideo(heroExperience.video, content, '/site/media/bandhan-hero-loop.mp4');
  const bandhanCover = managedImage(bandhanContent.cover, content, {
    src: '/site/images/scheme-bandhan-official.webp', width: 1600, height: 858,
    alt: 'Official Sunaar Bandhan gold purchase scheme customer book cover'
  });
  const swarnanidhiCover = managedImage(swarnanidhiContent.cover, content, {
    src: '/site/images/scheme-swarnanidhi-official.webp', width: 1600, height: 858,
    alt: 'Official Sunaar SwarnaNidhi gold purchase scheme customer book cover'
  });
  const journeyPoster = managedImage(journey.poster, content, {
    src: '/site/images/bandhan-coin-journey-poster.webp', width: 1280, height: 720,
    alt: 'Gold coins transforming into an ornate bracelet'
  });
  const journeyVideo = managedVideo(journey.video, content, '/site/media/bandhan-coin-journey.mp4');
  const benefitsPoster = managedImage(benefits.poster, content, {
    src: '/site/images/bandhan-milestones-video-poster.webp', width: 1280, height: 720,
    alt: 'Gold monthly milestones forming beside jewellery on a planning notebook'
  });
  const benefitsVideo = managedVideo(benefits.video, content, '/site/media/bandhan-milestones-loop.mp4');
  const schemeText = safeGoldSchemeText;
  const schemeOptions = [
    {
      id: 'bandhan' as const,
      name: schemeText(bandhanContent.name, 'Bandhan'),
      eyebrow: schemeText(bandhanContent.eyebrow, '9-month gold purchase scheme'),
      months: 9,
      cover: bandhanCover,
      mobileCover: {
        src: '/site/images/scheme-bandhan-mobile-v2.webp',
        width: 900,
        height: 1950
      },
      summary: schemeText(
        bandhanContent.summary,
        'One fixed monthly installment for up to 9 months, with a minimum 6-month lock-in and jewellery redemption eligibility after completing at least 6 months under current terms.'
      ),
      amountNote: schemeText(
        bandhanContent.amountNote,
        'Choose one fixed monthly installment with the Sunaar team. The supplied passbook does not publish a general minimum or maximum installment for Bandhan.'
      ),
      benefit: schemeText(
        bandhanContent.benefit,
        'The applicable jewellery-purchase benefit depends on completed tenure from 6 to 9 months. Confirm the current written benefit schedule with Sunaar before enrolment.'
      ),
      highlights: [
        ['Schedule', '9 fixed monthly installments'],
        ['Minimum lock-in', '6 completed months'],
        ['Redemption', 'Eligible after the lock-in, under current terms']
      ] as const
    },
    {
      id: 'swarnanidhi' as const,
      name: schemeText(swarnanidhiContent.name, 'SwarnaNidhi'),
      eyebrow: schemeText(swarnanidhiContent.eyebrow, '8-installment gold purchase scheme'),
      months: 8,
      cover: swarnanidhiCover,
      mobileCover: {
        src: '/site/images/scheme-swarnanidhi-mobile-v2.webp',
        width: 900,
        height: 1946
      },
      summary: schemeText(
        swarnanidhiContent.summary,
        'Eight fixed monthly installments toward a later jewellery purchase. The supplied wording around the 240-day maturity and redemption timing is inconsistent, so the exact eligible date must be confirmed in writing during enrolment.'
      ),
      amountNote: schemeText(
        swarnanidhiContent.amountNote,
        'Minimum Rs.1,000 per month, with higher installments in multiples of Rs.1,000, according to the supplied scheme book.'
      ),
      benefit: schemeText(
        swarnanidhiContent.benefit,
        'At scheme completion, the supplied passbook mentions 0% making charges on eligible gold jewellery and Flat 50% off on eligible diamond jewellery under applicable terms. Sunaar has also confirmed that selected eligible SwarnaNidhi customers may receive a stop-payment benefit; selection status and the effective installment must be confirmed in writing.'
      ),
      highlights: [
        ['Schedule', '8 fixed monthly installments'],
        ['Installment', 'Minimum Rs.1,000; multiples of Rs.1,000'],
        ['Timing', 'Confirm the exact 240-day eligibility date in writing'],
        ['Selected benefit', 'Stop-payment for eligible selected customers; written confirmation required']
      ] as const
    }
  ];
  const [activeScheme, setActiveScheme] = useState<GoldSchemeId>('bandhan');
  const [monthlyContribution, setMonthlyContribution] = useState(10_000);
  const selectedScheme = schemeOptions[activeScheme === 'bandhan' ? 0 : 1]!;
  const contributionTotal = calculateGoldSchemeTotal(monthlyContribution, selectedScheme.months);
  const animatedTotal = useSchemeCountUp(contributionTotal);
  const whatsappUrl = data?.whatsappUrl ?? 'https://wa.me/917028970289';
  const schemeEnquiryPrompt = `${selectedScheme.name} gold purchase scheme ki current details chahiye`;
  const whatsappText = encodeURIComponent(schemeEnquiryPrompt);
  const whatsappHref = `${whatsappUrl}${whatsappUrl.includes('?') ? '&' : '?'}text=${whatsappText}`;
  if (!hero.isVisible) return <NotFoundPage />;

  return (
    <div className="bandhan-page">
      <section className="bandhan-hero" data-gold-scheme-autoplay aria-labelledby="bandhan-title">
        <div className="bandhan-hero__sticky">
          <div className="bandhan-hero__media">
            <ScrollScrubVideo
              poster={heroPoster.src}
              webmSrc="/site/media/bandhan-hero-loop.webm"
              mp4Src="/site/media/bandhan-hero-loop.mp4"
              scrubSrc="/site/media/bandhan-hero-scrub.mp4"
              managedSrc={heroVideo.src}
              managedMimeType={heroVideo.mimeType}
              label={heroVideo.label || heroPoster.alt}
              autoPlay
              playbackRate={1.2}
            />
          </div>
          <div className="bandhan-hero__veil" aria-hidden="true" />
          <div className="bandhan-hero__content" data-text-reveal>
            <p className="section-kicker">Sunaar gold purchase schemes</p>
            <span className="text-motion-line" aria-hidden="true" />
            <h1 id="bandhan-title">{schemeText(heroExperience.heading, 'Choose a monthly rhythm for your jewellery plan.')}</h1>
            <p>{schemeText(heroExperience.description, 'Compare Bandhan and SwarnaNidhi using verified details from their official Sunaar scheme books.')}</p>
            <div className="bandhan-hero__actions">
              <a className="button-light" href="#scheme-compare">
                {schemeText(heroExperience.primaryCta, 'Compare both schemes')} <ArrowRight size={16} />
              </a>
              <button type="button" className="button-outline-light" onClick={() => openChat('Sunaar gold purchase schemes compare karni hain')}>
                {schemeText(heroExperience.secondaryCta, 'Ask the Sunaar team')} <MessageCircle size={16} />
              </button>
            </div>
            <p className="bandhan-hero__note">Official scheme-book summary. Website par enrolment complete nahi hota.</p>
          </div>
        </div>
      </section>

      <section className="bandhan-facts" aria-label="Verified scheme facts">
        <article data-reveal>
          <CalendarDays size={19} aria-hidden="true" />
          <span>{schemeText(facts.bandhanValue, 'Bandhan')}</span>
          <p>{schemeText(facts.bandhanLabel, '9 fixed monthly installments')}</p>
        </article>
        <article data-reveal>
          <CalendarDays size={19} aria-hidden="true" />
          <span>{schemeText(facts.swarnanidhiValue, 'SwarnaNidhi')}</span>
          <p>{schemeText(facts.swarnanidhiLabel, '8 fixed monthly installments')}</p>
        </article>
        <article data-reveal>
          <WalletCards size={19} aria-hidden="true" />
          <span>{schemeText(facts.rateValue, 'Purchase-day rate')}</span>
          <p>{schemeText(facts.rateLabel, 'prevailing Sunaar gold rate')}</p>
        </article>
        <article data-reveal>
          <Smartphone size={19} aria-hidden="true" />
          <span>{schemeText(facts.paymentValue, 'App or showroom')}</span>
          <p>{schemeText(facts.paymentLabel, 'ways to pay')}</p>
        </article>
        <p className="bandhan-facts__note">
          <ShieldCheck size={15} aria-hidden="true" />
          {schemeText(facts.note, GOLD_SCHEME_FACTS_DISCLAIMER)}
        </p>
      </section>

      <section id="scheme-compare" className="scheme-choice site-section" aria-labelledby="scheme-choice-title">
        <header data-reveal>
          <p className="section-kicker">Compare the official schemes</p>
          <h2 id="scheme-choice-title">Two purchase plans. Two distinct timelines.</h2>
          <p>Choose a scheme below to see its verified schedule, planner and important conditions. Final enrolment always happens with the Sunaar team.</p>
        </header>
        <div className="scheme-choice__tabs" role="tablist" aria-label="Gold purchase scheme">
          {schemeOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              role="tab"
              id={`scheme-tab-${option.id}`}
              aria-selected={activeScheme === option.id}
              aria-controls="active-scheme-detail"
              tabIndex={activeScheme === option.id ? 0 : -1}
              className={activeScheme === option.id ? 'is-active' : undefined}
              onClick={() => setActiveScheme(option.id)}
            >
              <span>{option.name}</span>
              <small>{option.months} months</small>
            </button>
          ))}
        </div>
        <p className="visually-hidden" aria-live="polite">
          Showing {selectedScheme.name}, a {selectedScheme.months}-month gold purchase scheme.
        </p>
        <div className="scheme-choice__grid">
          {schemeOptions.map((option) => (
            <article key={option.id} className={activeScheme === option.id ? 'is-active' : undefined}>
              <picture className="scheme-choice__media">
                <source media="(max-width: 720px)" srcSet={option.mobileCover.src} />
                <img
                  src={option.cover.src}
                  width={option.cover.width}
                  height={option.cover.height}
                  alt={option.cover.alt}
                  loading="eager"
                  decoding="async"
                />
              </picture>
              <div>
                <p className="section-kicker">{option.eyebrow}</p>
                <h3>{option.name}</h3>
                <p>{option.summary}</p>
                <button type="button" className="button-text" onClick={() => setActiveScheme(option.id)}>
                  View {option.name} details <ArrowRight size={15} />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section
        id="active-scheme-detail"
        className="bandhan-journey scheme-action-feature"
        role="tabpanel"
        aria-labelledby={`scheme-tab-${selectedScheme.id}`}
        data-active-scheme={selectedScheme.id}
        data-scheme-panel-stable="true"
        data-gold-scheme-autoplay
      >
        <div className="bandhan-journey__sticky">
          <div className="bandhan-journey__media scheme-action-media" data-scheme-live>
            <ScrollScrubVideo
              poster={journeyPoster.src}
              webmSrc="/site/media/bandhan-coin-journey.webm"
              mp4Src="/site/media/bandhan-coin-journey.mp4"
              scrubSrc="/site/media/bandhan-coin-journey.mp4"
              managedSrc={journeyVideo.src}
              managedMimeType={journeyVideo.mimeType}
              label={journeyVideo.label || journeyPoster.alt}
              autoPlay
              playbackRate={1.2}
            />
            <small>{selectedScheme.name}: {selectedScheme.months} monthly steps, recorded against the official scheme schedule.</small>
          </div>
          <div className="bandhan-journey__copy scheme-action-copy" data-scheme-live>
          <p className="section-kicker">{selectedScheme.eyebrow}</p>
          <h2>{schemeText(journey.heading, 'A monthly rhythm backed by an official scheme record.')}</h2>
          <p>{selectedScheme.summary}</p>
          <ol className="bandhan-months" aria-label={`${selectedScheme.months}-month ${selectedScheme.name} contribution journey`}>
            {Array.from({ length: selectedScheme.months }, (_, index) => (
              <li key={index}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <p>{index === 0 ? 'Choose and begin' : index === selectedScheme.months - 1 ? 'Complete the schedule' : 'Continue monthly'}</p>
              </li>
            ))}
          </ol>
          <ol className="bandhan-journey__steps" aria-label={`How ${selectedScheme.name} works`}>
            {[
              'Choose the scheme and fixed monthly installment with Sunaar.',
              'Continue monthly using a supported payment mode.',
              'Keep every official receipt and scheme-book entry.',
              'Use the eligible scheme value toward jewellery under current terms.'
            ].map((step, index) => (
              <li key={step}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <p>{step}</p>
              </li>
            ))}
          </ol>
            <p className="bandhan-journey__confirmation"><Check size={16} /> {selectedScheme.amountNote}</p>
          </div>
        </div>
      </section>

      <section id="scheme-planner" className="bandhan-planner site-section" data-active-scheme={selectedScheme.id} data-scheme-panel-stable="true">
        <div className="bandhan-planner__intro" data-scheme-live>
          <p className="section-kicker">{schemeText(planner.eyebrow, 'Contribution planner')}</p>
          <h2>{schemeText(planner.heading, 'Plan the contribution. Confirm the benefit separately.')}</h2>
          <p>For {selectedScheme.name}, enter a proposed fixed monthly installment. The calculator multiplies it by {selectedScheme.months} only; it does not estimate any scheme benefit.</p>
        </div>
        <div className="bandhan-planner__tool" data-scheme-live>
          <div className="bandhan-planner__scheme">
            <span>Selected scheme</span>
            <strong>{selectedScheme.name}</strong>
          </div>
          <label htmlFor="bandhan-monthly-contribution">Proposed fixed monthly installment</label>
          <output className="bandhan-planner__monthly" htmlFor="bandhan-monthly-contribution">
            {formatGoldSchemeAmount(monthlyContribution)}
          </output>
          <div className="bandhan-planner__amount-control">
            <button
              type="button"
              aria-label="Reduce monthly installment by Rs.1,000"
              onClick={() => setMonthlyContribution((value) => normalizeGoldSchemeContribution(value - 1_000))}
            >
              <Minus size={18} />
            </button>
            <input
              id="bandhan-monthly-contribution"
              type="number"
              min="1000"
              step="1000"
              inputMode="numeric"
              value={monthlyContribution}
              aria-valuetext={`${formatGoldSchemeAmount(monthlyContribution)} per month`}
              onChange={(event) => setMonthlyContribution(normalizeGoldSchemeContribution(Number(event.currentTarget.value)))}
            />
            <button
              type="button"
              aria-label="Increase monthly installment by Rs.1,000"
              onClick={() => setMonthlyContribution((value) => normalizeGoldSchemeContribution(value + 1_000))}
            >
              <Plus size={18} />
            </button>
          </div>
          <p className="bandhan-planner__amount-note">{selectedScheme.amountNote}</p>
          <div className="bandhan-planner__result" aria-live="polite">
            <span>{selectedScheme.months}-month contribution total</span>
            <strong>{formatGoldSchemeAmount(animatedTotal)}</strong>
            <p>{formatGoldSchemeAmount(monthlyContribution)} x {selectedScheme.months} months</p>
          </div>
          <p className="bandhan-planner__notice">
            <ShieldCheck size={15} aria-hidden="true" />
            {schemeText(planner.redemptionNote, GOLD_SCHEME_REDEMPTION_NOTE)}
          </p>
          <button type="button" className="button-primary" onClick={() => openChat(`${selectedScheme.name} me ${formatGoldSchemeAmount(monthlyContribution)} monthly installment ki current terms confirm karni hain`)}>
            Confirm this option <ArrowRight size={16} />
          </button>
        </div>
      </section>

      <section className="bandhan-scheme-benefit" data-active-scheme={selectedScheme.id} data-scheme-panel-stable="true" data-gold-scheme-autoplay>
        <div className="bandhan-scheme-benefit__sticky">
          <div className="bandhan-scheme-benefit__media" data-scheme-live>
            <ScrollScrubVideo
              poster={benefitsPoster.src}
              webmSrc="/site/media/bandhan-redemption-loop.webm"
              mp4Src="/site/media/bandhan-redemption-loop.mp4"
              scrubSrc="/site/media/bandhan-redemption-scrub.mp4"
              managedSrc={benefitsVideo.src}
              managedMimeType={benefitsVideo.mimeType}
              label={benefitsVideo.label || benefitsPoster.alt}
              autoPlay
              playbackRate={1.2}
            />
          </div>
          <div className="bandhan-scheme-benefit__copy" data-scheme-live>
          <p className="section-kicker">{selectedScheme.name} at a glance</p>
          <h2>{schemeText(benefits.heading, 'Know the schedule before you commit.')}</h2>
          <p>{selectedScheme.benefit}</p>
          <dl>
            {selectedScheme.highlights.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className="bandhan-scheme-benefit__offer">
            <BadgePercent size={18} aria-hidden="true" />
            Both supplied scheme books mention 0% making charges on eligible 22KT gold jewellery and Flat 50% off on eligible diamond jewellery under applicable scheme terms.
          </p>
          {selectedScheme.id === 'swarnanidhi' ? (
            <aside className="bandhan-selected-benefit" aria-label="Selected SwarnaNidhi customer benefit">
              <Sparkles size={18} aria-hidden="true" />
              <div>
                <strong>Selected-customer stop-payment benefit</strong>
                <p>Selected eligible SwarnaNidhi customers may receive this benefit. Selection status, the effective installment and current conditions require written Sunaar confirmation; this website does not guarantee or calculate it.</p>
              </div>
            </aside>
          ) : null}
            <button type="button" className="button-outline-light" onClick={() => openChat(`${selectedScheme.name} ki written benefit schedule samjhani hai`)}>
              Confirm current benefits <MessageCircle size={16} />
            </button>
          </div>
        </div>
      </section>

      <section className="bandhan-payments site-section">
        <header data-reveal>
          <p className="section-kicker">{schemeText(payments.eyebrow, 'Ways to pay')}</p>
          <h2>{schemeText(payments.heading, 'Continue monthly through the app or at a showroom.')}</h2>
        </header>
        <div className="bandhan-payments__grid">
          <article data-reveal>
            <Smartphone size={24} aria-hidden="true" />
            <span>01</span>
            <h3>{schemeText(payments.appTitle, 'Sunaar mobile app')}</h3>
            <p>{schemeText(payments.appDescription, 'Use the official Sunaar app for the applicable monthly payment flow and keep the digital confirmation for your records.')}</p>
          </article>
          <article data-reveal>
            <Store size={24} aria-hidden="true" />
            <span>02</span>
            <h3>{schemeText(payments.showroomTitle, 'Sunaar showroom')}</h3>
            <p>{schemeText(payments.showroomDescription, 'The supplied scheme books list cash, card, online payment, cheque and demand draft through the showroom. Outstation cheques are not accepted.')}</p>
          </article>
        </div>
      </section>

      <section className="bandhan-transparency" aria-label="Important scheme information">
        <article data-reveal>
          <ShieldCheck size={21} aria-hidden="true" />
          <h3>{schemeText(transparency.valueTitle, 'Jewellery value, not cash')}</h3>
          <p>{schemeText(transparency.valueDescription, 'The scheme books describe installments as an advance toward jewellery. Refund, transfer and closure conditions depend on the selected scheme.')}</p>
        </article>
        <article data-reveal>
          <BadgePercent size={21} aria-hidden="true" />
          <h3>{schemeText(transparency.makingTitle, 'Benefits follow written terms')}</h3>
          <p>{schemeText(transparency.makingDescription, 'Benefit eligibility depends on the selected scheme, completed tenure, eligible jewellery and current written terms.')}</p>
        </article>
        <article data-reveal>
          <Check size={21} aria-hidden="true" />
          <h3>{schemeText(transparency.structureTitle, 'Purchase-day gold rate')}</h3>
          <p>{schemeText(transparency.structureDescription, 'The prevailing Sunaar gold rate on the jewellery purchase date is used for the invoice.')}</p>
        </article>
        <article data-reveal>
          <Store size={21} aria-hidden="true" />
          <h3>{schemeText(transparency.enrolmentTitle, 'Official record for every payment')}</h3>
          <p>{schemeText(transparency.enrolmentDescription, 'Keep the customer book updated or collect a computerised receipt from the showroom for every installment.')}</p>
        </article>
        <article data-reveal>
          <CalendarDays size={21} aria-hidden="true" />
          <h3>{schemeText(transparency.disciplineTitle, 'Missed-payment terms matter')}</h3>
          <p>{schemeText(transparency.disciplineDescription, 'The supplied terms say that failing to pay more than three monthly installments may suspend the account. Confirm how this applies to your selected scheme.')}</p>
        </article>
        <article data-reveal>
          <WalletCards size={21} aria-hidden="true" />
          <h3>{schemeText(transparency.closureTitle, 'Premature closure is jewellery-led')}</h3>
          <p>{schemeText(transparency.closureDescription, 'The supplied books allow accumulated installments to be used toward jewellery without the scheme discount on premature closure; they do not promise a cash payout.')}</p>
        </article>
        <article data-reveal>
          <ShieldCheck size={21} aria-hidden="true" />
          <h3>{schemeText(transparency.bookTitle, 'Bring the original customer book')}</h3>
          <p>{schemeText(transparency.bookDescription, 'The original scheme book and payment records are required for redemption. The Bandhan passbook also lists a Rs.200 returned-cheque charge.')}</p>
        </article>
        <article data-reveal>
          <Check size={21} aria-hidden="true" />
          <h3>{schemeText(transparency.confirmationTitle, 'Confirm before you begin')}</h3>
          <p>{schemeText(transparency.confirmationDescription, 'Identity documents, bank details, installment amount, current benefit schedule and redemption terms are confirmed during enrolment.')}</p>
        </article>
      </section>

      <section className="bandhan-faq site-section">
        <header data-reveal>
          <p className="section-kicker">Questions, answered clearly</p>
          <h2>Understand the scheme before you decide.</h2>
        </header>
        <div className="bandhan-faq__list">
          {faqs.map((faq, index) => (
            <details key={faq.question} data-reveal>
              <summary>
                <span>{String(index + 1).padStart(2, '0')}</span>
                {faq.question}
                <ArrowRight size={18} aria-hidden="true" />
              </summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="page-form-band bandhan-enquiry">
        <div className="bandhan-enquiry__direct" data-reveal>
          <p className="section-kicker">Current details, personally confirmed</p>
          <h2>Ask before you enrol.</h2>
          <p>Share your city, selected scheme and proposed monthly installment. Sunaar will confirm the current written terms and enrolment documents.</p>
          <div className="bandhan-enquiry__actions">
            <a className="button-outline-light" href={whatsappHref} target="_blank" rel="noreferrer">
              {schemeText(enquiry.whatsappCta, 'WhatsApp Sunaar')} <ArrowUpRight size={16} />
            </a>
            <button type="button" className="button-outline-light" onClick={() => openChat(schemeEnquiryPrompt)}>
              {schemeText(enquiry.chatCta, 'Chat with Sunaar')} <MessageCircle size={16} />
            </button>
          </div>
        </div>
        <EnquiryForm
          defaultInterest={`${selectedScheme.name} Gold Purchase Scheme`}
          title={schemeText(enquiry.title, 'Speak with the scheme team')}
          intro={schemeText(enquiry.introduction, 'Share your city and callback details. This website does not complete enrolment.')}
        />
      </section>
    </div>
  );
}

const loyaltyTiers = [
  ['Bronze', '0 – 4.99 Lacs'],
  ['Silver', '5 Lacs & above'],
  ['Gold', '15 Lacs & above'],
  ['Platinum', '25 Lacs & above']
] as const;

export function LoyaltyPage() {
  const { openChat } = useChatDock();
  const { content } = useSiteContext();
  const hero = useManagedPageHero('loyalty', {
    kicker: 'Sunaar loyalty program', title: 'Recognition that grows with every chapter.',
    body: 'Move from Bronze to Platinum under the current official earning and validity terms.',
    image: { src: '/site/images/editorial-hero.webp', width: 1672, height: 941, alt: 'Sunaar jewellery editorial' },
    imagePosition: 'center'
  });
  const membership = record(content?.pages.loyalty?.sections.membership);
  const managedTiers = [
    ['Bronze', managedText(membership.bronze, loyaltyTiers[0][1])],
    ['Silver', managedText(membership.silver, loyaltyTiers[1][1])],
    ['Gold', managedText(membership.gold, loyaltyTiers[2][1])],
    ['Platinum', managedText(membership.platinum, loyaltyTiers[3][1])]
  ];
  if (!hero.isVisible) return <NotFoundPage />;
  return (
    <>
      <section className="loyalty-hero">
        <div data-text-reveal>
          <p className="section-kicker">{hero.kicker}</p>
          <span className="text-motion-line" aria-hidden="true" />
          <h1>{hero.title}</h1>
          <p>{hero.body}</p>
          <button type="button" className="button-light" onClick={() => openChat('Sunaar loyalty program kaise kaam karta hai?')}>
            Ask about membership <ArrowRight size={16} />
          </button>
        </div>
        <div className="loyalty-emblem" aria-hidden="true">
          <Gem />
          <span>S</span>
        </div>
      </section>

      <section className="site-section loyalty-table-section">
        <SectionHeading
          kicker={managedText(membership.eyebrow, 'Membership levels')}
          title={managedText(membership.heading, 'A clear path from Bronze to Platinum.')}
          body={managedText(membership.description, 'Spend thresholds are shown from the current official program. Exact earning by category is confirmed by Sunaar before purchase.')}
        />
        <div className="loyalty-tier-grid">
          {managedTiers.map(([tier, volume], index) => (
            <article key={tier} data-reveal>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <Gem />
              <h2>{tier}</h2>
              <p>{volume}</p>
            </article>
          ))}
        </div>
        <div className="loyalty-validity" data-reveal>
          <Check />
          <p>
            <strong>{managedText(membership.validity, 'Badges valid for 2 years. Points valid for 12 months under the current official program terms.')}</strong>
          </p>
          <Link to="/contact">
            Confirm current program details <ArrowRight size={14} />
          </Link>
        </div>
      </section>
    </>
  );
}

export function StoresPage() {
  const page = usePublishedPage('stores');
  if (page?.isVisible === false) return <NotFoundPage />;
  return <StoresSection />;
}

export function ContactPage() {
  const { data, content } = useSiteContext();
  const { openChat } = useChatDock();
  const hero = useManagedPageHero('contact', {
    kicker: 'Contact Sunaar', title: 'Tell us what you are looking for.',
    body: 'A collection, a service, an exchange question or the nearest showroom. Start wherever you are.',
    image: { src: '/site/images/showrooms-official.webp', width: 1800, height: 862, alt: 'Sunaar showroom network' },
    imagePosition: 'center'
  });
  const directContact = record(content?.pages.contact?.sections.directContact);
  const enquiry = record(content?.pages.contact?.sections.enquiry);
  const locations = record(content?.pages.contact?.sections.locations);
  const whatsappUrl = data?.whatsappUrl ?? 'https://wa.me/917028970289';
  const whatsappPhone = managedText(content?.businessFacts['contact.whatsapp']?.phone, '+91 70289 70289');
  if (!hero.isVisible) return <NotFoundPage />;
  return (
    <>
      <section className="contact-hero">
        <div data-reveal>
          <p className="section-kicker">{hero.kicker}</p>
          <span className="text-motion-line" aria-hidden="true" />
          <h1>{hero.title}</h1>
          <p>{hero.body}</p>
        </div>
        <div className="contact-direct" data-reveal>
          <a href={whatsappUrl} target="_blank" rel="noreferrer">
            <PhoneCall />
            <span>
              <small>{managedText(directContact.phoneLabel, 'Call or WhatsApp')}</small>
              <strong>{whatsappPhone}</strong>
            </span>
            <ArrowUpRight />
          </a>
          <button type="button" onClick={() => openChat()}>
            <MessageCircle />
            <span>
              <small>{managedText(directContact.botLabel, 'Multilingual help')}</small>
              <strong>{managedText(directContact.botTitle, 'Ask Sunaar Bot')}</strong>
            </span>
            <ArrowUpRight />
          </button>
        </div>
      </section>
      <section className="contact-form-layout">
        <EnquiryForm
          title={managedText(enquiry.title, 'Request a callback')}
          intro={managedText(enquiry.introduction, 'Share a few details and a Sunaar representative can contact you.')}
        />
        <div className="contact-showroom-list" data-reveal>
          <p className="section-kicker">{managedText(locations.eyebrow, 'Verified locations')}</p>
          <h2>{managedText(locations.heading, 'Seven places to meet Sunaar.')}</h2>
          {data?.showrooms.map((showroom) => (
            <Link key={showroom.id} to={storeRouteForId(showroom.id)}>
              <MapPin size={15} />
              <span>
                <strong>{showroom.city}</strong>
                <small>{showroom.address}</small>
              </span>
              <ArrowRight size={15} />
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

export function BlogPage() {
  const { content } = useSiteContext();
  const hero = useManagedPageHero('blog', {
    kicker: 'The Sunaar journal', title: 'Guidance, craft and the choices behind jewellery.',
    body: 'Explore selected stories from the official Sunaar journal.',
    image: { src: '/site/images/blog-01.webp', width: 900, height: 1241, alt: 'Traditional jewellery styling by Sunaar' },
    imagePosition: 'center'
  });
  const articles = record(content?.pages.blog?.sections.articles);
  const managedArticles = [record(articles.first), record(articles.second), record(articles.third)];
  if (!hero.isVisible) return <NotFoundPage />;
  return (
    <>
      <section className="journal-hero" data-text-reveal>
        <p className="section-kicker">{hero.kicker}</p>
        <span className="text-motion-line" aria-hidden="true" />
        <h1>{hero.title}</h1>
        <p>{hero.body}</p>
      </section>
      <section className="site-section blog-index">
        {blogStories.slice(0, 3).map((story, index) => {
          const article = managedArticles[index] ?? {};
          const image = managedImage(article.media, content, story.image);
          const href = story.href;
          return <Link key={`${href}-${index}`} to={href} data-reveal>
            <div>
              <DeferredImage
                src={image.src}
                width={image.width}
                height={image.height}
                alt={image.alt}
                style={focalPointStyle(image)}
                rootMargin={index === 0 ? '1200px 0px' : '700px 0px'}
              />
            </div>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <p className="section-kicker">Sunaar journal</p>
            <h2>{managedText(article.title, story.title)}</h2>
            <p>{managedText(article.excerpt, story.excerpt)}</p>
            <strong>
              Read article <ArrowUpRight size={15} />
            </strong>
          </Link>;
        })}
      </section>
    </>
  );
}

export function BlogArticlePage() {
  const { slug } = useParams();
  const article = blogArticleBySlug(slug);
  if (!article) return <NotFoundPage />;

  return (
    <article className="legal-page">
      <header data-text-reveal>
        <p className="section-kicker">{article.kicker}</p>
        <span className="text-motion-line" aria-hidden="true" />
        <h1>{article.title}</h1>
        <p>{article.introduction}</p>
      </header>
      <div className="legal-summary">
        <DeferredImage
          src={article.image.src}
          width={article.image.width}
          height={article.image.height}
          alt={article.image.alt}
          style={{ ...focalPointStyle(article.image), width: '100%', height: 'auto' }}
          rootMargin="900px 0px"
        />
        {article.sections.map((section) => (
          <section key={section.title} data-reveal>
            <h2>{section.title}</h2>
            {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            {section.checks ? (
              <ul>
                {section.checks.map((check) => (
                  <li key={check}>
                    <ShieldCheck size={16} />
                    <span>{check}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
        <Link to={article.cta.href}>
          {article.cta.label} <ArrowRight size={15} />
        </Link>
        <p><Link to="/blog">Return to the Sunaar journal</Link></p>
      </div>
    </article>
  );
}

const legalContent = {
  privacy: {
    title: 'Privacy Policy',
    intro: 'How the current Sunaar website collects, uses and protects information shared through public enquiries.',
    notice:
      'This local policy applies to the current Sunaar website and its showroom-first enquiry experience.',
    points: [
      'When you submit an enquiry or callback request, Sunaar may collect the details you provide, such as your name, phone number, city and jewellery interest.',
      'Submitted information may be used to answer your request, arrange support and maintain the related customer-service record.',
      'Promotional communication is tied to customer choice and applicable consent. You may ask Sunaar to stop such communication.',
      'Sunaar does not sell or rent personal information. Information may be shared with trusted service providers where needed to operate the service, or with authorities where required by law.',
      'Reasonable safeguards are used to protect personal information, although no internet or storage system can be guaranteed to be completely secure.',
      'You may contact Sunaar to request an update or deletion of personal data, subject to applicable legal and record-keeping requirements.',
      'This policy may be updated as the website and applicable requirements change. The version published on this route is the current website version.'
    ]
  },
  terms: {
    title: 'Terms of Use',
    intro: 'The conditions governing use of the current Sunaar public website, its content and enquiry tools.',
    notice:
      'This website is a catalogue, guidance and showroom-enquiry experience. No website message by itself creates a confirmed purchase.',
    points: [
      'You may use the website only for lawful purposes and must not misuse its forms, chat, media or technical systems.',
      'Jewellery imagery and descriptions are for guidance. Availability, purity, weight, size, certification, offers and final price are confirmed for the exact item at a Sunaar showroom.',
      'Gold rates, offers and other time-sensitive information may change. A public website response is not a substitute for the final showroom invoice or written scheme terms.',
      'Sunaar names, logos, imagery, product designs, text and graphics are protected content and may not be copied or distributed without permission.',
      'Maps, WhatsApp and verified social links are third-party services with their own availability and policies.',
      'The website may be updated, interrupted or corrected when necessary. Continued use after a published update means the latest terms apply.',
      'Use of the website remains subject to applicable laws in India. Questions about these terms can be sent through the local contact route.'
    ]
  }
};

export function LegalPage() {
  const location = useLocation();
  const content = location.pathname.includes('privacy') ? legalContent.privacy : legalContent.terms;
  return (
    <section className="legal-page">
      <header data-text-reveal>
        <p className="section-kicker">Sunaar legal</p>
        <span className="text-motion-line" aria-hidden="true" />
        <h1>{content.title}</h1>
        <p>{content.intro}</p>
      </header>
      <div className="legal-summary">
        <p>{content.notice}</p>
        <ul>
          {content.points.map((point) => (
            <li key={point}>
              <ShieldCheck size={16} />
              <span>{point}</span>
            </li>
          ))}
        </ul>
        <Link to="/contact">
          Contact Sunaar about {content.title.toLowerCase()} <ArrowRight size={15} />
        </Link>
      </div>
    </section>
  );
}

export function NotFoundPage() {
  return (
    <section className="not-found-page" data-text-reveal>
      <span>404</span>
      <p className="section-kicker">This path has gone off-setting</p>
      <span className="text-motion-line" aria-hidden="true" />
      <h1>The page you are looking for is not in this collection.</h1>
      <div>
        <Link className="button-primary" to="/">
          Return home <ArrowRight size={16} />
        </Link>
        <Link className="button-secondary" to="/collections">
          Browse collections
        </Link>
      </div>
    </section>
  );
}
