import { createContext, ReactNode, useContext, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { api } from '../api';
import type { Collection, SiteImage } from './siteData';

export type PublicShowroom = {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  timing: string;
  pincode?: string | null;
  email?: string | null;
  directionsUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export type PublicSiteContext = {
  brandName: string;
  whatsappUrl: string;
  goldRate: {
    rate22ktPerGram: number;
    rate22ktPer10g: number;
    ratesPer10g: Partial<Record<'24kt' | '22kt' | '18kt', number>>;
    displayText: string;
    fetchedAt: string;
    sourceType: 'owner_verified' | 'official_website';
  } | null;
  showrooms: PublicShowroom[];
};

export type PublishedMediaReference = {
  assetId?: string | null;
  src?: string | null;
  alt: string;
  width?: number | null;
  height?: number | null;
  focalX: number;
  focalY: number;
  focalMobileX?: number;
  focalMobileY?: number;
};

export type PublishedPage = {
  title: string;
  isVisible: boolean;
  seo: {
    title: string;
    description: string;
    shareImage?: PublishedMediaReference | null;
    noIndex?: boolean;
    author?: string;
    reviewedAt?: string | null;
  };
  sections: Record<string, unknown>;
};

export type PublishedCollection = {
  slug: string;
  title: string;
  displayOrder?: number;
  isVisible?: boolean;
  eyebrow: string;
  shortDescription: string;
  story: string;
  enquiryText: string;
  heroMode: 'wide' | 'portrait';
  hero: PublishedMediaReference;
  heroMobile?: PublishedMediaReference | null;
  gallery: Array<{
    id: string;
    name: string;
    category: string;
    description?: string;
    enquiryText: string;
    isVisible?: boolean;
    media: PublishedMediaReference;
    mobileMedia?: PublishedMediaReference | null;
  }>;
};

export type PublishedBusinessFact = {
  text?: string;
  enabled?: boolean;
  amount?: number;
  unit?: string;
  url?: string;
  phone?: string;
  details?: Record<string, unknown>;
  [key: string]: unknown;
};

export type PublishedSiteSnapshot = {
  schemaVersion: 1;
  version: number;
  publishedAt: string;
  pages: Record<string, PublishedPage>;
  collections: PublishedCollection[];
  businessFacts: Record<string, PublishedBusinessFact>;
  stores: Array<Omit<PublicShowroom, 'id'> & {
    key: string;
    displayOrder?: number;
    isVisible?: boolean;
    pincode?: string | null;
    directionsUrl?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  }>;
  media: Record<string, {
    id: string;
    mediaType: 'image' | 'video';
    mimeType: string;
    width: number | null;
    height: number | null;
    durationSeconds: number | null;
    altText: string;
    focalX: number;
    focalY: number;
    focalMobileX?: number;
    focalMobileY?: number;
    url: string;
    thumbnailUrl: string | null;
    posterUrl: string | null;
  }>;
};

type SiteContextValue = {
  data: PublicSiteContext | null;
  content: PublishedSiteSnapshot | null;
  loading: boolean;
  unavailable: boolean;
  contentUnavailable: boolean;
  previewMode: boolean;
};

const SiteContext = createContext<SiteContextValue | null>(null);
const SITE_CONTEXT_CACHE_KEY = 'sunaar-public-site-context-v4';
const SITE_CONTENT_CACHE_KEY = 'sunaar-public-site-content-v1';
const SITE_CONTEXT_UPDATE_CHANNEL = 'sunaar-site-content-updates-v1';
const SITE_CONTEXT_UPDATE_STORAGE_KEY = 'sunaar-site-content-update-signal-v1';
const SITE_CONTEXT_CACHE_TTL_MS = 5 * 60 * 1000;
const BOT_SETTINGS_CACHE_KEY = 'sunaar-public-bot-settings-v1';

type CachedSiteContext = {
  value: PublicSiteContext;
  storedAt: number;
};

type CachedSiteContent = {
  value: PublishedSiteSnapshot;
  storedAt: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isPublicSiteContext(value: unknown): value is PublicSiteContext {
  if (!isRecord(value) || !Array.isArray(value.showrooms)) return false;
  const validGoldRate = value.goldRate === null || (
    isRecord(value.goldRate) &&
    typeof value.goldRate.rate22ktPerGram === 'number' &&
    typeof value.goldRate.rate22ktPer10g === 'number'
  );
  return (
    typeof value.brandName === 'string' &&
    typeof value.whatsappUrl === 'string' &&
    validGoldRate &&
    value.showrooms.every((showroom) => (
      isRecord(showroom) &&
      typeof showroom.id === 'string' &&
      typeof showroom.name === 'string' &&
      typeof showroom.city === 'string' &&
      typeof showroom.address === 'string' &&
      typeof showroom.phone === 'string' &&
      typeof showroom.timing === 'string'
    ))
  );
}

function isPublishedSiteSnapshot(value: unknown): value is PublishedSiteSnapshot {
  return (
    isRecord(value) &&
    value.schemaVersion === 1 &&
    typeof value.version === 'number' &&
    typeof value.publishedAt === 'string' &&
    isRecord(value.pages) &&
    Array.isArray(value.collections) &&
    isRecord(value.businessFacts) &&
    Array.isArray(value.stores) &&
    isRecord(value.media)
  );
}

export function samePublicSiteContext(
  left: PublicSiteContext | null,
  right: PublicSiteContext | null
) {
  if (left === right) return true;
  if (!left || !right) return false;
  return JSON.stringify(left) === JSON.stringify(right);
}

export function samePublishedSiteSnapshot(
  left: PublishedSiteSnapshot | null,
  right: PublishedSiteSnapshot | null
) {
  if (left === right) return true;
  if (!left || !right) return false;
  if (left.version !== right.version || left.publishedAt !== right.publishedAt) return false;
  return JSON.stringify(left) === JSON.stringify(right);
}

function readCachedSiteContext(): PublicSiteContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const cached = JSON.parse(window.sessionStorage.getItem(SITE_CONTEXT_CACHE_KEY) ?? 'null') as CachedSiteContext | null;
    if (
      !cached ||
      typeof cached.storedAt !== 'number' ||
      !isPublicSiteContext(cached.value) ||
      Date.now() - cached.storedAt > SITE_CONTEXT_CACHE_TTL_MS
    ) return null;
    return cached.value;
  } catch {
    return null;
  }
}

function cacheSiteContext(value: PublicSiteContext) {
  try {
    window.sessionStorage.setItem(
      SITE_CONTEXT_CACHE_KEY,
      JSON.stringify({ value, storedAt: Date.now() } satisfies CachedSiteContext)
    );
  } catch {
    // Public data still works when browser storage is unavailable.
  }
}

function readCachedSiteContent(): PublishedSiteSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const cached = JSON.parse(window.sessionStorage.getItem(SITE_CONTENT_CACHE_KEY) ?? 'null') as CachedSiteContent | null;
    if (
      !cached ||
      typeof cached.storedAt !== 'number' ||
      !isPublishedSiteSnapshot(cached.value) ||
      Date.now() - cached.storedAt > SITE_CONTEXT_CACHE_TTL_MS
    ) return null;
    return cached.value;
  } catch {
    return null;
  }
}

