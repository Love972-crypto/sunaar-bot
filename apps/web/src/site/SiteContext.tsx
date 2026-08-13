import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api';

export type PublicShowroom = {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  timing: string;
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

type SiteContextValue = {
  data: PublicSiteContext | null;
  loading: boolean;
  unavailable: boolean;
};

const SiteContext = createContext<SiteContextValue | null>(null);
const SITE_CONTEXT_CACHE_KEY = 'sunaar-public-site-context-v3';
const SITE_CONTEXT_CACHE_TTL_MS = 5 * 60 * 1000;

type CachedSiteContext = {
  value: PublicSiteContext;
  storedAt: number;
};

function readCachedSiteContext(): PublicSiteContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const cached = JSON.parse(window.sessionStorage.getItem(SITE_CONTEXT_CACHE_KEY) ?? 'null') as CachedSiteContext | null;
    if (!cached?.value || Date.now() - cached.storedAt > SITE_CONTEXT_CACHE_TTL_MS) return null;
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

export function invalidateSiteContextCache() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SITE_CONTEXT_CACHE_KEY);
  } catch {
    // A fresh API request still happens when storage is unavailable.
  }
}

export function SiteContextProvider({ children }: { children: ReactNode }) {
  const [cachedAtMount] = useState(readCachedSiteContext);
  const [data, setData] = useState<PublicSiteContext | null>(cachedAtMount);
  const [loading, setLoading] = useState(!cachedAtMount);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    let refreshing = false;
    const refresh = () => {
      if (refreshing) return;
      refreshing = true;
      api<PublicSiteContext>('/api/public/site-context')
        .then((value) => {
          if (!active) return;
          cacheSiteContext(value);
          setData(value);
          setUnavailable(false);
        })
        .catch(() => {
          if (active) setUnavailable(true);
        })
        .finally(() => {
          refreshing = false;
          if (active) setLoading(false);
        });
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, []);

  const value = useMemo(() => ({ data, loading, unavailable }), [data, loading, unavailable]);
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function useSiteContext() {
  const value = useContext(SiteContext);
  if (!value) throw new Error('useSiteContext must be used inside SiteContextProvider');
  return value;
}
