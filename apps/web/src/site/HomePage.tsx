import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Gem, MapPin, MessageCircle, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useChatDock } from './ChatDockContext';
import { DeferredImage } from './DeferredImage';
import { GoldAssemblyFeature } from './GoldAssemblyFeature';
import { FlowJewelleryFeature } from './FlowJewelleryFeature';
import { EnquiryForm, JewelleryGallery, SectionHeading, StoreFinder } from './SiteComponents';
import { TestimonialsSection } from './TestimonialsSection';
import {
  focalPointStyle,
  resolvePublishedImage,
  usePublishedBusinessFact,
  usePublishedCollections,
  useSiteContext,
  type PublishedMediaReference,
  type PublishedSiteSnapshot
} from './SiteContext';
import { blogStories, collections, featuredPieces, publicPromises, services } from './siteData';

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function text(value: unknown, fallback: string) {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function amount(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function publishedImage(
  value: unknown,
  content: PublishedSiteSnapshot | null,
  fallback: { src: string; width: number; height: number; alt: string; focalX?: number; focalY?: number }
) {
  const candidate = record(value);
  if (!content || (!candidate.assetId && !candidate.src)) return fallback;
  return resolvePublishedImage({
    assetId: typeof candidate.assetId === 'string' ? candidate.assetId : null,
    src: typeof candidate.src === 'string' ? candidate.src : null,
    alt: text(candidate.alt, fallback.alt),
    width: typeof candidate.width === 'number' ? candidate.width : null,
    height: typeof candidate.height === 'number' ? candidate.height : null,
    focalX: amount(candidate.focalX, fallback.focalX ?? 0.5),
    focalY: amount(candidate.focalY, fallback.focalY ?? 0.5),
    focalMobileX: typeof candidate.focalMobileX === 'number' ? candidate.focalMobileX : undefined,
    focalMobileY: typeof candidate.focalMobileY === 'number' ? candidate.focalMobileY : undefined
  } satisfies PublishedMediaReference, content);
}

function publishedAssetSource(value: unknown, content: PublishedSiteSnapshot | null, fallbackSrc: string) {
  const candidate = record(value);
  const asset = content && typeof candidate.assetId === 'string' ? content.media[candidate.assetId] : null;
  return {
    src: asset?.url ?? (typeof candidate.src === 'string' ? candidate.src : fallbackSrc),
    mimeType: asset?.mimeType ?? null,
    label: text(candidate.alt, '')
  };
}

export default function HomePage() {
  const { openChat } = useChatDock();
  const { content } = useSiteContext();
  const activeCollections = usePublishedCollections(collections);
  const zeroMakingFact = usePublishedBusinessFact('offer.zero_making');
  const diamondOfferFact = usePublishedBusinessFact('offer.diamond_value');
  const homeSections = content?.pages.home?.sections ?? {};
  const heroSection = record(homeSections.hero);
  const zeroMakingSection = record(homeSections.zeroMaking);
  const diamondOfferSection = record(homeSections.diamondOffer);
  const collectionIntro = record(homeSections.collectionIntro);
  const diamondStory = record(homeSections.diamondStory);
  const flagshipStory = record(homeSections.flagshipStory);
  const featuredIntro = record(homeSections.featuredIntro);
  const antiqueStory = record(homeSections.antiqueStory);
  const servicesStory = record(homeSections.servicesStory);
  const showroomStory = record(homeSections.showroomStory);
  const schemeStory = record(homeSections.schemeStory);
  const loyaltyStory = record(homeSections.loyaltyStory);
  const brandStory = record(homeSections.brandStory);
  const testimonialsIntro = record(homeSections.testimonials);
  const journalIntro = record(homeSections.journalIntro);
  const sharedPromiseContent = record(content?.pages.promises?.sections.promises);
  const sharedServiceContent = record(content?.pages.services?.sections.serviceIndex);
  const sharedArticleContent = record(content?.pages.blog?.sections.articles);
  const heroCtaPrimary = record(heroSection.primaryCta);
  const heroCtaSecondary = record(heroSection.secondaryCta);
  const heroHeading = text(heroSection.heading, 'Sunaar The Jeweller');
  const [heroLead, ...heroTailParts] = heroHeading.split(/\s+/);
  const heroTail = heroTailParts.join(' ') || 'The Jeweller';
  const savingAmount = amount(zeroMakingSection.comparisonAmount, 12_000);
  const zeroMakingPercentage = amount(zeroMakingFact?.amount, 0);
  const diamondPercentage = amount(diamondOfferFact?.amount, amount(diamondOfferSection.percentage, 50));
  const heroImage = publishedImage(heroSection.media, content, {
    src: '/site/images/editorial-hero.webp', width: 1672, height: 941,
    alt: 'Luxury Indian jewellery editorial created for the Sunaar website', focalX: 0.68, focalY: 0.36
  });
  const diamondImage = publishedImage(diamondOfferSection.media, content, {
    src: '/site/images/diamond-editorial-official.webp', width: 1400, height: 1751,
    alt: 'Sunaar models wearing diamond jewellery', focalX: 0.5, focalY: 0.28
  });
  const diamondStoryImage = publishedImage(diamondStory.media, content, {
    src: '/site/images/diamond-03.webp', width: 697, height: 840,
    alt: 'Diamond rings and bracelet from the authentic Sunaar Diamond Love collection', focalX: 0.5, focalY: 0.5
  });
  const flagshipImage = publishedImage(flagshipStory.media, content, {
    src: '/site/images/editorial-flagship.webp', width: 1536, height: 1024,
    alt: 'Editorial jewellery moment created for the Sunaar brand story', focalX: 0.5, focalY: 0.5
  });
  const antiquePoster = publishedImage(antiqueStory.poster, content, {
    src: '/site/images/antique-dressing-start-v2.webp', width: 1536, height: 1024,
    alt: 'Editorial antique jewellery dressing sequence', focalX: 0.5, focalY: 0.5
  });
  const antiqueVideo = publishedAssetSource(antiqueStory.video, content, '/site/media/antique-necklace-scroll.mp4');
  const servicesStoryImage = publishedImage(servicesStory.media, content, {
    src: '/site/images/editorial-craft.webp', width: 1536, height: 1024,
    alt: 'Editorial image of fine jewellery craftsmanship created for the Sunaar story', focalX: 0.5, focalY: 0.5
  });
  const showroomStoryImage = publishedImage(showroomStory.media, content, {
    src: '/site/images/showrooms-official.webp', width: 1800, height: 862,
    alt: 'Sunaar showroom network and team', focalX: 0.5, focalY: 0.5
  });
  const schemeStoryImage = publishedImage(schemeStory.media, content, {
    src: '/site/images/scheme-editorial-v2.webp', width: 1672, height: 941,
    alt: 'Text-free editorial gold planning visual created for Sunaar', focalX: 0.5, focalY: 0.5
  });
  const brandStoryImage = publishedImage(brandStory.media, content, {
    src: '/site/images/about-official.webp', width: 1600, height: 832,
    alt: 'Sunaar The Jeweller brand story', focalX: 0.5, focalY: 0.5
  });
  const activePromises = publicPromises.map((promise, index) => {
    const copy = record([
      sharedPromiseContent.first,
      sharedPromiseContent.second,
      sharedPromiseContent.third,
      sharedPromiseContent.fourth
    ][index]);
    return {
      ...promise,
      title: text(copy.title, promise.title),
      body: text(copy.description, promise.body)
    };
  });
  const activeServices = services.map((service, index) => {
    const copy = record([
      sharedServiceContent.first,
      sharedServiceContent.second,
      sharedServiceContent.third,
      sharedServiceContent.fourth
    ][index]);
    return {
      ...service,
      title: text(copy.title, service.title),
      body: text(copy.description, service.body),
      prompt: text(copy.prompt, service.prompt)
    };
  });
  const activeBlogStories = blogStories.map((story, index) => {
    const article = record([
      sharedArticleContent.first,
      sharedArticleContent.second,
      sharedArticleContent.third
    ][index]);
    return {
      ...story,
      title: text(article.title, story.title),
      excerpt: text(article.excerpt, story.excerpt),
      href: text(article.href, story.href),
      image: publishedImage(article.media, content, story.image)
    };
  });
  const activeFeaturedPieces = useMemo(
    () => content
      ? activeCollections.flatMap((collection) => collection.pieces.slice(0, 1)).slice(0, 6)
      : featuredPieces,
    [activeCollections, content]
  );
  const pageRef = useRef<HTMLDivElement>(null);
  const offerRef = useRef<HTMLElement>(null);
  const diamondOfferRef = useRef<HTMLElement>(null);
  const savingValueRef = useRef<HTMLSpanElement>(null);
  const storyRef = useRef<HTMLElement>(null);
  const diamondRef = useRef<HTMLElement>(null);
  const antiqueRef = useRef<HTMLElement>(null);
  const antiqueVideoRef = useRef<HTMLVideoElement>(null);

  useLayoutEffect(() => {
    const page = pageRef.current;
    const header = document.querySelector<HTMLElement>('.site-header');
    if (!page || !header) return;

    const syncHeaderHeight = () => {
      page.style.setProperty('--home-header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
    };

    syncHeaderHeight();
    const resizeObserver = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(syncHeaderHeight);
    resizeObserver?.observe(header);
    window.addEventListener('resize', syncHeaderHeight, { passive: true });

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', syncHeaderHeight);
    };
  }, []);

  useEffect(() => {
    const offerSection = offerRef.current;
    const diamondOfferSection = diamondOfferRef.current;
    const savingValue = savingValueRef.current;
    if (!offerSection && !diamondOfferSection) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      if (savingValue) savingValue.textContent = `Rs.${savingAmount.toLocaleString('en-IN')}+`;
      return;
    }
    const directMobileScrub = window.matchMedia('(max-width: 560px)').matches;

    let frame = 0;
    let queued = false;
    let lastFrameTime = 0;
    let openingProgress = 0;
    let diamondProgress = 0;

    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    const ease = (value: number) => {
      const normalized = clamp(value);
      return normalized * normalized * (3 - 2 * normalized);
    };
    const range = (value: number, start: number, end: number) => ease((value - start) / (end - start));
    const formatAmount = (value: number) => `Rs.${value.toLocaleString('en-IN')}+`;
    const sectionProgress = (section: HTMLElement) => {
      const sticky = section.firstElementChild as HTMLElement | null;
      const travel = Math.max(1, section.offsetHeight - (sticky?.offsetHeight ?? window.innerHeight));
      const stickyTop = sticky ? Number.parseFloat(window.getComputedStyle(sticky).top) || 0 : 0;
      return clamp((stickyTop - section.getBoundingClientRect().top) / travel);
    };

    const update = (timestamp: number) => {
      queued = false;
      const elapsed = lastFrameTime ? Math.min(64, timestamp - lastFrameTime) : 16;
      lastFrameTime = timestamp;
      const smoothing = 1 - Math.exp(-elapsed / 82);
      const openingTarget = offerSection ? sectionProgress(offerSection) : 0;
      const diamondTarget = diamondOfferSection ? sectionProgress(diamondOfferSection) : 0;
      openingProgress = directMobileScrub
        ? openingTarget
        : openingProgress + (openingTarget - openingProgress) * smoothing;
      diamondProgress = directMobileScrub
        ? diamondTarget
        : diamondProgress + (diamondTarget - diamondProgress) * smoothing;

      if (Math.abs(openingTarget - openingProgress) < 0.0003) openingProgress = openingTarget;
      if (Math.abs(diamondTarget - diamondProgress) < 0.0003) diamondProgress = diamondTarget;

      if (offerSection) {
        const heroOut = range(openingProgress, 0.03, 0.3);
        const field = range(openingProgress, 0.08, 0.34);
        const offerIn = range(openingProgress, 0.1, 0.36);
        const brand = range(openingProgress, 0.16, 0.42);
        const ring = range(openingProgress, 0.2, 0.5);
        const zero = range(openingProgress, 0.26, 0.55);
        const comparison = range(openingProgress, 0.42, 0.67);
        const strike = range(openingProgress, 0.52, 0.72);
        const saving = range(openingProgress, 0.6, 0.81);
        const detail = range(openingProgress, 0.69, 0.88);
        const terms = range(openingProgress, 0.77, 0.94);
        const marker = range(openingProgress, 0.7, 0.92);

        offerSection.style.setProperty('--opening-hero-opacity', (1 - heroOut).toFixed(4));
        offerSection.style.setProperty('--opening-hero-y', `${(-22 * heroOut).toFixed(2)}px`);
        offerSection.style.setProperty('--opening-field-opacity', field.toFixed(4));
        offerSection.style.setProperty('--opening-frame-opacity', range(openingProgress, 0.13, 0.4).toFixed(4));
        offerSection.style.setProperty('--opening-offer-opacity', offerIn.toFixed(4));
        offerSection.style.setProperty('--opening-offer-y', `${(34 * (1 - offerIn)).toFixed(2)}px`);
        offerSection.style.setProperty('--opening-brand-progress', brand.toFixed(4));
        offerSection.style.setProperty('--opening-ring-offset', (930 * (1 - ring)).toFixed(2));
        offerSection.style.setProperty('--opening-zero-progress', zero.toFixed(4));
        offerSection.style.setProperty('--opening-zero-scale', (0.72 + zero * 0.28).toFixed(4));
        offerSection.style.setProperty('--opening-compare-progress', comparison.toFixed(4));
        offerSection.style.setProperty('--opening-strike-progress', strike.toFixed(4));
        offerSection.style.setProperty('--opening-saving-progress', saving.toFixed(4));
        offerSection.style.setProperty('--opening-detail-progress', detail.toFixed(4));
        offerSection.style.setProperty('--opening-terms-progress', terms.toFixed(4));
        offerSection.style.setProperty('--opening-marker-progress', marker.toFixed(4));
        offerSection.style.setProperty('--opening-marker-scale', (0.72 + marker * 0.28).toFixed(4));
        offerSection.style.setProperty('--opening-image-scale', (1.025 - openingProgress * 0.025).toFixed(4));
        offerSection.style.setProperty('--opening-image-x', `${(0.7 - openingProgress * 0.7).toFixed(3)}%`);
        offerSection.dataset.openingPhase = openingProgress < 0.08
          ? 'hero'
          : openingProgress < 0.34
            ? 'transition'
            : 'offer';

        const animatedAmount = Math.round((savingAmount * saving) / 50) * 50;
        if (savingValue) savingValue.textContent = formatAmount(animatedAmount);
      }

      if (diamondOfferSection) {
        const image = range(diamondProgress, 0.02, 0.63);
        const kicker = range(diamondProgress, 0.08, 0.28);
        const value = range(diamondProgress, 0.17, 0.48);
        const heading = range(diamondProgress, 0.36, 0.62);
        const line = range(diamondProgress, 0.48, 0.7);
        const action = range(diamondProgress, 0.59, 0.8);
        const terms = range(diamondProgress, 0.68, 0.88);
        const index = range(diamondProgress, 0.12, 0.34);

        diamondOfferSection.style.setProperty('--diamond-image-opacity', (0.28 + image * 0.56).toFixed(4));
        diamondOfferSection.style.setProperty('--diamond-image-x', `${(58 * (1 - image)).toFixed(2)}px`);
        diamondOfferSection.style.setProperty('--diamond-image-scale', (1.065 - image * 0.065).toFixed(4));
        diamondOfferSection.style.setProperty('--diamond-kicker-opacity', kicker.toFixed(4));
        diamondOfferSection.style.setProperty('--diamond-kicker-y', `${(18 * (1 - kicker)).toFixed(2)}px`);
        diamondOfferSection.style.setProperty('--diamond-value-opacity', value.toFixed(4));
        diamondOfferSection.style.setProperty('--diamond-value-x', `${(-26 * (1 - value)).toFixed(2)}px`);
        diamondOfferSection.style.setProperty('--diamond-value-scale', (0.9 + value * 0.1).toFixed(4));
        diamondOfferSection.style.setProperty('--diamond-heading-opacity', heading.toFixed(4));
        diamondOfferSection.style.setProperty('--diamond-heading-y', `${(22 * (1 - heading)).toFixed(2)}px`);
        diamondOfferSection.style.setProperty('--diamond-line-opacity', line.toFixed(4));
        diamondOfferSection.style.setProperty('--diamond-line-y', `${(18 * (1 - line)).toFixed(2)}px`);
        diamondOfferSection.style.setProperty('--diamond-action-opacity', action.toFixed(4));
        diamondOfferSection.style.setProperty('--diamond-action-y', `${(16 * (1 - action)).toFixed(2)}px`);
        diamondOfferSection.style.setProperty('--diamond-terms-opacity', terms.toFixed(4));
        diamondOfferSection.style.setProperty('--diamond-terms-y', `${(12 * (1 - terms)).toFixed(2)}px`);
        diamondOfferSection.style.setProperty('--diamond-index-opacity', index.toFixed(4));
        diamondOfferSection.dataset.scrollPhase = diamondProgress < 0.08
          ? 'arrival'
          : diamondProgress < 0.9
            ? 'reveal'
            : 'complete';
      }

      if (
        (Math.abs(openingTarget - openingProgress) >= 0.0003 ||
          Math.abs(diamondTarget - diamondProgress) >= 0.0003) &&
        !queued
      ) {
        queued = true;
        frame = window.requestAnimationFrame(update);
      }
    };

    const requestUpdate = () => {
      if (queued) return;
      queued = true;
      frame = window.requestAnimationFrame(update);
    };

    requestUpdate();
    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', requestUpdate);
      window.removeEventListener('resize', requestUpdate);
    };
  }, [savingAmount]);

  useEffect(() => {
    const flagshipSection = storyRef.current;
    const diamondSection = diamondRef.current;
    const antiqueSection = antiqueRef.current;
    const antiqueVideo = antiqueVideoRef.current;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if ((!flagshipSection && !diamondSection && !antiqueSection) || reducedMotion) {
      if (antiqueSection) antiqueSection.dataset.antiqueStep = 'complete';
      return;
    }
    const directMobileScrub = window.matchMedia('(max-width: 560px)').matches;

    let frame = 0;
    let queued = false;
    let lastStoryStep = '';
    let lastAntiqueStep = '';
    let antiqueTargetProgress = 0;
    let antiqueRenderedProgress = 0;
    let lastFrameTime = 0;
    let antiqueMediaRequested = false;
    let antiqueMediaObserver: IntersectionObserver | undefined;

    const requestAntiqueMedia = () => {
      if (!antiqueVideo || antiqueMediaRequested) return;
      antiqueMediaRequested = true;
      antiqueVideo.dataset.mediaState = 'loading';
      antiqueVideo.preload = 'auto';
      antiqueVideo.load();
    };

    const markAntiqueMediaReady = () => {
      if (antiqueVideo) antiqueVideo.dataset.mediaState = 'ready';
    };

    if (antiqueSection && antiqueVideo) {
      antiqueVideo.dataset.mediaState = 'waiting';
      if ('IntersectionObserver' in window) {
        antiqueMediaObserver = new IntersectionObserver(
          (entries) => {
            if (!entries.some((entry) => entry.isIntersecting)) return;
            requestAntiqueMedia();
            antiqueMediaObserver?.disconnect();
          },
          { rootMargin: '900px 0px', threshold: 0 }
        );
        antiqueMediaObserver.observe(antiqueSection);
      } else {
        requestAntiqueMedia();
      }
    }

    const sectionProgress = (section: HTMLElement) => {
      const bounds = section.getBoundingClientRect();
      const sticky = section.firstElementChild as HTMLElement | null;
      const stickyTop = sticky ? Number.parseFloat(window.getComputedStyle(sticky).top) || 0 : 0;
      const stickyHeight = sticky?.offsetHeight || window.innerHeight;
      const travel = Math.max(1, section.offsetHeight - stickyHeight);
      return Math.min(1, Math.max(0, (stickyTop - bounds.top) / travel));
    };

    const update = (timestamp: number) => {
      queued = false;
      const elapsed = lastFrameTime ? Math.min(64, timestamp - lastFrameTime) : 16;
      lastFrameTime = timestamp;

      if (flagshipSection) {
        const progress = sectionProgress(flagshipSection);
        const step = progress < 0.34 ? 'one' : progress < 0.67 ? 'two' : 'three';
        flagshipSection.style.setProperty('--story-progress', progress.toFixed(3));
        flagshipSection.style.setProperty('--story-y', `${(progress * -18).toFixed(2)}px`);
        flagshipSection.style.setProperty('--story-scale', (1.03 + progress * 0.035).toFixed(4));
        flagshipSection.style.setProperty('--story-width', `${(progress * 100).toFixed(1)}%`);
        if (step !== lastStoryStep) {
          flagshipSection.dataset.storyStep = step;
          lastStoryStep = step;
        }
      }

      if (diamondSection) {
        const progress = sectionProgress(diamondSection);
        diamondSection.style.setProperty('--diamond-scale', (1.14 - progress * 0.14).toFixed(4));
        diamondSection.style.setProperty('--diamond-y', `${((1 - progress) * 28).toFixed(2)}px`);
        diamondSection.style.setProperty('--diamond-progress', progress.toFixed(3));
        diamondSection.dataset.motionPhase = progress < 0.52 ? 'detail' : 'whole';
      }

      if (antiqueSection) {
        const antiqueBounds = antiqueSection.getBoundingClientRect();
        if (
          !antiqueMediaRequested &&
          antiqueBounds.top < window.innerHeight + 900 &&
          antiqueBounds.bottom > -900
        ) {
          requestAntiqueMedia();
          antiqueMediaObserver?.disconnect();
        }
        antiqueTargetProgress = sectionProgress(antiqueSection);
        const easing = 1 - Math.exp(-elapsed / 210);
        antiqueRenderedProgress = directMobileScrub
          ? antiqueTargetProgress
          : antiqueRenderedProgress + (antiqueTargetProgress - antiqueRenderedProgress) * easing;
        if (Math.abs(antiqueTargetProgress - antiqueRenderedProgress) < 0.0003) {
          antiqueRenderedProgress = antiqueTargetProgress;
        }
        const progress = antiqueRenderedProgress;
        const step = progress < 0.34 ? 'lift' : progress < 0.7 ? 'settle' : 'complete';
        antiqueSection.style.setProperty('--antique-progress', progress.toFixed(3));
        if (antiqueVideo && Number.isFinite(antiqueVideo.duration) && antiqueVideo.duration > 0) {
          const targetTime = Math.min(antiqueVideo.duration - 0.04, progress * antiqueVideo.duration);
          if (Math.abs(antiqueVideo.currentTime - targetTime) > 0.035) {
            antiqueVideo.currentTime = targetTime;
          }
        }
        if (step !== lastAntiqueStep) {
          antiqueSection.dataset.antiqueStep = step;
          lastAntiqueStep = step;
        }
      }

      if (antiqueSection && Math.abs(antiqueTargetProgress - antiqueRenderedProgress) >= 0.0003 && !queued) {
        queued = true;
        frame = window.requestAnimationFrame(update);
      }
    };

    const requestUpdate = () => {
      if (queued) return;
      queued = true;
      frame = window.requestAnimationFrame(update);
    };

    requestUpdate();
    antiqueVideo?.addEventListener('loadedmetadata', requestUpdate);
    antiqueVideo?.addEventListener('durationchange', requestUpdate);
    antiqueVideo?.addEventListener('canplay', markAntiqueMediaReady);
    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate);
    return () => {
      window.cancelAnimationFrame(frame);
      antiqueMediaObserver?.disconnect();
      antiqueVideo?.removeEventListener('loadedmetadata', requestUpdate);
      antiqueVideo?.removeEventListener('durationchange', requestUpdate);
      antiqueVideo?.removeEventListener('canplay', markAntiqueMediaReady);
      window.removeEventListener('scroll', requestUpdate);
      window.removeEventListener('resize', requestUpdate);
    };
  }, []);

  return (
    <div ref={pageRef} className="home-page-editorial">
      <section
        ref={offerRef}
        className="home-opening home-opening-scroll"
        data-opening-phase="hero"
        aria-labelledby="zero-making-heading"
      >
        <div className="home-hero home-opening-sticky">
          <img
            className="home-hero-image"
            src={heroImage.src}
            width={heroImage.width}
            height={heroImage.height}
            alt={heroImage.alt}
            style={focalPointStyle(heroImage)}
            loading="eager"
            decoding="async"
            {...{ fetchpriority: 'high' }}
          />
          <div className="home-hero-shade" aria-hidden="true" />
          <div className="zero-making-field" aria-hidden="true" />
          <div className="zero-making-frame" aria-hidden="true" />

          <div className="home-hero-copy">
            <p className="hero-overline">
              <ShieldCheck size={15} /> {text(heroSection.eyebrow, 'Hallmark and HUID guidance')}
            </p>
            <span className="text-motion-line" aria-hidden="true" />
            <h1>
              <span>{heroLead}</span>
              <em>{heroTail}</em>
            </h1>
            <div className="home-hero-details">
              <p>{text(heroSection.description, 'Fine gold, diamond and bridal jewellery, guided by verified value and a distinctly personal showroom experience.')}</p>
              <div className="hero-actions">
                <Link className="button-light" to={text(heroCtaPrimary.href, '/collections')}>
                  {text(heroCtaPrimary.label, 'Explore collections')} <ArrowRight size={17} />
                </Link>
                <Link className="button-outline-light" to={text(heroCtaSecondary.href, '/stores')}>
                  {text(heroCtaSecondary.label, 'Find a showroom')} <MapPin size={17} />
                </Link>
              </div>
            </div>
          </div>

          <div className="hero-offer-note">
            <strong>{zeroMakingPercentage}% making</strong>
            <span>Scroll once to reveal the Sunaar value difference.</span>
          </div>

          <div className="zero-making-offer">
            <div className="zero-making-copy">
              <header className="zero-making-brand">
                <span>Sunaar</span>
                <i aria-hidden="true" />
                <strong>The Jeweller</strong>
              </header>

              <div className="zero-making-lockup">
                <svg className="zero-making-ring" viewBox="0 0 320 320" aria-hidden="true">
                  <circle cx="160" cy="160" r="148" />
                </svg>
                <span className="zero-making-zero">{zeroMakingPercentage}</span>
                <span className="zero-making-percent">%</span>
                <h2 id="zero-making-heading">Making</h2>
              </div>

              <div className="zero-making-comparison">
                <span className="zero-making-comparison-label">Making charge comparison</span>
                <div className="zero-making-comparison-values">
                  <div className="zero-making-other">
                    <span>Another jeweller</span>
                    <strong>Rs.{savingAmount.toLocaleString('en-IN')}+</strong>
                  </div>
                  <div className="zero-making-sunaar">
                    <span>At Sunaar</span>
                    <strong>Rs.0</strong>
                  </div>
                  <i className="zero-making-strike" aria-hidden="true" />
                </div>
              </div>

              <div
                className="zero-making-saving"
                aria-label={`Save at least Rs.${savingAmount.toLocaleString('en-IN')} on 10 gram gold jewellery compared with another jeweller`}
              >
                <span>Save at least</span>
                <strong ref={savingValueRef} aria-hidden="true">Rs.0+</strong>
                <p>on <b>10g gold jewellery</b>, compared with another jeweller.</p>
              </div>

              <p className="zero-making-terms">
                {text(zeroMakingSection.terms, "Regular, non-custom gold jewellery under current offer terms. Other jewellers' making charges may vary.")}
              </p>
            </div>

            <div className="zero-making-marker" aria-hidden="true">
              0%<br />making
            </div>
          </div>

          <a
            href="#zero-making-offer"
            className="hero-scroll-cue"
            aria-label="Start the zero percent making offer"
            onClick={(event) => {
              event.preventDefault();
              const target = document.getElementById('zero-making-offer');
              const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
              target?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
              window.history.replaceState(null, '', '#zero-making-offer');
            }}
          >
            See the saving <ArrowDown size={15} />
          </a>
        </div>
        <span id="zero-making-offer" className="home-opening-offer-anchor" aria-hidden="true" />
        <div className="zero-making-reduced-summary">
          <p>{zeroMakingPercentage}% making</p>
          <h2>Save at least Rs.{savingAmount.toLocaleString('en-IN')} on 10g gold jewellery.</h2>
          <span>{text(zeroMakingSection.terms, "Regular, non-custom gold jewellery under current offer terms. Other jewellers' making charges may vary.")}</span>
        </div>
      </section>

      <section
        ref={diamondOfferRef}
        id="diamond-offer"
        className="diamond-offer-scroll-story"
        data-scroll-phase="arrival"
        aria-labelledby="diamond-offer-heading"
      >
        <div className="diamond-offer diamond-offer-section diamond-offer-scroll-sticky">
          <div className="diamond-offer-surface" aria-hidden="true" />
          <DeferredImage
            className="diamond-offer-image"
            src={diamondImage.src}
            width={diamondImage.width}
            height={diamondImage.height}
            alt={diamondImage.alt}
            style={focalPointStyle(diamondImage)}
            rootMargin="600px 0px"
          />
          <div className="diamond-offer-copy">
            <p className="diamond-offer-kicker"><Gem size={17} /> Sunaar diamond privilege</p>
            <div className="diamond-offer-value" aria-label={`Flat ${diamondPercentage} percent off`}>
              <strong>{diamondPercentage}</strong>
              <span><b>%</b> off</span>
            </div>
            <h2 id="diamond-offer-heading">{text(diamondOfferSection.heading, 'On Diamond Jewellery')}</h2>
            <p className="diamond-offer-line">{text(diamondOfferSection.description, 'A brighter reason to choose your next signature piece.')}</p>
            <Link className="diamond-offer-action" to="/collections/diamond-love">
              Explore Diamond Love <ArrowRight size={17} />
            </Link>
            <small>{text(diamondOfferSection.terms, `Flat ${diamondPercentage}% off under the current offer. Eligible item, diamond value and final terms are confirmed at the showroom.`)}</small>
          </div>
          <span className="diamond-offer-index" aria-hidden="true">02 / 02</span>
        </div>
      </section>

      <GoldAssemblyFeature />

      <FlowJewelleryFeature />

      <section id="promises" className="promise-band">
        {activePromises.map((promise) => {
          const Icon = promise.icon;
          return (
            <article key={promise.title} data-reveal>
              <Icon size={20} aria-hidden="true" />
              <div>
                <h2>{promise.title}</h2>
                <p>{promise.body}</p>
              </div>
            </article>
          );
        })}
      </section>

      <section className="site-section collections-section">
        <SectionHeading
          kicker={text(collectionIntro.eyebrow, 'The collection house')}
          title={text(collectionIntro.heading, 'Eight worlds. One unmistakable point of view.')}
          body={text(collectionIntro.description, 'From enamel-rich gold and bridal statements to diamonds designed for every day, explore authentic Sunaar collection imagery.')}
          action={{
            label: text(record(collectionIntro.cta).label, 'View all collections'),
            to: text(record(collectionIntro.cta).href, '/collections')
          }}
        />
        <div className="collection-mosaic">
          {activeCollections.map((collection, index) => (
            <Link
              key={collection.slug}
              className={`collection-tile collection-tile--${collection.heroMode ?? 'wide'} collection-tile--${collection.slug} tile-${index + 1}`}
              to={`/collections/${collection.slug}`}
              data-reveal
              data-collection-reveal-side={index % 2 === 0 ? 'left' : 'right'}
              data-collection-reveal-step={index % 3}
              data-interactive-tile
            >
              <DeferredImage
                src={collection.hero.src}
                width={collection.hero.width}
                height={collection.hero.height}
                alt={collection.hero.alt}
                style={focalPointStyle(collection.hero)}
                rootMargin="800px 0px"
              />
              <span className="collection-tile-shade" aria-hidden="true" />
              <span className="collection-tile-copy">
                <small>{collection.eyebrow}</small>
                <strong>{collection.title}</strong>
                <i>
                  Explore <ArrowUpRight size={14} />
                </i>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section ref={diamondRef} className="diamond-motion-story" data-motion-phase="detail" aria-label="Diamond jewellery detail story">
        <div className="diamond-motion-sticky">
          <div className="diamond-motion-copy">
            <p className="section-kicker">{text(diamondStory.eyebrow, 'Diamond Love / A closer look')}</p>
            <h2>{text(diamondStory.heading, 'First, the fire. Then, the whole piece.')}</h2>
            <p>{text(diamondStory.description, 'Scroll from the setting and stonework to the complete composition. Final design availability and price remain showroom-confirmed.')}</p>
            <Link to={text(record(diamondStory.cta).href, '/collections/diamond-love')}>
              {text(record(diamondStory.cta).label, 'Explore Diamond Love')} <ArrowRight size={16} />
            </Link>
          </div>
          <div className="diamond-motion-media">
            <span className="diamond-motion-index" aria-hidden="true" />
            <DeferredImage
              src={diamondStoryImage.src}
              width={diamondStoryImage.width}
              height={diamondStoryImage.height}
              alt={diamondStoryImage.alt}
              style={focalPointStyle(diamondStoryImage)}
              rootMargin="800px 0px"
            />
            <p>{text(diamondStory.caption, 'Authentic Sunaar collection imagery')}</p>
          </div>
          <div className="diamond-motion-progress" aria-hidden="true">
            <i />
          </div>
        </div>
      </section>

      <section ref={storyRef} className="flagship-story" data-story-step="one" aria-label="Sunaar editorial story">
        <div className="flagship-sticky">
          <div className="flagship-media">
            <DeferredImage
              src={flagshipImage.src}
              width={flagshipImage.width}
              height={flagshipImage.height}
              alt={flagshipImage.alt}
              style={focalPointStyle(flagshipImage)}
              rootMargin="800px 0px"
            />
          </div>
          <div className="flagship-copy">
            <div data-story-copy="one">
              <span>01</span>
              <p className="section-kicker">{text(record(flagshipStory.stepOne).eyebrow, 'The first look')}</p>
              <h2>{text(record(flagshipStory.stepOne).heading, 'Jewellery should feel like recognition.')}</h2>
              <p>{text(record(flagshipStory.stepOne).description, 'A silhouette, a finish, a detail that already feels personal before it is yours.')}</p>
            </div>
            <div data-story-copy="two">
              <span>02</span>
              <p className="section-kicker">{text(record(flagshipStory.stepTwo).eyebrow, 'The considered choice')}</p>
              <h2>{text(record(flagshipStory.stepTwo).heading, 'Ask more. Compare closely.')}</h2>
              <p>{text(record(flagshipStory.stepTwo).description, 'Purity, weight, setting, making and service all belong in one honest conversation.')}</p>
            </div>
            <div data-story-copy="three">
              <span>03</span>
              <p className="section-kicker">{text(record(flagshipStory.stepThree).eyebrow, 'The lasting relationship')}</p>
              <h2>{text(record(flagshipStory.stepThree).heading, 'Chosen in a showroom. Cared for beyond it.')}</h2>
              <p>{text(record(flagshipStory.stepThree).description, 'Visit support, jewellery care and a real team remain part of the Sunaar experience.')}</p>
            </div>
          </div>
          <div className="story-progress" aria-hidden="true">
            <i />
          </div>
        </div>
      </section>

      <section className="site-section featured-section">
        <SectionHeading
          kicker={text(featuredIntro.eyebrow, 'Featured jewellery')}
          title={text(featuredIntro.heading, 'A closer look at the house.')}
          body={text(featuredIntro.description, 'Authentic Sunaar collection imagery. Current design availability and the final quote are confirmed at the showroom.')}
        />
        <JewelleryGallery pieces={activeFeaturedPieces} heading="Featured Sunaar jewellery" />
      </section>

      <section
        ref={antiqueRef}
        className="antique-motion-story"
        data-antique-step="lift"
        aria-label="Antique jewellery editorial dressing story"
      >
        <div className="antique-motion-sticky">
          <div className="antique-motion-media">
            <DeferredImage
              className="antique-motion-poster"
              src={antiquePoster.src}
              width={antiquePoster.width}
              height={antiquePoster.height}
              alt=""
              style={focalPointStyle(antiquePoster)}
              rootMargin="900px 0px"
              aria-hidden="true"
            />
            <video
              ref={antiqueVideoRef}
              muted
              playsInline
              preload="none"
              aria-label={antiqueVideo.label || 'Editorial scroll animation of a woman putting on an antique gold and kundan necklace'}
            >
              <source src={antiqueVideo.src} type={antiqueVideo.mimeType ?? 'video/mp4'} />
            </video>
            <span className="antique-motion-shade" aria-hidden="true" />
          </div>
          <div className="antique-motion-copy">
            <div data-antique-copy="lift">
              <span>01</span>
              <p className="section-kicker">{text(record(antiqueStory.stepOne).eyebrow, 'Antique / The first lift')}</p>
              <h2>{text(record(antiqueStory.stepOne).heading, 'Presence begins before the clasp closes.')}</h2>
              <p>{text(record(antiqueStory.stepOne).description, 'Scroll into the moment where weight, craft and silhouette meet.')}</p>
            </div>
            <div data-antique-copy="settle">
              <span>02</span>
              <p className="section-kicker">{text(record(antiqueStory.stepTwo).eyebrow, 'Antique / Finding balance')}</p>
              <h2>{text(record(antiqueStory.stepTwo).heading, 'The necklace settles. The look takes shape.')}</h2>
              <p>{text(record(antiqueStory.stepTwo).description, 'Every layer changes how the piece sits, moves and frames the wearer.')}</p>
            </div>
            <div data-antique-copy="complete">
              <span>03</span>
              <p className="section-kicker">{text(record(antiqueStory.stepThree).eyebrow, 'Antique / The complete look')}</p>
              <h2>{text(record(antiqueStory.stepThree).heading, 'Then the jewellery becomes part of the person.')}</h2>
              <p>{text(record(antiqueStory.stepThree).description, "Explore Sunaar's traditional collections and confirm the exact piece in a showroom.")}</p>
              <Link to={text(record(antiqueStory.cta).href, '/collections/kundan-glory')}>
                {text(record(antiqueStory.cta).label, 'Explore Kundan Glory')} <ArrowRight size={16} />
              </Link>
            </div>
          </div>
          <p className="antique-editorial-note">{text(antiqueStory.note, 'Editorial visual. Product availability is showroom-confirmed.')}</p>
          <div className="antique-motion-progress" aria-hidden="true">
            <i />
          </div>
        </div>
      </section>

      <section className="services-story">
        <div className="services-story-media" data-reveal>
          <DeferredImage
            src={servicesStoryImage.src}
            width={servicesStoryImage.width}
            height={servicesStoryImage.height}
            alt={servicesStoryImage.alt}
            style={focalPointStyle(servicesStoryImage)}
            rootMargin="700px 0px"
          />
          <span>Editorial craftsmanship visual</span>
        </div>
        <div className="services-story-copy">
          <SectionHeading
            kicker={text(servicesStory.eyebrow, 'Services & care')}
            title={text(servicesStory.heading, 'The relationship continues after the selection.')}
            body={text(servicesStory.description, 'Bring your jewellery to a Sunaar showroom for an assessment before any care or alteration work begins.')}
            action={{ label: text(record(servicesStory.cta).label, 'Explore services'), to: text(record(servicesStory.cta).href, '/services') }}
          />
          <div className="service-list">
            {activeServices.map((service) => {
              const Icon = service.icon;
              return (
                <button key={service.title} type="button" onClick={() => openChat(service.prompt)} data-reveal>
                  <Icon size={20} />
                  <span>
                    <strong>{service.title}</strong>
                    <small>{service.body}</small>
                  </span>
                  <ArrowUpRight size={15} />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="showroom-story-section">
        <div className="showroom-story-image" data-reveal>
          <DeferredImage
            src={showroomStoryImage.src}
            width={showroomStoryImage.width}
            height={showroomStoryImage.height}
            alt={showroomStoryImage.alt}
            style={focalPointStyle(showroomStoryImage)}
            rootMargin="700px 0px"
          />
        </div>
        <div className="site-section showroom-finder-wrap">
          <SectionHeading
            kicker={text(showroomStory.eyebrow, 'Visit Sunaar')}
            title={text(showroomStory.heading, 'Six verified showrooms. One warm welcome.')}
            body={text(showroomStory.description, 'Choose Chandigarh, Manimajra, Delhi or Jaipur for a verified address, phone number and current timing.')}
            action={{ label: text(record(showroomStory.cta).label, 'All showroom details'), to: text(record(showroomStory.cta).href, '/stores') }}
          />
          <StoreFinder compact />
        </div>
      </section>

      <section className="program-band">
        <article className="scheme-story" data-reveal>
          <DeferredImage
            src={schemeStoryImage.src}
            width={schemeStoryImage.width}
            height={schemeStoryImage.height}
            alt={schemeStoryImage.alt}
            style={focalPointStyle(schemeStoryImage)}
            rootMargin="700px 0px"
          />
          <div>
            <p className="section-kicker">Sunaar Gold Purchase Schemes</p>
            <h2>{text(schemeStory.heading, 'A disciplined way to plan for gold.')}</h2>
            <p>{text(schemeStory.description, 'Compare Bandhan and SwarnaNidhi, then confirm current enrolment details directly with the Sunaar team.')}</p>
            <Link to={text(record(schemeStory.cta).href, '/gold-scheme')}>
              {text(record(schemeStory.cta).label, 'Compare both schemes')} <ArrowRight size={16} />
            </Link>
          </div>
        </article>
        <article className="loyalty-story" data-reveal>
          <Gem size={30} />
          <p className="section-kicker">{text(loyaltyStory.eyebrow, 'Sunaar loyalty')}</p>
          <h2>{text(loyaltyStory.heading, 'Recognition that grows with the relationship.')}</h2>
          <p>{text(loyaltyStory.description, 'Bronze to Platinum membership levels, with current earning and validity terms presented transparently.')}</p>
          <Link to={text(record(loyaltyStory.cta).href, '/loyalty')}>
            {text(record(loyaltyStory.cta).label, 'View loyalty program')} <ArrowRight size={16} />
          </Link>
        </article>
      </section>

      <section className="brand-story">
        <div className="brand-story-copy" data-reveal>
          <p className="section-kicker">{text(brandStory.eyebrow, 'The Sunaar point of view')}</p>
          <h2>{text(brandStory.heading, 'Purity, pricing integrity and partnership.')}</h2>
          <p>{text(brandStory.description, 'Sunaar emerged in 2022 with a clear purpose: to rethink the jewellery experience through transparent value, considered craft and relationships built to last.')}</p>
          <Link to={text(record(brandStory.cta).href, '/about')}>
            {text(record(brandStory.cta).label, 'Read our story')} <ArrowRight size={16} />
          </Link>
        </div>
        <div className="brand-story-media" data-reveal>
          <DeferredImage
            src={brandStoryImage.src}
            width={brandStoryImage.width}
            height={brandStoryImage.height}
            alt={brandStoryImage.alt}
            style={focalPointStyle(brandStoryImage)}
            rootMargin="700px 0px"
          />
        </div>
      </section>

      <TestimonialsSection
        eyebrow={text(testimonialsIntro.eyebrow, 'Customer voices')}
        heading={text(testimonialsIntro.heading, 'The details customers remember.')}
        description={text(testimonialsIntro.description, 'Public review highlights from Sunaar visits, paraphrased only for clarity. Follow each source to read the original review.')}
      />

      <section className="site-section journal-section">
        <SectionHeading
          kicker={text(journalIntro.eyebrow, 'The Sunaar journal')}
          title={text(journalIntro.heading, 'Guidance before the showroom visit.')}
          action={{ label: text(record(journalIntro.cta).label, 'Visit the journal'), to: text(record(journalIntro.cta).href, '/blog') }}
        />
        <div className="journal-grid">
          {activeBlogStories.map((story) => (
            <a key={story.href} href={story.href} target="_blank" rel="noreferrer" data-reveal>
              <div>
                <DeferredImage
                  src={story.image.src}
                  width={story.image.width}
                  height={story.image.height}
                  alt={story.image.alt}
                  rootMargin="700px 0px"
                />
              </div>
              <p className="section-kicker">Journal</p>
              <h3>{story.title}</h3>
              <p>{story.excerpt}</p>
              <span>
                Read on Sunaar <ArrowUpRight size={14} />
              </span>
            </a>
          ))}
        </div>
      </section>

      <section className="home-enquiry">
        <div className="home-enquiry-intro" data-reveal>
          <MessageCircle size={28} />
          <p className="section-kicker">Start with what you know</p>
          <h2>A collection name, a city, a budget, or simply an occasion.</h2>
          <p>Share the details you have. The Sunaar team can help you take the next considered step.</p>
        </div>
        <EnquiryForm />
      </section>
    </div>
  );
}
