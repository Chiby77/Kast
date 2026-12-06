import { useEffect, useState } from 'react';
import { BarChart3, Users, Building2, Inbox, MessageSquare, Mail, Gift, CreditCard, Search, Wallet, Sparkles } from 'lucide-react';
import { AppShell, type NavItem } from '../components/AppShell';
import { Badge, Button, Card, Input, Notice, SectionTitle, Select, Spinner, Stat, money, toast } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { useRouter } from '../lib/router';
import { BONUSES, TIERS, ADDONS } from '../../shared/catalog';

const use = <T,>(url: string) => {
  const [d, setD] = useState<T | null>(null);
  const load = () => api.get<T>(url).then(setD).catch((e) => toast(e instanceof ApiError ? e.message : 'Failed', 'bad'));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  return [d, load] as const;
};

export default function Admin() {
  const { path } = useRouter();
  const nav: NavItem[] = [
    { to: '/admin', label: 'Overview', icon: BarChart3 },
    { to: '/admin/users', label: 'Users & plans', icon: Users },
    { to: '/admin/firms', label: 'CPA firms', icon: Building2 },
    { to: '/admin/crm', label: 'CRM & leads', icon: Inbox },
    { to: '/admin/requests', label: 'Requests & rewards', icon: Gift },
    { to: '/admin/feedback', label: 'Feedback', icon: MessageSquare },
    { to: '/admin/payouts', label: 'CPA payouts', icon: Wallet },
    { to: '/admin/bonuses', label: 'Bonus links', icon: Gift },
    { to: '/admin/email', label: 'Email log', icon: Mail },
    { to: '/admin/billing', label: 'Billing setup', icon: CreditCard },
  ];
  const sub = path.replace(/^\/admin\/?/, '');
  const view = { '': <Overview />, users: <UsersView />, firms: <Firms />, crm: <Crm />, requests: <Requests />, feedback: <Feedback />, payouts: <Payouts />, bonuses: <BonusLinks />, email: <EmailLog />, billing: <Billing /> }[sub] ?? <Overview />;
  return (
    <AppShell nav={nav} home="/admin">
      {view}
    </AppShell>
  );
}

