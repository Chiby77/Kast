import { useEffect, useState } from 'react';
import { Landmark, BookOpen, RefreshCw, Unplug, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Badge, Button, Card, Field, MoneyInput, Notice, cx, money, toast } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import type { WS } from './OwnerApp';

interface Conn {
  id: string;
  provider: 'plaid' | 'apideck';
  label: string;
  autoApply: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
}
interface Status {
  plaid: boolean;
  plaidEnv: string;
  apideck: boolean;
  connections: Conn[];
}
interface Bank {
  revenueYtd: number;
  expensesYtd: number;
  payrollDebitsYtd: number;
  ownerTransfersYtd: number;
  quarters: Array<{ label: string; revenue: number }>;
  transactions: number;
  notes: string[];
}
interface Books {
  sources: string[];
  revenueYtd: number | null;
  expensesYtd: number | null;
  netProfitYtd: number | null;
  grossPayrollYtd: number | null;
  notes: string[];
}

declare global {
  interface Window {
    Plaid?: { create: (cfg: { token: string; onSuccess: (publicToken: string, meta: { institution?: { name?: string } }) => void; onExit?: () => void }) => { open: () => void } };
  }
}

function loadPlaidScript(): Promise<void> {
  if (window.Plaid) return Promise.resolve();
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';
    s.onload = () => ok();
    s.onerror = () => no(new Error('Could not load Plaid'));
    document.head.appendChild(s);
  });
}