function cacheSiteContent(value: PublishedSiteSnapshot) {
  try {
    window.sessionStorage.setItem(
      SITE_CONTENT_CACHE_KEY,
      JSON.stringify({ value, storedAt: Date.now() } satisfies CachedSiteContent)
    );
  } catch {
    // The published website still renders when browser storage is unavailable.
  }
}

function clearSiteContextCache() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SITE_CONTEXT_CACHE_KEY);
    window.sessionStorage.removeItem(SITE_CONTENT_CACHE_KEY);
    window.sessionStorage.removeItem(BOT_SETTINGS_CACHE_KEY);
  } catch {
    // A fresh API request still happens when storage is unavailable.
  }
}

export function invalidateSiteContextCache() {
  if (typeof window === 'undefined') return;
  clearSiteContextCache();

  try {
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel(SITE_CONTEXT_UPDATE_CHANNEL);
      channel.postMessage({ type: 'published-content-changed', at: Date.now() });
      channel.close();
    }
  } catch {
    // The storage signal below remains available in older or restricted browsers.
  }

  try {
    window.localStorage.setItem(
      SITE_CONTEXT_UPDATE_STORAGE_KEY,
      `${Date.now()}-${Math.random().toString(36).slice(2)}`
    );
  } catch {
    // Other tabs still refresh on visibility change and the one-minute safety poll.
  }
}

