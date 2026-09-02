import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  Facebook,
  Instagram,
  MapPin,
  Menu,
  MessageCircle,
  PhoneCall,
  ShieldCheck,
  X
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { PublicWidget } from '../ui/PublicWidget';
import { usePublicMotion } from '../ui/publicMotion';
import { ChatDockProvider, useChatDock } from './ChatDockContext';
import { PremiumPointerEffects } from './PremiumPointerEffects';
import { SiteSeo } from './SiteSeo';
import { SiteContextProvider, usePublishedCollections, useSiteContext } from './SiteContext';
import { SunaarBrand } from './SunaarBrand';
import { MotionRuntimeProvider, useMotionRuntime } from './motion/MotionRuntime';
import { collections } from './siteData';
import { storeRouteForId } from './seoContent';

const primaryLinks = [
  { to: '/trust-lab', label: 'Trust Lab' },
  { to: '/gold-scheme', label: 'Gold Scheme' },
  { to: '/services', label: 'Services' },
  { to: '/stores', label: 'Stores' },
  { to: '/testimonials', label: 'Testimonials' },
  { to: '/about', label: 'About' }
];

const goldRateFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0
});

export function SiteHeader() {
  const { data, content, loading } = useSiteContext();
  const activeCollections = usePublishedCollections(collections);
  const visiblePrimaryLinks = primaryLinks.filter((link) => {
    if (link.to === '/trust-lab') return true;
    return content?.pages[link.to.slice(1)]?.isVisible !== false;
  });
  const collectionsVisible = content?.pages.collections?.isVisible !== false;
  const contactVisible = content?.pages.contact?.isVisible !== false;
  const { openChat } = useChatDock();
  const location = useLocation();
  const isHome = location.pathname === '/';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [homeHeaderScrolled, setHomeHeaderScrolled] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLElement>(null);
  const whatsappUrl = data?.whatsappUrl ?? 'https://wa.me/917028970289';

  useEffect(() => {
    setMobileOpen(false);
    setCollectionsOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isHome) {
      setHomeHeaderScrolled(false);
      return;
    }

    let frame = 0;
    const update = () => {
      frame = 0;
      setHomeHeaderScrolled(window.scrollY > 28);
    };
    const scheduleUpdate = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    return () => {
      window.removeEventListener('scroll', scheduleUpdate);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [isHome]);

  useEffect(() => {
    document.body.classList.toggle('site-mobile-menu-open', mobileOpen);
    return () => document.body.classList.remove('site-mobile-menu-open');
  }, [mobileOpen]);

  useEffect(() => {
    if (!mobileOpen) return;

    const menu = mobileMenuRef.current;
    const focusable = () => [
      mobileMenuButtonRef.current,
      ...(menu ? Array.from(menu.querySelectorAll<HTMLElement>('a[href]')) : [])
    ].filter((element): element is HTMLElement => Boolean(element));

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileOpen(false);
        window.requestAnimationFrame(() => mobileMenuButtonRef.current?.focus());
        return;
      }

      if (event.key !== 'Tab') return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.requestAnimationFrame(() => menu?.querySelector<HTMLElement>('a[href]')?.focus());
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const formatRate = (rate: number) => goldRateFormatter.format(rate);
  const verifiedRates = data?.goldRate
    ? (['24kt', '22kt', '18kt'] as const)
        .map((purity) => ({ purity, rate: data.goldRate?.ratesPer10g[purity] }))
        .filter((entry): entry is { purity: '24kt' | '22kt' | '18kt'; rate: number } => typeof entry.rate === 'number')
    : [];

  const headerClassName = [
    'site-header',
    isHome ? 'is-home is-cinematic-home' : '',
    isHome ? (homeHeaderScrolled ? 'is-scrolled' : 'is-at-top') : '',
    mobileOpen || collectionsOpen ? 'is-expanded' : ''
  ].filter(Boolean).join(' ');

  return (
    <header
      className={headerClassName}
      data-home-header-overlay={isHome ? 'true' : undefined}
      data-header-state={isHome ? (homeHeaderScrolled ? 'scrolled' : 'top') : 'standard'}
    >
      <div className="rate-strip">
        <span className={`rate-status${!loading && !verifiedRates.length ? ' is-unavailable' : ''}`} aria-hidden="true" />
        {loading ? (
          <span className="rate-strip-message">Checking today&apos;s verified gold rates</span>
        ) : verifiedRates.length ? (
          <div
            className="rate-values is-marquee"
            aria-label="Sunaar verified gold rates per 10 grams"
            data-rate-source={data?.goldRate?.sourceType}
            data-rate-motion="right-to-left"
          >
            <div className="rate-values-track">
              <div className="rate-values-group">
                {verifiedRates.map(({ purity, rate }) => (
                  <span key={purity}><strong>{purity}</strong> {formatRate(rate)}<small>/10g</small></span>
                ))}
              </div>
              <div className="rate-values-group rate-values-group--duplicate" aria-hidden="true">
                {verifiedRates.map(({ purity, rate }) => (
                  <span key={`duplicate-${purity}`}><strong>{purity}</strong> {formatRate(rate)}<small>/10g</small></span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <span className="rate-strip-message">Ask Sunaar for today&apos;s verified gold rate</span>
        )}
        <button type="button" onClick={() => openChat('Aaj ka verified 22kt gold rate kya hai?')}>
          Ask for rate <ArrowUpRight size={13} />
        </button>
      </div>
      <div className="site-nav">
        <Link to="/" className="site-wordmark" aria-label="Sunaar The Jeweller home">
          <SunaarBrand />
        </Link>

        <nav className="desktop-nav" aria-label="Primary navigation">
          {collectionsVisible ? <div className={`collections-menu ${collectionsOpen ? 'is-open' : ''}`}>
            <button
              type="button"
              onClick={() => setCollectionsOpen((value) => !value)}
              aria-expanded={collectionsOpen}
              aria-controls="desktop-collections-menu"
            >
              Collections <ChevronDown size={14} />
            </button>
            <div id="desktop-collections-menu" className="collections-popover">
              <div>
                <p>Eight signatures</p>
                <h2>Find the story that feels like yours.</h2>
                <Link to="/collections">
                  View every collection <ArrowUpRight size={14} />
                </Link>
              </div>
              <ul>
                {activeCollections.map((collection, index) => (
                  <li key={collection.slug}>
                    <Link to={`/collections/${collection.slug}`}>
                      <span>{String(index + 1).padStart(2, '0')}</span>
                      {collection.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div> : null}
          {visiblePrimaryLinks.map((link) => (
            <NavLink key={link.to} to={link.to} className={({ isActive }) => (isActive ? 'active' : undefined)}>
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="nav-actions">
          <a href={whatsappUrl} target="_blank" rel="noreferrer" className="nav-whatsapp">
            <PhoneCall size={16} />
            <span>WhatsApp</span>
          </a>
          <button
            ref={mobileMenuButtonRef}
            type="button"
            className="mobile-menu-button"
            onClick={() => setMobileOpen((value) => !value)}
            aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-site-menu"
          >
            {mobileOpen ? <X /> : <Menu />}
          </button>
        </div>
      </div>

      <nav
        ref={mobileMenuRef}
        id="mobile-site-menu"
        className={`mobile-nav ${mobileOpen ? 'is-open' : ''}`}
        aria-label="Mobile navigation"
        aria-hidden={!mobileOpen}
      >
        {collectionsVisible ? <>
          <Link to="/collections" tabIndex={mobileOpen ? 0 : -1}>All Collections</Link>
          <div className="mobile-collection-links">
            {activeCollections.map((collection) => (
              <Link key={collection.slug} to={`/collections/${collection.slug}`} tabIndex={mobileOpen ? 0 : -1}>
                {collection.title}
              </Link>
            ))}
          </div>
        </> : null}
        {visiblePrimaryLinks.map((link) => (
          <Link key={link.to} to={link.to} tabIndex={mobileOpen ? 0 : -1}>
            {link.label}
          </Link>
        ))}
        {contactVisible ? <Link to="/contact" tabIndex={mobileOpen ? 0 : -1}>Contact</Link> : null}
      </nav>
    </header>
  );
}

function SiteFooter() {
  const { data } = useSiteContext();
  const { openChat } = useChatDock();
  const whatsappUrl = data?.whatsappUrl ?? 'https://wa.me/917028970289';

  return (
    <footer className="site-footer">
      <section className="footer-cta" data-reveal>
        <div>
          <p className="section-kicker">A considered choice begins with a conversation</p>
          <span className="text-motion-line" aria-hidden="true" />
          <h2>Let us help you find the right piece.</h2>
        </div>
        <div className="footer-cta-actions">
          <button type="button" className="button-light" onClick={() => openChat()}>
            <MessageCircle size={17} /> Ask Sunaar
          </button>
          <a className="button-outline-light" href={whatsappUrl} target="_blank" rel="noreferrer">
            <PhoneCall size={17} /> WhatsApp
          </a>
        </div>
      </section>

      <section className="footer-main">
        <div className="footer-brand">
          <Link to="/" className="site-wordmark is-footer" aria-label="Sunaar home">
            <SunaarBrand />
          </Link>
          <p>Gold, diamond and bridal jewellery, with verified showroom guidance across Chandigarh, Delhi NCR, Noida and Jaipur.</p>
          <div className="social-links" aria-label="Sunaar social links">
            <a href="https://www.instagram.com/sunaarbystj/" target="_blank" rel="noreferrer" aria-label="Instagram">
              <Instagram />
            </a>
            <a href="https://www.facebook.com/profile.php?id=100090309297595" target="_blank" rel="noreferrer" aria-label="Facebook">
              <Facebook />
            </a>
          </div>
        </div>

        <div className="footer-links">
          <h3>Discover</h3>
          <Link to="/collections">Collections</Link>
          <Link to="/promises">Our promises</Link>
          <Link to="/services">Services & care</Link>
          <Link to="/trust-lab">Trust Lab</Link>
          <Link to="/gold-rate">Gold rate</Link>
          <Link to="/hallmark-huid">Hallmark & HUID</Link>
          <Link to="/old-gold-exchange">Old gold exchange</Link>
          <Link to="/testimonials">Video testimonials</Link>
          <Link to="/gold-scheme">Gold scheme</Link>
          <Link to="/loyalty">Loyalty</Link>
          <Link to="/blog">Journal</Link>
        </div>

        <div className="footer-links">
          <h3>Visit & contact</h3>
          <Link to="/stores">Find a showroom</Link>
          <Link to="/contact">Request a callback</Link>
          <a href={whatsappUrl} target="_blank" rel="noreferrer">
            WhatsApp Sunaar
          </a>
          <button type="button" onClick={() => openChat('Mujhe nearest showroom batao')}>
            Ask the concierge
          </button>
        </div>
      </section>

      {data?.showrooms.length ? (
        <section className="footer-showrooms" aria-label="Verified Sunaar showrooms">
          {data.showrooms.map((showroom) => (
            <article key={showroom.id}>
              <MapPin size={15} aria-hidden="true" />
              <div>
                <h3><Link to={storeRouteForId(showroom.id)}>{showroom.city}</Link></h3>
                <p>{showroom.address}</p>
                <a href={`tel:${showroom.phone.replace(/[^\d+]/g, '')}`}>{showroom.phone}</a>
              </div>
            </article>
          ))}
        </section>
      ) : null}

      <div className="footer-bottom">
        <span>
          <ShieldCheck size={14} /> Verified public information
        </span>
        <span>© {new Date().getFullYear()} Sunaar The Jeweller</span>
        <span className="footer-credit">Developed by <strong>Lovepreet Singh</strong></span>
        <nav aria-label="Legal">
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </nav>
      </div>
    </footer>
  );
}

function SiteExperience({ pathname }: { pathname: string }) {
  const { previewMode } = useSiteContext();
  const { tier } = useMotionRuntime();
  const motionRootRef = usePublicMotion<HTMLDivElement>([pathname, tier], tier);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);

  return (
    <div className={`public-site${pathname === '/' ? ' is-home-route' : ''}`} ref={motionRootRef}>
      <a className="skip-link" href="#site-content">
        Skip to content
      </a>
      {previewMode ? <div className="private-draft-preview-indicator">Private draft preview</div> : null}
      <SiteSeo />
      <SiteHeader />
      <main id="site-content" className="site-content">
        <Outlet />
      </main>
      <SiteFooter />
      <PremiumPointerEffects />
      <PublicWidget />
    </div>
  );
}

function SiteFrame() {
  const { pathname } = useLocation();

  return (
    <MotionRuntimeProvider pathname={pathname}>
      <SiteExperience pathname={pathname} />
    </MotionRuntimeProvider>
  );
}

export function PublicSiteShell() {
  return (
    <SiteContextProvider>
      <ChatDockProvider>
        <SiteFrame />
      </ChatDockProvider>
    </SiteContextProvider>
  );
}
