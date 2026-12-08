import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard, Users, Wand2, Palette, Gift, Inbox, PackagePlus, Settings as Cog, Plus, FileText, Sparkles, ArrowRight, CheckCircle2, Copy, Lock, ExternalLink,
  ShieldCheck, Clock, Upload, FlaskConical, Trophy, X as XIcon, Package, Download, BookOpen,
} from 'lucide-react';
import { parseRosterCsv, ROSTER_TEMPLATE } from '../../../shared/csv';
import { AppShell, type NavItem } from '../../components/AppShell';
import { Badge, Button, Card, Eyebrow, Field, Input, Modal, Notice, SectionTitle, Select, Stat, Spinner, Toggle, cx, money, toast, Locked } from '../../components/ui';
import { PlanInputs, ResultCard, usePaySplit } from '../../components/PaySplit';
import { api, ApiError } from '../../lib/api';
import { Link, useRouter } from '../../lib/router';
import { useSession } from '../../lib/session';
import { startCheckout } from '../../lib/checkout';
import { hasFeature, nextTier, tierById, upgradeDifference, type Tier } from '../../../shared/catalog';
import { DEFAULT_PLAN, type OwnerPlan } from '../../../shared/defaults';
import { industryById, US_STATES } from '../../../shared/constants';
import { STAFF_SOP, STAFF_SOP_TIME } from '../../../shared/playbooks';
import { MemberBadge } from '../owner/services';
import type { AgentOutput } from '../../../server/agent';

type FirmData = any;
const Ctx = createContext<{ f: FirmData; setF: (x: FirmData) => void; reload: () => Promise<void> }>(null as any);
const useFirm = () => useContext(Ctx);

const STATUS: Record<string, { label: string; tone: 'neutral' | 'good' | 'warn' | 'bad' | 'gold' }> = {
  active: { label: 'Active', tone: 'neutral' },
  proposal: { label: 'Proposal sent', tone: 'warn' },
  closed_won: { label: 'Closed / won', tone: 'good' },
  lost: { label: 'Lost', tone: 'bad' },
};

function useUpgrade() {
  const { me } = useSession();
  return (target: Tier) => startCheckout(me?.entitlement?.status === 'active' ? 'upgrade' : 'tier', target, me?.entitlement?.billing ?? 'annual');
}

function FirmLocked({ what, target, body }: { what: string; target: Tier; body: string }) {
  const { me } = useSession();
  const up = useUpgrade();
  const cur = me?.entitlement?.tier;
  const t = tierById(target)!;
  return <Locked title={`${what} is part of ${t.name}`} body={body} cta={cur && me?.entitlement?.status === 'active' ? `Upgrade for ${money(upgradeDifference(cur, target, me.entitlement.billing ?? 'annual'))} more` : 'Choose a plan'} onCta={() => up(target)} />;
}

