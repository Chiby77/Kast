/**
 * Whop billing: server-created checkout configurations + Standard Webhooks
 * verification. Plan IDs come from env so nothing breaks when you re-create
 * plans in the Whop dashboard.
 *
 *   WHOP_PLAN_<TIER>_<BILLING>      e.g. WHOP_PLAN_STEADY_ANNUAL, WHOP_PLAN_SCALE_MONTHLY
 *   WHOP_PLAN_UPGRADE_<FROM>_<TO>   e.g. WHOP_PLAN_UPGRADE_STEADY_VIP (difference price)
 *   WHOP_PLAN_ROLLOVER_VIP          the $800 "Win Your Money Back" upgrade
 *   WHOP_PLAN_GUEST_STEADY          the referred-friend $1,097 annual plan
 *   WHOP_PLAN_ADDON_<ID>            e.g. WHOP_PLAN_ADDON_SOLO401K, WHOP_PLAN_ADDON_AUDIT_DEFENSE
 */
import crypto from 'node:crypto';
import { ADDONS, TIERS, type Billing } from '../shared/catalog.js';

export type CheckoutKind = 'tier' | 'upgrade' | 'rollover' | 'guest' | 'addon' | 'trial' | 'trial-fee';
export interface CheckoutMeta {
  user_id: string;
  kind: CheckoutKind;
  item: string; // tier id or add-on id
  billing?: Billing;
  /** Continuity prepay: months paid for (free months are added on top). */
  term?: number;
}

const envKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, '_');

export function planEnvName(kind: CheckoutKind, item: string, billing?: Billing, from?: string): string {
  switch (kind) {
    case 'tier':
      return `WHOP_PLAN_${envKey(item)}_${envKey(billing ?? 'annual')}`;
    case 'upgrade':
      return `WHOP_PLAN_UPGRADE_${envKey(from ?? '')}_${envKey(item)}${billing === 'monthly' ? '_MONTHLY' : ''}`;
    case 'rollover':
      return 'WHOP_PLAN_ROLLOVER_VIP';
    case 'guest':
      return 'WHOP_PLAN_GUEST_STEADY';
    case 'addon':
      return `WHOP_PLAN_ADDON_${envKey(item)}`;
    case 'trial':
      return 'WHOP_PLAN_TRIAL_STEADY';
    case 'trial-fee':
      return 'WHOP_PLAN_TRIAL_FEE';
  }
}

export const prepayEnvName = (addon: string, months: number) => `WHOP_PLAN_ADDON_${envKey(addon)}_PREPAY_${months}`;

export const planId = (name: string) => (process.env[name] || '').trim() || null;

export function billingConfigured() {
  return !!(process.env.WHOP_API_KEY && process.env.WHOP_COMPANY_ID);
}

/** Every plan env var the catalog expects, and whether it is set. Shown in Admin → Billing. */
export function billingChecklist() {
  const rows: Array<{ env: string; label: string; set: boolean }> = [];
  for (const t of TIERS) for (const b of ['annual', 'monthly'] as Billing[]) rows.push({ env: planEnvName('tier', t.id, b), label: `${t.name} (${b})`, set: !!planId(planEnvName('tier', t.id, b)) });
  const ups: Array<[string, string]> = [['solo', 'steady'], ['steady', 'vip'], ['scale', 'signature'], ['signature', 'partner']];
  for (const [f, t] of ups) rows.push({ env: planEnvName('upgrade', t, 'annual', f), label: `Earned rollover ${f} → ${t} (annual difference only)`, set: !!planId(planEnvName('upgrade', t, 'annual', f)) });
  rows.push({ env: 'WHOP_PLAN_ROLLOVER_VIP', label: 'Earned VIP upgrade: Steady → Own Your Time ($1,000)', set: !!planId('WHOP_PLAN_ROLLOVER_VIP') });
  rows.push({ env: 'WHOP_PLAN_GUEST_STEADY', label: 'Gift pass: Steady Cashflow annual, $100 off ($1,397)', set: !!planId('WHOP_PLAN_GUEST_STEADY') });
  for (const a of ADDONS.filter((x) => x.phase === 'now')) rows.push({ env: planEnvName('addon', a.id), label: `Add-on: ${a.title}`, set: !!planId(planEnvName('addon', a.id)) });
  rows.push({ env: 'WHOP_PLAN_ADDON_FILING_VIP', label: 'Add-on: Form 1120-S with $500 VIP voucher ($1,900)', set: !!planId('WHOP_PLAN_ADDON_FILING_VIP') });
  for (const a of ADDONS.filter((x) => x.phase === 'now' && x.prepay))
    for (const p of a.prepay!) rows.push({ env: prepayEnvName(a.id, p.months), label: `Prepay: ${a.title}, ${p.months} months ($${(a.price * p.months).toLocaleString('en-US')}, ${p.months + p.free} months of access)`, set: !!planId(prepayEnvName(a.id, p.months)) });
  rows.push({ env: 'WHOP_PLAN_TRIAL_STEADY', label: 'Accountability trial: Steady Cashflow monthly ($159) with a 90-day free trial, card required', set: !!planId('WHOP_PLAN_TRIAL_STEADY') });
  rows.push({ env: 'WHOP_PLAN_TRIAL_FEE', label: 'Accountability trial fee ($297 one-time)', set: !!planId('WHOP_PLAN_TRIAL_FEE') });
  return { apiKey: !!process.env.WHOP_API_KEY, companyId: !!process.env.WHOP_COMPANY_ID, webhookSecret: !!process.env.WHOP_WEBHOOK_SECRET, environment: whopEnv(), plans: rows };
}