export function SiteContextProvider({ children }: { children: ReactNode }) {
  const [previewMode] = useState(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('sitePreview') === 'draft'
  );
  const [cachedAtMount] = useState(() => previewMode ? null : readCachedSiteContext());
  const [cachedContentAtMount] = useState(() => previewMode ? null : readCachedSiteContent());
  const [data, setData] = useState<PublicSiteContext | null>(cachedAtMount);
  const [content, setContent] = useState<PublishedSiteSnapshot | null>(cachedContentAtMount);
  const [loading, setLoading] = useState(!cachedAtMount || !cachedContentAtMount);
  const [unavailable, setUnavailable] = useState(false);
  const [contentUnavailable, setContentUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    let requestSequence = 0;
    let activeRequestId: number | null = null;
    let pendingInvalidation = false;
    let activeController: AbortController | null = null;
    let activeTimeout: number | null = null;
    const refresh = () => {
      if (activeRequestId !== null) return;
      const requestId = ++requestSequence;
      const controller = new AbortController();
      activeRequestId = requestId;
      activeController = controller;
      activeTimeout = window.setTimeout(() => controller.abort(), 15_000);
      Promise.allSettled([
        api<PublicSiteContext>('/api/public/site-context', { signal: controller.signal }),
        api<{ snapshot: PublishedSiteSnapshot | null }>(
          previewMode ? '/api/internal/website-admin/preview' : '/api/public/site-content',
          { signal: controller.signal }
        )
      ]).then(([contextResult, contentResult]) => {
        if (!active || requestId !== requestSequence) return;
        const nextContent = contentResult.status === 'fulfilled' ? contentResult.value.snapshot : null;
        if (contentResult.status === 'fulfilled' && contentResult.value.snapshot) {
          if (!previewMode) cacheSiteContent(contentResult.value.snapshot);
          setContent((current) => (
            samePublishedSiteSnapshot(current, contentResult.value.snapshot)
              ? current
              : contentResult.value.snapshot
          ));
          setContentUnavailable(false);
        } else {
          setContentUnavailable(true);
        }
        if (previewMode && nextContent) {
          const previewContext = siteContextFromSnapshot(
            nextContent,
            contextResult.status === 'fulfilled' ? contextResult.value : null
          );
          setData((current) => samePublicSiteContext(current, previewContext) ? current : previewContext);
          setUnavailable(false);
        } else if (contextResult.status === 'fulfilled') {
          cacheSiteContext(contextResult.value);
          setData((current) => (
            samePublicSiteContext(current, contextResult.value) ? current : contextResult.value
          ));
          setUnavailable(false);
        } else {
          setUnavailable(true);
        }
      }).finally(() => {
        if (activeTimeout !== null) {
          window.clearTimeout(activeTimeout);
          activeTimeout = null;
        }
        if (activeController === controller) activeController = null;
        if (activeRequestId === requestId) activeRequestId = null;
        if (!active) return;
        setLoading(false);
        if (pendingInvalidation) {
          pendingInvalidation = false;
          refresh();
        }
      });
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const refreshAfterPublish = () => {
      clearSiteContextCache();
      if (activeRequestId !== null) {
        pendingInvalidation = true;
        requestSequence += 1;
        return;
      }
      refresh();
    };
    const refreshFromStorage = (event: StorageEvent) => {
      if (event.key === SITE_CONTEXT_UPDATE_STORAGE_KEY) refreshAfterPublish();
    };
    let updateChannel: BroadcastChannel | null = null;
    try {
      if ('BroadcastChannel' in window) {
        updateChannel = new BroadcastChannel(SITE_CONTEXT_UPDATE_CHANNEL);
        updateChannel.addEventListener('message', refreshAfterPublish);
      }
    } catch {
      updateChannel = null;
    }
    refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 60_000);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener('storage', refreshFromStorage);
    return () => {
      active = false;
      requestSequence += 1;
      pendingInvalidation = false;
      activeController?.abort();
      if (activeTimeout !== null) window.clearTimeout(activeTimeout);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.removeEventListener('storage', refreshFromStorage);
      updateChannel?.removeEventListener('message', refreshAfterPublish);
      updateChannel?.close();
    };
  }, [previewMode]);

  const value = useMemo(
    () => ({ data, content, loading, unavailable, contentUnavailable, previewMode }),
    [content, contentUnavailable, data, loading, previewMode, unavailable]
  );
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