export default function FirmApp() {
  const { me } = useSession();
  const { path, navigate } = useRouter();
  const [f, setF] = useState<FirmData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setF(await api.get('/firm'));
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Could not load your firm.');
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  useEffect(() => {
    if (f && !f.firm) navigate('/onboarding', true);
  }, [f, navigate]);
  const e = me?.entitlement;
  const pendingLeads = f?.matches?.filter((m: any) => m.status === 'pending').length ?? 0;
  const nav: NavItem[] = [
    { to: '/firm', label: 'Client Command Center', icon: LayoutDashboard, match: ['/firm/clients', '/firm/agent', '/firm/packages', '/firm/scanner'] },
    { to: '/firm/vault', label: 'Client Acquisition Vault', icon: Gift, match: ['/firm/brand'] },
    { to: '/firm/leads', label: 'VIP Lead Marketplace', icon: Inbox, locked: !hasFeature(e, 'leadRouting'), dot: pendingLeads > 0 },
    { to: '/firm/addons', label: 'Firm Add-Ons & Growth', icon: PackagePlus, match: ['/firm/rewards'], dot: f?.rollover?.status === 'earned' && !f.rollover.rewardChoice },
  ];
  const sub = path.replace(/^\/firm\/?/, '').split('/')[0];
  const groups = [
    [
      { key: '', to: '/firm', label: 'Overview' },
      { key: 'clients', to: '/firm/clients', label: 'Clients' },
      { key: 'scanner', to: '/firm/scanner', label: 'Back-book scanner', locked: !hasFeature(e, 'scanner') },
      { key: 'agent', to: '/firm/agent', label: 'Offer & Bonus Agent', locked: !hasFeature(e, 'offerAgent') },
      { key: 'packages', to: '/firm/packages', label: 'CAS packages' },
    ],
    [
      { key: 'vault', to: '/firm/vault', label: 'Vault' },
      { key: 'brand', to: '/firm/brand', label: 'Brand Studio' },
    ],
    [
      { key: 'addons', to: '/firm/addons', label: 'Add-ons & growth' },
      { key: 'rewards', to: '/firm/rewards', label: 'Rewards & rollovers' },
    ],
  ];
  const tabs = groups.find((g) => g.some((t) => t.key === sub)) ?? null;
  let view;
  if (err) view = <Notice tone="bad">{err}</Notice>;
  else if (!f || !f.firm) view = <Spinner label="Loading your firm" />;
  else view = { '': <Overview />, clients: <Clients />, scanner: <Scanner />, agent: <Agent />, packages: <Packages />, brand: <Brand />, vault: <Vault />, leads: <Leads />, addons: <Addons />, rewards: <FirmRewards />, settings: <FirmSettings /> }[sub] ?? <Overview />;
  return (
    <AppShell nav={nav} home="/firm" settings="/firm/settings" status={f?.member ? <MemberBadge m={f.member} /> : null}>
      {tabs && f?.firm ? (
        <div className="-mt-2 mb-6 flex gap-1 overflow-x-auto border-b border-line">
          {tabs.map((t: any) => (
            <Link key={t.key} to={t.to} className={cx('shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium', sub === t.key ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink')}>
              {t.label}
              {t.locked ? <Lock className="ml-1 inline size-3" /> : null}
            </Link>
          ))}
        </div>
      ) : null}
      {f?.firm ? <Ctx.Provider value={{ f, setF, reload }}>{view}</Ctx.Provider> : view}
    </AppShell>
  );
}

/* ------------------------------------------------------------------ */

function Overview() {
  const { f, setF } = useFirm();
  const { me } = useSession();
  const up = useUpgrade();
  const [busy, setBusy] = useState(false);
  const firm = f.firm;
  const active = me?.entitlement?.status === 'active';
  const sample = f.clients.find((c: any) => c.sample);
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted">{firm.intake.firmName}</p>
        <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">Good to see you, {me?.user?.name.split(' ')[0]}.</h1>
      </div>
      {!active ? (
        <Notice tone="warn" action={<Button size="sm" to="/plans">Choose a firm plan</Button>}>
          Your firm profile is saved. Choose a plan to add clients, brand your reports and use the agent. The sample client works now.
        </Notice>
      ) : null}
      {!firm.pledgeSignedAt ? (
        <Notice tone="neutral" action={<Button size="sm" variant="outline" to="/onboarding">Sign the pledge</Button>}>
          Want marketplace leads? Sign the partner pledge — it takes a minute.
        </Notice>
      ) : !firm.verified ? (
        <Notice tone="neutral">
          <span className="flex items-center gap-2">
            <Clock className="size-4 text-gold" /> Pledge signed. We're checking your license — your Verified badge usually goes live within one business day.
          </span>
        </Notice>
      ) : (
        <Notice tone="good">
          <span className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-emerald" /> Verified KAST CPA{hasFeature(me?.entitlement, 'leadRouting') ? ' — you\'re in the VIP marketplace.' : '. Upgrade to Advisory Partner to receive marketplace leads.'}
          </span>
        </Notice>
      )}
      {f.triggers.slice(0, 1).map((t: any) => (
        <Card key={t.id} className="flex flex-col gap-4 border-gold/40 bg-gold-soft/30 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Sparkles className="size-5 text-gold" />
            <p className="mt-2 font-semibold">{t.headline}</p>
            <p className="text-sm text-muted">{t.body}</p>
          </div>
          <Button onClick={() => (t.kind === 'upgrade' ? up(t.target) : (window.location.href = '/firm/addons'))}>{t.cta}</Button>
        </Card>
      ))}
      {f.launch && f.launch.status !== 'done' ? <LaunchUpload /> : null}
      <FirmKpis />
      <FirmActivationBar />
      <MajorMovesInbox />
      {f.payouts.owed > 0 || f.payouts.paid > 0 ? (
        <Card className="grid grid-cols-2 gap-6 p-6">
          <Stat label="Marketplace earnings owed to you (80%)" value={money(f.payouts.owed)} tone="good" sub="paid out by KAST each month" />
          <Stat label="Paid out so far" value={money(f.payouts.paid)} />
        </Card>
      ) : null}
      <div className="grid gap-5 md:grid-cols-3">
        <Card className="p-6">
          <FlaskConical className="size-6 text-emerald" />
          <h3 className="mt-3 text-lg font-semibold">Try it on a sample client</h3>
          <p className="mt-1 text-sm text-muted">A realistic creator S-Corp, ready to run. Doesn't use a seat.</p>
          {sample ? (
            <Button size="sm" className="mt-4" to={`/firm/clients?open=${sample.id}`}>
              Open sample client
            </Button>
          ) : (
            <Button
              size="sm"
              className="mt-4"
              loading={busy}
              onClick={async () => {
                setBusy(true);
                setF(await api.post('/firm/clients/sample'));
                setBusy(false);
                toast('Sample client added.');
              }}
            >
              Create sample client
            </Button>
          )}
        </Card>
        <Card className="p-6">
          <Users className="size-6 text-emerald" />
          <h3 className="mt-3 text-lg font-semibold">Add your first real client</h3>
          <p className="mt-1 text-sm text-muted">Three numbers from QuickBooks or Gusto and a role split.</p>
          <Button size="sm" className="mt-4" to="/firm/clients?new=1">
            Add client
          </Button>
        </Card>
        <Card className="p-6">
          <Palette className="size-6 text-emerald" />
          <h3 className="mt-3 text-lg font-semibold">Put your brand on it</h3>
          <p className="mt-1 text-sm text-muted">Logo, colour and disclaimer on every report.</p>
          <Button size="sm" className="mt-4" to="/firm/brand">
            Open Brand Studio
          </Button>
        </Card>
      </div>
      {f.pulseDue ? <FirmPulse /> : null}
    </div>
  );
}

function FirmPulse() {
  const { reload } = useFirm();
  const [t, setT] = useState('');
  return (
    <Card className="border-emerald/25 bg-sage/40 p-5">
      <p className="font-semibold">What's the one task you'd hand to KAST next month?</p>
      <div className="mt-3 flex gap-2">
        <Input value={t} onChange={(e) => setT(e.target.value)} placeholder="e.g. multi-state K-1 checklist" />
        <Button
          disabled={!t.trim()}
          onClick={async () => {
            await api.post('/feedback', { kind: 'pulse', text: t, context: 'firm' });
            toast('Thank you.');
            reload();
          }}
        >
          Send
        </Button>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function Clients() {
  const { f } = useFirm();
  const q = new URLSearchParams(window.location.search);
  const [filter, setFilter] = useState<'all' | 'active' | 'proposal' | 'closed_won'>('all');
  const [openId, setOpenId] = useState<string | null>(q.get('open'));
  const [adding, setAdding] = useState(q.get('new') === '1');
  const [importing, setImporting] = useState(false);
  const list = f.clients.filter((c: any) => filter === 'all' || c.status === filter);
  const open = f.clients.find((c: any) => c.id === openId);
  const full = f.seats.limit !== null && f.seats.used >= f.seats.limit;
  return (
    <div className="space-y-6">
      <SectionTitle
        eyebrow="Clients"
        title="Your S-Corp book"
        sub={`${f.seats.used} of ${f.seats.limit ?? 'unlimited'} seats used.`}
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setImporting(true)} icon={<Upload className="size-4" />}>
              Import CSV
            </Button>
            <Button onClick={() => (full ? toast('All seats are in use — upgrade to add more.', 'bad') : setAdding(true))} icon={<Plus className="size-4" />}>
              Add client
            </Button>
          </div>
        }
      />
      <Toggle
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All' },
          { value: 'active', label: 'Active' },
          { value: 'proposal', label: 'Proposal' },
          { value: 'closed_won', label: 'Won' },
        ]}
      />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="px-5 py-3 font-medium">Client</th>
              <th className="px-5 py-3 font-medium">State</th>
              <th className="px-5 py-3 text-right font-medium">Profit</th>
              <th className="px-5 py-3 text-right font-medium">Salary now → plan</th>
              <th className="px-5 py-3 text-right font-medium">Tax kept</th>
              <th className="px-5 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="num">
            {list.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-muted">
                  No clients here yet.
                </td>
              </tr>
            ) : (
              list.map((c: any) => (
                <tr key={c.id} onClick={() => setOpenId(c.id)} className="cursor-pointer border-b border-line/70 hover:bg-sand/40">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold">
                      {c.data.company} {c.sample ? <Badge className="ml-1">Sample</Badge> : null}
                    </p>
                    <p className="text-xs text-muted">{industryById(c.data.industry).label}</p>
                  </td>
                  <td className="px-5 py-3.5">{c.data.state}</td>
                  <td className="px-5 py-3.5 text-right">{money(c.result.profit)}</td>
                  <td className="px-5 py-3.5 text-right">
                    {money(c.result.salaryUsed, true)} → <b>{money(c.result.recommendedSalary, true)}</b>
                  </td>
                  <td className="px-5 py-3.5 text-right font-semibold text-emerald">{money(c.result.annualSavings)}</td>
                  <td className="px-5 py-3.5">
                    <Badge tone={STATUS[c.status]?.tone}>{STATUS[c.status]?.label ?? c.status}</Badge>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
      {adding ? <ClientEditor onClose={() => setAdding(false)} /> : null}
      {importing ? <ImportModal onClose={() => setImporting(false)} /> : null}
      {open ? <ClientEditor client={open} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}

function ClientEditor({ client, onClose }: { client?: any; onClose: () => void }) {
  const { setF } = useFirm();
  const { me } = useSession();
  const { navigate } = useRouter();
  const [plan, setPlan] = useState<OwnerPlan>(client ? client.data : { ...DEFAULT_PLAN, company: '', ownerName: '' });
  const [extra, setExtra] = useState({ email: client?.data.email ?? '', married: !!client?.data.married, kids: client?.data.kids ?? 0, bottleneck: client?.data.bottleneck ?? '', dream: client?.data.dream ?? '', notes: client?.data.notes ?? '' });
  const [busy, setBusy] = useState<string | null>(null);
  const r = usePaySplit(plan);
  const save = async () => {
    setBusy('save');
    try {
      const data = { ...plan, ...extra, filingStatus: extra.married ? 'mfj' : plan.filingStatus };
      setF(client ? await api.put(`/firm/clients/${client.id}`, { data }) : await api.post('/firm/clients', { data }));
      toast(client ? 'Saved.' : 'Client added.');
      if (!client) onClose();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not save.', 'bad');
    } finally {
      setBusy(null);
    }
  };
  return (
    <Modal open onClose={onClose} title={client ? plan.company : 'Add a client'} wide>
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Company">
            <Input value={plan.company} onChange={(e) => setPlan({ ...plan, company: e.target.value })} />
          </Field>
          <Field label="Owner name">
            <Input value={plan.ownerName} onChange={(e) => setPlan({ ...plan, ownerName: e.target.value })} />
          </Field>
        </div>
        <PlanInputs plan={plan} onChange={setPlan} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Owner's biggest headache" hint="Used by the Offer & Bonus Agent.">
            <Input value={extra.bottleneck} onChange={(e) => setExtra({ ...extra, bottleneck: e.target.value })} />
          </Field>
          <Field label="What they're working toward">
            <Input value={extra.dream} onChange={(e) => setExtra({ ...extra, dream: e.target.value })} />
          </Field>
          <Field label="Children aged 7–17">
            <Input type="number" min={0} max={10} value={extra.kids} onChange={(e) => setExtra({ ...extra, kids: Number(e.target.value) })} />
          </Field>
          <Field label="Internal notes">
            <Input value={extra.notes} onChange={(e) => setExtra({ ...extra, notes: e.target.value })} />
          </Field>
        </div>
        <ResultCard r={r} plan={plan} />
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
          <Button loading={busy === 'save'} onClick={save}>
            {client ? 'Save changes' : 'Add client'}
          </Button>
          {client ? (
            <>
              <Button
                variant="outline"
                loading={busy === 'pdf'}
                icon={<FileText className="size-4" />}
                onClick={async () => {
                  setBusy('pdf');
                  try {
                    await api.put(`/firm/clients/${client.id}`, { data: { ...plan, ...extra } });
                    const res = await api.post(`/firm/clients/${client.id}/report`);
                    setF(res.firm);
                    window.open(`/api/reports/${res.report.id}/pdf`, '_blank');
                  } catch (e) {
                    toast(e instanceof ApiError ? e.message : 'Could not create report.', 'bad');
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                White-label Audit Shield
              </Button>
              {hasFeature(me?.entitlement, 'offerAgent') ? (
                <Button variant="outline" icon={<Wand2 className="size-4" />} onClick={() => navigate(`/firm/agent?client=${client.id}`)}>
                  Build proposal
                </Button>
              ) : null}
              <Select
                className="ml-auto h-10 w-44"
                value={client.status}
                onChange={async (e) => {
                  setF(await api.put(`/firm/clients/${client.id}`, { status: e.target.value }));
                  toast('Status updated.');
                }}
              >
                <option value="active">Active</option>
                <option value="proposal">Proposal sent</option>
                <option value="closed_won">Closed / won</option>
                <option value="lost">Lost</option>
                <option value="archived">Archive</option>
              </Select>
            </>
          ) : null}
        </div>
        {client?.reports?.length ? (
          <div className="text-sm">
            <p className="mb-2 font-semibold">Reports</p>
            {client.reports.map((rep: any) => (
              <a key={rep.id} href={`/api/reports/${rep.id}/pdf`} target="_blank" rel="noreferrer" className="flex justify-between border-t border-line py-2 hover:text-emerald">
                <span>{rep.id}</span>
                <span className="text-muted">{new Date(rep.created_at).toLocaleDateString()}</span>
              </a>
            ))}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

function Agent() {
  const { f, setF } = useFirm();
  const { me } = useSession();
  const q = new URLSearchParams(window.location.search);
  const [clientId, setClientId] = useState<string>(q.get('client') ?? f.clients[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState<{ id: string; offer: AgentOutput } | null>(null);
  const [tier, setTier] = useState(1);
  if (!hasFeature(me?.entitlement, 'offerAgent')) return <FirmLocked what="The Offer & Bonus Agent" target="signature" body="Pick a client and the agent prices three retainer options from their own tax savings, adds zero-cost bonuses and a fair guarantee, and writes the proposal, Zoom script and follow-up email — without ever inventing a number." />;
  const run = async () => {
    setBusy(true);
    try {
      const res = await api.post('/firm/offers', { clientId });
      setCurrent({ id: res.offerId, offer: res.offer });
      setTier(res.offer.recommendedTier);
      setF(res.firm);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not build the offer.', 'bad');
    } finally {
      setBusy(false);
    }
  };
  const o = current?.offer;
  const copy = (s: string) => (navigator.clipboard.writeText(s), toast('Copied.'));
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Offer & Bonus Agent" title="Turn a client's savings into a yes" sub="Prices are set from the client's verified numbers. The writing sounds like a partner, not a template — and it never changes a figure." />
      <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
        <Field label="Client" className="flex-1">
          <Select value={clientId} onChange={(e) => setClientId(e.target.value)}>
            {f.clients.map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.data.company} — {money(c.result.annualSavings)} a year
              </option>
            ))}
          </Select>
        </Field>
        <Button loading={busy} disabled={!clientId} onClick={run} icon={<Wand2 className="size-4" />}>
          Build the offer
        </Button>
      </Card>
      {!f.clients.length ? <Notice>Add a client (or the sample client) first.</Notice> : null}
      {o ? (
        <div className="space-y-6">
          {o.warnings.map((w) => (
            <Notice key={w} tone="warn">
              {w}
            </Notice>
          ))}
          <Card className="bg-ink p-6 text-cream">
            <p className="text-xs font-bold tracking-[0.16em] text-gold uppercase">{o.engine === 'groq' ? 'Written for this client' : 'Standard copy'}</p>
            <h2 className="mt-2 text-2xl font-semibold">{o.headline}</h2>
            <p className="mt-2 text-cream/75">{o.anchor}</p>
          </Card>
          <div className="grid gap-4 lg:grid-cols-3">
            {o.tiers.map((t, i) => (
              <button key={t.name} onClick={() => setTier(i)} className={cx('rounded-2xl border bg-white p-6 text-left shadow-card transition', tier === i ? 'border-ink ring-1 ring-ink' : 'border-line')}>
                {i === o.recommendedTier ? <Badge tone="gold">Recommended</Badge> : <span className="block h-6" />}
                <h3 className="mt-3 text-xl font-semibold">{t.name}</h3>
                <p className="num serif mt-2 text-3xl font-semibold">
                  {money(t.price)}
                  <span className="text-sm font-normal text-muted">/yr</span>
                </p>
                <p className="mt-2 text-sm text-muted">{t.promise}</p>
                {t.paymentLink ? (
                  <span onClick={(e) => (e.stopPropagation(), navigator.clipboard.writeText(t.paymentLink!), toast('Payment link copied.'))} className="mt-2 inline-block text-xs font-semibold text-emerald underline">
                    Copy payment link
                  </span>
                ) : null}
                <ul className="mt-4 space-y-1.5 text-sm">
                  {t.deliverables.map((d) => (
                    <li key={d} className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald" /> {d}
                    </li>
                  ))}
                </ul>
              </button>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h3 className="font-semibold">Zero-cost bonuses</h3>
              <ul className="mt-3 space-y-2 text-sm">
                {o.bonuses.map((b) => (
                  <li key={b.title} className="flex justify-between gap-3">
                    <span>{b.title}</span>
                    <span className="num text-muted">{money(b.value)}</span>
                  </li>
                ))}
              </ul>
              <h3 className="mt-6 font-semibold">Guarantee</h3>
              <p className="mt-2 text-sm text-muted">{o.guarantee}</p>
              <h3 className="mt-6 font-semibold">Trimmed from scope</h3>
              <p className="mt-2 text-sm text-muted">{o.trimmed.join(' · ')}</p>
            </Card>
            <Card className="p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Proposal</h3>
                <Button size="sm" variant="quiet" onClick={() => copy(o.proposal)} icon={<Copy className="size-3.5" />}>
                  Copy
                </Button>
              </div>
              <p className="mt-3 text-sm leading-relaxed whitespace-pre-line">{o.proposal}</p>
            </Card>
            <Card className="p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">15-minute Zoom script</h3>
                <Button size="sm" variant="quiet" onClick={() => copy(o.script.map((s, i) => `${i + 1}. ${s}`).join('\n'))} icon={<Copy className="size-3.5" />}>
                  Copy
                </Button>
              </div>
              <ol className="mt-3 space-y-2 text-sm">
                {o.script.map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="num font-bold text-gold">{i + 1}</span> {s}
                  </li>
                ))}
              </ol>
            </Card>
            <Card className="p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Follow-up email</h3>
                <Button size="sm" variant="quiet" onClick={() => copy(o.followUp)} icon={<Copy className="size-3.5" />}>
                  Copy
                </Button>
              </div>
              <p className="mt-3 text-sm leading-relaxed">{o.followUp}</p>
            </Card>
          </div>
          <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm">How did it go? Logging the outcome teaches the agent your firm's winning prices.</p>
            <div className="flex gap-2">
              <Button
                icon={<Trophy className="size-4" />}
                onClick={async () => {
                  setF(await api.post(`/firm/offers/${current!.id}/outcome`, { outcome: 'won', tier }));
                  toast(`Marked won on ${o.tiers[tier].name}.`);
                }}
              >
                Won ({o.tiers[tier].name})
              </Button>
              <Button
                variant="outline"
                icon={<XIcon className="size-4" />}
                onClick={async () => {
                  setF(await api.post(`/firm/offers/${current!.id}/outcome`, { outcome: 'lost' }));
                  toast('Logged.');
                }}
              >
                Lost
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
      {f.offers.length ? (
        <Card className="p-5">
          <p className="mb-3 text-sm font-semibold">Recent offers</p>
          <div className="divide-y divide-line text-sm">
            {f.offers.slice(0, 8).map((x: any) => (
              <button key={x.id} className="flex w-full justify-between py-2.5 text-left hover:text-emerald" onClick={() => (setCurrent({ id: x.id, offer: x.output }), setTier(x.output.chosenTier ?? x.output.recommendedTier ?? 1))}>
                <span>{x.output.headline}</span>
                <span className="text-muted">{x.outcome ? <Badge tone={x.outcome === 'won' ? 'good' : 'bad'}>{x.outcome}</Badge> : new Date(x.createdAt).toLocaleDateString()}</span>
              </button>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Brand() {
  const { f, setF } = useFirm();
  const { me } = useSession();
  const [b, setB] = useState({ displayName: f.firm.brand.displayName || f.firm.intake.firmName, color: f.firm.brand.color || '#122620', color2: f.firm.brand.color2 || '#D99B26', logoDataUrl: f.firm.brand.logoDataUrl || '', disclaimer: f.firm.brand.disclaimer || '', domain: f.firm.brand.domain || '', senderEmail: f.firm.brand.senderEmail || '', tone: f.firm.brand.tone || '' });
  const [busy, setBusy] = useState(false);
  const studio = hasFeature(me?.entitlement, 'brandStudio');
  if (!hasFeature(me?.entitlement, 'whiteLabel')) return <FirmLocked what="White-label branding" target="scale" body="Put your logo, colours and disclaimer on every Audit Shield." />;
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Brand Studio" title="Your firm on every page" sub="Clients see your name, colour and license — not ours." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Card className="space-y-5 p-6">
          <Field label="Name on reports">
            <Input value={b.displayName} onChange={(e) => setB({ ...b, displayName: e.target.value })} />
          </Field>
          <div className="grid grid-cols-[auto_auto_1fr] items-end gap-4">
            <Field label="Primary">
              <input type="color" value={b.color} onChange={(e) => setB({ ...b, color: e.target.value })} className="h-11 w-16 cursor-pointer rounded-xl border border-line bg-white p-1" />
            </Field>
            <Field label="Accent">
              <input type="color" value={b.color2} onChange={(e) => setB({ ...b, color2: e.target.value })} className="h-11 w-16 cursor-pointer rounded-xl border border-line bg-white p-1" />
            </Field>
            <Field label="Logo (PNG or JPG, under 500 KB)">
              <label className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line bg-white px-3 text-sm text-muted hover:border-emerald">
                <Upload className="size-4" /> {b.logoDataUrl ? 'Replace logo' : 'Upload logo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 500_000) return toast('That file is over 500 KB.', 'bad');
                    const rd = new FileReader();
                    rd.onload = () => setB({ ...b, logoDataUrl: String(rd.result) });
                    rd.readAsDataURL(file);
                  }}
                />
              </label>
            </Field>
          </div>
          <Field label="Report disclaimer" hint="Shown at the end of every report you generate.">
            <textarea value={b.disclaimer} onChange={(e) => setB({ ...b, disclaimer: e.target.value })} rows={3} className="w-full rounded-xl border border-line bg-white p-3 text-sm focus:border-emerald focus:outline-none" />
          </Field>
          <div className={cx('space-y-4 rounded-2xl border border-line p-4', !studio && 'opacity-60')}>
            <p className="flex items-center gap-2 text-sm font-semibold">{!studio ? <Lock className="size-4" /> : null} Signature Advisory extras</p>
            <Field label="Client portal domain">
              <Input disabled={!studio} placeholder="advisory.yourfirm.com" value={b.domain} onChange={(e) => setB({ ...b, domain: e.target.value })} />
            </Field>
            <Field label="Sender email">
              <Input disabled={!studio} placeholder="advisory@yourfirm.com" value={b.senderEmail} onChange={(e) => setB({ ...b, senderEmail: e.target.value })} />
            </Field>
            <Field label="Voice for proposals">
              <Input disabled={!studio} placeholder="warm and direct · formal · plain-spoken" value={b.tone} onChange={(e) => setB({ ...b, tone: e.target.value })} />
            </Field>
          </div>
          <Button
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                setF(await api.put('/firm/brand', { brand: b }));
                toast('Brand saved. New reports will use it.');
              } catch (e) {
                toast(e instanceof ApiError ? e.message : 'Could not save.', 'bad');
              } finally {
                setBusy(false);
              }
            }}
          >
            Save brand
          </Button>
        </Card>
        <div>
          <p className="mb-2 text-sm font-semibold text-muted">Report cover preview</p>
          <div className="aspect-[8.5/11] overflow-hidden rounded-2xl border border-line bg-cream shadow-card">
            <div className="h-2" style={{ background: b.color }} />
            <div className="p-8">
              {b.logoDataUrl ? <img src={b.logoDataUrl} alt="" className="h-12 object-contain" /> : <p className="serif text-xl font-semibold tracking-[0.2em]" style={{ color: b.color }}>{(b.displayName || 'Your firm').toUpperCase()}</p>}
              <p className="mt-20 text-[10px] tracking-[0.2em] text-muted">REASONABLE COMPENSATION STUDY</p>
              <p className="serif text-3xl font-semibold">Audit Shield</p>
              <p className="serif text-lg">Client Co. · Tax year {new Date().getFullYear()}</p>
              <div className="mt-10 rounded-xl border border-line bg-white p-4" style={{ borderLeft: `3px solid ${b.color2}` }}>
                <p className="text-[10px] tracking-wider text-muted">RECOMMENDED W-2 SALARY</p>
                <p className="serif text-2xl font-semibold">$96,400</p>
              </div>
              <p className="mt-8 text-[10px] text-muted">Prepared by {b.displayName || 'your firm'} · {f.firm.intake.credential} {f.firm.intake.licenseNumber}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Vault() {
  const { f } = useFirm();
  const up = useUpgrade();
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Client Acquisition Vault" title="Everything you need to sell advisory without feeling like a salesperson" />
      <StaffSop />
      <div className="grid gap-4 md:grid-cols-2">
        {f.bonuses.map((b: any) => (
          <Card key={b.id} className={cx('flex flex-col p-6', !b.unlocked && 'bg-white/60')}>
            <div className="flex justify-between">
              <span className={cx('grid size-11 place-items-center rounded-xl', b.unlocked ? 'bg-sage text-emerald' : 'bg-sand text-muted')}>{b.unlocked ? <Gift className="size-5" /> : <Lock className="size-5" />}</span>
              <span className="num text-sm text-muted">{money(b.value)} value</span>
            </div>
            <h3 className="mt-4 text-lg font-semibold">{b.title}</h3>
            <p className="mt-2 text-sm text-muted italic">{b.fear}</p>
            <div className="mt-auto pt-5">
              {!b.unlocked ? (
                <Button size="sm" variant="outline" onClick={() => up(b.minTier)}>
                  🔒 {b.lockReason}
                </Button>
              ) : b.id === 'upgrade-campaign' ? (
                <UpgradeCampaign />
              ) : b.id === 'white-label' ? (
                <Button size="sm" to="/firm/brand">Open Brand Studio</Button>
              ) : b.id === 'staff-sop' ? (
                <p className="text-sm text-muted">The SOP is at the top of this page.</p>
              ) : b.id === 'backbook-scanner' ? (
                <Button size="sm" to="/firm/scanner">Run the scanner</Button>
              ) : b.id === 'ai-proposals' ? (
                <Button size="sm" to="/firm/agent">Open the agent</Button>
              ) : b.id === 'vip-leads' ? (
                <p className="rounded-xl bg-sage p-3 text-sm">{f.firm.priorityCredits} priority lead credit{f.firm.priorityCredits === 1 ? '' : 's'} left — your firm is ranked first for the next matched VIP owners in your states.</p>
              ) : b.url ? (
                <Button size="sm" onClick={() => window.open(b.url, '_blank', 'noopener')} icon={<ExternalLink className="size-4" />}>
                  Open
                </Button>
              ) : (
                <p className="text-sm text-muted">Built into KAST.</p>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Leads() {
  const { f, setF } = useFirm();
  const { me } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  if (!hasFeature(me?.entitlement, 'leadRouting')) return <FirmLocked what="VIP marketplace leads" target="partner" body="Matched Own Your Time owners in your licensed states — already educated, already paying — routed straight to your firm." />;
  const act = async (key: string, url: string, body: unknown = {}, msg = 'Done.') => {
    setBusy(key);
    try {
      setF(await api.post(url, body));
      toast(msg);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Something went wrong.', 'bad');
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="VIP leads" title="Owners who chose your firm" sub={f.firm.verified ? 'Respond within 48 business hours. After that, the lead moves to the next firm.' : 'Your firm will start receiving matches once it\'s verified.'} />
      {f.matches.length === 0 ? (
        <Card className="p-10 text-center">
          <Inbox className="mx-auto size-10 text-line" />
          <p className="mt-3 font-semibold">No matches yet</p>
          <p className="mt-1 text-sm text-muted">When a VIP owner in {f.firm.intake.licensedStates.join(', ')} picks your firm, they'll appear here and we'll email you.</p>
        </Card>
      ) : (
        f.matches.map((m: any) => (
          <Card key={m.id} className="p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-semibold">{m.dossier?.company ?? 'VIP owner'}</h3>
                  <Badge tone={m.status === 'active' ? 'good' : m.status === 'pending' ? (m.hoursLeft <= 12 ? 'bad' : 'gold') : 'bad'}>{m.status === 'pending' ? `${m.hoursLeft}h to respond` : m.status === 'expired' ? 'Expired — not answered in 48h' : m.status}</Badge>
                </div>
                <p className="text-sm text-muted">
                  {m.owner.name}
                  {m.owner.email ? ` · ${m.owner.email}` : ''} · match score {m.score}
                </p>
                {m.dossier ? (
                  <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <Stat label="Profit" value={money(m.dossier.profit)} />
                    <Stat label="Salary now" value={m.dossier.currentSalary === null ? 'Not set' : money(m.dossier.currentSalary)} />
                    <Stat label="Recommended" value={money(m.dossier.recommendedSalary)} />
                    <Stat label="Tax kept / yr" value={money(m.dossier.savings)} tone="good" />
                  </div>
                ) : null}
                {m.dossier ? (
                  <p className="mt-4 text-sm">
                    <b>{m.dossier.state}</b> · {industryById(m.dossier.industry).label} · books {m.dossier.booksStatus || 'unknown'}
                    {m.dossier.bottleneck ? <> · worried about "{m.dossier.bottleneck}"</> : null}
                    {m.dossier.dream ? <> · building for "{m.dossier.dream}"</> : null}
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col gap-2">
                {m.status === 'pending' ? (
                  <>
                    <Button loading={busy === m.id + 'a'} onClick={() => act(m.id + 'a', `/firm/matches/${m.id}/respond`, { accept: true }, 'Accepted — the owner has been told.')}>
                      Accept & view dossier
                    </Button>
                    <Button variant="ghost" onClick={() => act(m.id + 'd', `/firm/matches/${m.id}/respond`, { accept: false }, 'Declined.')}>
                      Can't take this one
                    </Button>
                  </>
                ) : m.status === 'active' ? (
                  <>
                    {!m.kickoffAt ? (
                      <Button variant="outline" loading={busy === m.id + 'k'} onClick={() => act(m.id + 'k', `/firm/matches/${m.id}/kickoff`, {}, 'Kickoff logged.')}>
                        Mark kickoff held
                      </Button>
                    ) : (
                      <Badge tone="good">Kickoff held</Badge>
                    )}
                    {m.dossier ? (
                      <p className={cx('max-w-[220px] text-xs', m.dossier.ytdSalary === null ? 'text-muted' : 'text-ink')}>
                        {m.dossier.ytdSalary === null ? 'No payroll data synced yet — ask the client to connect payroll before you countersign.' : `Salary actually run: ${money(m.dossier.ytdSalary)} so far vs ${money(m.dossier.recommendedSalary)} plan.`}
                      </p>
                    ) : null}
                    {m.latestReport ? (
                      <>
                        <Button size="sm" variant="quiet" onClick={() => window.open(`/api/reports/${m.latestReport.id}/pdf`, '_blank')}>
                          Review Audit Shield
                        </Button>
                        {!m.latestReport.countersigned_at ? (
                          <Button size="sm" loading={busy === m.id + 'c'} onClick={() => act(m.id + 'c', `/firm/matches/${m.id}/countersign`, {}, 'Countersigned — the owner has been emailed.')}>
                            Countersign
                          </Button>
                        ) : (
                          <Badge tone="good">Countersigned</Badge>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-muted">No Audit Shield yet.</p>
                    )}
                  </>
                ) : null}
              </div>
            </div>
            {m.status === 'active' && m.dossier ? <ClientServices m={m} onChange={(x: any) => setF(x)} /> : null}
            {m.status === 'active' ? (
              <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
                {m.reviews.map((r: any) => (
                  <button key={r.quarter} disabled={r.done} onClick={() => act(m.id + 'r' + r.quarter, `/firm/matches/${m.id}/review`, { quarter: r.quarter }, `Q${r.quarter} review logged.`)} className={cx('rounded-full border px-4 py-2 text-sm font-semibold', r.done ? 'border-emerald/30 bg-sage text-emerald' : 'border-line hover:border-ink/30')}>
                    {r.done ? '✓ ' : ''}Q{r.quarter} review
                  </button>
                ))}
              </div>
            ) : null}
          </Card>
        ))
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Addons() {
  const { f, reload } = useFirm();
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Firm Add-Ons & Growth" title="Grow the firm, not the hours" sub={`You have ${f.kpis.leadCredits} VIP lead credit${f.kpis.leadCredits === 1 ? '' : 's'}. Marketplace work pays you 80%; audit defense pays you $500 per client.`} />
      {f.addons.filter((a: any) => a.phase !== 'later').map((a: any) => (
        <Card key={a.id} className="flex flex-col gap-4 p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2">
              <h3 className="text-xl font-semibold">{a.title}</h3>
              {a.owned ? <Badge tone="good">{a.included ? 'Included' : 'Active'}</Badge> : null}
            </div>
            <p className="mt-1">{a.problem}</p>
            <p className="mt-1 text-sm text-muted">{a.delivery}</p>
            {a.signupBonus ? <p className="mt-2 rounded-xl bg-gold/10 px-3 py-2 text-sm"><b>Join today and get:</b> {a.signupBonus}</p> : null}
            {a.anchor ? <p className="mt-2 text-xs text-muted">The usual way: {a.anchor}</p> : null}
            {a.id === 'white-label-launch' && a.owned ? <div className="mt-4"><LaunchUpload /></div> : null}
          </div>
          <div className="lg:text-right">
            <p className="num serif text-3xl font-semibold">
              {money(a.price)}
              <span className="text-sm font-normal text-muted">{a.cadence === 'month' ? '/mo' : a.cadence === 'year' ? '/yr' : ' once'}</span>
            </p>
            {!a.owned ? (
              <Button
                size="sm"
                className="mt-2"
                loading={busy === a.id}
                disabled={a.requested === 'requested'}
                onClick={async () => {
                  setBusy(a.id);
                  try {
                    const r = await api.post(`/addons/${a.id}`);
                    if (r.url) window.location.href = r.url;
                    else {
                      toast('Request received — we\'ll be in touch within one business day.');
                      reload();
                    }
                  } catch (e) {
                    toast(e instanceof ApiError ? e.message : 'Could not start that.', 'bad');
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                {a.requested === 'requested' ? 'Requested' : a.purchasable ? 'Add' : 'Request'}
              </Button>
            ) : null}
            {!a.owned && a.prepayOptions?.length ? (
              <div className="mt-2 space-y-1">
                {a.prepayOptions.map((p: any) => (
                  <Button
                    key={p.months}
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        const r = await api.post(`/addons/${a.id}`, { term: p.months });
                        if (r.url) window.location.href = r.url;
                        else {
                          toast('Request received — we\'ll be in touch within one business day.');
                          reload();
                        }
                      } catch (e) {
                        toast(e instanceof ApiError ? e.message : 'Could not start that.', 'bad');
                      }
                    }}
                  >
                    Prepay {p.months} mo ({money(p.price)}) + {p.free} free
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
        </Card>
      ))}
      {f.addons.some((a: any) => a.phase === 'later') ? (
        <Card className="p-6">
          <p className="kicker !text-[11px] text-muted">Coming soon</p>
          <ul className="mt-2 space-y-2 text-sm">
            {f.addons.filter((a: any) => a.phase === 'later').map((a: any) => (
              <li key={a.id} className="flex justify-between gap-3">
                <span>{a.title}</span>
                <span className="num text-muted">{money(a.price)}{a.cadence === 'month' ? '/mo' : a.cadence === 'year' ? '/yr' : ''}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

function FirmSettings() {
  const { f } = useFirm();
  const { me } = useSession();
  const up = useUpgrade();
  const t = tierById(me?.entitlement?.status === 'active' ? me.entitlement.tier : null);
  const nt = nextTier(t?.id);
  const [fb, setFb] = useState('');
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Settings" title="Firm account" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h3 className="text-lg font-semibold">Plan</h3>
          <p className="mt-2">{t ? `${t.name}, billed ${me?.entitlement?.billing}.` : 'No active plan.'}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {!t ? <Button to="/plans">Choose a plan</Button> : null}
            {t && me?.entitlement?.billing === 'monthly' ? <Button onClick={() => startCheckout('tier', t.id, 'annual')}>Switch to annual</Button> : null}
            {nt ? (
              <Button variant="outline" onClick={() => up(nt.id)}>
                Upgrade to {nt.name}
              </Button>
            ) : null}
          </div>
        </Card>
        <Card className="p-6">
          <h3 className="text-lg font-semibold">Profile & pledge</h3>
          <p className="mt-2 text-sm text-muted">
            {f.firm.intake.credential} {f.firm.intake.licenseNumber} · licensed in {f.firm.intake.licensedStates.join(', ')} · capacity {f.firm.intake.monthlyCapacity}/month
          </p>
          <p className="mt-2 text-sm">{f.firm.pledgeSignedAt ? `Pledge signed ${new Date(f.firm.pledgeSignedAt).toLocaleDateString()}.` : 'Pledge not signed.'}</p>
          <Button size="sm" variant="outline" className="mt-4" to="/onboarding">
            Edit profile{f.firm.pledgeSignedAt ? '' : ' & sign pledge'}
          </Button>
        </Card>
      </div>
      <Card className="p-6">
        <h3 className="text-lg font-semibold">What should we build next?</h3>
        <div className="mt-3 flex gap-2">
          <Input value={fb} onChange={(e) => setFb(e.target.value)} placeholder="One sentence is plenty" />
          <Button
            disabled={!fb.trim()}
            onClick={async () => {
              await api.post('/feedback', { kind: 'feature', text: fb, context: 'firm-settings' });
              setFb('');
              toast('Thank you.');
            }}
          >
            Send
          </Button>
        </div>
      </Card>
    </div>
  );
}


/* ------------------------------------------------------------------ */

function ImportModal({ onClose }: { onClose: () => void }) {
  const { reload } = useFirm();
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<{ rows: number; errors: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [connecting, setConnecting] = useState(false);
  return (
    <Modal open onClose={onClose} title="Import clients from CSV">
      <p className="text-sm text-muted">Export your S-Corp client list from your practice software or a spreadsheet. We need a company column; revenue, expenses, state, industry and current salary make the numbers useful straight away.</p>
      <Button
        size="sm"
        variant="quiet"
        className="mt-3"
        icon={<Download className="size-4" />}
        onClick={() => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([ROSTER_TEMPLATE], { type: 'text/csv' }));
          a.download = 'kast-client-import-template.csv';
          a.click();
        }}
      >
        Download template
      </Button>
      <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line p-6 text-sm font-semibold text-muted hover:border-emerald hover:text-ink">
        <Upload className="size-4" /> Choose CSV
        <input
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const text = await file.text();
            try {
              const p = parseRosterCsv(text);
              setCsv(text);
              setPreview({ rows: p.rows.length, errors: p.errors });
            } catch (err) {
              toast((err as Error).message, 'bad');
            }
          }}
        />
      </label>
      {preview ? (
        <div className="mt-4 rounded-2xl bg-sand/60 p-4 text-sm">
          <p className="font-semibold">{preview.rows} client{preview.rows === 1 ? '' : 's'} ready to import</p>
          {preview.errors.slice(0, 5).map((x) => (
            <p key={x} className="mt-1 text-xs text-muted">
              {x}
            </p>
          ))}
        </div>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          disabled={!preview?.rows}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await api.post<{ added: number; warnings: string[] }>('/firm/clients/import', { csv });
              toast(`${r.added} clients added.${r.warnings.length ? ' ' + r.warnings[r.warnings.length - 1] : ''}`);
              await reload();
              onClose();
            } catch (e) {
              toast(e instanceof ApiError ? e.message : 'Import failed.', 'bad');
            } finally {
              setBusy(false);
            }
          }}
        >
          Import
        </Button>
        <Button
          variant="outline"
          loading={connecting}
          icon={<BookOpen className="size-4" />}
          onClick={async () => {
            setConnecting(true);
            try {
              const { url } = await api.post<{ url: string }>('/sync/apideck/session');
              window.location.href = url;
            } catch (e) {
              toast(e instanceof ApiError ? e.message : 'Not available yet.', 'bad');
              setConnecting(false);
            }
          }}
        >
          Connect QuickBooks / Xero instead
        </Button>
      </div>
    </Modal>
  );
}

function ClientServices({ m, onChange }: { m: any; onChange: (f: any) => void }) {
  const { reload } = useFirm();
  const owned: string[] = m.dossier.addons ?? [];
  const svc = m.dossier.services ?? {};
  const notices = (m.dossier.notices ?? []) as Array<{ id: string; filename: string; status: string; created_at: string }>;
  const set = async (addon: string, body: object, msg: string) => {
    try {
      await api.post(`/firm/matches/${m.id}/service`, { addon, ...body });
      toast(msg);
      await reload();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not update.', 'bad');
    }
  };
  const marketplace = owned.filter((a) => ['filing', 'bookkeeping', 'audit-defense'].includes(a));
  if (!marketplace.length) return null;
  void onChange;
  return (
    <div className="mt-5 space-y-3 border-t border-line pt-4">
      <p className="text-sm font-semibold">Services this client bought through KAST (80% to you)</p>
      {owned.includes('filing') ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="w-40 font-medium">Form 1120-S</span>
          {['Documents synced', 'CPA reconciling', 'Draft ready', 'E-filed'].map((label, i) => (
            <button key={label} onClick={() => set('filing', { stage: i, note: svc.filing?.note ?? '' }, `Stage set: ${label}.`)} className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold', (svc.filing?.stage ?? 0) >= i ? 'border-emerald/30 bg-sage text-emerald' : 'border-line')}>
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {owned.includes('bookkeeping') ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="w-40 font-medium">Monthly books</span>
          <span className="text-muted">{svc.bookkeeping?.lastClose ? `Last closed ${svc.bookkeeping.lastClose}` : 'Not closed yet'}</span>
          <Button size="sm" variant="outline" onClick={() => set('bookkeeping', { lastClose: new Date().toISOString().slice(0, 10) }, 'Month marked closed.')}>
            Mark this month closed
          </Button>
        </div>
      ) : null}
      {owned.includes('audit-defense') ? (
        <div className="text-sm">
          <span className="font-medium">IRS notices</span>
          {notices.length ? (
            <ul className="mt-1 space-y-1">
              {notices.map((n) => (
                <li key={n.id} className="flex flex-wrap items-center gap-2">
                  <a href={`/api/notices/${n.id}`} target="_blank" rel="noreferrer" className="underline">
                    {n.filename}
                  </a>
                  <span className="text-xs text-muted">{new Date(n.created_at).toLocaleDateString()}</span>
                  <Badge tone={n.status === 'resolved' ? 'good' : 'warn'}>{n.status === 'resolved' ? 'Resolved' : 'Open'}</Badge>
                  {n.status !== 'resolved' ? (
                    <button className="text-xs font-semibold text-emerald underline" onClick={() => set('audit-defense', { noticeId: n.id }, 'Notice marked resolved.')}>
                      Mark resolved
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <span className="ml-2 text-muted">None uploaded.</span>
          )}
        </div>
      ) : null}
    </div>
  );
}

function Packages() {
  const { f, reload } = useFirm();
  const { me } = useSession();
  const defaults = [
    { name: 'Bronze — Compliance', price: 1500, cadence: 'year', promise: 'Salary set right and documented.', deliverables: ['Annual reasonable comp study', 'Payroll set-up check', 'Year-end salary true-up'], paymentLink: '' },
    { name: 'Silver — Quarterly Advisory', price: 3000, cadence: 'year', promise: 'Kept right all year with a call every quarter.', deliverables: ['Everything in Bronze', 'Four quarterly reviews', 'Estimated-tax amounts before each due date'], paymentLink: '' },
    { name: 'Gold — Fractional CFO', price: 6000, cadence: 'year', promise: 'Books, returns and strategy handled.', deliverables: ['Everything in Silver', 'Monthly books close', 'Form 1120-S and K-1 filed'], paymentLink: '' },
  ];
  const [pk, setPk] = useState<any[]>(f.firm.brand.packages?.length === 3 ? f.firm.brand.packages : defaults);
  const [busy, setBusy] = useState(false);
  if (!hasFeature(me?.entitlement, 'whiteLabel')) return <FirmLocked what="The CAS package builder" target="scale" body="Set your Bronze, Silver and Gold advisory packages once and use them in every proposal." />;
  const upd = (i: number, patch: object) => setPk(pk.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="CAS packages" title="Your Bronze, Silver and Gold" sub="Set your advisory packages once. The Offer & Bonus Agent prices every proposal from these, and each one can carry your own payment link (Whop, Stripe or your practice software)." />
      <div className="grid gap-5 lg:grid-cols-3">
        {pk.map((p, i) => (
          <Card key={i} className={cx('space-y-4 p-6', i === 1 && 'border-ink ring-1 ring-ink')}>
            <Field label="Package name">
              <Input value={p.name} onChange={(e) => upd(i, { name: e.target.value })} />
            </Field>
            <Field label="Price per year">
              <Input type="number" min={0} value={p.price} onChange={(e) => upd(i, { price: Number(e.target.value) })} />
            </Field>
            <Field label="Promise (one line)">
              <Input value={p.promise} onChange={(e) => upd(i, { promise: e.target.value })} />
            </Field>
            <Field label="What's included (one per line)">
              <textarea rows={4} value={p.deliverables.join('\n')} onChange={(e) => upd(i, { deliverables: e.target.value.split('\n') })} className="w-full rounded-xl border border-line bg-white p-3 text-sm focus:border-emerald focus:outline-none" />
            </Field>
            <Field label="Payment link (optional)" hint="https:// link where the client pays you directly.">
              <Input placeholder="https://whop.com/checkout/…" value={p.paymentLink} onChange={(e) => upd(i, { paymentLink: e.target.value })} />
            </Field>
          </Card>
        ))}
      </div>
      <Button
        loading={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await api.put('/firm/packages', { packages: pk.map((p) => ({ ...p, deliverables: p.deliverables.filter((d: string) => d.trim()) })) });
            await reload();
            toast('Packages saved. New proposals will use them.');
          } catch (e) {
            toast(e instanceof ApiError ? e.message : 'Could not save.', 'bad');
          } finally {
            setBusy(false);
          }
        }}
      >
        Save packages
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Growth: KPIs, activation, scanner, vault extras, rewards            */
/* ------------------------------------------------------------------ */

function FirmKpis() {
  const { f } = useFirm();
  const k = f.kpis;
  return (
    <Card className="grid grid-cols-2 gap-6 p-6 md:grid-cols-4">
      <Stat label="Client seats" value={`${k.seatsUsed}${k.seatLimit === null ? '' : ` / ${k.seatLimit}`}`} sub={k.seatLimit === null ? 'Unlimited' : `${Math.max(0, k.seatLimit - k.seatsUsed)} left`} />
      <Stat label="Client tax savings found" value={money(k.savingsFound)} tone="good" sub="the case for your retainers" />
      <Stat label="AI proposals this month" value={`${k.proposalsThisMonth}${k.proposalLimit === null ? '' : ` / ${k.proposalLimit}`}`} sub={`${k.proposals} all time · ${f.stats.closedWon} won`} />
      <Stat label="VIP lead credits" value={k.leadCredits} sub={k.leadCredits ? 'priority routing active' : 'buy a lead pack in Growth'} />
    </Card>
  );
}

function FirmActivationBar() {
  const { f } = useFirm();
  const a = f.activation;
  if (!a || a.fully) return null;
  return (
    <Card className="p-5">
      <p className="text-sm font-semibold">First value · {a.visits.filter((v: any) => v.done).length} of 3</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {a.visits.map((v: any) => (
          <Link key={v.n} to={v.to} className={cx('rounded-2xl border p-4', v.done ? 'border-emerald/30 bg-sage/50' : a.current === v.n ? 'border-ink ring-1 ring-ink' : 'border-line opacity-60')}>
            <p className="flex items-center gap-2 text-sm font-semibold">
              {v.done ? <CheckCircle2 className="size-4 text-emerald" /> : <span className="num grid size-5 place-items-center rounded-full bg-ink text-[11px] text-cream">{v.n}</span>}
              {v.title}
            </p>
            <p className="mt-1 text-xs text-muted">{v.done ? 'Done' : v.action}</p>
          </Link>
        ))}
      </div>
    </Card>
  );
}

function MajorMovesInbox() {
  const { f, reload } = useFirm();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const open = (f.majorMoves ?? []).filter((m: any) => !m.answer);
  if (!open.length) return null;
  return (
    <Card className="border-gold/40 p-6">
      <h3 className="text-lg font-semibold">"Major move" questions from your VIP clients</h3>
      <div className="mt-3 space-y-3">
        {open.map((m: any) => (
          <div key={m.id} className="rounded-2xl border border-line p-4">
            <p className="text-sm">
              <b>{m.owner_name}</b>: {m.question} {m.amount ? <span className="num text-muted">({money(m.amount)})</span> : null}
            </p>
            <div className="mt-2 flex gap-2">
              <Input placeholder="Your tax-smart answer" value={answers[m.id] ?? ''} onChange={(e) => setAnswers({ ...answers, [m.id]: e.target.value })} />
              <Button
                size="sm"
                disabled={(answers[m.id] ?? '').trim().length < 5}
                onClick={async () => {
                  try {
                    await api.post(`/firm/major-moves/${m.id}/answer`, { answer: answers[m.id] });
                    toast('Answer sent.');
                    reload();
                  } catch (e) {
                    toast(e instanceof ApiError ? e.message : 'Could not send.', 'bad');
                  }
                }}
              >
                Send
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Scanner() {
  const { me } = useSession();
  const [d, setD] = useState<{ clients: any[]; totalSavings: number; totalRetainers: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const allowed = hasFeature(me?.entitlement, 'scanner');
  useEffect(() => {
    if (allowed) api.get<any>('/firm/scanner').then(setD).catch((e) => setErr(e instanceof ApiError ? e.message : 'Could not scan.'));
  }, [allowed]);
  if (!allowed) return <FirmLocked what="The back-book scanner" target="signature" body="Ranks every S-Corp client in your book by tax left on the table and the advisory retainer it justifies, so you know who to call first." />;
  if (err) return <Notice tone="bad">{err}</Notice>;
  if (!d) return <Spinner label="Scanning your book" />;
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Back-book scanner" title="Who to call first" sub="Every real client ranked by tax savings found. Suggested retainer is 25% of savings, between $1,500 and $6,000." />
      <Card className="grid grid-cols-2 gap-6 p-6">
        <Stat label="Savings across your book" value={money(d.totalSavings)} tone="good" />
        <Stat label="Advisory retainers available" value={money(d.totalRetainers)} sub="a year, at the suggested pricing" />
      </Card>
      {d.clients.length ? (
        <Card className="divide-y divide-line">
          {d.clients.map((c, i) => (
            <div key={c.id} className="flex flex-wrap items-center gap-4 p-4">
              <span className="num w-6 text-sm font-bold text-muted">{i + 1}</span>
              <div className="min-w-40 flex-1">
                <p className="font-semibold">{c.company}</p>
                <p className="text-xs text-muted">{c.owner}</p>
              </div>
              <Stat label="Savings" value={money(c.savings)} tone="good" />
              <Stat label="Retainer" value={money(c.retainer)} />
              <Button size="sm" variant="outline" to={`/firm/clients?open=${c.id}`}>
                Open
              </Button>
            </div>
          ))}
        </Card>
      ) : (
        <Notice>Import your S-Corp clients from a CSV to scan your book.</Notice>
      )}
    </div>
  );
}

function StaffSop() {
  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Eyebrow>Staff delegation SOP</Eyebrow>
          <h3 className="mt-1 text-lg font-semibold">Hand comp studies to your bookkeeper</h3>
        </div>
        <Badge>{STAFF_SOP_TIME}</Badge>
      </div>
      <ol className="mt-4 grid gap-3 md:grid-cols-5">
        {STAFF_SOP.map((st, i) => (
          <li key={st.title} className="rounded-2xl bg-sand/60 p-3">
            <span className="num text-xs font-bold text-gold">Step {i + 1}</span>
            <p className="mt-1 text-sm font-semibold">{st.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{st.body}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function UpgradeCampaign() {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<{ emails: Array<{ day: number; subject: string; body: string }>; script: string; prompts: string[] } | null>(null);
  const load = async () => {
    setOpen(true);
    if (!d) setD(await api.get('/firm/vault/upgrade-campaign').catch(() => null));
  };
  const cp = (t: string) => navigator.clipboard?.writeText(t).then(() => toast('Copied.'));
  return (
    <>
      <Button size="sm" onClick={load}>
        Open the campaign
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="5-day client upgrade campaign" wide>
        {!d ? (
          <Spinner />
        ) : (
          <div className="space-y-4">
            {d.emails.map((m) => (
              <div key={m.day} className="rounded-2xl border border-line p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    Day {m.day}: {m.subject}
                  </p>
                  <Button size="sm" variant="quiet" onClick={() => cp(`Subject: ${m.subject}\n\n${m.body}`)} icon={<Copy className="size-3.5" />}>
                    Copy
                  </Button>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed whitespace-pre-line text-muted">{m.body}</p>
              </div>
            ))}
            <div className="rounded-2xl border border-line p-4">
              <p className="text-sm font-semibold">Call script</p>
              <p className="mt-2 text-[13px] leading-relaxed whitespace-pre-line text-muted">{d.script}</p>
            </div>
            <div className="rounded-2xl border border-line p-4">
              <p className="text-sm font-semibold">Content prompts</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-muted">
                {d.prompts.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

function FirmRewards() {
  const { f, reload } = useFirm();
  const ro = f.rollover;
  const link = `${window.location.origin}/cpa?ref=${f.referralCode}`;
  const [url, setUrl] = useState('');
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Rewards & rollovers" title={ro ? (ro.status === 'earned' ? 'You earned your upgrade.' : ro.status === 'active' ? `${ro.daysLeft} days left: ${ro.rule.name}` : 'This challenge has closed') : 'Refer peer firms'} sub={ro ? `Hit every step before its deadline and your current plan rolls into ${tierById(ro.rule.to)?.name}.` : 'Rollovers start with annual firm plans.'} />
      {ro ? (
        <Card className="space-y-3 p-6">
          {ro.steps.map((st: any) => (
            <div key={st.id} className={cx('rounded-2xl border p-4', st.done ? 'border-emerald/30 bg-sage/50' : st.missed ? 'border-rust/40' : 'border-line')}>
              <div className="flex flex-wrap items-center gap-3">
                {st.done ? <CheckCircle2 className="size-5 text-emerald" /> : <Clock className="size-5 text-muted" />}
                <span className="flex-1 font-medium">{st.label}</span>
                <Badge tone={st.done ? 'good' : st.missed ? 'bad' : 'neutral'}>{st.done ? 'Done' : st.missed ? 'Missed' : `Due ${new Date(st.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}</Badge>
              </div>
              {!st.done ? <p className="mt-2 pl-8 text-sm text-muted">{st.howTo}{st.progress ? ` · ${st.progress}` : ''}</p> : null}
              {!st.done && st.id === 'firm-referrals' && ro.status === 'active' ? (
                <div className="mt-2 flex gap-2 pl-8">
                  <Input placeholder="Case-study URL (LinkedIn post or video)" value={url} onChange={(e) => setUrl(e.target.value)} />
                  <Button
                    size="sm"
                    onClick={async () => {
                      try {
                        await api.post('/rollover/case-study', { url });
                        toast('Submitted for review.');
                        reload();
                      } catch (e) {
                        toast(e instanceof ApiError ? e.message : 'Could not save.', 'bad');
                      }
                    }}
                  >
                    Submit
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
          {ro.status === 'earned' && !ro.rewardChoice ? (
            <Button
              variant="gold"
              onClick={async () => {
                try {
                  await api.post('/rollover/claim', { choice: 'rollover' });
                  await startCheckout('upgrade', ro.rule.to, 'annual');
                } catch (e) {
                  toast(e instanceof ApiError ? e.message : 'Could not claim.', 'bad');
                }
              }}
            >
              Claim: upgrade for {money(ro.difference)}
            </Button>
          ) : null}
          <p className="text-xs text-muted">No cash refunds. Rewards are a rollover toward the next plan only. Self-referrals and refunded payments don't count.</p>
        </Card>
      ) : null}
      <Card className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold">Your firm referral link</p>
          <p className="text-xs text-muted">Peer firms who join count toward your rollover.</p>
        </div>
        <div className="flex min-w-0 gap-2">
          <code className="truncate rounded-xl border border-line bg-sand/50 px-3 py-2.5 text-sm">{link}</code>
          <Button variant="outline" onClick={() => navigator.clipboard?.writeText(link).then(() => toast('Link copied.'))} icon={<Copy className="size-4" />}>
            Copy
          </Button>
        </div>
      </Card>
    </div>
  );
}

/** 48-hour launch: logo, colour and client list in one card; we do the rest. */
function LaunchUpload() {
  const { f, reload } = useFirm();
  const l = f.launch;
  const [logo, setLogo] = useState<string | null>(null);
  const [csv, setCsv] = useState<string | null>(null);
  const [csvName, setCsvName] = useState('');
  const [color, setColor] = useState<string>(l?.color || f.brand?.color || '#122620');
  const [busy, setBusy] = useState(false);
  if (l?.status === 'done') return <Notice tone="good">Your branded portal and client list are live.</Notice>;
  const read = (file: File, as: 'url' | 'text') =>
    new Promise<string>((ok, no) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = no;
      if (as === 'url') r.readAsDataURL(file);
      else r.readAsText(file);
    });
  return (
    <div className="rounded-2xl border border-gold/50 bg-gold/5 p-4">
      <p className="text-sm font-semibold">{l?.status === 'waiting' ? `Files received${l.csv_rows ? ` (${l.csv_rows} clients)` : ''}. Your portal is being built; we'll email you when it's live.` : 'Send us three things and we build your portal within 48 hours'}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="cursor-pointer rounded-xl border border-dashed border-line bg-white p-3 text-center text-xs">
          {logo || l?.has_logo ? '✓ Logo ready' : '1. Upload firm logo (PNG/JPG)'}
          <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setLogo(await read(file, 'url')); }} />
        </label>
        <label className="flex items-center justify-center gap-2 rounded-xl border border-line bg-white p-3 text-xs">
          2. Brand colour <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="size-7 cursor-pointer rounded" />
        </label>
        <label className="cursor-pointer rounded-xl border border-dashed border-line bg-white p-3 text-center text-xs">
          {csv ? `✓ ${csvName}` : l?.csv_rows ? `✓ ${l.csv_rows} clients sent` : '3. Upload client list (CSV)'}
          <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => { const file = e.target.files?.[0]; if (file) { setCsv(await read(file, 'text')); setCsvName(file.name); } }} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          loading={busy}
          disabled={!logo && !csv && l?.color === color}
          onClick={async () => {
            setBusy(true);
            try {
              await api.post('/firm/launch', { logoDataUrl: logo ?? undefined, csv: csv ?? undefined, color });
              toast('Sent. The 48-hour clock starts once we have your logo and list.');
              setLogo(null);
              setCsv(null);
              reload();
            } catch (e) {
              toast(e instanceof ApiError ? e.message : 'Upload failed.', 'bad');
            }
            setBusy(false);
          }}
        >
          Send to the KAST team
        </Button>
        <button
          type="button"
          className="text-xs font-semibold text-emerald underline"
          onClick={() => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([ROSTER_TEMPLATE], { type: 'text/csv' }));
            a.download = 'kast-client-list-template.csv';
            a.click();
          }}
        >
          Download the sample CSV
        </button>
      </div>
    </div>
  );
}
