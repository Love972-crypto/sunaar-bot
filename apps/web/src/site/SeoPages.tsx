import {
  ArrowRight,
  Check,
  Clock3,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  PhoneCall,
  ShieldCheck
} from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useChatDock } from './ChatDockContext';
import { PageHero } from './SiteComponents';
import { useSiteContext, type PublicShowroom } from './SiteContext';
import {
  SEO_GUIDE_BY_PATH,
  STORE_ROUTE_DEFINITIONS,
  storeRouteDefinitionForSlug,
  type SeoGuide
} from './seoContent';
import { getStoreDirectionsUrl, STORES, type CinematicStore } from './stores/stores.config';

const SHOWROOM_HERO = {
  src: '/site/images/showrooms-official.webp',
  width: 1800,
  height: 862,
  alt: 'Sunaar The Jeweller showroom network'
};

function normalizePhone(phone: string) {
  return phone.replace(/[^\d+]/g, '');
}

function pincodeFromAddress(address: string) {
  return address.match(/\b\d{6}\b/)?.[0] ?? null;
}

function fallbackShowroom(store: CinematicStore): PublicShowroom {
  return {
    id: store.id,
    name: store.name,
    city: store.city,
    address: store.address,
    phone: store.phone,
    timing: store.hours,
    pincode: pincodeFromAddress(store.address),
    email: store.email,
    directionsUrl: getStoreDirectionsUrl(store),
    latitude: store.coords?.lat,
    longitude: store.coords?.lng
  };
}

function resolveShowroom(
  definition: (typeof STORE_ROUTE_DEFINITIONS)[number],
  published: PublicShowroom[]
) {
  const canonical = STORES.find((store) => store.id === definition.id);
  const match = published.find((showroom) => (
    definition.aliases.includes(showroom.id) ||
    showroom.id === definition.id ||
    (canonical && (showroom.address === canonical.address || showroom.name === canonical.name))
  ));

  if (!canonical) return match ?? null;
  return match
    ? { ...fallbackShowroom(canonical), ...match }
    : fallbackShowroom(canonical);
}

function GoldRateAnswer({ guide }: { guide: SeoGuide }) {
  const { data, loading } = useSiteContext();
  const rates = data?.goldRate?.ratesPer10g;
  const verifiedRates = (['24kt', '22kt', '18kt'] as const)
    .map((purity) => ({ purity, value: rates?.[purity] }))
    .filter((item): item is { purity: '24kt' | '22kt' | '18kt'; value: number } => typeof item.value === 'number');
  const formatRate = (value: number) => new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0
  }).format(value);

  return (
    <section className="seo-rate-panel" aria-label="Sunaar verified gold rates">
      <div>
        <p className="section-kicker">Current verified status</p>
        <h2>{loading ? 'Checking the published rate...' : verifiedRates.length ? 'Verified rates per 10 grams' : 'Ask Sunaar for today\'s verified rate'}</h2>
        <p>
          {verifiedRates.length && data?.goldRate
            ? `Published from the owner-verified rate record. Last verified ${new Date(data.goldRate.fetchedAt).toLocaleString('en-IN')}.`
            : 'No number is being shown because a current verified rate is not available. Sunaar will confirm the latest rate directly.'}
        </p>
      </div>
      {verifiedRates.length ? (
        <dl>
          {verifiedRates.map(({ purity, value }) => (
            <div key={purity}>
              <dt>{purity}</dt>
              <dd>{formatRate(value)} <small>/ 10g</small></dd>
            </div>
          ))}
        </dl>
      ) : (
        <Link to="/contact">Confirm the rate <ArrowRight size={16} /></Link>
      )}
      <span className="sr-only">{guide.heading}</span>
    </section>
  );
}

