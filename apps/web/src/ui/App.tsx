import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Gem } from 'lucide-react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { PublicSiteShell } from '../site/PublicSiteShell';
import { SunaarBrand } from '../site/SunaarBrand';
import { SiteErrorBoundary } from '../site/SiteErrorBoundary';
import { SunaarIntro } from '../site/SunaarIntro';

const AdminApp = lazy(() => import('./InternalApp').then((module) => ({ default: module.AdminApp })));
const HomePage = lazy(() => import('../site/HomePage'));
const CollectionsPage = lazy(() =>
  import('../site/CollectionsPages').then((module) => ({ default: module.CollectionsPage }))
);
const CollectionDetailPage = lazy(() =>
  import('../site/CollectionsPages').then((module) => ({ default: module.CollectionDetailPage }))
);
const AboutPage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.AboutPage })));
const PromisesPage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.PromisesPage })));
const ServicesPage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.ServicesPage })));
const GoldSchemePage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.GoldSchemePage })));
const LoyaltyPage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.LoyaltyPage })));
const StoresPage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.StoresPage })));
const ContactPage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.ContactPage })));
const BlogPage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.BlogPage })));
const BlogArticlePage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.BlogArticlePage })));
const LegalPage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.LegalPage })));
const NotFoundPage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.NotFoundPage })));
const TrustLabPage = lazy(() => import('../site/TrustLabPage'));
const VideoTestimonialsPage = lazy(() => import('../site/VideoTestimonialsPage'));
const StoreDetailPage = lazy(() =>
  import('../site/SeoPages').then((module) => ({ default: module.StoreDetailPage }))
);
const SeoGuidePage = lazy(() =>
  import('../site/SeoPages').then((module) => ({ default: module.SeoGuidePage }))
);

const INTRO_SESSION_KEY = 'sunaar-intro-seen';
const DESKTOP_LOGO_REVEAL_QUERY = 'logo-reveal-preview';

function shouldPreviewDesktopLogoReveal() {
  if (typeof window === 'undefined' || window.location.pathname !== '/') return false;

  return (
    new URLSearchParams(window.location.search).get(DESKTOP_LOGO_REVEAL_QUERY) === '1' &&
    window.matchMedia('(min-width: 1024px)').matches
  );
}

function shouldShowIntro() {
  if (typeof window === 'undefined' || window.location.pathname === '/internal') return false;

  try {
    const forceIntro = new URLSearchParams(window.location.search).get('intro') === '1';
    return forceIntro || shouldPreviewDesktopLogoReveal() || window.sessionStorage.getItem(INTRO_SESSION_KEY) !== '1';
  } catch {
    return true;
  }
}

function waitForHomeHero() {
  if (window.location.pathname !== '/') return Promise.resolve();

  return new Promise<void>((resolve) => {
    let observer: MutationObserver | null = null;
    let timeout = 0;
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      observer?.disconnect();
      window.clearTimeout(timeout);
      resolve();
    };

    const watchHero = () => {
      const image = document.querySelector<HTMLImageElement>('.home-hero-image');
      if (!image) return false;

      observer?.disconnect();
      if (image.complete) {
        if (typeof image.decode === 'function') {
          image.decode().catch(() => undefined).finally(finish);
        } else {
          finish();
        }
      } else {
        image.addEventListener('load', finish, { once: true });
        image.addEventListener('error', finish, { once: true });
      }
      return true;
    };

    timeout = window.setTimeout(finish, 2200);

    if (watchHero()) return;

    observer = new MutationObserver(watchHero);
    observer.observe(document.documentElement, { childList: true, subtree: true });
  });
}

function delay(milliseconds: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));
}

function PageLoading() {
  return (
    <div className="route-loading" role="status" aria-label="Preparing the next Sunaar page">
      <span className="sr-only">Preparing the next Sunaar page</span>
    </div>
  );
}

function getRouteTransitionLabel(pathname: string) {
  if (pathname === '/') return 'The Sunaar experience';
  if (pathname === '/collections') return 'The collections';
  if (pathname.startsWith('/collections/')) return 'A signature collection';
  if (pathname.startsWith('/blog/')) return 'A Sunaar journal story';
  if (pathname.startsWith('/stores/')) return 'A verified Sunaar showroom';
  if (pathname.startsWith('/gold-scheme/')) return 'A verified scheme guide';

  const labels: Record<string, string> = {
    '/about': 'Our story',
    '/promises': 'The Sunaar promise',
    '/services': 'Jewellery care',
    '/gold-scheme': 'A considered saving plan',
    '/trust-lab': 'The trust lab',
    '/testimonials': 'Customer stories',
    '/loyalty': 'Sunaar loyalty',
    '/stores': 'Our showrooms',
    '/contact': 'A personal conversation',
    '/blog': 'The Sunaar journal',
    '/privacy': 'Privacy',
    '/terms': 'Terms'
  };

  return labels[pathname] ?? 'Sunaar The Jeweller';
}

function InternalRoute() {
  return (
    <main className="app-shell is-internal">
      <nav className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Gem size={19} />
          </span>
          <span className="brand-copy">
            <strong>Sunaar</strong>
            <small>Internal workspace</small>
          </span>
        </div>
        <Link className="internal-back-link" to="/">
          <ArrowLeft size={16} /> Public website
        </Link>
      </nav>
      <SiteErrorBoundary>
        <AdminApp />
      </SiteErrorBoundary>
    </main>
  );
}

