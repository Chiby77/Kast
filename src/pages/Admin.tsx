import { useEffect, useState } from 'react';
import { BarChart3, Users, Building2, Inbox, MessageSquare, Mail, Gift, CreditCard, Search, Wallet, Sparkles, Radar, PhoneCall, LineChart, MessageCircle, Download, TrendingUp, Rocket } from 'lucide-react';
import { AppShell, type NavItem } from '../components/AppShell';
import { Badge, Button, Card, Input, MoneyInput, Notice, SectionTitle, Select, Spinner, Stat, cx, money, toast } from '../components/ui';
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
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    api.get<any[]>('/admin/launches').then((r) => setWaiting(r.filter((x) => x.status === 'waiting').length), () => null);
  }, [path]);
  const nav: NavItem[] = [
    { to: '/admin', label: 'God mode', icon: BarChart3 },
    { to: '/admin/economics', label: 'Unit economics', icon: TrendingUp },
    { to: '/admin/launches', label: 'CPA setup queue', icon: Rocket, dot: waiting > 0 },
    { to: '/admin/radar', label: 'Stuck-user radar', icon: Radar },
    { to: '/admin/calls', label: 'Calls & help', icon: PhoneCall },
    { to: '/admin/overview', label: 'Overview', icon: LineChart },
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
  const view = { '': <GodMode />, economics: <Economics />, launches: <Launches />, radar: <StuckRadar />, calls: <CallsHelp />, overview: <Overview />, users: <UsersView />, firms: <Firms />, crm: <Crm />, requests: <Requests />, feedback: <Feedback />, payouts: <Payouts />, bonuses: <BonusLinks />, email: <EmailLog />, billing: <Billing /> }[sub] ?? <Overview />;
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
      <SectionTitle eyebrow="Admin" title="Bonus link manager" sub="Paste a Google Doc, Canva, Loom or Notion link. It appears to entitled users instantly — no code change. Generators and tools already run inside KAST; a link adds an extra video or doc next to them." />
      <Card className="divide-y divide-line">
        {BONUSES.map((b) => {
          const cur = rows?.find((r) => r.bonus_id === b.id)?.url ?? '';
          return (
            <div key={b.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="lg:w-80">
                <p className="text-sm font-semibold">{b.title}</p>
                <p className="text-xs text-muted">
                  {b.role === 'owner' ? 'S-Corp' : 'CPA'} · from {b.minTier}
                  {b.annualOnly ? ' (annual)' : ''} · {money(b.value)} · {b.deliveredBy === 'cpa' ? 'CPA-delivered' : 'built into KAST, link optional'}
                </p>
              </div>
              {(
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

/* ------------------------------------------------------------------ */
/* God mode                                                            */
/* ------------------------------------------------------------------ */

const ago = (iso: string) => {
  const h = Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000);
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
};

function Bars({ rows, keys, colors, fmt = (n: number) => String(n), height = 160 }: { rows: Array<Record<string, any>>; keys: string[]; colors: string[]; fmt?: (n: number) => string; height?: number }) {
  const max = Math.max(1, ...rows.map((r) => keys.reduce((s, k) => s + (Number(r[k]) || 0), 0)));
  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height }}>
        {rows.map((r, i) => {
          const total = keys.reduce((s, k) => s + (Number(r[k]) || 0), 0);
          return (
            <div key={i} className="group relative flex h-full flex-1 flex-col justify-end" title={`${r.label}: ${fmt(total)}`}>
              {keys.map((k, j) => (
                <div key={k} style={{ height: `${((Number(r[k]) || 0) / max) * 100}%`, background: colors[j] }} className={cx('w-full', j === keys.length - 1 && 'rounded-t-[3px]')} />
              ))}
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {rows.map((r, i) => (
          <span key={i} className="num flex-1 truncate text-center text-[10px] text-muted">
            {r.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function Legend({ items }: { items: Array<[string, string]> }) {
  return (
    <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
      {items.map(([c, l]) => (
        <span key={l} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: c }} /> {l}
        </span>
      ))}
    </div>
  );
}

function Funnel({ steps }: { steps: Array<{ step: string; n: number }> }) {
  const top = Math.max(1, steps[0]?.n ?? 1, ...steps.map((s) => s.n));
  return (
    <div className="space-y-2.5">
      {steps.map((s, i) => {
        const prev = i ? steps[i - 1].n : null;
        const drop = prev ? Math.round(((prev - s.n) / prev) * 100) : null;
        return (
          <div key={s.step}>
            <div className="flex justify-between text-xs">
              <span>{s.step}</span>
              <span className="num">
                <b>{s.n}</b>
                {drop !== null && drop > 0 ? <span className="ml-2 text-rust">−{drop}%</span> : null}
              </span>
            </div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-sand">
              <div className="h-full rounded-full bg-emerald" style={{ width: `${(s.n / top) * 100}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function GodMode() {
  const [d] = use<any>('/admin/analytics');
  if (!d) return <Spinner label="Crunching the numbers" />;
  const k = d.kpis;
  const cash = d.cash.map((c: any) => ({ ...c, label: c.month.slice(5) }));
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title="God mode" sub="Cash, activation and where people get stuck. Every number comes from real payments and events." />
      <Card className="grid grid-cols-2 gap-6 p-6 md:grid-cols-4">
        <Stat label="Cash collected (all time)" value={money(k.totalCash)} tone="good" sub={`${money(k.cash30)} in the last 30 days`} />
        <Stat label="KAST net after CPA shares" value={money(k.kastNet)} />
        <Stat label="Paid owners · firms" value={`${k.paidOwners} · ${k.paidFirms}`} sub={`${k.annualPrepayPct}% prepaid annual`} />
        <Stat label="First value in 24h" value={`${k.firstValue24hPct}%`} sub={`${k.fullyActivatedPct}% fully activated · ${k.stuck} stuck`} tone={k.firstValue24hPct >= 60 ? 'good' : 'warn'} />
      </Card>
      <Card className="p-6">
        <h3 className="mb-4 font-semibold">Cash by month</h3>
        {k.totalCash === 0 ? <p className="mb-3 text-sm text-muted">No payments recorded yet. Bars fill in as Whop payments arrive.</p> : null}
        <Bars rows={cash} keys={['owner', 'cpa']} colors={['#2E6F56', '#D99B26']} fmt={(n) => money(n)} />
        <Legend items={[['#2E6F56', 'Owners'], ['#D99B26', 'CPA firms']]} />
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h3 className="mb-4 font-semibold">Owner funnel · where they drop</h3>
          <Funnel steps={d.funnel} />
        </Card>
        <Card className="p-6">
          <h3 className="mb-4 font-semibold">CPA firm funnel</h3>
          <Funnel steps={d.firmFunnel} />
        </Card>
      </div>
      <Card className="p-6">
        <h3 className="mb-4 font-semibold">Weekly activation (paid cohorts)</h3>
        <Bars rows={d.weeks.map((w: any) => ({ label: w.week.slice(5), a: w.activated, f: Math.max(0, w.firstValue24h - w.activated), s: Math.max(0, w.signups - Math.max(w.firstValue24h, w.activated)) }))} keys={['a', 'f', 's']} colors={['#122620', '#2E6F56', '#E8E2D4']} height={120} />
        <Legend items={[['#122620', 'Fully activated'], ['#2E6F56', 'First value in 24h'], ['#E8E2D4', 'Not yet']]} />
      </Card>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6">
          <h3 className="mb-3 font-semibold">Upgrades</h3>
          {d.upgrades.length ? d.upgrades.map((u: any) => <Row key={u.path} l={u.path} r={u.n} />) : <p className="text-sm text-muted">No upgrades yet.</p>}
        </Card>
        <Card className="p-6">
          <h3 className="mb-3 font-semibold">Challenges & rollovers</h3>
          <Row l="Started" r={d.rollovers.started} />
          <Row l="Chose rollover" r={d.rollovers.chosenRollover} />
          <Row l="Chose store credit" r={d.rollovers.chosenCredit} />
        </Card>
        <Card className="p-6">
          <h3 className="mb-3 font-semibold">Add-on revenue</h3>
          {d.addonRevenue.length ? d.addonRevenue.map((a: any) => <Row key={a.id} l={`${a.title} ×${a.n}`} r={money(a.revenue)} />) : <p className="text-sm text-muted">No add-on sales yet.</p>}
        </Card>
      </div>
      <Card className="p-6">
        <h3 className="mb-3 font-semibold">Best clients</h3>
        {d.best.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="py-2">Owner</th>
                  <th>Plan</th>
                  <th className="text-right">Savings</th>
                  <th className="text-right">Hours to first value</th>
                  <th className="text-right">Paid referrals</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {d.best.map((b: any) => (
                  <tr key={b.id} className="border-t border-line">
                    <td className="py-2">
                      <b>{b.name}</b>
                      <span className="block text-xs text-muted">{b.email}</span>
                    </td>
                    <td>{b.tier}</td>
                    <td className="num text-right">{money(b.savings)}</td>
                    <td className="num text-right">{b.hoursToFirstValue ?? '—'}</td>
                    <td className="num text-right">{b.referrals}</td>
                    <td className="text-right">{b.whatsapp ? <a href={b.whatsapp} target="_blank" rel="noreferrer" className="text-emerald"><MessageCircle className="inline size-4" /></a> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted">No paying owners yet.</p>
        )}
      </Card>
    </div>
  );
}

function Row({ l, r }: { l: string; r: any }) {
  return (
    <div className="flex justify-between gap-3 border-t border-line py-2 text-sm">
      <span>{l}</span>
      <b className="num">{r}</b>
    </div>
  );
}

function StuckRadar() {
  const [d, load] = use<any>('/admin/analytics');
  const [busy, setBusy] = useState<string | null>(null);
  if (!d) return <Spinner />;
  const rescue = async (id: string, channel: 'email' | 'sms') => {
    setBusy(id + channel);
    try {
      const r = await api.post<{ sms: boolean }>(`/admin/rescue/${id}`, { channel });
      toast(channel === 'sms' && !r.sms ? 'Email sent. SMS isn\'t configured (add Twilio keys), so it was logged instead.' : 'Rescue sent.');
      load();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Failed', 'bad');
    }
    setBusy(null);
  };
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title="Stuck-user radar" sub="Paid users who haven't hit First Value in 24 hours, stalled 48+ hours between visits, or canceled. Automatic rescues also run on day 1, 3 and 7." />
      {d.stuck.length ? (
        <Card className="divide-y divide-line">
          {d.stuck.map((x: any) => (
            <div key={x.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {x.name} <span className="text-xs font-normal text-muted">· {x.tier}</span>
                </p>
                <p className="text-xs text-muted">
                  {x.email}
                  {x.phone ? ` · ${x.phone}` : ''}
                </p>
                <p className="mt-1 text-sm text-rust">
                  {x.step} · since {ago(x.since)}
                  {x.lastRescue ? <span className="text-muted"> · last rescue {ago(x.lastRescue)}</span> : null}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" loading={busy === x.id + 'email'} onClick={() => rescue(x.id, 'email')}>
                  Rescue email
                </Button>
                <Button size="sm" variant="outline" loading={busy === x.id + 'sms'} disabled={!x.phone} onClick={() => rescue(x.id, 'sms')}>
                  Email + SMS
                </Button>
                {x.whatsapp ? (
                  <Button size="sm" onClick={() => window.open(x.whatsapp, '_blank', 'noopener')} icon={<MessageCircle className="size-4" />}>
                    WhatsApp
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </Card>
      ) : (
        <Notice tone="good">Nobody is stuck right now.</Notice>
      )}
    </div>
  );
}

function CallsHelp() {
  const [d, load] = use<any>('/admin/analytics');
  if (!d) return <Spinner />;
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title="Setup calls & help requests" sub="Each pre-call form produces a call-prep PDF, emailed to the admin address and linked here." />
      <Card className="divide-y divide-line">
        <h3 className="p-4 font-semibold">Setup calls</h3>
        {d.calls.length ? (
          d.calls.map((c: any) => (
            <div key={c.userId} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{c.name}</p>
                <p className="text-xs text-muted">
                  {c.email}
                  {c.phone ? ` · ${c.phone}` : ''} · submitted {ago(c.createdAt)}
                </p>
                <p className="mt-1 text-sm text-muted">Goal: {c.answers?.goal || '—'}</p>
              </div>
              <Select
                value={c.status}
                onChange={async (e) => {
                  await api.post(`/admin/calls/${c.userId}`, { status: e.target.value });
                  load();
                }}
                className="w-36"
              >
                <option value="submitted">Submitted</option>
                <option value="booked">Booked</option>
                <option value="done">Done</option>
              </Select>
              <div className="flex gap-2">
                {c.fileId ? (
                  <Button size="sm" variant="outline" onClick={() => (window.location.href = `/api/docs/${encodeURIComponent(c.fileId)}`)} icon={<Download className="size-4" />}>
                    Call-prep PDF
                  </Button>
                ) : null}
                {c.whatsapp ? (
                  <Button size="sm" onClick={() => window.open(c.whatsapp, '_blank', 'noopener')} icon={<MessageCircle className="size-4" />}>
                    WhatsApp
                  </Button>
                ) : null}
              </div>
            </div>
          ))
        ) : (
          <p className="p-4 text-sm text-muted">No setup calls yet.</p>
        )}
      </Card>
      <Card className="divide-y divide-line">
        <h3 className="p-4 font-semibold">"Stuck? Help" requests</h3>
        {d.help.length ? (
          d.help.map((h: any) => (
            <div key={h.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-start">
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <b>{h.name ?? h.email ?? 'Visitor'}</b> <span className="text-xs text-muted">on {h.page || '—'} · {ago(h.createdAt)}</span>
                </p>
                <p className="mt-1 text-sm text-muted">{h.message}</p>
              </div>
              <div className="flex gap-2">
                {h.whatsapp ? (
                  <Button size="sm" variant="outline" onClick={() => window.open(h.whatsapp, '_blank', 'noopener')} icon={<MessageCircle className="size-4" />}>
                    WhatsApp
                  </Button>
                ) : null}
                {h.email ? (
                  <Button size="sm" variant="outline" onClick={() => (window.location.href = `mailto:${h.email}`)}>
                    Email
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant={h.status === 'open' ? 'primary' : 'quiet'}
                  onClick={async () => {
                    await api.post(`/admin/help/${h.id}`, { status: h.status === 'open' ? 'closed' : 'open' });
                    load();
                  }}
                >
                  {h.status === 'open' ? 'Mark solved' : 'Reopen'}
                </Button>
              </div>
            </div>
          ))
        ) : (
          <p className="p-4 text-sm text-muted">No help requests.</p>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Unit economics                                                      */
/* ------------------------------------------------------------------ */

const pct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${Math.round(n * 1000) / 10}%`);
const m0 = (n: number | null | undefined) => (n === null || n === undefined ? '—' : money(n));

function Economics() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [d, setD] = useState<any>(null);
  const [c, setC] = useState({ ads: 0, outreach: 0, commissions: 0, overhead: 0, server: 0 });
  const [busy, setBusy] = useState(false);
  const load = () =>
    api.get<any>(`/admin/economics?month=${month}`).then((x) => {
      setD(x);
      setC({ ads: x.costs.ads, outreach: x.costs.outreach, commissions: x.costs.commissions, overhead: x.costs.overhead, server: x.costs.server });
    });
  useEffect(() => {
    load();
  }, [month]);
  if (!d) return <Spinner label="Calculating" />;
  const badge =
    d.health === 'healthy'
      ? { tone: 'bg-emerald text-white', text: 'HEALTHY · Low CAC · High GP · Short payback (30-day GP ≥ 2× CAC)' }
      : d.health === 'watch'
        ? { tone: 'bg-gold text-ink', text: 'WATCH · 30-day GP covers CAC but not 2×. Push prepay and the post-checkout offer.' }
        : d.health === 'action'
          ? { tone: 'bg-rust text-white', text: 'ACTION NEEDED · Payback over 30 days. Tighten the hook, push prepay, cut ad spend that isn\'t converting.' }
          : { tone: 'bg-sand text-ink', text: d.acquisition > 0 ? 'No new paying customers this month yet, so CAC and payback can\'t be calculated.' : 'Enter this month\'s costs below to see CAC and payback.' };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SectionTitle eyebrow="Admin" title="Unit economics" sub="CAC, gross profit, lifetime gross profit and payback, from real payments plus the costs you enter." />
        <div className="w-44">
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
      </div>
      <div className={cx('rounded-2xl px-5 py-3 text-sm font-semibold', badge.tone)}>{badge.text}</div>
      <Card className="grid grid-cols-2 gap-6 p-6 md:grid-cols-4">
        <Stat label="CAC" value={m0(d.cac)} sub={`${m0(d.acquisition)} ÷ ${d.newCustomers} new customers`} />
        <Stat label="30-day GP per customer" value={m0(d.gp30)} sub={d.cac ? `needs ≥ ${money(2 * d.cac)}` : 'client-financed check'} tone={d.gp30 !== null && d.cac !== null && d.gp30 >= 2 * d.cac ? 'good' : undefined} />
        <Stat label="Payback (PPD)" value={d.ppd === null ? '—' : `${Math.round(d.ppd)} days`} sub="(CAC ÷ 30-day GP) × 30" />
        <Stat label="LTGP : CAC" value={d.ltgpToCac === null ? '—' : `${Math.round(d.ltgpToCac * 10) / 10} : 1`} sub="aim for 3 : 1 or better" />
        <Stat label="Lifetime revenue" value={m0(d.lifetimeRevenue)} sub={`${money(d.arpu)}/mo ÷ ${pct(d.churn)} churn${d.churnAssumed ? ' (assumed until data)' : ''}`} />
        <Stat label="LTGP" value={m0(d.ltgp)} sub={`${pct(d.lifetimeMargin)} margin × lifetime revenue`} tone="good" />
        <Stat label="Gross profit (month)" value={m0(d.grossProfit)} sub={`${m0(d.revenue)} revenue · ${pct(d.grossMargin)} margin`} />
        <Stat label="Net profit (month)" value={m0(d.netProfit)} sub="GP − acquisition − overhead" tone={d.netProfit >= 0 ? 'good' : 'warn'} />
      </Card>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card className="p-6">
          <h3 className="font-semibold">Costs for {month}</h3>
          <p className="mt-1 text-xs text-muted">COGS also counts Whop fees at {pct(d.whopPct)} and CPA payouts automatically.</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {(
              [
                ['ads', 'Ad spend'],
                ['outreach', 'Sales & outreach'],
                ['commissions', 'Partner commissions'],
                ['server', 'Server & API'],
                ['overhead', 'Fixed overhead'],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className="block text-xs text-muted">
                {l}
                <MoneyInput value={c[k]} onChange={(v) => setC({ ...c, [k]: v ?? 0 })} />
              </label>
            ))}
          </div>
          <Button
            className="mt-4"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api.put(`/admin/costs/${month}`, c);
                toast('Saved.');
                await load();
              } catch (e) {
                toast(e instanceof ApiError ? e.message : 'Could not save.', 'bad');
              }
              setBusy(false);
            }}
          >
            Save costs
          </Button>
        </Card>
        <Card className="p-6">
          <h3 className="mb-3 font-semibold">Last 6 months</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="py-2">Month</th>
                  <th className="text-right">Revenue</th>
                  <th className="text-right">Gross profit</th>
                  <th className="text-right">Acquisition</th>
                  <th className="text-right">New</th>
                  <th className="text-right">CAC</th>
                </tr>
              </thead>
              <tbody>
                {d.trend.map((t: any) => (
                  <tr key={t.month} className="num border-t border-line">
                    <td className="py-2">{t.month}</td>
                    <td className="text-right">{money(t.revenue)}</td>
                    <td className="text-right">{money(t.gp)}</td>
                    <td className="text-right">{money(t.acquisition)}</td>
                    <td className="text-right">{t.newCustomers}</td>
                    <td className="text-right">{m0(t.cac)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            {pct(d.prepaidShare)} of active customers are on prepaid plans. Lower CAC by converting more of the people you already reach (calculator → prescription → A/B), push prepay so cash arrives on day 1, and cut churn with the 3-visit activation.
          </p>
        </Card>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 48-hour CPA setup queue                                             */
/* ------------------------------------------------------------------ */

function Launches() {
  const [d, load] = use<any[]>('/admin/launches');
  const [busy, setBusy] = useState<string | null>(null);
  if (!d) return <Spinner />;
  const waiting = d.filter((x) => x.status === 'waiting');
  const left = (iso: string | null) => {
    if (!iso) return '';
    const h = Math.round((new Date(iso).getTime() - Date.now()) / 3_600_000);
    return h >= 0 ? `${h}h left` : `${-h}h overdue`;
  };
  const dl = (uid: string, f: string) => (window.location.href = `/api/admin/launches/${uid}/${f}`);
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Admin" title={`${waiting.length} firm${waiting.length === 1 ? '' : 's'} waiting for portal setup`} sub="Download the files, click Apply (logo + colour + client import in one go), check the firm, then mark it done. The firm is emailed automatically." />
      {d.length ? (
        <Card className="divide-y divide-line">
          {d.map((l) => (
            <div key={l.userId} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {l.firm || l.name}{' '}
                  <Badge tone={l.status === 'done' ? 'good' : l.status === 'waiting' ? 'warn' : 'neutral'}>{l.status === 'done' ? 'Done' : l.status === 'waiting' ? left(l.dueAt) : 'Waiting for files'}</Badge>
                </p>
                <p className="text-xs text-muted">
                  {l.email}
                  {l.phone ? ` · ${l.phone}` : ''} · {l.hasLogo ? 'logo ✓' : 'no logo'} · {l.csvRows ? `${l.csvRows} clients` : 'no list'}
                  {l.color ? (
                    <>
                      {' '}· <span className="inline-block size-3 rounded-sm align-middle" style={{ background: l.color }} /> {l.color}
                    </>
                  ) : null}
                </p>
                {l.notes ? <p className="mt-1 text-xs text-muted">{l.notes}</p> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {l.hasLogo ? (
                  <Button size="sm" variant="quiet" onClick={() => dl(l.userId, 'logo')} icon={<Download className="size-3.5" />}>
                    Logo
                  </Button>
                ) : null}
                {l.hasCsv ? (
                  <Button size="sm" variant="quiet" onClick={() => dl(l.userId, 'csv')} icon={<Download className="size-3.5" />}>
                    CSV
                  </Button>
                ) : null}
                {l.status !== 'done' ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={busy === l.userId + 'a'}
                      disabled={!l.hasLogo && !l.hasCsv}
                      onClick={async () => {
                        setBusy(l.userId + 'a');
                        try {
                          const r = await api.post<any>(`/admin/launches/${l.userId}/apply`);
                          toast(`Applied: ${r.added} clients imported${r.skipped ? `, ${r.skipped} skipped` : ''}.`);
                          load();
                        } catch (e) {
                          toast(e instanceof ApiError ? e.message : 'Failed', 'bad');
                        }
                        setBusy(null);
                      }}
                    >
                      Apply logo, colour & clients
                    </Button>
                    <Button
                      size="sm"
                      loading={busy === l.userId + 'd'}
                      onClick={async () => {
                        setBusy(l.userId + 'd');
                        try {
                          await api.post(`/admin/launches/${l.userId}/done`);
                          toast('Marked done. The firm has been emailed.');
                          load();
                        } catch (e) {
                          toast(e instanceof ApiError ? e.message : 'Failed', 'bad');
                        }
                        setBusy(null);
                      }}
                    >
                      Mark setup complete
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </Card>
      ) : (
        <Notice>No launches yet. They appear here when a firm buys the 48-hour white-label launch.</Notice>
      )}
    </div>
  );
}
