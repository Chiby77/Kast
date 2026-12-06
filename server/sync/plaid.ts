/**
 * Plaid bank sync (Phase 1). Read-only: Transactions product only.
 *   PLAID_CLIENT_ID, PLAID_SECRET, PLAID_ENV = sandbox | production
 */
import { all, id, now, one, run } from '../db.js';
import { decrypt, encrypt } from '../crypto.js';

export const plaidConfigured = () => !!(process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET);
const base = () => `https://${process.env.PLAID_ENV === 'production' ? 'production' : 'sandbox'}.plaid.com`;

async function plaid<T = any>(path: string, body: Record<string, unknown>): Promise<T> {
  const r = await fetch(base() + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: process.env.PLAID_CLIENT_ID, secret: process.env.PLAID_SECRET, ...body }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error_message || data?.error_code || `Plaid ${r.status}`);
  return data as T;
}

export async function createLinkToken(userId: string, webhook?: string) {
  const d = await plaid<{ link_token: string }>('/link/token/create', {
    client_name: 'KAST',
    language: 'en',
    country_codes: ['US'],
    user: { client_user_id: userId },
    products: ['transactions'],
    transactions: { days_requested: 400 },
    ...(webhook ? { webhook } : {}),
  });
  return d.link_token;
}

export async function exchangePublicToken(userId: string, publicToken: string, institution: string | null) {
  const d = await plaid<{ access_token: string; item_id: string }>('/item/public_token/exchange', { public_token: publicToken });
  const cid = id('conn');
  await run(
    'INSERT INTO connections (id, user_id, provider, label, secret, created_at) VALUES (?,?,?,?,?,?)',
    cid,
    userId,
    'plaid',
    institution || 'Business bank',
    encrypt({ accessToken: d.access_token, itemId: d.item_id, cursor: null }),
    now()
  );
  return cid;
}

interface PlaidTxn {
  transaction_id: string;
  date: string;
  amount: number; // positive = money out
  name: string;
  merchant_name?: string | null;
  personal_finance_category?: { primary?: string; detailed?: string } | null;
}

/** Pulls new/changed transactions with /transactions/sync and stores them. */
export async function syncPlaid(connectionId: string) {
  const c = await one<any>('SELECT * FROM connections WHERE id = ?', connectionId);
  if (!c) throw new Error('Connection not found');
  const secret = decrypt<{ accessToken: string; itemId: string; cursor: string | null }>(c.secret);
  let cursor = secret.cursor;
  let hasMore = true;
  let pages = 0;
  while (hasMore && pages < 20) {
    const d = await plaid<{ added: PlaidTxn[]; modified: PlaidTxn[]; removed: Array<{ transaction_id: string }>; next_cursor: string; has_more: boolean }>('/transactions/sync', {
      access_token: secret.accessToken,
      cursor: cursor ?? undefined,
      count: 500,
    });
    for (const t of [...d.added, ...d.modified]) {
      await run(
        `INSERT INTO bank_txns (id, user_id, connection_id, date, amount, name, category, detailed) VALUES (?,?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET date=excluded.date, amount=excluded.amount, name=excluded.name, category=excluded.category, detailed=excluded.detailed`,
        t.transaction_id,
        c.user_id,
        c.id,
        t.date,
        t.amount,
        (t.merchant_name || t.name || '').slice(0, 160),
        t.personal_finance_category?.primary ?? null,
        t.personal_finance_category?.detailed ?? null
      );
    }
    for (const r of d.removed) await run('DELETE FROM bank_txns WHERE id = ?', r.transaction_id);
    cursor = d.next_cursor;
    hasMore = d.has_more;
    pages++;
  }
  await run('UPDATE connections SET secret = ?, last_sync_at = ?, last_error = NULL WHERE id = ?', encrypt({ ...secret, cursor }), now(), c.id);
}

export async function removePlaid(connectionId: string) {
  const c = await one<any>('SELECT * FROM connections WHERE id = ?', connectionId);
  if (!c) return;
  try {
    const s = decrypt<{ accessToken: string }>(c.secret);
    await plaid('/item/remove', { access_token: s.accessToken });
  } catch {
    /* already gone at Plaid */
  }
  await run('DELETE FROM bank_txns WHERE connection_id = ?', c.id);
  await run('DELETE FROM connections WHERE id = ?', c.id);
}

export interface BankSummary {
  revenueYtd: number;
  expensesYtd: number;
  payrollDebitsYtd: number;
  ownerTransfersYtd: number;
  quarters: Array<{ label: string; revenue: number }>;
  transactions: number;
  notes: string[];
}

/**
 * Classifies this year's bank activity. Payroll debits include payroll taxes
 * and any staff wages, and owner transfers are a best guess — the owner
 * confirms both before anything is saved.
 */
export async function summarizeBank(userId: string, ownerName: string, year = new Date().getFullYear()): Promise<BankSummary> {
  const txns = await all<{ date: string; amount: number; name: string; category: string | null; detailed: string | null }>('SELECT date, amount, name, category, detailed FROM bank_txns WHERE user_id = ? AND date >= ? AND date <= ?', userId, `${year}-01-01`, `${year}-12-31`);
  const nameParts = ownerName.toLowerCase().split(/\s+/).filter((p) => p.length > 2);
  let revenue = 0;
  let expenses = 0;
  let payroll = 0;
  let owner = 0;
  const q: Record<number, number> = {};
  for (const t of txns) {
    const name = (t.name || '').toLowerCase();
    const det = (t.detailed || '').toUpperCase();
    const pri = (t.category || '').toUpperCase();
    if (t.amount < 0) {
      if (det.includes('ACCOUNT_TRANSFER') || pri === 'LOAN_PAYMENTS' || det.includes('LOAN')) continue;
      revenue += -t.amount;
      const m = Number(t.date.slice(5, 7));
      const qq = Math.floor((m - 1) / 3) + 1;
      q[qq] = (q[qq] ?? 0) - t.amount;
      continue;
    }
    if (/gusto|adp|paychex|rippling|payroll|justworks|onpay/.test(name) || det.includes('PAYROLL')) payroll += t.amount;
    else if ((pri === 'TRANSFER_OUT' && (det.includes('ACCOUNT_TRANSFER') || nameParts.some((p) => name.includes(p)))) || /owner draw|distribution|shareholder/.test(name)) owner += t.amount;
    else if (pri !== 'TRANSFER_OUT' && pri !== 'LOAN_PAYMENTS') expenses += t.amount;
  }
  const r = Math.round;
  return {
    revenueYtd: r(revenue),
    expensesYtd: r(expenses),
    payrollDebitsYtd: r(payroll),
    ownerTransfersYtd: r(owner),
    quarters: Object.keys(q)
      .sort()
      .map((k) => ({ label: `Q${k}`, revenue: r(q[Number(k)]) })),
    transactions: txns.length,
    notes: [
      'Payroll debits include payroll taxes and any staff wages — enter your own W-2 wages if they differ.',
      'Owner transfers are transfers to your own accounts or payees matching your name. Remove anything that isn\'t a distribution.',
    ],
  };
}