const whopEnv = () => (process.env.WHOP_ENVIRONMENT === 'sandbox' ? 'sandbox' : 'production');
const apiBase = () => (whopEnv() === 'sandbox' ? 'https://sandbox-api.whop.com/api/v1' : 'https://api.whop.com/api/v1');

export async function createCheckout(plan: string, meta: CheckoutMeta, redirectUrl: string): Promise<string> {
  const headers = { Authorization: `Bearer ${process.env.WHOP_API_KEY}`, 'Content-Type': 'application/json' };
  const metadata = Object.fromEntries(Object.entries(meta).filter(([, v]) => v !== undefined));
  // The current API calls a plan a "variant"; the legacy API uses plan_id. Try current first.
  const attempts = [
    { variant_id: plan, metadata, redirect_url: redirectUrl },
    { plan_id: plan, metadata, redirect_url: redirectUrl },
  ];
  let lastError = '';
  for (const body of attempts) {
    const r = await fetch(`${apiBase()}/checkout_configurations`, { method: 'POST', headers, body: JSON.stringify(body) });
    const text = await r.text();
    if (r.ok) {
      const data = JSON.parse(text);
      if (data.purchase_url) return data.purchase_url as string;
      if (data.id) return `https://whop.com/checkout/${data.id}/`;
    }
    lastError = `${r.status} ${text.slice(0, 300)}`;
    if (r.status === 401 || r.status === 403) break;
  }
  throw new Error(`Whop checkout failed: ${lastError}`);
}

/** Standard Webhooks signature check (webhook-id, webhook-timestamp, webhook-signature). */
export function verifyWebhook(raw: string, headers: Record<string, unknown>, secret: string): boolean {
  const msgId = String(headers['webhook-id'] ?? '');
  const ts = String(headers['webhook-timestamp'] ?? '');
  const sigHeader = String(headers['webhook-signature'] ?? '');
  if (!msgId || !ts || !sigHeader) return false;
  const age = Math.abs(Date.now() / 1000 - Number(ts));
  if (!Number.isFinite(age) || age > 300) return false;
  const key = secret.startsWith('whsec_') ? Buffer.from(secret.slice(6), 'base64') : secret.startsWith('ws_') ? Buffer.from(secret.slice(3), 'base64') : Buffer.from(secret, 'utf8');
  const expected = crypto.createHmac('sha256', key).update(`${msgId}.${ts}.${raw}`).digest();
  return sigHeader.split(' ').some((part) => {
    const [, sig] = part.split(',');
    if (!sig) return false;
    const got = Buffer.from(sig, 'base64');
    return got.length === expected.length && crypto.timingSafeEqual(got, expected);
  });
}

/** Reverse lookup when a webhook arrives without our metadata. */
export function metaFromPlan(plan: string | undefined | null): Omit<CheckoutMeta, 'user_id'> | null {
  if (!plan) return null;
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== plan || !k.startsWith('WHOP_PLAN_')) continue;
    const rest = k.slice('WHOP_PLAN_'.length);
    if (rest === 'ROLLOVER_VIP') return { kind: 'rollover', item: 'vip', billing: 'annual' };
    if (rest === 'GUEST_STEADY') return { kind: 'guest', item: 'steady', billing: 'annual' };
    if (rest === 'ADDON_FILING_VIP') return { kind: 'addon', item: 'filing' };
    if (rest === 'TRIAL_STEADY') return { kind: 'trial', item: 'steady', billing: 'monthly' };
    if (rest === 'TRIAL_FEE') return { kind: 'trial-fee', item: 'steady' };
    const pre = rest.match(/^ADDON_(.+)_PREPAY_(\d+)$/);
    if (pre) {
      const a = ADDONS.find((x) => envKey(x.id) === pre[1]);
      if (a) return { kind: 'addon', item: a.id, term: Number(pre[2]) };
    }
    if (rest.startsWith('ADDON_')) {
      const a = ADDONS.find((x) => envKey(x.id) === rest.slice(6));
      if (a) return { kind: 'addon', item: a.id };
    }
    if (rest.startsWith('UPGRADE_')) {
      const parts = rest.split('_');
      return { kind: 'upgrade', item: parts[2].toLowerCase(), billing: parts[3] === 'MONTHLY' ? 'monthly' : 'annual' };
    }
    const [tier, billing] = rest.split('_');
    if (TIERS.some((t) => envKey(t.id) === tier)) return { kind: 'tier', item: tier.toLowerCase(), billing: billing === 'MONTHLY' ? 'monthly' : 'annual' };
  }
  return null;
}