export function SeoGuidePage() {
  const location = useLocation();
  const { openChat } = useChatDock();
  const guide = SEO_GUIDE_BY_PATH.get(location.pathname.replace(/\/+$/, '') || '/');
  if (!guide) return <SeoRouteNotFound />;

  return (
    <article className="seo-answer-page">
      <PageHero
        kicker={guide.kicker}
        title={guide.heading}
        body={guide.summary}
        image={{
          src: guide.metadata.image,
          width: 1800,
          height: 1100,
          alt: `${guide.heading} by Sunaar The Jeweller`
        }}
        className="seo-answer-hero"
      />

      {guide.id === 'gold-rate' ? <GoldRateAnswer guide={guide} /> : null}

      <section className="seo-answer-intro site-section" aria-labelledby={`${guide.id}-answer-title`}>
        <div>
          <p className="section-kicker">Verified answer</p>
          <h2 id={`${guide.id}-answer-title`}>{guide.summary}</h2>
        </div>
        <aside>
          <ShieldCheck aria-hidden="true" />
          <p>Public facts stay item-specific and showroom-confirmed. This page does not invent stock, final prices or private business information.</p>
        </aside>
      </section>

      <section className="seo-answer-sections site-section">
        {guide.sections.map((section, index) => (
          <article key={section.title} data-reveal>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <div>
              <h2>{section.title}</h2>
              {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              {section.checks ? (
                <ul>
                  {section.checks.map((check) => <li key={check}><Check size={16} aria-hidden="true" /> {check}</li>)}
                </ul>
              ) : null}
            </div>
          </article>
        ))}
      </section>

      <section className="seo-answer-faq site-section" aria-labelledby={`${guide.id}-faq-title`}>
        <header>
          <p className="section-kicker">Clear answers</p>
          <h2 id={`${guide.id}-faq-title`}>Questions customers often ask</h2>
        </header>
        <div>
          {guide.faqs.map((faq) => (
            <details key={faq.question} data-reveal>
              <summary>{faq.question}<ArrowRight size={17} aria-hidden="true" /></summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="seo-answer-next">
        <div>
          <p className="section-kicker">Continue with verified help</p>
          <h2>Move from guidance to the exact showroom answer.</h2>
          <nav aria-label="Related Sunaar guidance">
            {guide.relatedLinks.map((link) => <Link key={link.to} to={link.to}>{link.label} <ArrowRight size={15} /></Link>)}
          </nav>
        </div>
        <button type="button" className="button-light" onClick={() => openChat(`${guide.heading} ke baare me help chahiye`)}>
          <MessageCircle size={17} /> Ask Sunaar
        </button>
      </section>
    </article>
  );
}

export function StoreDetailPage() {
  const { slug } = useParams();
  const { data } = useSiteContext();
  const { openChat } = useChatDock();
  const definition = storeRouteDefinitionForSlug(slug);
  if (!definition) return <SeoRouteNotFound />;

  const showroom = resolveShowroom(definition, data?.showrooms ?? []);
  if (!showroom) return <SeoRouteNotFound />;
  const directionsUrl = showroom.directionsUrl
    ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(showroom.address)}`;
  const pincode = showroom.pincode ?? pincodeFromAddress(showroom.address);

  return (
    <article className="showroom-page">
      <PageHero
        kicker={`Verified showroom / ${definition.regionLabel}`}
        title={definition.heading}
        body={`${showroom.address}. Call ${showroom.phone} before travelling to confirm current timing and the jewellery guidance you need.`}
        image={SHOWROOM_HERO}
        className="showroom-page-hero"
      />

      <section className="showroom-page-details site-section" aria-labelledby="showroom-contact-title">
        <div className="showroom-page-address" data-reveal>
          <p className="section-kicker">Visit Sunaar</p>
          <h2 id="showroom-contact-title">{showroom.name}</h2>
          <address>{showroom.address}</address>
          <div className="showroom-page-actions">
            <a className="button-primary" href={directionsUrl} target="_blank" rel="noreferrer">
              <Navigation size={16} /> Directions
            </a>
            <a className="button-secondary" href={`tel:${normalizePhone(showroom.phone)}`}>
              <PhoneCall size={16} /> Call showroom
            </a>
          </div>
        </div>

        <dl className="showroom-page-facts" data-reveal>
          <div><dt><Clock3 size={16} /> Timing</dt><dd>{showroom.timing}</dd></div>
          <div><dt><PhoneCall size={16} /> Phone</dt><dd><a href={`tel:${normalizePhone(showroom.phone)}`}>{showroom.phone}</a></dd></div>
          {showroom.email ? <div><dt><Mail size={16} /> Email</dt><dd><a href={`mailto:${showroom.email}`}>{showroom.email}</a></dd></div> : null}
          {pincode ? <div><dt><MapPin size={16} /> Pincode</dt><dd>{pincode}</dd></div> : null}
        </dl>
      </section>

      <section className="showroom-page-guidance">
        <div data-reveal>
          <p className="section-kicker">Plan your visit</p>
          <h2>Confirm the exact piece, service or policy in person.</h2>
          <p>Current stock, product photos, final prices, service feasibility and item-specific offers are confirmed by the showroom team. Sunday and holiday timing may vary, so call before travelling.</p>
        </div>
        <div className="showroom-page-guidance-actions" data-reveal>
          <button type="button" className="button-light" onClick={() => openChat(`${showroom.name} ki visit plan karni hai`)}>
            <MessageCircle size={17} /> Ask Sunaar
          </button>
          <Link className="button-outline-light" to="/collections">Explore collections <ArrowRight size={16} /></Link>
        </div>
      </section>

      <nav className="showroom-page-related site-section" aria-label="Other showroom links">
        <Link to="/stores">All seven showrooms <ArrowRight size={15} /></Link>
        <Link to="/contact">Request a callback <ArrowRight size={15} /></Link>
      </nav>
    </article>
  );
}

function SeoRouteNotFound() {
  return (
    <main className="seo-route-not-found">
      <p className="section-kicker">Page unavailable</p>
      <h1>This verified Sunaar page could not be found.</h1>
      <p>Use the showroom directory or customer guidance pages to continue.</p>
      <div>
        <Link className="button-primary" to="/stores">View showrooms</Link>
        <Link className="button-secondary" to="/contact">Contact Sunaar</Link>
      </div>
    </main>
  );
}
