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
import { useSiteContext } from './SiteContext';
import { EnquiryForm, PageHero, SectionHeading } from './SiteComponents';
import { blogStories, publicPromises, services } from './siteData';
import { StoresSection } from './stores/StoresSection';

type ScrollScrubVideoProps = {
  poster: string;
  webmSrc: string;
  mp4Src: string;
  label: string;
};

function ScrollScrubVideo({ poster, webmSrc, mp4Src, label }: ScrollScrubVideoProps) {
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
        <source src={webmSrc} type="video/webm" />
        <source src={mp4Src} type="video/mp4" />
      </video>
      <span className="editorial-scroll-progress" aria-hidden="true" />
    </div>
  );
}

export function AboutPage() {
  return (
    <>
      <PageHero
        kicker="Our story"
        title="Purity and purpose, from the beginning."
        body="Sunaar emerged in July 2022 with a clear purpose: to reimagine the jewellery experience through purity, pricing integrity and partnership."
        className="page-hero--about"
        image={{
          src: '/site/images/about-official.webp',
          width: 1600,
          height: 832,
          alt: 'Sunaar The Jeweller brand campaign'
        }}
        imagePosition="center top"
      />

      <section className="site-section about-intro">
        <div data-reveal>
          <p className="section-kicker">Sunaar by STJ</p>
          <h2>Value is more than a number.</h2>
        </div>
        <div data-reveal>
          <p>
            It is the confidence to ask about purity, the clarity to understand a quote and the assurance that a real team
            remains available after the purchase.
          </p>
          <p>
            From standalone retailers to families choosing a milestone piece, Sunaar’s point of view is grounded in quality,
            transparency and mutual trust.
          </p>
        </div>
      </section>

      <section className="about-values">
        {[
          ['01', 'Purity', 'Hallmark and HUID guidance belongs at the centre of the conversation.'],
          ['02', 'Integrity', 'Rates, offers and final bills are explained against the exact piece.'],
          ['03', 'Partnership', 'Showroom guidance and jewellery care continue beyond selection.']
        ].map(([index, title, body]) => (
          <article key={title} data-reveal>
            <span>{index}</span>
            <h2>{title}</h2>
            <p>{body}</p>
          </article>
        ))}
      </section>

      <section className="craft-section">
        <div data-reveal>
          <DeferredImage
            src="/site/images/editorial-craft.webp"
            width={1536}
            height={1024}
            alt="Editorial craftsmanship scene created for the Sunaar website"
            rootMargin="700px 0px"
          />
          <small>Editorial craftsmanship visual</small>
        </div>
        <div data-reveal>
          <p className="section-kicker">Craft, considered</p>
          <h2>Precision is quiet work.</h2>
          <p>
            The finished piece may carry the moment, but proportion, setting, finish and inspection are what allow it to do
            so with confidence.
          </p>
          <Link to="/promises">
            Explore our promises <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </>
  );
}

export function PromisesPage() {
  return (
    <>
      <PageHero
        kicker="Our promises"
        title="Clarity you can carry with you."
        body="Every fact shown here comes from Sunaar's verified public information. Final item details remain showroom-confirmed."
        className="page-hero--promises"
        image={{
          src: '/site/images/editorial-craft.webp',
          width: 1536,
          height: 1024,
          alt: 'Editorial Sunaar craftsmanship scene focused on careful jewellery inspection'
        }}
      />

      <section className="site-section promise-detail-list">
        {publicPromises.map((promise, index) => {
          const Icon = promise.icon;
          return (
            <article key={promise.title} data-reveal>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <Icon />
              <div>
                <h2>{promise.title}</h2>
                <p>{promise.body}</p>
              </div>
            </article>
          );
        })}
      </section>

      <section className="fact-band">
        <div data-reveal>
          <BadgePercent />
          <h2>Offer language stays precise.</h2>
          <p>0% making is stated for regular, non-custom gold jewellery under current offer terms.</p>
        </div>
        <div data-reveal>
          <Gem />
          <h2>Diamond quotes stay item-specific.</h2>
          <p>Carat, quality, setting, certification and current showroom terms shape the final diamond quote.</p>
        </div>
        <div data-reveal>
          <RefreshCw />
          <h2>Exchange begins with evaluation.</h2>
          <p>Old gold is assessed at the showroom through consent-led purity testing and verified valuation.</p>
        </div>
      </section>
    </>
  );
}

