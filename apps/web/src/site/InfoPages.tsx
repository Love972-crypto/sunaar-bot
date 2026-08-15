import {
  ArrowRight,
  ArrowUpRight,
  BadgePercent,
  Check,
  Gem,
  HandHeart,
  MapPin,
  MessageCircle,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  Wrench
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useChatDock } from './ChatDockContext';
import { DeferredImage } from './DeferredImage';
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
import { blogStories, publicPromises, services } from './siteData';
import { StoresSection } from './stores/StoresSection';

type ScrollScrubVideoProps = {
  poster: string;
  webmSrc: string;
  mp4Src: string;
  label: string;
  managedSrc?: string;
  managedMimeType?: string;
};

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

function ScrollScrubVideo({ poster, webmSrc, mp4Src, label, managedSrc, managedMimeType }: ScrollScrubVideoProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return;
    const update = () => setReducedMotion(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (reducedMotion || videoFailed) return;
    const container = containerRef.current;
    const video = videoRef.current;
    if (!container || !video) return;

    let frameId: number | null = null;
    let needsMeasurement = true;
    let targetProgress = 0;
    let renderedProgress = 0;
    let lastFrameTime = 0;
    let directScrub = false;
    let mediaRequested = false;
    let mediaObserver: IntersectionObserver | undefined;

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

    video.dataset.mediaState = 'waiting';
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

    const update = (timestamp: number) => {
      frameId = null;
      if (needsMeasurement) {
        const containerBounds = container.getBoundingClientRect();
        if (!mediaRequested && containerBounds.top < window.innerHeight + 800 && containerBounds.bottom > -800) {
          requestMedia();
          mediaObserver?.disconnect();
        }
        const scrollSection = container.closest<HTMLElement>('[data-scroll-video-section]');
        const stickyHost = container.parentElement;
        const desktopStickyTimeline = window.matchMedia('(min-width: 1101px) and (min-height: 760px)').matches;
        const mobileStickyTimeline = Boolean(
          scrollSection &&
            stickyHost &&
            window.matchMedia('(max-width: 560px)').matches &&
            window.getComputedStyle(stickyHost).position === 'sticky'
        );
        const stickyTimeline = desktopStickyTimeline || mobileStickyTimeline;
        const target = stickyTimeline && scrollSection ? scrollSection : container;
        const rect = target.getBoundingClientRect();
        const stickyTop = desktopStickyTimeline ? 110 : mobileStickyTimeline ? 104 : 0;
        const visibleHeight = Math.max(1, window.innerHeight - stickyTop);
        if (mobileStickyTimeline && stickyHost) {
          const mobileCopy = scrollSection?.querySelector<HTMLElement>(
            ':scope > .service-action-copy, :scope > .scheme-action-copy'
          );
          const stickyOffset = mobileCopy
            ? mobileCopy.offsetTop + mobileCopy.offsetHeight
            : stickyHost.offsetTop;
          const travel = Math.max(1, rect.height - stickyOffset - stickyHost.offsetHeight);
          targetProgress = Math.min(1, Math.max(0, (stickyTop - rect.top - stickyOffset) / travel));
        } else {
          const travel = stickyTimeline
            ? Math.max(1, rect.height - visibleHeight)
            : Math.max(1, window.innerHeight + rect.height);
          targetProgress = Math.min(
            1,
            Math.max(0, stickyTimeline ? (stickyTop - rect.top) / travel : (window.innerHeight - rect.top) / travel)
          );
        }
        directScrub = mobileStickyTimeline;
        needsMeasurement = false;
      }

      const elapsed = lastFrameTime ? Math.min(64, timestamp - lastFrameTime) : 16;
      lastFrameTime = timestamp;
      const easing = 1 - Math.exp(-elapsed / 210);
      renderedProgress = directScrub
        ? targetProgress
        : renderedProgress + (targetProgress - renderedProgress) * easing;
      if (Math.abs(targetProgress - renderedProgress) < 0.0003) renderedProgress = targetProgress;

      container.style.setProperty('--scroll-video-progress', renderedProgress.toFixed(3));
      if (Number.isFinite(video.duration) && video.duration > 0) {
        const targetTime = Math.min(video.duration - 0.04, renderedProgress * video.duration);
        if (Math.abs(video.currentTime - targetTime) > 0.035) {
          video.currentTime = targetTime;
        }
      }

      if (needsMeasurement || Math.abs(targetProgress - renderedProgress) >= 0.0003) {
        frameId = window.requestAnimationFrame(update);
      }
    };
    const requestUpdate = () => {
      needsMeasurement = true;
      if (frameId === null) frameId = window.requestAnimationFrame(update);
    };

    video.pause();
    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate);
    video.addEventListener('loadedmetadata', requestUpdate);
    video.addEventListener('durationchange', requestUpdate);
    video.addEventListener('canplay', markMediaReady);
    requestUpdate();

    return () => {
      window.removeEventListener('scroll', requestUpdate);
      window.removeEventListener('resize', requestUpdate);
      mediaObserver?.disconnect();
      video.removeEventListener('loadedmetadata', requestUpdate);
      video.removeEventListener('durationchange', requestUpdate);
      video.removeEventListener('canplay', markMediaReady);
      if (frameId !== null) window.cancelAnimationFrame(frameId);
    };
  }, [reducedMotion, videoFailed]);

  if (reducedMotion || videoFailed) {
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
    <div ref={containerRef} className="editorial-loop editorial-loop--scrub" role="img" aria-label={label}>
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
        preload="none"
        aria-hidden="true"
        onError={() => setVideoFailed(true)}
      >
        {managedSrc ? <source src={managedSrc} type={managedMimeType} /> : <>
          <source src={webmSrc} type="video/webm" />
          <source src={mp4Src} type="video/mp4" />
        </>}
      </video>
      <span className="editorial-scroll-progress" aria-hidden="true" />
    </div>
  );
}

