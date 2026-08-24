import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  Maximize2,
  MessageCircle,
  Navigation,
  PhoneCall,
  ShieldCheck,
  X
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api';
import { useChatDock } from './ChatDockContext';
import { DeferredImage } from './DeferredImage';
import { isValidPublicPhone } from './leadValidation';
import { ResponsiveSiteImage } from './ResponsiveSiteImage';
import { focalPointStyle, useSiteContext } from './SiteContext';
import type { PublicShowroom } from './SiteContext';
import type { JewelleryPiece, SiteImage } from './siteData';
import { storeRouteForId } from './seoContent';

export function SectionHeading({
  kicker,
  title,
  body,
  action
}: {
  kicker: string;
  title: string;
  body?: string;
  action?: { label: string; to: string };
}) {
  return (
    <header className="section-heading" data-reveal>
      <div>
        <p className="section-kicker">{kicker}</p>
        <span className="text-motion-line" aria-hidden="true" />
        <h2>{title}</h2>
      </div>
      {(body || action) && (
        <div className="section-heading-side">
          {body && <p>{body}</p>}
          {action && (
            <Link to={action.to}>
              {action.label} <ArrowUpRight size={15} />
            </Link>
          )}
        </div>
      )}
    </header>
  );
}

export function PageHero({
  kicker,
  title,
  body,
  image,
  imagePosition,
  className = ''
}: {
  kicker: string;
  title: string;
  body: string;
  image: SiteImage;
  imagePosition?: string;
  className?: string;
}) {
  const focalStyle = focalPointStyle(image);

  return (
    <section className={['page-hero', className].filter(Boolean).join(' ')}>
      <img
        src={image.src}
        width={image.width}
        height={image.height}
        alt={image.alt}
        loading="eager"
        decoding="async"
        style={{
          ...focalStyle,
          objectPosition: imagePosition ?? focalStyle?.objectPosition ?? '50% 50%'
        }}
        {...{ fetchpriority: 'high' }}
      />
      <div className="page-hero-shade" aria-hidden="true" />
      <div className="page-hero-copy" data-text-reveal>
        <p className="section-kicker">{kicker}</p>
        <span className="text-motion-line" aria-hidden="true" />
        <h1>{title}</h1>
        <p>{body}</p>
      </div>
    </section>
  );
}

