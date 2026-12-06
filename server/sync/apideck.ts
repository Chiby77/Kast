/**
 * Phase 2: one unified, read-only API for QuickBooks Online, Xero and Gusto (Apideck Unify).
 *   APIDECK_API_KEY, APIDECK_APP_ID
 * Apideck stores the OAuth credentials in its Vault; KAST only stores the consumer id (= user id).
 * Configure the Unify app with read-only scopes (accounting read, HRIS/payroll read).
 */
import { id, now, one, run } from '../db.js';
import { encrypt } from '../crypto.js';

export const apideckConfigured = () => !!(process.env.APIDECK_API_KEY && process.env.APIDECK_APP_ID);
const BASE = 'https://unify.apideck.com';

function headers(consumerId: string, serviceId?: string) {
  return {
    Authorization: `Bearer ${process.env.APIDECK_API_KEY}`,
    'x-apideck-app-id': String(process.env.APIDECK_APP_ID),
    'x-apideck-consumer-id': consumerId,
    'Content-Type': 'application/json',
    ...(serviceId ? { 'x-apideck-service-id': serviceId } : {}),
  };
}

async function get<T = any>(path: string, consumerId: string, serviceId?: string): Promise<T> {
  const r = await fetch(BASE + path, { headers: headers(consumerId, serviceId) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.message || data?.detail || `Apideck ${r.status}`);
  return data as T;
}

/** Hosted Vault page where the user connects QuickBooks / Xero / Gusto. */
export async function createVaultSession(userId: string, name: string, email: string, redirectUri: string) {
  const r = await fetch(`${BASE}/vault/sessions`, {
    method: 'POST',
    headers: headers(userId),
    body: JSON.stringify({ consumer_metadata: { account_name: name, user_name: name, email }, redirect_uri: redirectUri, settings: { unified_apis: ['accounting', 'hris'] } }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data?.data?.session_uri) throw new Error(data?.message || `Apideck ${r.status}`);
  if (!await one("SELECT 1 FROM connections WHERE user_id = ? AND provider = 'apideck'", userId))
    await run('INSERT INTO connections (id, user_id, provider, label, secret, created_at) VALUES (?,?,?,?,?,?)', id('conn'), userId, 'apideck', 'QuickBooks / Xero / Gusto', encrypt({ consumerId: userId }), now());
  return data.data.session_uri as string;
}

const num = (v: any): number => {
  if (typeof v === 'number') return v;
  if (v && typeof v === 'object') return num(v.total ?? v.value ?? v.amount);
  return Number(v) || 0;
};

export interface BooksSummary {
  sources: string[];
  revenueYtd: number | null;
  expensesYtd: number | null;
  netProfitYtd: number | null;
  grossPayrollYtd: number | null;
  notes: string[];
}

/** Reads year-to-date P&L (QuickBooks/Xero) and payroll totals (Gusto) for one user. Read-only. */
export async function pullBooks(userId: string): Promise<BooksSummary> {
  const year = new Date().getFullYear();
  const start = `${year}-01-01`;
  const end = new Date().toISOString().slice(0, 10);
  const conns = await get<{ data: Array<{ service_id: string; unified_api: string; state: string; name?: string }> }>('/vault/connections', userId);
  const live = (conns.data ?? []).filter((c) => c.state === 'callable');
  const out: BooksSummary = { sources: [], revenueYtd: null, expensesYtd: null, netProfitYtd: null, grossPayrollYtd: null, notes: [] };
  for (const c of live.filter((x) => x.unified_api === 'accounting')) {
    try {
      const pl = await get<{ data: any }>(`/accounting/profit-and-loss?filter[start_date]=${start}&filter[end_date]=${end}`, userId, c.service_id);
      const d = pl.data ?? {};
      const income = num(d.income);
      const expenses = num(d.expenses) + num(d.cost_of_goods_sold);
      out.revenueYtd = Math.round(income);
      out.expensesYtd = Math.round(expenses);
      out.netProfitYtd = Math.round(d.net_income !== undefined ? num(d.net_income) : income - expenses);
      out.sources.push(c.name || c.service_id);
      break;
    } catch (e) {
      out.notes.push(`${c.service_id}: ${(e as Error).message}`);
    }
  }
  for (const c of live.filter((x) => x.unified_api === 'hris')) {
    try {
      const pr = await get<{ data: any[] }>(`/hris/payrolls?filter[start_date]=${start}&filter[end_date]=${end}`, userId, c.service_id);
      const gross = (pr.data ?? []).reduce((s, p) => s + num(p?.totals?.gross_pay ?? p?.totals?.gross ?? p?.gross_pay), 0);
      out.grossPayrollYtd = Math.round(gross);
      out.sources.push(c.name || c.service_id);
      out.notes.push('Payroll is total gross wages. If you have staff, enter only your own officer wages.');
      break;
    } catch (e) {
      out.notes.push(`${c.service_id}: ${(e as Error).message}`);
    }
  }
  if (!live.length) out.notes.push('No connected accounting or payroll app yet. Use "Connect books & payroll" first.');
  await run("UPDATE connections SET last_sync_at = ?, last_summary = ? WHERE user_id = ? AND provider = 'apideck'", now(), JSON.stringify(out), userId);
  return out;
}
