import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import type { Entitlement } from '../../shared/catalog';

export interface Me {
  user: { id: string; email: string; name: string; role: 'owner' | 'cpa' | null; referralCode: string; createdAt: string } | null;
  isAdmin?: boolean;
  entitlement?: Entitlement & { startedAt: string | null };
  onboarded?: boolean;
  firm?: { verified: boolean; paused: boolean; pledgeSigned: boolean } | null;
}

export interface AppConfig {
  billingConfigured: boolean;
  plans: Record<string, boolean>;
}

const Ctx = createContext<{ me: Me | null; config: AppConfig | null; refresh: () => Promise<Me>; setMe: (m: Me) => void }>({
  me: null,
  config: null,
  refresh: async () => ({ user: null }),
  setMe: () => {},
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const refresh = useCallback(async () => {
    const m = await api.get<Me>('/me').catch(() => ({ user: null }) as Me);
    setMe(m);
    return m;
  }, []);
  useEffect(() => {
    refresh();
    api.get<AppConfig>('/config').then(setConfig).catch(() => setConfig({ billingConfigured: false, plans: {} }));
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref) {
      try {
        localStorage.setItem('kast_ref', ref);
      } catch {
        /* storage unavailable */
      }
    }
  }, [refresh]);
  return <Ctx.Provider value={{ me, config, refresh, setMe }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);

export function storedRef(): string | null {
  try {
    return localStorage.getItem('kast_ref');
  } catch {
    return null;
  }
}