export function ChatButton({
  prompt,
  children,
  className = 'button-primary'
}: {
  prompt: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { openChat } = useChatDock();
  return (
    <button type="button" className={className} onClick={() => openChat(prompt)}>
      {children}
    </button>
  );
}

export function JewelleryGallery({
  pieces,
  heading = 'Selected pieces'
}: {
  pieces: JewelleryPiece[];
  heading?: string;
}) {
  const { openChat } = useChatDock();
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const selected = selectedIndex === null ? null : pieces[selectedIndex];
  const lightboxOpen = selectedIndex !== null;
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const lightboxOpenerRef = useRef<HTMLButtonElement | null>(null);
  const restoreLightboxFocusRef = useRef(true);

  useEffect(() => {
    if (selectedIndex !== null && selectedIndex >= pieces.length) {
      setSelectedIndex(pieces.length ? pieces.length - 1 : null);
    }
  }, [pieces.length, selectedIndex]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSelectedIndex(null);
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setSelectedIndex((current) =>
          current === null ? null : (current - 1 + pieces.length) % pieces.length
        );
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setSelectedIndex((current) => (current === null ? null : (current + 1) % pieces.length));
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        lightboxRef.current?.querySelectorAll<HTMLElement>('.lightbox-content button') ?? []
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.body.classList.add('lightbox-open');
    window.addEventListener('keydown', onKeyDown);
    window.requestAnimationFrame(() => closeButtonRef.current?.focus());
    return () => {
      document.body.classList.remove('lightbox-open');
      window.removeEventListener('keydown', onKeyDown);
      if (restoreLightboxFocusRef.current && lightboxOpenerRef.current?.isConnected) {
        window.requestAnimationFrame(() => lightboxOpenerRef.current?.focus());
      }
    };
  }, [lightboxOpen, pieces.length]);

  return (
    <>
      <div className="jewellery-grid" aria-label={heading}>
        {pieces.map((piece, index) => (
          <article
            key={`${piece.name}-${index}`}
            className={`jewellery-piece jewellery-piece--rhythm-${(index % 6) + 1}`}
            data-reveal
          >
            <button
              type="button"
              className="piece-media"
              data-interactive-tile
              style={{ aspectRatio: `${piece.width} / ${piece.height}` }}
              onClick={(event) => {
                lightboxOpenerRef.current = event.currentTarget;
                restoreLightboxFocusRef.current = true;
                setSelectedIndex(index);
              }}
              aria-label={`View ${piece.name}`}
            >
              <ResponsiveSiteImage
                desktop={piece}
                mobile={piece.mobile}
                rootMargin="700px 0px"
              />
              <span aria-hidden="true">
                <Maximize2 size={17} />
              </span>
            </button>
            <div className="piece-copy">
              <p>{piece.category}</p>
              <h3>{piece.name}</h3>
              {piece.description ? <span className="piece-description">{piece.description}</span> : null}
              <div>
                <span>Price on request</span>
                <button type="button" onClick={() => openChat(piece.enquiry)}>
                  Enquire <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {selected && (
        <div ref={lightboxRef} className="site-lightbox" role="dialog" aria-modal="true" aria-label={selected.name}>
          <button
            className="lightbox-backdrop"
            type="button"
            tabIndex={-1}
            onClick={() => setSelectedIndex(null)}
            aria-label="Close image"
          />
          <div className="lightbox-content">
            <button
              ref={closeButtonRef}
              className="lightbox-close"
              type="button"
              onClick={() => setSelectedIndex(null)}
              aria-label="Close image"
            >
              <X />
            </button>
            <button
              className="lightbox-nav lightbox-nav--previous"
              type="button"
              onClick={() =>
                setSelectedIndex((current) =>
                  current === null ? null : (current - 1 + pieces.length) % pieces.length
                )
              }
              aria-label="View previous design"
            >
              <ChevronLeft />
            </button>
            <ResponsiveSiteImage
              desktop={selected}
              mobile={selected.mobile}
              pictureClassName="lightbox-media"
              loading="eager"
              fetchPriority="high"
            />
            <button
              className="lightbox-nav lightbox-nav--next"
              type="button"
              onClick={() =>
                setSelectedIndex((current) => (current === null ? null : (current + 1) % pieces.length))
              }
              aria-label="View next design"
            >
              <ChevronRight />
            </button>
            <div>
              <p className="lightbox-count">
                {String((selectedIndex ?? 0) + 1).padStart(2, '0')} / {String(pieces.length).padStart(2, '0')}
              </p>
              <p>{selected.category}</p>
              <h2>{selected.name}</h2>
              {selected.description ? <span className="lightbox-description">{selected.description}</span> : null}
              <span>Price on request</span>
              <button
                type="button"
                onClick={() => {
                  restoreLightboxFocusRef.current = false;
                  setSelectedIndex(null);
                  openChat(selected.enquiry);
                }}
              >
                <MessageCircle size={16} /> Ask Sunaar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

type EnquiryLead = {
  name: string;
  phone: string;
  city: string;
  interest_category: string;
  preferred_showroom: string;
  message: string;
  consent_flag: boolean;
};

const emptyLead = (interest: string): EnquiryLead => ({
  name: '',
  phone: '',
  city: '',
  interest_category: interest,
  preferred_showroom: '',
  message: '',
  consent_flag: false
});

export function EnquiryForm({
  defaultInterest = '',
  title = 'Plan your Sunaar visit',
  intro = 'Share a few details and the showroom team can call you back.'
}: {
  defaultInterest?: string;
  title?: string;
  intro?: string;
}) {
  const location = useLocation();
  const { data } = useSiteContext();
  const [lead, setLead] = useState<EnquiryLead>(() => emptyLead(defaultInterest));
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ tone: 'success' | 'error'; copy: string } | null>(null);
  const [website, setWebsite] = useState('');

  useEffect(() => {
    setLead((current) => ({ ...current, interest_category: defaultInterest || current.interest_category }));
  }, [defaultInterest]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!lead.name.trim() || !lead.phone.trim() || !lead.consent_flag || submitting) return;
    if (website.trim()) return;
    if (!isValidPublicPhone(lead.phone)) {
      setStatus({ tone: 'error', copy: 'Please enter a valid 10 to 13 digit contact number.' });
      return;
    }
    setSubmitting(true);
    setStatus(null);
    try {
      const result = await api<{ duplicate?: boolean }>('/api/public/leads', {
        method: 'POST',
        body: JSON.stringify({ ...lead, source_page: location.pathname })
      });
      setStatus({
        tone: 'success',
        copy: result.duplicate
          ? 'This request is already with our team. We will use the details you shared earlier.'
          : 'Thank you. Your request has been shared securely with the Sunaar team.'
      });
      setLead(emptyLead(defaultInterest));
    } catch (error) {
      setStatus({
        tone: 'error',
        copy: error instanceof Error ? error.message : 'We could not share your request. Please try again.'
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="site-enquiry-form" onSubmit={submit} data-reveal>
      <input
        className="visually-hidden"
        type="text"
        name="website"
        value={website}
        onChange={(event) => setWebsite(event.target.value)}
        tabIndex={-1}
        aria-hidden="true"
        autoComplete="off"
      />
      <header>
        <p className="section-kicker">Personal assistance</p>
        <h2>{title}</h2>
        <p>{intro}</p>
      </header>
      <div className="enquiry-fields">
        <label>
          <span>Name</span>
          <input
            value={lead.name}
            onChange={(event) => setLead({ ...lead, name: event.target.value })}
            autoComplete="name"
            required
          />
        </label>
        <label>
          <span>Phone</span>
          <input
            value={lead.phone}
            onChange={(event) => setLead({ ...lead, phone: event.target.value })}
            autoComplete="tel"
            inputMode="tel"
            required
          />
        </label>
        <label>
          <span>City</span>
          <input
            value={lead.city}
            onChange={(event) => setLead({ ...lead, city: event.target.value })}
            autoComplete="address-level2"
          />
        </label>
        <label>
          <span>Jewellery or service</span>
          <input
            value={lead.interest_category}
            onChange={(event) => setLead({ ...lead, interest_category: event.target.value })}
          />
        </label>
        <label className="wide-field">
          <span>Preferred showroom</span>
          <select
            value={lead.preferred_showroom}
            onChange={(event) => setLead({ ...lead, preferred_showroom: event.target.value })}
          >
            <option value="">Help me choose</option>
            {data?.showrooms.map((showroom) => (
              <option key={showroom.id} value={showroom.name}>
                {showroom.name}
              </option>
            ))}
          </select>
        </label>
        <label className="wide-field">
          <span>How can we help?</span>
          <textarea
            rows={3}
            value={lead.message}
            onChange={(event) => setLead({ ...lead, message: event.target.value })}
          />
        </label>
      </div>
      <label className="site-consent">
        <input
          type="checkbox"
          checked={lead.consent_flag}
          onChange={(event) => setLead({ ...lead, consent_flag: event.target.checked })}
          required
        />
        <span>I agree that Sunaar may contact me about this request.</span>
      </label>
      {status && (
        <p className={`form-status is-${status.tone}`} role={status.tone === 'error' ? 'alert' : 'status'}>
          {status.tone === 'success' && <Check size={15} />}
          {status.copy}
        </p>
      )}
      <button
        className="button-primary"
        type="submit"
        disabled={!lead.name.trim() || !lead.phone.trim() || !lead.consent_flag || submitting}
      >
        {submitting ? 'Sharing securely...' : 'Request a callback'} <ArrowRight size={16} />
      </button>
      <small>
        <ShieldCheck size={13} /> Your details are used only to respond to this enquiry.
      </small>
    </form>
  );
}

const showroomTabLabels: Record<string, string> = {
  chandigarh: 'Chandigarh',
  manimajra: 'Manimajra',
  lajpat: 'Lajpat Nagar',
  rajouri: 'Rajouri Garden',
  pitampura: 'Pitampura',
  noida: 'Noida',
  jaipur: 'Jaipur'
};

export type ShowroomRegion = 'all' | 'chandigarh' | 'delhi' | 'jaipur';

export const showroomRegions: Array<{ id: ShowroomRegion; label: string }> = [
  { id: 'all', label: 'All showrooms' },
  { id: 'chandigarh', label: 'Chandigarh region' },
  { id: 'delhi', label: 'Delhi NCR' },
  { id: 'jaipur', label: 'Jaipur' }
];

const showroomCodes: Record<string, string> = {
  chandigarh: 'CHD',
  manimajra: 'MJR',
  lajpat: 'LJN',
  rajouri: 'RJG',
  pitampura: 'PTM',
  noida: 'NOI',
  jaipur: 'JAI'
};

export function getShowroomRegion(showroomId: string): Exclude<ShowroomRegion, 'all'> {
  if (showroomId === 'chandigarh' || showroomId === 'manimajra') return 'chandigarh';
  if (showroomId === 'jaipur') return 'jaipur';
  return 'delhi';
}

export function getShowroomDirectionsUrl(
  showroom: Pick<PublicShowroom, 'name' | 'address' | 'city' | 'directionsUrl'>
) {
  if (showroom.directionsUrl) return showroom.directionsUrl;
  const query = encodeURIComponent(`${showroom.name}, ${showroom.address}, ${showroom.city}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function StoreFinder({ compact = false }: { compact?: boolean }) {
  const { data, loading } = useSiteContext();
  const { openChat } = useChatDock();
  const [selectedId, setSelectedId] = useState('');
  const [region, setRegion] = useState<ShowroomRegion>('all');
  const showrooms = data?.showrooms ?? [];
  const filteredShowrooms = useMemo(
    () => (region === 'all' ? showrooms : showrooms.filter((showroom) => getShowroomRegion(showroom.id) === region)),
    [region, showrooms]
  );
  const visibleShowrooms = compact ? showrooms : filteredShowrooms;
  const selected = visibleShowrooms.find((showroom) => showroom.id === selectedId) ?? visibleShowrooms[0];

  useEffect(() => {
    if (filteredShowrooms.length === 0 && showrooms.length > 0) setRegion('all');
  }, [filteredShowrooms.length, showrooms.length]);

  useEffect(() => {
    if (selected && selected.id !== selectedId) setSelectedId(selected.id);
  }, [selected, selectedId]);

  if (loading) {
    return <div className="store-finder-loading">Loading verified showrooms...</div>;
  }

  if (!selected) {
    return (
      <div className="store-finder-loading">
        Showroom data is temporarily unavailable. Please use chat or WhatsApp for a verified location.
      </div>
    );
  }

  const selectedIndex = showrooms.findIndex((item) => item.id === selected.id);
  const selectedPanelId = `showroom-panel-${selected.id}`;
  const selectAdjacentShowroom = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }
    event.preventDefault();
    const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
    const nextIndex = (index + (forward ? 1 : -1) + visibleShowrooms.length) % visibleShowrooms.length;
    const nextShowroom = visibleShowrooms[nextIndex];
    if (!nextShowroom) return;
    setSelectedId(nextShowroom.id);
    const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons?.[nextIndex]?.focus();
  };

  if (compact) {
    return (
      <div className="store-finder is-compact" data-reveal>
        <div className="store-tabs" role="tablist" aria-label="Sunaar showrooms">
          {showrooms.map((showroom, index) => (
            <button
              key={showroom.id}
              type="button"
              role="tab"
              aria-controls={selectedPanelId}
              aria-selected={selected.id === showroom.id}
              tabIndex={selected.id === showroom.id ? 0 : -1}
              className={selected.id === showroom.id ? 'active' : ''}
              onClick={() => setSelectedId(showroom.id)}
              onKeyDown={(event) => selectAdjacentShowroom(event, index)}
            >
              {showroomTabLabels[showroom.id] ?? showroom.city}
            </button>
          ))}
        </div>
        <div className="store-detail" id={selectedPanelId} role="tabpanel">
          <div className="store-map-mark" aria-hidden="true">
            <MapPin />
            <span>{String(selectedIndex + 1).padStart(2, '0')}</span>
          </div>
          <div>
            <p className="section-kicker">Verified showroom</p>
            <h3>{selected.name}</h3>
            <p>{selected.address}</p>
            <dl>
              <div>
                <dt>Timing</dt>
                <dd>{selected.timing}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{selected.phone}</dd>
              </div>
            </dl>
            <div className="store-actions">
              <a className="button-primary" href={`tel:${selected.phone.replace(/[^\d+]/g, '')}`}>
                <PhoneCall size={16} /> Call showroom
              </a>
              <button
                type="button"
                className="button-secondary"
                onClick={() => openChat(`${selected.name} ka address aur visit details batao`)}
              >
                Ask Sunaar <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="store-finder store-finder--directory" data-reveal>
      <div className="store-finder-toolbar">
        <div className="store-finder-count" aria-label={`${showrooms.length} verified Sunaar showrooms`}>
          <strong>{String(showrooms.length).padStart(2, '0')}</strong>
          <span>Verified locations with direct showroom contact</span>
        </div>
        <div className="store-region-filter" role="group" aria-label="Filter showrooms by region">
          {showroomRegions.map((item) => (
            <button
              key={item.id}
              type="button"
              className={region === item.id ? 'active' : ''}
              aria-pressed={region === item.id}
              onClick={() => setRegion(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="store-directory-layout">
        <div className="store-directory-list" role="tablist" aria-label="Choose a Sunaar showroom">
          {visibleShowrooms.map((showroom, index) => (
            <button
              key={showroom.id}
              type="button"
              role="tab"
              aria-controls={selectedPanelId}
              aria-selected={selected.id === showroom.id}
              tabIndex={selected.id === showroom.id ? 0 : -1}
              className={selected.id === showroom.id ? 'active' : ''}
              onClick={() => setSelectedId(showroom.id)}
              onKeyDown={(event) => selectAdjacentShowroom(event, index)}
            >
              <span className="store-directory-index">
                {String(showrooms.findIndex((item) => item.id === showroom.id) + 1).padStart(2, '0')}
              </span>
              <span className="store-directory-copy">
                <strong>{showroomTabLabels[showroom.id] ?? showroom.city}</strong>
                <small>{showroom.address}</small>
              </span>
              <ArrowRight className="store-directory-arrow" size={16} aria-hidden="true" />
            </button>
          ))}
        </div>

        <article key={selected.id} className="store-profile" id={selectedPanelId} role="tabpanel" aria-live="polite">
          <div className="store-profile-visual" aria-hidden="true">
            <div className="store-profile-visual-top">
              <MapPin />
              <span>{String(selectedIndex + 1).padStart(2, '0')}</span>
            </div>
            <strong>{showroomCodes[selected.id] ?? selected.city.slice(0, 3).toUpperCase()}</strong>
            <div className="store-network-codes">
              {(['chandigarh', 'delhi', 'jaipur'] as const).map((item) => (
                <span key={item} className={getShowroomRegion(selected.id) === item ? 'active' : ''}>
                  {item === 'chandigarh' ? 'CHD' : item === 'delhi' ? 'NCR' : 'JAI'}
                </span>
              ))}
            </div>
          </div>

          <div className="store-profile-copy">
            <p className="section-kicker">Verified showroom / {selected.city}</p>
            <h3>{selected.name}</h3>
            <p className="store-profile-address">
              <MapPin size={18} aria-hidden="true" />
              <span>{selected.address}</span>
            </p>
            <dl className="store-profile-meta">
              <div>
                <dt>
                  <Clock3 size={15} aria-hidden="true" /> Current timing
                </dt>
                <dd>{selected.timing}</dd>
              </div>
              <div>
                <dt>
                  <PhoneCall size={15} aria-hidden="true" /> Direct phone
                </dt>
                <dd>{selected.phone}</dd>
              </div>
            </dl>
            <div className="store-profile-actions">
              <a
                className="button-primary"
                href={getShowroomDirectionsUrl(selected)}
                target="_blank"
                rel="noreferrer"
              >
                <Navigation size={16} /> Directions
              </a>
              <a className="button-secondary" href={`tel:${selected.phone.replace(/[^\d+]/g, '')}`}>
                <PhoneCall size={16} /> Call
              </a>
              <button
                type="button"
                className="button-secondary"
                onClick={() => openChat(`${selected.name} ki visit plan karni hai. Timing aur details confirm karo.`)}
              >
                <MessageCircle size={16} /> Ask Sunaar
              </button>
              <Link className="button-secondary" to={storeRouteForId(selected.id)}>
                View showroom page <ArrowRight size={16} />
              </Link>
            </div>
            <p className="store-profile-note">
              Sunday and holiday timings can vary. Please call or WhatsApp before travelling.
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}
