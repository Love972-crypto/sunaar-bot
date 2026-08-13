import { useEffect, useLayoutEffect, useRef } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Gem, MapPin, MessageCircle, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useChatDock } from './ChatDockContext';
import { DeferredImage } from './DeferredImage';
import { FlowJewelleryFeature } from './FlowJewelleryFeature';
import { EnquiryForm, JewelleryGallery, SectionHeading, StoreFinder } from './SiteComponents';
import { blogStories, collections, featuredPieces, publicPromises, services } from './siteData';

export default function HomePage() {
  const { openChat } = useChatDock();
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
      if (savingValue) savingValue.textContent = 'Rs.12,000+';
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

        const amount = Math.round((12_000 * saving) / 50) * 50;
        if (savingValue) savingValue.textContent = formatAmount(amount);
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
  }, []);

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
            src="/site/images/editorial-hero.webp"
            width={1672}
            height={941}
            alt="Luxury Indian jewellery editorial created for the Sunaar website"
            loading="eager"
            decoding="async"
            {...{ fetchpriority: 'high' }}
          />
          <div className="home-hero-shade" aria-hidden="true" />
          <div className="zero-making-field" aria-hidden="true" />
          <div className="zero-making-frame" aria-hidden="true" />

          <div className="home-hero-copy">
            <p className="hero-overline">
              <ShieldCheck size={15} /> Hallmark and HUID guidance
            </p>
            <h1>
              <span>Sunaar</span>
              <em>The Jeweller</em>
            </h1>
            <div className="home-hero-details">
              <p>Fine gold, diamond and bridal jewellery, guided by verified value and a distinctly personal showroom experience.</p>
              <div className="hero-actions">
                <Link className="button-light" to="/collections">
                  Explore collections <ArrowRight size={17} />
                </Link>
                <Link className="button-outline-light" to="/stores">
                  Find a showroom <MapPin size={17} />
                </Link>
              </div>
            </div>
          </div>

          <div className="hero-offer-note">
            <strong>0% making</strong>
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
                <span className="zero-making-zero">0</span>
                <span className="zero-making-percent">%</span>
                <h2 id="zero-making-heading">Making</h2>
              </div>

              <div className="zero-making-comparison">
                <span className="zero-making-comparison-label">Making charge comparison</span>
                <div className="zero-making-comparison-values">
                  <div className="zero-making-other">
                    <span>Another jeweller</span>
                    <strong>Rs.12,000+</strong>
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
                aria-label="Save at least Rs.12,000 on 10 gram gold jewellery compared with another jeweller"
              >
                <span>Save at least</span>
                <strong ref={savingValueRef} aria-hidden="true">Rs.0+</strong>
                <p>on <b>10g gold jewellery</b>, compared with another jeweller.</p>
              </div>

              <p className="zero-making-terms">
                Regular, non-custom gold jewellery under current offer terms. Other jewellers' making charges may vary.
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
          <p>0% making</p>
          <h2>Save at least Rs.12,000 on 10g gold jewellery.</h2>
          <span>Regular, non-custom gold jewellery under current offer terms. Other jewellers' making charges may vary.</span>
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
            src="/site/images/diamond-editorial-official.webp"
            width={1400}
            height={1751}
            alt="Sunaar models wearing diamond jewellery"
            rootMargin="600px 0px"
          />
          <div className="diamond-offer-copy">
            <p className="diamond-offer-kicker"><Gem size={17} /> Sunaar diamond privilege</p>
            <div className="diamond-offer-value" aria-label="Flat 50 percent off">
              <strong>50</strong>
              <span><b>%</b> off</span>
            </div>
            <h2 id="diamond-offer-heading">On Diamond Jewellery</h2>
            <p className="diamond-offer-line">A brighter reason to choose your next signature piece.</p>
            <Link className="diamond-offer-action" to="/collections/diamond-love">
              Explore Diamond Love <ArrowRight size={17} />
            </Link>
            <small>Flat 50% off under the current offer. Eligible item, diamond value and final terms are confirmed at the showroom.</small>
          </div>
          <span className="diamond-offer-index" aria-hidden="true">02 / 02</span>
        </div>
      </section>

      <FlowJewelleryFeature />

      <section id="promises" className="promise-band">
        {publicPromises.map((promise) => {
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
          kicker="The collection house"
          title="Eight worlds. One unmistakable point of view."
          body="From enamel-rich gold and bridal statements to diamonds designed for every day, explore authentic Sunaar collection imagery."
          action={{ label: 'View all collections', to: '/collections' }}
        />
        <div className="collection-mosaic">
          {collections.map((collection, index) => (
            <Link
              key={collection.slug}
              className={`collection-tile collection-tile--${collection.heroMode ?? 'wide'} collection-tile--${collection.slug} tile-${index + 1}`}
              to={`/collections/${collection.slug}`}
              data-reveal
              data-interactive-tile
            >
              <DeferredImage
                src={collection.hero.src}
                width={collection.hero.width}
                height={collection.hero.height}
                alt={collection.hero.alt}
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
            <p className="section-kicker">Diamond Love / A closer look</p>
            <h2>First, the fire. Then, the whole piece.</h2>
            <p>
              Scroll from the setting and stonework to the complete composition. Final design availability and price
              remain showroom-confirmed.
            </p>
            <Link to="/collections/diamond-love">
              Explore Diamond Love <ArrowRight size={16} />
            </Link>
          </div>
          <div className="diamond-motion-media">
            <span className="diamond-motion-index" aria-hidden="true" />
            <DeferredImage
              src="/site/images/diamond-03.webp"
              width={697}
              height={840}
              alt="Diamond rings and bracelet from the authentic Sunaar Diamond Love collection"
              rootMargin="800px 0px"
            />
            <p>Authentic Sunaar collection imagery</p>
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
              src="/site/images/editorial-flagship.webp"
              width={1536}
              height={1024}
              alt="Editorial jewellery moment created for the Sunaar brand story"
              rootMargin="800px 0px"
            />
          </div>
          <div className="flagship-copy">
            <div data-story-copy="one">
              <span>01</span>
              <p className="section-kicker">The first look</p>
              <h2>Jewellery should feel like recognition.</h2>
              <p>A silhouette, a finish, a detail that already feels personal before it is yours.</p>
            </div>
            <div data-story-copy="two">
              <span>02</span>
              <p className="section-kicker">The considered choice</p>
              <h2>Ask more. Compare closely.</h2>
              <p>Purity, weight, setting, making and service all belong in one honest conversation.</p>
            </div>
            <div data-story-copy="three">
              <span>03</span>
              <p className="section-kicker">The lasting relationship</p>
              <h2>Chosen in a showroom. Cared for beyond it.</h2>
              <p>Visit support, jewellery care and a real team remain part of the Sunaar experience.</p>
            </div>
          </div>
          <div className="story-progress" aria-hidden="true">
            <i />
          </div>
        </div>
      </section>

      <section className="site-section featured-section">
        <SectionHeading
          kicker="Featured jewellery"
          title="A closer look at the house."
          body="Authentic Sunaar collection imagery. Current design availability and the final quote are confirmed at the showroom."
        />
        <JewelleryGallery pieces={featuredPieces} heading="Featured Sunaar jewellery" />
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
              src="/site/images/antique-dressing-start-v2.webp"
              width={1536}
              height={1024}
              alt=""
              rootMargin="900px 0px"
              aria-hidden="true"
            />
            <video
              ref={antiqueVideoRef}
              muted
              playsInline
              preload="none"
              aria-label="Editorial scroll animation of a woman putting on an antique gold and kundan necklace"
            >
              <source src="/site/media/antique-necklace-scroll.mp4" type="video/mp4" />
              <source src="/site/media/antique-necklace-scroll.webm" type="video/webm" />
            </video>
            <span className="antique-motion-shade" aria-hidden="true" />
          </div>
          <div className="antique-motion-copy">
            <div data-antique-copy="lift">
              <span>01</span>
              <p className="section-kicker">Antique / The first lift</p>
              <h2>Presence begins before the clasp closes.</h2>
              <p>Scroll into the moment where weight, craft and silhouette meet.</p>
            </div>
            <div data-antique-copy="settle">
              <span>02</span>
              <p className="section-kicker">Antique / Finding balance</p>
              <h2>The necklace settles. The look takes shape.</h2>
              <p>Every layer changes how the piece sits, moves and frames the wearer.</p>
            </div>
            <div data-antique-copy="complete">
              <span>03</span>
              <p className="section-kicker">Antique / The complete look</p>
              <h2>Then the jewellery becomes part of the person.</h2>
              <p>Explore Sunaar’s traditional collections and confirm the exact piece in a showroom.</p>
              <Link to="/collections/kundan-glory">
                Explore Kundan Glory <ArrowRight size={16} />
              </Link>
            </div>
          </div>
          <p className="antique-editorial-note">Editorial visual. Product availability is showroom-confirmed.</p>
          <div className="antique-motion-progress" aria-hidden="true">
            <i />
          </div>
        </div>
      </section>

      <section className="services-story">
        <div className="services-story-media" data-reveal>
          <DeferredImage
            src="/site/images/editorial-craft.webp"
            width={1536}
            height={1024}
            alt="Editorial image of fine jewellery craftsmanship created for the Sunaar story"
            rootMargin="700px 0px"
          />
          <span>Editorial craftsmanship visual</span>
        </div>
        <div className="services-story-copy">
          <SectionHeading
            kicker="Services & care"
            title="The relationship continues after the selection."
            body="Bring your jewellery to a Sunaar showroom for an assessment before any care or alteration work begins."
            action={{ label: 'Explore services', to: '/services' }}
          />
          <div className="service-list">
            {services.map((service) => {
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
            src="/site/images/showrooms-official.webp"
            width={1800}
            height={862}
            alt="Sunaar showroom network and team"
            rootMargin="700px 0px"
          />
        </div>
        <div className="site-section showroom-finder-wrap">
          <SectionHeading
            kicker="Visit Sunaar"
            title="Six verified showrooms. One warm welcome."
            body="Choose Chandigarh, Manimajra, Delhi or Jaipur for a verified address, phone number and current timing."
            action={{ label: 'All showroom details', to: '/stores' }}
          />
          <StoreFinder compact />
        </div>
      </section>

      <section className="program-band">
        <article className="scheme-story" data-reveal>
          <DeferredImage
            src="/site/images/scheme-editorial-v2.webp"
            width={1672}
            height={941}
            alt="Text-free editorial gold planning visual created for Sunaar Bandhan"
            rootMargin="700px 0px"
          />
          <div>
            <p className="section-kicker">Sunaar Bandhan</p>
            <h2>A disciplined way to plan for gold.</h2>
            <p>Explore the current scheme and confirm enrolment details directly with the Sunaar team.</p>
            <Link to="/gold-scheme">
              Explore gold scheme <ArrowRight size={16} />
            </Link>
          </div>
        </article>
        <article className="loyalty-story" data-reveal>
          <Gem size={30} />
          <p className="section-kicker">Sunaar loyalty</p>
          <h2>Recognition that grows with the relationship.</h2>
          <p>Bronze to Platinum membership levels, with current earning and validity terms presented transparently.</p>
          <Link to="/loyalty">
            View loyalty program <ArrowRight size={16} />
          </Link>
        </article>
      </section>

      <section className="brand-story">
        <div className="brand-story-copy" data-reveal>
          <p className="section-kicker">The Sunaar point of view</p>
          <h2>Purity, pricing integrity and partnership.</h2>
          <p>
            Sunaar emerged in 2022 with a clear purpose: to rethink the jewellery experience through transparent value,
            considered craft and relationships built to last.
          </p>
          <Link to="/about">
            Read our story <ArrowRight size={16} />
          </Link>
        </div>
        <div className="brand-story-media" data-reveal>
          <DeferredImage
            src="/site/images/about-official.webp"
            width={1600}
            height={832}
            alt="Sunaar The Jeweller brand story"
            rootMargin="700px 0px"
          />
        </div>
      </section>

      <section className="site-section journal-section">
        <SectionHeading
          kicker="The Sunaar journal"
          title="Guidance before the showroom visit."
          action={{ label: 'Visit the journal', to: '/blog' }}
        />
        <div className="journal-grid">
          {blogStories.map((story) => (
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