export function SyncCard({ onApplied }: { onApplied: (ws: WS) => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [review, setReview] = useState<{ bank: Bank | null; books: Books | null; errors: string[] } | null>(null);
  const [form, setForm] = useState({ ytdSalary: 0, ytdDistributions: 0, autoApply: true, useBankPayroll: false, updatePlan: false });

  useEffect(() => {
    api.get<Status>('/sync/status').then(setStatus).catch(() => setStatus(null));
    if (new URLSearchParams(window.location.search).get('connected')) toast('Connected. Press "Sync now" to pull your numbers.');
  }, []);

  const openReview = (r: { bank: Bank | null; books: Books | null; errors: string[] }) => {
    setReview(r);
    setForm((f) => ({
      ...f,
      ytdSalary: r.books?.grossPayrollYtd ?? (f.useBankPayroll ? r.bank?.payrollDebitsYtd ?? 0 : f.ytdSalary),
      ytdDistributions: r.bank?.ownerTransfersYtd ?? f.ytdDistributions,
    }));
  };

  const connectBank = async () => {
    setBusy('plaid');
    try {
      const { linkToken } = await api.post<{ linkToken: string }>('/sync/plaid/link-token');
      await loadPlaidScript();
      window.Plaid!.create({
        token: linkToken,
        onSuccess: async (publicToken, meta) => {
          try {
            const r = await api.post<{ summary: Bank; status: Conn[] }>('/sync/plaid/exchange', { publicToken, institution: meta.institution?.name });
            setStatus((s) => (s ? { ...s, connections: r.status } : s));
            openReview({ bank: r.summary, books: null, errors: [] });
            toast('Bank connected. Check the numbers below.');
          } catch (e) {
            toast(e instanceof ApiError ? e.message : 'Connection failed.', 'bad');
          } finally {
            setBusy(null);
          }
        },
        onExit: () => setBusy(null),
      }).open();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : (e as Error).message, 'bad');
      setBusy(null);
    }
  };

  const connectBooks = async () => {
    setBusy('books');
    try {
      const { url } = await api.post<{ url: string }>('/sync/apideck/session');
      window.location.href = url;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not open the connection page.', 'bad');
      setBusy(null);
    }
  };

  const syncNow = async () => {
    setBusy('sync');
    try {
      const r = await api.post<{ bank: Bank | null; books: Books | null; errors: string[]; status: Conn[] }>('/sync/run');
      setStatus((s) => (s ? { ...s, connections: r.status } : s));
      openReview(r);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Sync failed.', 'bad');
    } finally {
      setBusy(null);
    }
  };

  const apply = async () => {
    if (!review) return;
    setBusy('apply');
    const months = Math.max(1, new Date().getMonth() + 1);
    const revenueYtd = review.books?.revenueYtd ?? review.bank?.revenueYtd ?? 0;
    const expensesYtd = review.books?.expensesYtd ?? review.bank?.expensesYtd ?? 0;
    try {
      const ws = await api.post<WS>('/sync/apply', {
        ytdSalary: form.ytdSalary,
        ytdDistributions: form.ytdDistributions,
        quarters: review.bank?.quarters ?? [],
        source: review.books ? 'books' : 'plaid',
        autoApply: form.autoApply,
        useBankPayroll: form.useBankPayroll,
        updatePlan: form.updatePlan,
        annualRevenue: Math.round((revenueYtd / months) * 12),
        annualExpenses: Math.round((expensesYtd / months) * 12),
      });
      onApplied(ws);
      setReview(null);
      toast(ws.drift?.alerts.length ? 'Saved — we found something to look at.' : 'Saved. Your split is in line.');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not save.', 'bad');
    } finally {
      setBusy(null);
    }
  };

  if (!status) return null;
  const conns = status.connections;
  const months = Math.max(1, new Date().getMonth() + 1);
  return (
    <Card className="p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold">Connect your accounts</h3>
          <p className="mt-1 max-w-2xl text-sm text-muted">Read-only. KAST can see balances and transactions to work out revenue, salary and owner draws — it can never move money, change your books or run payroll.</p>
        </div>
        {conns.length ? (
          <Button size="sm" variant="outline" loading={busy === 'sync'} onClick={syncNow} icon={<RefreshCw className="size-4" />}>
            Sync now
          </Button>
        ) : null}
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <div className="flex items-start gap-3 rounded-2xl border border-line p-4">
          <Landmark className="mt-0.5 size-5 text-emerald" />
          <div className="flex-1">
            <p className="font-semibold">Business bank account</p>
            <p className="text-xs text-muted">Deposits, payroll debits and transfers to you, via Plaid.</p>
            <div className="mt-3">
              {status.plaid ? (
                <Button size="sm" loading={busy === 'plaid'} onClick={connectBank}>
                  {conns.some((c) => c.provider === 'plaid') ? 'Add another account' : 'Connect bank'}
                </Button>
              ) : (
                <Badge>Coming soon — use CSV below</Badge>
              )}
              {status.plaid && status.plaidEnv === 'sandbox' ? <span className="ml-2 text-xs text-muted">Test mode</span> : null}
            </div>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-2xl border border-line p-4">
          <BookOpen className="mt-0.5 size-5 text-emerald" />
          <div className="flex-1">
            <p className="font-semibold">QuickBooks, Xero & Gusto</p>
            <p className="text-xs text-muted">Profit and loss from your books, W-2 wages from payroll.</p>
            <div className="mt-3">
              {status.apideck ? (
                <Button size="sm" loading={busy === 'books'} onClick={connectBooks}>
                  {conns.some((c) => c.provider === 'apideck') ? 'Manage connections' : 'Connect books & payroll'}
                </Button>
              ) : (
                <Badge>Coming soon — use CSV below</Badge>
              )}
            </div>
          </div>
        </div>
      </div>

      {conns.length ? (
        <ul className="mt-4 divide-y divide-line text-sm">
          {conns.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="flex items-center gap-2">
                {c.lastError ? <AlertTriangle className="size-4 text-gold" /> : <CheckCircle2 className="size-4 text-emerald" />}
                <b>{c.label}</b>
                <span className="text-muted">{c.lastSyncAt ? `synced ${new Date(c.lastSyncAt).toLocaleString()}` : 'not synced yet'}</span>
                {c.autoApply ? <Badge tone="good">Auto-updates daily</Badge> : null}
              </span>
              <button
                className="flex items-center gap-1 text-xs text-muted hover:text-rust"
                onClick={async () => {
                  const r = await api.post<{ status: Conn[] }>(`/sync/${c.id}/disconnect`);
                  setStatus({ ...status, connections: r.status });
                  toast('Disconnected.');
                }}
              >
                <Unplug className="size-3.5" /> Disconnect
              </button>
              {c.lastError ? <p className="w-full text-xs text-rust">{c.lastError}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {review ? (
        <div className="mt-6 rounded-2xl border border-emerald/30 bg-sage/30 p-5">
          <p className="font-semibold">Check these before we save them</p>
          {review.errors.map((e) => (
            <p key={e} className="mt-2 text-sm text-rust">
              {e}
            </p>
          ))}
          <div className="mt-4 grid gap-4 text-sm sm:grid-cols-4">
            <Mini label="Revenue so far" value={review.books?.revenueYtd ?? review.bank?.revenueYtd ?? null} />
            <Mini label="Expenses so far" value={review.books?.expensesYtd ?? review.bank?.expensesYtd ?? null} />
            <Mini label={review.books?.grossPayrollYtd !== null && review.books?.grossPayrollYtd !== undefined ? 'Gross payroll (books)' : 'Payroll debits (bank)'} value={review.books?.grossPayrollYtd ?? review.bank?.payrollDebitsYtd ?? null} />
            <Mini label="Transfers to you" value={review.bank?.ownerTransfersYtd ?? null} />
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Your W-2 salary so far this year" hint="Officer wages only — not staff or payroll taxes.">
              <MoneyInput value={form.ytdSalary} onChange={(v) => setForm({ ...form, ytdSalary: v ?? 0 })} />
            </Field>
            <Field label="Owner distributions so far this year">
              <MoneyInput value={form.ytdDistributions} onChange={(v) => setForm({ ...form, ytdDistributions: v ?? 0 })} />
            </Field>
          </div>
          <div className="mt-4 space-y-2 text-sm">
            <Check checked={form.autoApply} onChange={(v) => setForm({ ...form, autoApply: v })} label="Keep this updated automatically every day and email me if my split drifts" />
            {review.bank ? <Check checked={form.useBankPayroll} onChange={(v) => setForm({ ...form, useBankPayroll: v, ytdSalary: v ? review.bank!.payrollDebitsYtd : form.ytdSalary })} label="Use bank payroll debits as my salary (only if I'm the only person on payroll)" /> : null}
            <Check
              checked={form.updatePlan}
              onChange={(v) => setForm({ ...form, updatePlan: v })}
              label={`Update my pay split to a full-year pace (${money(Math.round(((review.books?.revenueYtd ?? review.bank?.revenueYtd ?? 0) / months) * 12))} revenue)`}
            />
          </div>
          {[...(review.bank?.notes ?? []), ...(review.books?.notes ?? [])].length ? (
            <ul className="mt-4 space-y-1 text-xs text-muted">
              {[...(review.bank?.notes ?? []), ...(review.books?.notes ?? [])].map((n) => (
                <li key={n}>• {n}</li>
              ))}
            </ul>
          ) : null}
          <div className="mt-5 flex gap-2">
            <Button loading={busy === 'apply'} onClick={apply}>
              Save & check for drift
            </Button>
            <Button variant="ghost" onClick={() => setReview(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : !status.plaid && !status.apideck ? (
        <div className="mt-4">
          <Notice>Until direct connections are switched on, upload a CSV export below — it does the same job.</Notice>
        </div>
      ) : null}
    </Card>
  );
}

function Mini({ label, value }: { label: string; value: number | null }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="num text-lg font-semibold">{value === null ? '—' : money(value)}</p>
    </div>
  );
}

function Check({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className={cx('flex cursor-pointer items-start gap-2.5')}>
      <input type="checkbox" className="mt-0.5 size-4 accent-[#2E6F56]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
