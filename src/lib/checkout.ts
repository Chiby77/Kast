import { api, ApiError } from './api';
import { toast } from '../components/ui';
import type { Billing } from '../../shared/catalog';

export function saveCheckup(plan: unknown) {
  try {
    localStorage.setItem('kast_checkup', JSON.stringify(plan));
  } catch {
    /* ignore */
  }
}

export function loadCheckup<T>(): T | null {
  try {
    const raw = localStorage.getItem('kast_checkup');
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Starts a Whop checkout; returns false when checkout isn't available (message already shown). */
export async function startCheckout(kind: 'tier' | 'upgrade' | 'rollover' | 'addon' | 'trial' | 'trial-fee', item: string, billing: Billing = 'annual', extra: { term?: number; acceptTerms?: boolean } = {}): Promise<boolean> {
  try {
    const { url } = await api.post<{ url: string }>('/billing/checkout', { kind, item, billing, ...extra });
    window.location.href = url;
    return true;
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Checkout is unavailable right now.', 'bad');
    return false;
  }
}