export function AboutPage() {
  const { content } = useSiteContext();
  const hero = useManagedPageHero('about', {
    kicker: 'Our story',
    title: 'Purity and purpose, from the beginning.',
    body: 'Sunaar emerged in July 2022 with a clear purpose: to reimagine the jewellery experience through purity, pricing integrity and partnership.',
    image: { src: '/site/images/about-official.webp', width: 1600, height: 832, alt: 'Sunaar The Jeweller brand campaign' },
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
    image: { src: '/site/images/editorial-craft.webp', width: 1536, height: 1024, alt: 'Editorial Sunaar craftsmanship scene focused on careful jewellery inspection' },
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
    image: { src: '/site/images/services-clean-v2.webp', width: 1867, height: 842, alt: 'Text-free editorial jewellery care visual created for Sunaar' },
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

      <section className="service-action-feature" data-scroll-video-section>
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
            managedSrc={actionVideo.src}
            managedMimeType={actionVideo.mimeType}
            label={actionVideo.label || 'Editorial animation of a jeweller carefully inspecting and polishing a ring'}
          />
          <small>{managedText(actionStory.caption, 'Editorial service simulation')}</small>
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
  const { content } = useSiteContext();
  const hero = useManagedPageHero('gold-scheme', {
    kicker: 'Sunaar Savings Scheme',
    title: 'Plan for gold with a clearer rhythm.',
    body: 'Explore the current savings scheme, then confirm instalment, eligibility, stop-payment and redemption terms directly with the team.',
    image: { src: '/site/images/bandhan-progress-poster.webp', width: 1536, height: 864, alt: 'Editorial Sunaar savings plan scene with monthly markers and a jewellery goal' },
    imagePosition: 'center center'
  });
  const sections = content?.pages['gold-scheme']?.sections ?? {};
  const introduction = record(sections.introduction);
  const actionStory = record(sections.actionStory);
  const steps = record(sections.steps);
  const enquiry = record(sections.enquiry);
  const managedSteps = [record(steps.first), record(steps.second), record(steps.third), record(steps.fourth)];
  const actionPoster = managedImage(actionStory.poster, content, {
    src: '/site/images/bandhan-progress-poster.webp', width: 1536, height: 864,
    alt: 'Editorial Sunaar savings plan scene with monthly markers and a jewellery goal'
  });
  const actionVideo = managedVideo(actionStory.video, content, '/site/media/bandhan-progress-loop.mp4');
  if (!hero.isVisible) return <NotFoundPage />;
  return (
    <>
      <PageHero
        kicker={hero.kicker}
        title={hero.title}
        body={hero.body}
        className="page-hero--gold-scheme"
        image={hero.image}
        imagePosition={hero.imagePosition}
      />

      <section className="site-section scheme-intro">
        <div data-reveal>
          <p className="section-kicker">{managedText(introduction.eyebrow, 'A considered commitment')}</p>
          <h2>{managedText(introduction.heading, 'Build the habit before the occasion arrives.')}</h2>
        </div>
        <div data-reveal>
          <p>{managedText(introduction.paragraphOne, 'A savings scheme can support planned jewellery buying, but the right choice depends on current scheme rules and your own goal.')}</p>
          <p>{managedText(introduction.paragraphTwo, 'Sunaar will confirm the exact contribution schedule, benefit, maturity and redemption conditions before enrolment.')}</p>
          <button type="button" className="button-primary" onClick={() => openChat(managedText(introduction.chatPrompt, 'Sunaar Savings Scheme ki details chahiye'))}>
            {managedText(introduction.ctaLabel, 'Ask about the scheme')} <MessageCircle size={16} />
          </button>
        </div>
      </section>

      <section className="scheme-action-feature" data-scroll-video-section>
        <div className="scheme-action-media" data-reveal>
          <ScrollScrubVideo
            poster={actionPoster.src}
            webmSrc="/site/media/bandhan-progress-loop.webm"
            mp4Src="/site/media/bandhan-progress-loop.mp4"
            managedSrc={actionVideo.src}
            managedMimeType={actionVideo.mimeType}
            label={actionVideo.label || 'Editorial animation of the eighth monthly planning marker being placed beside a gold bangle goal'}
          />
          <small>{managedText(actionStory.caption, 'Editorial planning visual. Current terms are confirmed by Sunaar.')}</small>
        </div>
        <div className="scheme-action-copy" data-reveal>
          <p className="section-kicker">{managedText(actionStory.eyebrow, 'Eight months / One planned goal')}</p>
          <h2>{managedText(actionStory.heading, 'See the rhythm before you commit.')}</h2>
          <p>{managedText(actionStory.description, 'Sunaar Savings Scheme is presented as a monthly savings scheme. Enrol only after the current group, contribution, stop payment eligibility and redemption terms are clear.')}</p>
          <ol className="scheme-month-rhythm" aria-label="Eight-month contribution rhythm">
            {Array.from({ length: 8 }, (_, index) => (
              <li key={index}>
                <span>{index + 1}</span>
              </li>
            ))}
          </ol>
          <dl className="scheme-verified-facts">
            <div>
              <dt>Monthly contribution</dt>
              <dd>{managedText(actionStory.monthlyContribution, 'Rs.2,000-Rs.6,000')}</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>{managedText(actionStory.duration, 'Fixed 8 months')}</dd>
            </div>
            <div>
              <dt>Stop payment</dt>
              <dd>{managedText(actionStory.stopPayment, 'Eligible cases only')}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="scheme-steps">
        {managedSteps.map((item, index) => (
          <article key={index} data-reveal>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <h2>{managedText(item.title, ['Share your goal', 'Review current terms', 'Keep confirmation', 'Redeem with clarity'][index] ?? '')}</h2>
            <p>{managedText(item.description, [
              'Tell the team the occasion, timeline and type of jewellery you are considering.',
              'Understand contribution, benefit, maturity and redemption before enrolling.',
              'Use the official receipt or scheme record for every contribution.',
              'Choose the jewellery against applicable current scheme and showroom terms.'
            ][index] ?? '')}</p>
          </article>
        ))}
      </section>

      <section className="page-form-band">
        <EnquiryForm
          defaultInterest={managedText(enquiry.defaultInterest, 'Sunaar Savings Scheme')}
          title={managedText(enquiry.title, 'Speak with the scheme team')}
          intro={managedText(enquiry.introduction, 'Share your city and callback details. No enrolment is completed through this website form.')}
        />
      </section>
    </>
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
          <a href={managedText(membership.officialUrl, 'https://sunaarbystj.com/loyalty-program/')} target="_blank" rel="noreferrer">
            Read current official matrix <ArrowUpRight size={14} />
          </a>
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
          <h2>{managedText(locations.heading, 'Six places to meet Sunaar.')}</h2>
          {data?.showrooms.map((showroom) => (
            <Link key={showroom.id} to="/stores">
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
          const href = managedText(article.href, story.href);
          return <a key={`${href}-${index}`} href={href} target="_blank" rel="noreferrer" data-reveal>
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
            <p className="section-kicker">Official Sunaar article</p>
            <h2>{managedText(article.title, story.title)}</h2>
            <p>{managedText(article.excerpt, story.excerpt)}</p>
            <strong>
              Read article <ArrowUpRight size={15} />
            </strong>
          </a>;
        })}
      </section>
    </>
  );
}

const legalContent = {
  privacy: {
    title: 'Privacy Policy',
    intro: 'How Sunaar describes the collection, use and protection of personal information.',
    officialUrl: 'https://sunaarbystj.com/privacy-policy/',
    points: [
      'Contact details may be used to respond to enquiries and provide customer support.',
      'Sunaar states that it does not sell or rent personal information.',
      'Marketing communication is tied to customer choice and applicable consent.',
      'Customers may contact Sunaar to request an update or deletion of their personal data.'
    ]
  },
  terms: {
    title: 'Terms of Use',
    intro: 'The current official conditions governing use of Sunaar’s website and content.',
    officialUrl: 'https://sunaarbystj.com/terms-of-use/',
    points: [
      'The website must be used only for lawful purposes.',
      'Product descriptions, imagery and pricing may change, so final showroom confirmation remains important.',
      'Sunaar’s logos, images, product designs, text and graphics are protected content.',
      'The official terms describe governing law, limitations and the contact route for questions.'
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
        <p>
          This summary does not replace the current policy hosted on Sunaar’s official website.
        </p>
        <ul>
          {content.points.map((point) => (
            <li key={point}>
              <ShieldCheck size={16} />
              <span>{point}</span>
            </li>
          ))}
        </ul>
        <a href={content.officialUrl} target="_blank" rel="noreferrer">
          Read the current official {content.title} <ArrowUpRight size={15} />
        </a>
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