export function ServicesPage() {
  const { openChat } = useChatDock();
  return (
    <>
      <PageHero
        kicker="Services & jewellery care"
        title="Care that begins with a close look."
        body="Cleaning, repairs, ring sizing and stone-setting guidance begin with a showroom assessment of the exact piece."
        className="page-hero--copy-right page-hero--services"
        image={{
          src: '/site/images/services-clean-v2.webp',
          width: 1867,
          height: 842,
          alt: 'Text-free editorial jewellery care visual created for Sunaar'
        }}
      />

      <section className="service-action-feature" data-scroll-video-section>
        <div className="service-action-copy" data-reveal>
          <p className="section-kicker">Care in motion</p>
          <h2>Inspection is an action, not a promise on paper.</h2>
          <p>
            A close look at the setting, surface and construction comes before a service recommendation, timeline or
            charge.
          </p>
          <div className="service-action-points">
            <span>Inspect the exact piece</span>
            <span>Explain the recommended work</span>
            <span>Proceed after confirmation</span>
          </div>
        </div>
        <div className="service-action-media" data-reveal>
          <ScrollScrubVideo
            poster="/site/images/service-care-action-poster.webp"
            webmSrc="/site/media/service-care-action-loop.webm"
            mp4Src="/site/media/service-care-action-loop.mp4"
            label="Editorial animation of a jeweller carefully inspecting and polishing a ring"
          />
          <small>Editorial service simulation</small>
        </div>
      </section>

      <section className="site-section service-index">
        <SectionHeading
          kicker="Showroom services"
          title="Bring the piece. We will begin with what it needs."
          body="Service feasibility, timeline and any charge are confirmed only after inspection."
        />
        <div className="service-index-grid">
          {services.map((service, index) => {
            const Icon = service.icon;
            return (
              <article key={service.title} data-reveal>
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
                <h2>{service.title}</h2>
                <p>{service.body}</p>
                <button type="button" onClick={() => openChat(service.prompt)}>
                  Ask about service <ArrowRight size={15} />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="service-process">
        <div data-reveal>
          <p className="section-kicker">A careful process</p>
          <h2>Inspect. Explain. Confirm. Care.</h2>
        </div>
        <ol>
          {[
            'Show the exact piece at a Sunaar showroom.',
            'Let the team inspect its material, construction and condition.',
            'Confirm the recommended work, expected timing and applicable charge.',
            'Proceed only after the service scope is clear.'
          ].map((step, index) => (
            <li key={step} data-reveal>
              <span>{index + 1}</span>
              <p>{step}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="page-form-band">
        <EnquiryForm
          defaultInterest="Jewellery service"
          title="Request a service callback"
          intro="Share the type of piece and the care you need. The showroom team can guide the next step."
        />
      </section>
    </>
  );
}

export function GoldSchemePage() {
  const { openChat } = useChatDock();
  return (
    <>
      <PageHero
        kicker="Sunaar Bandhan"
        title="Plan for gold with a clearer rhythm."
        body="Explore the current Sunaar gold scheme, then confirm instalment, eligibility, benefit and redemption terms directly with the team."
        className="page-hero--gold-scheme"
        image={{
          src: '/site/images/bandhan-progress-poster.webp',
          width: 1536,
          height: 864,
          alt: 'Editorial Sunaar Bandhan planning scene with eight monthly markers and a jewellery goal'
        }}
        imagePosition="center center"
      />

      <section className="site-section scheme-intro">
        <div data-reveal>
          <p className="section-kicker">A considered commitment</p>
          <h2>Build the habit before the occasion arrives.</h2>
        </div>
        <div data-reveal>
          <p>
            A gold scheme can support planned jewellery buying, but the right choice depends on current scheme rules and
            your own goal.
          </p>
          <p>
            Sunaar will confirm the exact contribution schedule, benefit, maturity and redemption conditions before
            enrolment.
          </p>
          <button type="button" className="button-primary" onClick={() => openChat('Sunaar Bandhan gold scheme ki details chahiye')}>
            Ask about the scheme <MessageCircle size={16} />
          </button>
        </div>
      </section>

      <section className="scheme-action-feature" data-scroll-video-section>
        <div className="scheme-action-media" data-reveal>
          <ScrollScrubVideo
            poster="/site/images/bandhan-progress-poster.webp"
            webmSrc="/site/media/bandhan-progress-loop.webm"
            mp4Src="/site/media/bandhan-progress-loop.mp4"
            label="Editorial animation of the eighth monthly planning marker being placed beside a gold bangle goal"
          />
          <small>Editorial planning visual. Current terms are confirmed by Sunaar.</small>
        </div>
        <div className="scheme-action-copy" data-reveal>
          <p className="section-kicker">Eight months / One planned goal</p>
          <h2>See the rhythm before you commit.</h2>
          <p>
            Sunaar Bandhan is presented as a monthly savings scheme. Enrol only after the current group, contribution,
            stop payment eligibility and redemption terms are clear.
          </p>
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
              <dd>Rs.2,000-Rs.6,000</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>Fixed 8 months</dd>
            </div>
            <div>
              <dt>Stop payment</dt>
              <dd>Eligible cases only</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="scheme-steps">
        {[
          ['01', 'Share your goal', 'Tell the team the occasion, timeline and type of jewellery you are considering.'],
          ['02', 'Review current terms', 'Understand contribution, benefit, maturity and redemption before enrolling.'],
          ['03', 'Keep confirmation', 'Use the official receipt or scheme record for every contribution.'],
          ['04', 'Redeem with clarity', 'Choose the jewellery against applicable current scheme and showroom terms.']
        ].map(([number, title, body]) => (
          <article key={title} data-reveal>
            <span>{number}</span>
            <h2>{title}</h2>
            <p>{body}</p>
          </article>
        ))}
      </section>

      <section className="page-form-band">
        <EnquiryForm
          defaultInterest="Sunaar Bandhan gold scheme"
          title="Speak with the scheme team"
          intro="Share your city and callback details. No enrolment is completed through this website form."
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
];

export function LoyaltyPage() {
  const { openChat } = useChatDock();
  return (
    <>
      <section className="loyalty-hero">
        <div>
          <p className="section-kicker">Sunaar loyalty program</p>
          <h1>Recognition that grows with every chapter.</h1>
          <p>Move from Bronze to Platinum under the current official earning and validity terms.</p>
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
          kicker="Membership levels"
          title="A clear path from Bronze to Platinum."
          body="Spend thresholds are shown from the current official program. Exact earning by category is confirmed by Sunaar before purchase."
        />
        <div className="loyalty-tier-grid">
          {loyaltyTiers.map(([tier, volume], index) => (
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
            <strong>Badges valid for 2 years.</strong> Points valid for 12 months under the current official program terms.
          </p>
          <a href="https://sunaarbystj.com/loyalty-program/" target="_blank" rel="noreferrer">
            Read current official matrix <ArrowUpRight size={14} />
          </a>
        </div>
      </section>
    </>
  );
}

export function StoresPage() {
  return <StoresSection />;
}

export function ContactPage() {
  const { data } = useSiteContext();
  const { openChat } = useChatDock();
  const whatsappUrl = data?.whatsappUrl ?? 'https://wa.me/917028970289';
  return (
    <>
      <section className="contact-hero">
        <div data-reveal>
          <p className="section-kicker">Contact Sunaar</p>
          <h1>Tell us what you are looking for.</h1>
          <p>A collection, a service, an exchange question or the nearest showroom. Start wherever you are.</p>
        </div>
        <div className="contact-direct" data-reveal>
          <a href={whatsappUrl} target="_blank" rel="noreferrer">
            <PhoneCall />
            <span>
              <small>Call or WhatsApp</small>
              <strong>+91 70289 70289</strong>
            </span>
            <ArrowUpRight />
          </a>
          <button type="button" onClick={() => openChat()}>
            <MessageCircle />
            <span>
              <small>Multilingual help</small>
              <strong>Ask Sunaar Bot</strong>
            </span>
            <ArrowUpRight />
          </button>
        </div>
      </section>
      <section className="contact-form-layout">
        <EnquiryForm title="Request a callback" intro="Share a few details and a Sunaar representative can contact you." />
        <div className="contact-showroom-list" data-reveal>
          <p className="section-kicker">Verified locations</p>
          <h2>Six places to meet Sunaar.</h2>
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
  return (
    <>
      <section className="journal-hero">
        <p className="section-kicker">The Sunaar journal</p>
        <h1>Guidance, craft and the choices behind jewellery.</h1>
        <p>Explore selected stories from the official Sunaar journal.</p>
      </section>
      <section className="site-section blog-index">
        {blogStories.map((story, index) => (
          <a key={story.href} href={story.href} target="_blank" rel="noreferrer" data-reveal>
            <div>
              <DeferredImage
                src={story.image.src}
                width={story.image.width}
                height={story.image.height}
                alt={story.image.alt}
                rootMargin={index === 0 ? '1200px 0px' : '700px 0px'}
              />
            </div>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <p className="section-kicker">Official Sunaar article</p>
            <h2>{story.title}</h2>
            <p>{story.excerpt}</p>
            <strong>
              Read article <ArrowUpRight size={15} />
            </strong>
          </a>
        ))}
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
      <header>
        <p className="section-kicker">Sunaar legal</p>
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
    <section className="not-found-page">
      <span>404</span>
      <p className="section-kicker">This path has gone off-setting</p>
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
