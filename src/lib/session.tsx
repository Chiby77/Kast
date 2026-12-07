import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import { identify } from './analytics';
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
    identify(m.user, m.entitlement?.tier);
    return m;
  }, []);
  useEffect(() => {
    refresh();
    api.get<AppConfig>('/config').then(setConfig).catch(() => setConfig({ billingConfigured: false, plans: {} }));
    const q = new URLSearchParams(window.location.search);
    const ref = q.get('ref');
    const pass = q.get('pass');
    try {
      if (ref) localStorage.setItem('kast_ref', ref);
      if (pass) localStorage.setItem('kast_pass', pass);
    } catch {
      /* storage unavailable */
    }
    // Count the click once per visitor; opening a gift pass starts its 48-hour clock.
    if (pass || ref) api.post('/ref/click', { code: pass || ref }).catch(() => {});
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

export function storedPass(): string | null {
  try {
    return localStorage.getItem('kast_pass');
  } catch {
    return null;
  }
}