function siteContextFromSnapshot(
  snapshot: PublishedSiteSnapshot,
  liveContext: PublicSiteContext | null
): PublicSiteContext {
  const brandName = snapshot.businessFacts['brand.name']?.text;
  const whatsappUrl = snapshot.businessFacts['contact.whatsapp']?.url;
  return {
    brandName: typeof brandName === 'string' && brandName.trim()
      ? brandName
      : liveContext?.brandName ?? 'Sunaar The Jeweller',
    whatsappUrl: typeof whatsappUrl === 'string' && whatsappUrl.trim()
      ? whatsappUrl
      : liveContext?.whatsappUrl ?? 'https://wa.me/917028970289',
    goldRate: liveContext?.goldRate ?? null,
    showrooms: snapshot.stores
      .filter((store) => store.isVisible !== false)
      .sort((left, right) => (left.displayOrder ?? 0) - (right.displayOrder ?? 0))
      .map((store) => ({
        id: store.key,
        name: store.name,
        city: store.city,
        address: store.address,
        phone: store.phone,
        timing: store.timing
      }))
  };
}

export function usePublishedPage(slug: string) {
  return useSiteContext().content?.pages[slug] ?? null;
}

export function useManagedPageSections<T extends Record<string, unknown>>(slug: string, fallback: T): T {
  const page = usePublishedPage(slug);
  return useMemo(
    () => mergeManagedContent(fallback, page?.sections) as T,
    [fallback, page?.sections]
  );
}

export function usePublishedBusinessFact(key: string) {
  return useSiteContext().content?.businessFacts[key] ?? null;
}

export function usePublishedCollections(fallback: Collection[]) {
  const { content } = useSiteContext();
  return useMemo(() => mapPublishedCollections(content, fallback), [content, fallback]);
}

export function mapPublishedCollections(content: PublishedSiteSnapshot | null, fallback: Collection[]) {
  if (!content) return fallback;
  return [...content.collections]
    .filter((collection) => collection.isVisible !== false)
    .sort((left, right) => (left.displayOrder ?? 0) - (right.displayOrder ?? 0))
    .map((collection): Collection => ({
      slug: collection.slug,
      title: collection.title,
      eyebrow: collection.eyebrow,
      shortDescription: collection.shortDescription,
      story: collection.story,
      heroMode: collection.heroMode,
      hero: {
        ...resolvePublishedImage(collection.hero, content),
        mobile: collection.heroMobile
          ? resolvePublishedImage(collection.heroMobile, content)
          : undefined
      },
      pieces: collection.gallery
        .filter((piece) => piece.isVisible !== false)
        .map((piece) => ({
          ...resolvePublishedImage(piece.media, content),
          mobile: piece.mobileMedia
            ? resolvePublishedImage(piece.mobileMedia, content)
            : undefined,
          name: piece.name,
          category: piece.category,
          description: piece.description,
          enquiry: piece.enquiryText
        }))
    }));
}

export function resolvePublishedImage(reference: PublishedMediaReference, content: PublishedSiteSnapshot): SiteImage {
  const asset = reference.assetId ? content.media[reference.assetId] : null;
  return {
    src: asset?.url ?? reference.src ?? '',
    width: reference.width ?? asset?.width ?? 1600,
    height: reference.height ?? asset?.height ?? 900,
    alt: reference.alt || asset?.altText || '',
    focalX: reference.focalX ?? asset?.focalX ?? 0.5,
    focalY: reference.focalY ?? asset?.focalY ?? 0.5,
    focalMobileX: reference.focalMobileX ?? asset?.focalMobileX ?? reference.focalX ?? asset?.focalX ?? 0.5,
    focalMobileY: reference.focalMobileY ?? asset?.focalMobileY ?? reference.focalY ?? asset?.focalY ?? 0.5
  };
}

