import { lazy, Suspense } from 'react';
import { ArrowLeft, Gem } from 'lucide-react';
import { Link, Route, Routes } from 'react-router-dom';
import { PublicSiteShell } from '../site/PublicSiteShell';
import { AdminApp } from './InternalApp';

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
const LegalPage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.LegalPage })));
const NotFoundPage = lazy(() => import('../site/InfoPages').then((module) => ({ default: module.NotFoundPage })));

function PageLoading() {
  return (
    <div className="route-loading" role="status">
      <Gem size={24} />
      <span>Opening Sunaar...</span>
    </div>
  );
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
      <AdminApp />
    </main>
  );
}

export function App() {
  return (
    <Suspense fallback={<PageLoading />}>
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
          <Route path="/loyalty" element={<LoyaltyPage />} />
          <Route path="/stores" element={<StoresPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/blog" element={<BlogPage />} />
          <Route path="/privacy" element={<LegalPage />} />
          <Route path="/terms" element={<LegalPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