function Overview() {
  const [d] = use<any>('/admin/overview');
  if (!d) return <Spinner />;
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title="How KAST is doing" />
      <Card className="grid grid-cols-2 gap-6 p-6 md:grid-cols-4">
        <Stat label="Accounts" value={d.users} />
        <Stat label="Annual recurring revenue" value={money(d.annualRecurring)} tone="good" />
        <Stat label="Firms awaiting verification" value={d.pendingFirms} />
        <Stat label="Open add-on requests" value={d.openRequests} />
      </Card>
      {!d.billing.apiKey ? <Notice tone="warn">Whop isn't connected yet, so checkout is off. Add your keys and plan IDs — see Billing setup.</Notice> : null}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h3 className="mb-3 font-semibold">Active plans</h3>
          {d.tiers.length ? (
            d.tiers.map((t: any) => (
              <div key={t.tier + t.billing} className="flex justify-between border-t border-line py-2 text-sm">
                <span>
                  {TIERS.find((x) => x.id === t.tier)?.name} · {t.billing}
                </span>
                <b className="num">{t.n}</b>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted">No paying accounts yet.</p>
          )}
        </Card>
        <Card className="p-6">
          <h3 className="mb-3 font-semibold">Funnel</h3>
          {d.leadsByStage.map((s: any) => (
            <div key={s.stage} className="flex justify-between border-t border-line py-2 text-sm">
              <span className="capitalize">{s.stage}</span>
              <b className="num">{s.n}</b>
            </div>
          ))}
        </Card>
      </div>
      <Card className="p-6">
        <h3 className="font-semibold">What owners are building for</h3>
        <p className="mb-3 text-sm text-muted">Their words, from the dream question. Good raw material for ads.</p>
        <div className="flex flex-wrap gap-2">
          {d.dreams.map((x: any, i: number) => (
            <span key={i} className="rounded-full bg-sand px-3 py-1.5 text-sm">
              "{x.dream}"
            </span>
          ))}
        </div>
      </Card>
    </div>
  );
}

function UsersView() {
  const [q, setQ] = useState('');
  const [rows, load] = use<any[]>(`/admin/users?q=${encodeURIComponent(q)}`);
  const [grant, setGrant] = useState<Record<string, { tier: string; billing: string }>>({});
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title="Users & plans" sub="Grant a plan to comp an account or fix a billing issue. Comped accounts never count as paid referrals." />
      <div className="relative max-w-sm">
        <Search className="absolute top-3 left-3 size-4 text-muted" />
        <Input className="pl-9" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Grant</th>
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((u) => {
              const g = grant[u.id] ?? { tier: u.role === 'cpa' ? 'scale' : 'solo', billing: 'annual' };
              return (
                <tr key={u.id} className="border-b border-line/70">
                  <td className="px-4 py-3">
                    <p className="font-semibold">{u.name}</p>
                    <p className="text-xs text-muted">{u.email}</p>
                  </td>
                  <td className="px-4 py-3">{u.role ?? '—'}</td>
                  <td className="px-4 py-3">
                    {u.tier ? (
                      <Badge tone={u.status === 'active' ? 'good' : 'bad'}>
                        {u.tier} · {u.billing} · {u.status}
                      </Badge>
                    ) : (
                      '—'
                    )}
                    {u.source ? <span className="ml-2 text-xs text-muted">via {u.source}</span> : null}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Select className="h-9 w-36" value={g.tier} onChange={(e) => setGrant({ ...grant, [u.id]: { ...g, tier: e.target.value } })}>
                        {TIERS.filter((t) => !u.role || t.role === u.role).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </Select>
                      <Select className="h-9 w-28" value={g.billing} onChange={(e) => setGrant({ ...grant, [u.id]: { ...g, billing: e.target.value } })}>
                        <option value="annual">Annual</option>
                        <option value="monthly">Monthly</option>
                      </Select>
                      <Button
                        size="sm"
                        onClick={async () => {
                          try {
                            await api.post(`/admin/users/${u.id}/grant`, g);
                            toast('Plan granted.');
                            load();
                          } catch (e) {
                            toast(e instanceof ApiError ? e.message : 'Failed', 'bad');
                          }
                        }}
                      >
                        Grant
                      </Button>
                      {u.status === 'active' ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            await api.post(`/admin/users/${u.id}/grant`, { status: 'canceled' });
                            toast('Plan cancelled.');
                            load();
                          }}
                        >
                          Cancel
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function Firms() {
  const [rows, load] = use<any[]>('/admin/firms');
  const set = async (id: string, body: object) => {
    await api.post(`/admin/firms/${id}`, body);
    toast('Updated.');
    load();
  };
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title="CPA firms" sub="Check each license with the state board before verifying. Only verified Advisory Partner firms receive marketplace matches." />
      {(rows ?? []).map((f) => (
        <Card key={f.user_id} className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="font-semibold">
              {f.intake.firmName} {f.verified ? <Badge tone="good">Verified</Badge> : <Badge tone="warn">Unverified</Badge>} {f.paused ? <Badge tone="bad">Paused</Badge> : null}
            </p>
            <p className="text-sm text-muted">
              {f.intake.credential} {f.intake.licenseNumber} · {f.intake.licensedStates?.join(', ')} · {f.email} · plan {f.tier ?? 'none'} ({f.status ?? '—'}) · rating {f.rating ?? 'n/a'} · credits {f.priority_credits}
            </p>
            <p className="text-xs text-muted">{f.pledge_signed_at ? `Pledge signed ${new Date(f.pledge_signed_at).toLocaleDateString()}` : 'Pledge not signed'}</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant={f.verified ? 'outline' : 'primary'} onClick={() => set(f.user_id, { verified: !f.verified })}>
              {f.verified ? 'Unverify' : 'Verify'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => set(f.user_id, { paused: !f.paused })}>
              {f.paused ? 'Unpause' : 'Pause'}
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

function Crm() {
  const [rows] = use<any[]>('/admin/leads');
  const stages = ['new', 'waitlist', 'account', 'checkout', 'solo', 'steady', 'vip', 'scale', 'signature', 'partner'];
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title="CRM pipeline" sub="Every checkup email, signup, abandoned checkout and purchase lands here automatically." />
      <div className="flex gap-4 overflow-x-auto pb-4">
        {stages.map((s) => {
          const list = (rows ?? []).filter((r) => r.stage === s);
          return (
            <div key={s} className="w-64 shrink-0">
              <p className="mb-2 flex justify-between text-sm font-semibold capitalize">
                {s} <span className="text-muted">{list.length}</span>
              </p>
              <div className="space-y-2">
                {list.map((l) => (
                  <Card key={l.id} className="p-3 text-sm">
                    <p className="truncate font-semibold">{l.name || l.email}</p>
                    <p className="truncate text-xs text-muted">{l.email}</p>
                    <p className="mt-1 text-xs text-muted">
                      {l.role ?? '—'} · {l.source ?? '—'} · {new Date(l.updated_at).toLocaleDateString()}
                    </p>
                  </Card>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Requests() {
  const [reqs, loadReqs] = use<any[]>('/admin/requests');
  const [ov, loadOv] = use<any>('/admin/overview');
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title="Requests & rewards" />
      <Card className="p-6">
        <h3 className="mb-3 font-semibold">Add-on requests</h3>
        {(reqs ?? []).length === 0 ? <p className="text-sm text-muted">None.</p> : null}
        {(reqs ?? []).map((r) => (
          <div key={r.id} className="flex flex-col gap-2 border-t border-line py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
            <span>
              <b>{ADDONS.find((a) => a.id === r.addon_id)?.title}</b> — {r.name} ({r.email}) · {r.status}
            </span>
            {r.status === 'requested' ? (
              <span className="flex gap-2">
                <Button size="sm" onClick={async () => (await api.post(`/admin/users/${r.user_id}/addon`, { addon: r.addon_id }), toast('Activated.'), loadReqs())}>
                  Activate
                </Button>
                <Button size="sm" variant="ghost" onClick={async () => (await api.post(`/admin/users/${r.user_id}/addon`, { addon: r.addon_id, remove: true }), loadReqs())}>
                  Decline
                </Button>
              </span>
            ) : null}
          </div>
        ))}
      </Card>
      <Card className="p-6">
        <h3 className="mb-3 font-semibold">Win Your Money Back rewards</h3>
        {(ov?.rewardsToFulfil ?? []).length === 0 ? <p className="text-sm text-muted">None waiting.</p> : null}
        {(ov?.rewardsToFulfil ?? []).map((r: any) => (
          <div key={r.user_id} className="flex flex-col gap-2 border-t border-line py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
            <span>
              {r.name} ({r.email}) chose <b>{r.reward_choice}</b> · {r.reward_status}
            </span>
            <Button size="sm" onClick={async () => (await api.post(`/admin/rewards/${r.user_id}`, { status: r.reward_choice === 'refund' ? 'refunded' : 'fulfilled' }), toast('Marked done.'), loadOv())}>
              Mark {r.reward_choice === 'refund' ? 'refunded in Whop' : 'fulfilled'}
            </Button>
          </div>
        ))}
      </Card>
    </div>
  );
}

function Feedback() {
  const [rows] = use<any[]>('/admin/feedback');
  const [cl, setCl] = use<any>('/admin/feedback/clusters');
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-6">
      <SectionTitle
        eyebrow="Admin"
        title="What users are telling us"
        sub="Themes are grouped automatically on the 1st and 15th of each month."
        action={
          <Button
            variant="outline"
            loading={busy}
            icon={<Sparkles className="size-4" />}
            onClick={async () => {
              setBusy(true);
              try {
                await api.post('/admin/feedback/cluster');
                await setCl();
                toast('Themes updated.');
              } finally {
                setBusy(false);
              }
            }}
          >
            Group themes now
          </Button>
        }
      />
      {cl?.clusters?.length ? (
        <Card className="p-6">
          <p className="mb-3 text-xs text-muted">
            Top requests · {cl.engine} · {cl.createdAt ? new Date(cl.createdAt).toLocaleString() : ''}
          </p>
          <ol className="space-y-4">
            {cl.clusters.map((c: any, i: number) => (
              <li key={c.theme}>
                <p className="font-semibold">
                  {i + 1}. {c.theme} <span className="num text-sm font-normal text-muted">· {c.count}</span>
                </p>
                <p className="text-sm text-muted">{c.summary}</p>
                {c.examples?.length ? <p className="mt-1 text-xs text-muted italic">"{c.examples[0]}"</p> : null}
              </li>
            ))}
          </ol>
        </Card>
      ) : null}
      <Card className="divide-y divide-line">
        {(rows ?? []).map((f) => (
          <div key={f.id} className="p-4 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <Badge>{f.kind}</Badge> {f.rating !== null ? <span className="num">{f.rating}/5</span> : null} <span className="text-muted">{f.email}</span> <span className="text-xs text-muted">{new Date(f.created_at).toLocaleString()}</span>
            </p>
            {f.text ? <p className="mt-1.5">{f.text}</p> : null}
          </div>
        ))}
      </Card>
    </div>
  );
}

function BonusLinks() {
  const [rows, load] = use<any[]>('/admin/bonus-links');
  const [edit, setEdit] = useState<Record<string, string>>({});
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title="Bonus link manager" sub="Paste a Google Doc, Canva, Loom or Notion link. It appears to entitled users instantly — no code change. Built-in bonuses are handled by the app." />
      <Card className="divide-y divide-line">
        {BONUSES.map((b) => {
          const cur = rows?.find((r) => r.bonus_id === b.id)?.url ?? '';
          return (
            <div key={b.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="lg:w-80">
                <p className="text-sm font-semibold">{b.title}</p>
                <p className="text-xs text-muted">
                  {b.role === 'owner' ? 'S-Corp' : 'CPA'} · from {b.minTier}
                  {b.annualOnly ? ' (annual)' : ''}
                </p>
              </div>
              {b.inApp ? (
                <Badge tone="good">Built into the app</Badge>
              ) : (
                <div className="flex flex-1 gap-2">
                  <Input placeholder="https://…" value={edit[b.id] ?? cur} onChange={(e) => setEdit({ ...edit, [b.id]: e.target.value })} />
                  <Button
                    onClick={async () => {
                      try {
                        await api.put(`/admin/bonus-links/${b.id}`, { url: edit[b.id] ?? cur });
                        toast('Saved.');
                        load();
                      } catch (e) {
                        toast(e instanceof ApiError ? e.message : 'Failed', 'bad');
                      }
                    }}
                  >
                    Save
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </Card>
    </div>
  );
}

function EmailLog() {
  const [rows] = use<any[]>('/admin/outbox');
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title="Email log" sub="Without RESEND_API_KEY, emails are logged here instead of sent." />
      <Card className="divide-y divide-line">
        {(rows ?? []).map((m) => (
          <div key={m.id} className="flex justify-between gap-4 p-4 text-sm">
            <span>
              <b>{m.subject}</b> → {m.to_email}
            </span>
            <span className="shrink-0">
              <Badge tone={m.status === 'sent' ? 'good' : m.status === 'failed' ? 'bad' : 'neutral'}>{m.status}</Badge>
            </span>
          </div>
        ))}
      </Card>
    </div>
  );
}

function Billing() {
  const [d] = use<any>('/admin/overview');
  const [ints] = use<any>('/admin/integrations');
  if (!d) return <Spinner />;
  const b = d.billing;
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title="Billing setup (Whop)" sub="Create each plan in your Whop dashboard, then put its plan ID in the matching environment variable and restart." />
      <Card className="grid grid-cols-2 gap-4 p-6 md:grid-cols-4">
        <Stat label="API key" value={b.apiKey ? '✓ set' : '✗ missing'} />
        <Stat label="Company ID" value={b.companyId ? '✓ set' : '✗ missing'} />
        <Stat label="Webhook secret" value={b.webhookSecret ? '✓ set' : '✗ missing'} />
        <Stat label="Environment" value={b.environment} />
      </Card>
      {ints ? (
        <Card className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Groq AI" value={ints.groq.on ? '✓ on' : '✗ off'} sub={`${ints.groq.flagship} · ${ints.groq.fast}`} />
          <Stat label="Plaid bank sync" value={ints.plaid.on ? '✓ on' : '✗ off'} sub={`${ints.plaid.env} · ${ints.plaid.connections} linked`} />
          <Stat label="Apideck (QBO / Xero / Gusto)" value={ints.apideck.on ? '✓ on' : '✗ off'} sub={`${ints.apideck.connections} linked`} />
          <Stat label="Email (Resend)" value={ints.resend ? '✓ on' : '✗ logged only'} />
          <Stat label="Encryption key" value={ints.encryptionKeyFromEnv ? '✓ env' : '⚠ local file'} sub="KAST_ENCRYPTION_KEY" />
        </Card>
      ) : null}
      <Card className="divide-y divide-line">
        {b.plans.map((p: any) => (
          <div key={p.env} className="flex items-center justify-between gap-4 p-3 text-sm">
            <span>{p.label}</span>
            <span className="flex items-center gap-3">
              <code className="text-xs text-muted">{p.env}</code>
              <Badge tone={p.set ? 'good' : 'warn'}>{p.set ? 'set' : 'missing'}</Badge>
            </span>
          </div>
        ))}
      </Card>
      <p className="text-sm text-muted">
        Webhook URL for Whop: <code>{window.location.origin}/api/webhooks/whop</code> — subscribe to payment.succeeded, membership.activated, membership.deactivated and payment.refunded.
      </p>
    </div>
  );
}

function Payouts() {
  const [rows, load] = use<any[]>('/admin/payouts');
  const owed = (rows ?? []).filter((r) => r.status === 'owed');
  const byFirm = owed.reduce((m: Record<string, { name: string; email: string; total: number }>, r) => {
    const k = r.firm_id ?? 'unmatched';
    m[k] = m[k] ?? { name: r.firm_name ?? 'No matched firm', email: r.firm_email ?? '', total: 0 };
    m[k].total += r.firm_share;
    return m;
  }, {});
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title="CPA payouts (80 / 20)" sub="Every marketplace add-on payment (filing, bookkeeping, audit defense) records 80% owed to the client's matched firm. Pay firms from Whop, then mark each line paid." />
      <Card className="grid gap-4 p-6 sm:grid-cols-3">
        {Object.entries(byFirm).length ? (
          Object.entries(byFirm).map(([k, v]) => <Stat key={k} label={`${v.name} ${v.email ? `· ${v.email}` : ''}`} value={money(v.total)} sub="owed" />)
        ) : (
          <p className="text-sm text-muted">Nothing owed right now.</p>
        )}
      </Card>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Firm</th>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Service</th>
              <th className="px-4 py-3 text-right">Paid by client</th>
              <th className="px-4 py-3 text-right">Firm 80%</th>
              <th className="px-4 py-3 text-right">KAST 20%</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="num">
            {(rows ?? []).map((r) => (
              <tr key={r.id} className="border-b border-line/70">
                <td className="px-4 py-3">{new Date(r.created_at).toLocaleDateString()}</td>
                <td className="px-4 py-3">{r.firm_name ?? '—'}</td>
                <td className="px-4 py-3">{r.owner_email}</td>
                <td className="px-4 py-3">{ADDONS.find((a) => a.id === r.addon_id)?.title ?? r.addon_id}</td>
                <td className="px-4 py-3 text-right">{money(r.gross)}</td>
                <td className="px-4 py-3 text-right font-semibold">{money(r.firm_share)}</td>
                <td className="px-4 py-3 text-right">{money(r.kast_share)}</td>
                <td className="px-4 py-3">
                  {r.status === 'owed' ? (
                    <Button size="sm" onClick={async () => (await api.post(`/admin/payouts/${r.id}`, { status: 'paid' }), toast('Marked paid.'), load())}>
                      Mark paid
                    </Button>
                  ) : (
                    <Badge tone="good">Paid</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