export function focalPointStyle(image: Pick<SiteImage, 'focalX' | 'focalY' | 'focalMobileX' | 'focalMobileY'>): CSSProperties | undefined {
  if (
    image.focalX === undefined
    && image.focalY === undefined
    && image.focalMobileX === undefined
    && image.focalMobileY === undefined
  ) return undefined;
  return {
    objectPosition: `${(image.focalX ?? 0.5) * 100}% ${(image.focalY ?? 0.5) * 100}%`,
    '--sunaar-mobile-focal': `${(image.focalMobileX ?? image.focalX ?? 0.5) * 100}% ${(image.focalMobileY ?? image.focalY ?? 0.5) * 100}%`
  } as CSSProperties;
}

function mergeManagedContent(defaultValue: unknown, publishedValue: unknown): unknown {
  if (publishedValue === undefined) return defaultValue;
  if (Array.isArray(defaultValue)) return Array.isArray(publishedValue) ? publishedValue : defaultValue;
  if (
    defaultValue &&
    publishedValue &&
    typeof defaultValue === 'object' &&
    typeof publishedValue === 'object' &&
    !Array.isArray(publishedValue)
  ) {
    const defaults = defaultValue as Record<string, unknown>;
    const published = publishedValue as Record<string, unknown>;
    return Object.fromEntries(
      Array.from(new Set([...Object.keys(defaults), ...Object.keys(published)]))
        .map((key) => [key, mergeManagedContent(defaults[key], published[key])])
    );
  }
  return publishedValue;
}

export type ManagedPageHero = {
  kicker: string;
  title: string;
  body: string;
  image: SiteImage;
  imagePosition: string;
  isVisible: boolean;
};

export function resolveManagedHeroImage(
  candidate: Record<string, unknown> | null,
  content: PublishedSiteSnapshot | null,
  fallback: SiteImage
): SiteImage {
  if (!content || !candidate || (!candidate.assetId && !candidate.src)) return fallback;

  return resolvePublishedImage({
    assetId: typeof candidate.assetId === 'string' ? candidate.assetId : null,
    src: typeof candidate.src === 'string' ? candidate.src : null,
    alt: typeof candidate.alt === 'string' && candidate.alt.trim() ? candidate.alt : fallback.alt,
    width: typeof candidate.width === 'number' ? candidate.width : null,
    height: typeof candidate.height === 'number' ? candidate.height : null,
    focalX: typeof candidate.focalX === 'number' ? candidate.focalX : fallback.focalX ?? 0.5,
    focalY: typeof candidate.focalY === 'number' ? candidate.focalY : fallback.focalY ?? 0.5,
    focalMobileX: typeof candidate.focalMobileX === 'number' ? candidate.focalMobileX : fallback.focalMobileX,
    focalMobileY: typeof candidate.focalMobileY === 'number' ? candidate.focalMobileY : fallback.focalMobileY
  }, content);
}

export function useManagedPageHero(slug: string, fallback: Omit<ManagedPageHero, 'isVisible'>): ManagedPageHero {
  const { content } = useSiteContext();
  return useMemo(() => {
    const page = content?.pages[slug];
    const hero = page?.sections.hero && typeof page.sections.hero === 'object' && !Array.isArray(page.sections.hero)
      ? page.sections.hero as Record<string, unknown>
      : {};
    const candidate = hero.media && typeof hero.media === 'object' && !Array.isArray(hero.media)
      ? hero.media as Record<string, unknown>
      : null;
    const image = resolveManagedHeroImage(candidate, content ?? null, fallback.image);
    return {
      kicker: typeof hero.eyebrow === 'string' && hero.eyebrow.trim() ? hero.eyebrow : fallback.kicker,
      title: typeof hero.heading === 'string' && hero.heading.trim() ? hero.heading : fallback.title,
      body: typeof hero.description === 'string' && hero.description.trim() ? hero.description : fallback.body,
      image,
      imagePosition: image.focalX !== undefined || image.focalY !== undefined
        ? `${(image.focalX ?? 0.5) * 100}% ${(image.focalY ?? 0.5) * 100}%`
        : fallback.imagePosition,
      isVisible: page?.isVisible !== false
    };
  }, [content, fallback, slug]);
}

export function useSiteContext() {
  const value = useContext(SiteContext);
  if (!value) throw new Error('useSiteContext must be used inside SiteContextProvider');
  return value;
}