function RouteTransition() {
  const location = useLocation();
  const hasMounted = useRef(false);
  const [cycle, setCycle] = useState<number | null>(null);

  useLayoutEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }

    setCycle((value) => (value ?? 0) + 1);
    const timer = window.setTimeout(() => setCycle(null), 560);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  if (cycle === null) return null;

  return (
    <div key={cycle} className="site-route-transition" aria-hidden="true">
      <div className="site-route-transition-mark">
        <SunaarBrand className="is-transition" />
        <p>{getRouteTransitionLabel(location.pathname)}</p>
      </div>
    </div>
  );
}

export function App() {
  const [desktopLogoReveal] = useState(shouldPreviewDesktopLogoReveal);
  const [introPhase, setIntroPhase] = useState<'visible' | 'leaving' | 'hidden'>(() =>
    shouldShowIntro() ? 'visible' : 'hidden'
  );

  useEffect(() => {
    if (introPhase !== 'visible') return;

    let active = true;
    document.body.classList.add('sunaar-intro-active');
    if (!window.location.hash) window.scrollTo({ top: 0, behavior: 'auto' });

    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    const pageReady = Promise.allSettled([fontsReady, waitForHomeHero()]);
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const introDuration = prefersReducedMotion ? 700 : desktopLogoReveal ? 7600 : 2350;

    Promise.all([delay(introDuration), Promise.race([pageReady, delay(2200)])]).then(() => {
      if (!active) return;

      try {
        window.sessionStorage.setItem(INTRO_SESSION_KEY, '1');
      } catch {
        // The intro still works when storage is unavailable.
      }

      setIntroPhase('leaving');
      document.body.classList.remove('sunaar-intro-active');
      if (!window.location.hash) window.scrollTo({ top: 0, behavior: 'auto' });
    });

    return () => {
      active = false;
      document.body.classList.remove('sunaar-intro-active');
    };
  }, [desktopLogoReveal, introPhase]);

  useEffect(() => {
    if (introPhase !== 'leaving') return;

    const removeTimer = window.setTimeout(
      () => setIntroPhase('hidden'),
      desktopLogoReveal ? 1250 : 480
    );
    return () => window.clearTimeout(removeTimer);
  }, [desktopLogoReveal, introPhase]);

  useLayoutEffect(() => {
    if (!desktopLogoReveal) return;

    document.body.classList.toggle('sunaar-logo-reveal-active', introPhase !== 'hidden');
    document.body.classList.toggle('sunaar-logo-reveal-leaving', introPhase === 'leaving');
  }, [desktopLogoReveal, introPhase]);

  useEffect(
    () => () => {
      document.body.classList.remove('sunaar-logo-reveal-active', 'sunaar-logo-reveal-leaving');
    },
    []
  );

  useLayoutEffect(() => {
    if (introPhase !== 'visible') return;
    const root = document.getElementById('root');
    const setContentInert = () => root?.querySelector<HTMLElement>('.public-site')?.setAttribute('inert', '');
    setContentInert();
    const observer = new MutationObserver(setContentInert);
    if (root) observer.observe(root, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      root?.querySelector<HTMLElement>('.public-site')?.removeAttribute('inert');
    };
  }, [introPhase]);

  return (
    <>
      {introPhase !== 'hidden' ? (
        <SunaarIntro
          desktopLogoReveal={desktopLogoReveal}
          overlay
          leaving={introPhase === 'leaving'}
        />
      ) : null}
      <RouteTransition />
      <Suspense fallback={<PageLoading />}>
        <SiteErrorBoundary>
          <Routes>
            <Route path="/internal" element={<InternalRoute />} />
            <Route element={<PublicSiteShell />}>
              <Route index element={<HomePage />} />
              <Route path="/collections" element={<CollectionsPage />} />
              <Route path="/collections/:slug" element={<CollectionDetailPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/promises" element={<PromisesPage />} />
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/gold-scheme" element={<GoldSchemePage />} />
              <Route path="/trust-lab" element={<TrustLabPage />} />
              <Route path="/testimonials" element={<VideoTestimonialsPage />} />
              <Route path="/loyalty" element={<LoyaltyPage />} />
              <Route path="/stores" element={<StoresPage />} />
              <Route path="/stores/:slug" element={<StoreDetailPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/gold-rate" element={<SeoGuidePage />} />
              <Route path="/old-gold-exchange" element={<SeoGuidePage />} />
              <Route path="/hallmark-huid" element={<SeoGuidePage />} />
              <Route path="/making-charges-gst" element={<SeoGuidePage />} />
              <Route path="/diamond-buying-guide" element={<SeoGuidePage />} />
              <Route path="/gold-scheme/bandhan" element={<SeoGuidePage />} />
              <Route path="/gold-scheme/swarnanidhi" element={<SeoGuidePage />} />
              <Route path="/jewellery-care" element={<SeoGuidePage />} />
              <Route path="/blog" element={<BlogPage />} />
              <Route path="/blog/:slug" element={<BlogArticlePage />} />
              <Route path="/privacy" element={<LegalPage />} />
              <Route path="/terms" element={<LegalPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </SiteErrorBoundary>
      </Suspense>
    </>
  );
}
