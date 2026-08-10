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
    displayText: string;
    fetchedAt: string;
  } | null;
  showrooms: PublicShowroom[];
};

type SiteContextValue = {
  data: PublicSiteContext | null;
  loading: boolean;
  unavailable: boolean;
};

const SiteContext = createContext<SiteContextValue | null>(null);

export function SiteContextProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<PublicSiteContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    api<PublicSiteContext>('/api/public/site-context')
      .then((value) => {
        if (!active) return;
        setData(value);
        setUnavailable(false);
      })
      .catch(() => {
        if (active) setUnavailable(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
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

