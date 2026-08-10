import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  MapPin,
  Maximize2,
  MessageCircle,
  PhoneCall,
  ShieldCheck,
  X
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api';
import { useChatDock } from './ChatDockContext';
import { useSiteContext } from './SiteContext';
import type { JewelleryPiece, SiteImage } from './siteData';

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
  imagePosition = 'center',
  className = ''
}: {
  kicker: string;
  title: string;
  body: string;
  image: SiteImage;
  imagePosition?: string;
  className?: string;
}) {
  return (
    <section className={['page-hero', className].filter(Boolean).join(' ')}>
      <img
        src={image.src}
        width={image.width}
        height={image.height}
        alt={image.alt}
        loading="eager"
        decoding="async"
        style={{ objectPosition: imagePosition }}
        {...{ fetchpriority: 'high' }}
      />
      <div className="page-hero-shade" aria-hidden="true" />
      <div className="page-hero-copy">
        <p className="section-kicker">{kicker}</p>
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
  const [selected, setSelected] = useState<JewelleryPiece | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const lightboxOpenerRef = useRef<HTMLButtonElement | null>(null);
  const restoreLightboxFocusRef = useRef(true);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSelected(null);
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        lightboxRef.current?.querySelectorAll<HTMLElement>('.lightbox-content button') ?? []
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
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
  }, [selected]);

  return (
    <>
      <div className="jewellery-grid" aria-label={heading}>
        {pieces.map((piece, index) => (
          <article key={`${piece.name}-${index}`} className="jewellery-piece" data-reveal>
            <button
              type="button"
              className="piece-media"
              onClick={(event) => {
                lightboxOpenerRef.current = event.currentTarget;
                restoreLightboxFocusRef.current = true;
                setSelected(piece);
              }}
              aria-label={`View ${piece.name}`}
            >
              <img
                src={piece.src}
                width={piece.width}
                height={piece.height}
                alt={piece.alt}
                loading="lazy"
                decoding="async"
              />
              <span aria-hidden="true">
                <Maximize2 size={17} />
              </span>
            </button>
            <div className="piece-copy">
              <p>{piece.category}</p>
              <h3>{piece.name}</h3>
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
            onClick={() => setSelected(null)}
            aria-label="Close image"
          />
          <div className="lightbox-content">
            <button
              ref={closeButtonRef}
              className="lightbox-close"
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Close image"
            >
              <X />
            </button>
            <img src={selected.src} width={selected.width} height={selected.height} alt={selected.alt} />
            <div>
              <p>{selected.category}</p>
              <h2>{selected.name}</h2>
              <span>Price on request</span>
              <button
                type="button"
                onClick={() => {
                  restoreLightboxFocusRef.current = false;
                  setSelected(null);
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

  useEffect(() => {
    setLead((current) => ({ ...current, interest_category: defaultInterest || current.interest_category }));
  }, [defaultInterest]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!lead.name.trim() || !lead.phone.trim() || !lead.consent_flag || submitting) return;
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
  jaipur: 'Jaipur'
};

export function StoreFinder({ compact = false }: { compact?: boolean }) {
  const { data, loading } = useSiteContext();
  const { openChat } = useChatDock();
  const [selectedId, setSelectedId] = useState('');
  const showrooms = data?.showrooms ?? [];
  const selected = showrooms.find((showroom) => showroom.id === selectedId) ?? showrooms[0];

  useEffect(() => {
    if (!selectedId && showrooms[0]) setSelectedId(showrooms[0].id);
  }, [selectedId, showrooms]);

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

  return (
    <div className={`store-finder ${compact ? 'is-compact' : ''}`} data-reveal>
      <div className="store-tabs" role="tablist" aria-label="Sunaar showrooms">
        {showrooms.map((showroom) => (
          <button
            key={showroom.id}
            type="button"
            role="tab"
            aria-selected={selected.id === showroom.id}
            className={selected.id === showroom.id ? 'active' : ''}
            onClick={() => setSelectedId(showroom.id)}
          >
            {showroomTabLabels[showroom.id] ?? showroom.city}
          </button>
        ))}
      </div>
      <div className="store-detail">
        <div className="store-map-mark" aria-hidden="true">
          <MapPin />
          <span>{String(showrooms.findIndex((item) => item.id === selected.id) + 1).padStart(2, '0')}</span>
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
