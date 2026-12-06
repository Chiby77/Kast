import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowRight, CheckCircle2, Circle, Download, FileText, ThumbsUp, ThumbsDown, Upload, Copy, ExternalLink, Lock, Gift, ShieldCheck,
  CalendarCheck, Coffee, Moon, AlertTriangle, Star, Users, Sparkles, Mail, MessageCircle, Share2, Heart, PiggyBank, Clock,
} from 'lucide-react';
import { useWS, type WS } from './OwnerApp';
import { Badge, Button, Card, Eyebrow, Field, Input, Locked, Modal, MoneyInput, Notice, SectionTitle, Slider, Stat, cx, money, toast } from '../../components/ui';
import { ShieldGauge, statusTone } from '../../components/brand';
import { PlanInputs, ResultCard, RoleTable, SplitBar, StatusBadge, TaxCompare } from '../../components/PaySplit';
import { api, ApiError } from '../../lib/api';
import { Link, useRouter } from '../../lib/router';
import { useSession } from '../../lib/session';
import { startCheckout } from '../../lib/checkout';
import { calculatePaySplit, rebalance, SIX_CANS, solo401k, hireYourKids, marginalRate, type CanId } from '../../../shared/engine';
import { hasFeature, nextTier, tierById, upgradeDifference, CHALLENGE, type Tier } from '../../../shared/catalog';
import type { OwnerPlan } from '../../../shared/defaults';
import { parseLedgerCsv } from '../../../shared/csv';
import { SyncCard } from './SyncCard';

const firstName = (n?: string) => (n || '').split(' ')[0] || 'there';
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};
const dateLong = (d: string) => new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

function useUpgrade() {
  const { me } = useSession();
  return async (target: Tier) => {
    const billing = me?.entitlement?.billing ?? 'annual';
    const current = me?.entitlement?.status === 'active' ? me.entitlement.tier : null;
    await startCheckout(current ? 'upgrade' : 'tier', target, billing);
  };
}

function UpgradeLocked({ feature, target, body }: { feature: string; target: Tier; body: string }) {
  const up = useUpgrade();
  const { me } = useSession();
  const t = tierById(target)!;
  const cur = me?.entitlement?.tier;
  const diff = cur ? upgradeDifference(cur, target, me?.entitlement?.billing ?? 'annual') : t.annual;
  return <Locked title={`${feature} is part of ${t.name}`} body={body} cta={`Upgrade for ${money(diff)} more`} onCta={() => up(target)} />;
}

/* ================================================================== */
/* Home                                                                */
/* ================================================================== */

export function HomeView() {
  const { ws } = useWS();
  const { me } = useSession();
  const { navigate } = useRouter();
  const r = ws.result;
  const e = me?.entitlement;
  const steps = [
    { done: ws.activation.calculated, label: 'Confirm your numbers', sub: 'Check revenue, expenses and how your week splits.', to: '/app/plan' },
    { done: ws.activation.reportDone, label: 'Download your Audit Shield', sub: 'Your dated, documented salary position.', to: '/app/reports' },
    hasFeature(e, 'cpaMatch')
      ? { done: ws.activation.thirdDone, label: 'Send your dossier to a matched CPA', sub: 'Your 48-hour kickoff starts the moment you choose.', to: '/app/cpa' }
      : hasFeature(e, 'ledger')
        ? { done: ws.activation.thirdDone, label: 'Import your ledger', sub: 'Turns on drift alerts so you don\'t have to check.', to: '/app/quarterly' }
        : { done: ws.activation.thirdDone, label: 'Open your first playbook', sub: 'The Accountable Plan kit pays you back for home office and phone.', to: '/app/playbooks' },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const allDone = doneCount === 3;
  const dreamPct = ws.dream.amount > 0 ? Math.min(100, Math.round((r.annualSavings / ws.dream.amount) * 100)) : null;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">
          {greeting()}, {firstName(me?.user?.name)}.
        </h1>
      </div>

      {ws.dream.goal ? (
        <Card className="overflow-hidden bg-ink p-0 text-cream">
          <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gold/20 text-gold">
                <Heart className="size-6" />
              </span>
              <div>
                <p className="text-xs font-bold tracking-[0.16em] text-gold uppercase">What you're building for</p>
                <p className="serif mt-1 text-2xl font-semibold">{ws.dream.goal}</p>
              </div>
            </div>
            <div className="sm:text-right">
              <p className="num text-sm text-cream/70">
                Your plan keeps <b className="text-cream">{money(r.annualSavings)}</b> a year{ws.dream.amount ? <> toward {money(ws.dream.amount)}</> : null}
              </p>
              {dreamPct !== null ? (
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10 sm:w-64">
                  <div className="h-full rounded-full bg-gold transition-all duration-700" style={{ width: `${dreamPct}%` }} />
                </div>
              ) : null}
            </div>
          </div>
        </Card>
      ) : null}

      {!allDone ? (
        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold">Your first five minutes</h2>
            <span className="num text-sm font-semibold text-muted">{doneCount} of 3</span>
          </div>
          <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-sand">
            <div className="h-full rounded-full bg-emerald transition-all" style={{ width: `${(doneCount / 3) * 100}%` }} />
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {steps.map((s, i) => (
              <Link key={i} to={s.to} className={cx('group rounded-2xl border p-4 transition', s.done ? 'border-emerald/30 bg-sage/50' : 'border-line hover:border-ink/30')}>
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {s.done ? <CheckCircle2 className="size-5 text-emerald" /> : <Circle className="size-5 text-line" />} {s.label}
                </div>
                <p className="mt-1.5 pl-7 text-xs leading-relaxed text-muted">{s.sub}</p>
              </Link>
            ))}
          </div>
        </Card>
      ) : null}

      <Triggers ws={ws} />

      {ws.drift?.alerts.map((a) => (
        <Notice key={a.message} tone="warn" action={<Button size="sm" variant="outline" to="/app/plan">Re-check split</Button>}>
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-gold" /> {a.message}
          </span>
        </Notice>
      ))}

      <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
        <Card className="flex flex-col items-center p-6">
          <ShieldGauge score={r.score} label={r.status === 'aligned' ? 'On track' : r.status === 'overpaying' ? 'Overpaying' : r.status === 'no-profit' ? 'No profit yet' : 'Check split'} tone={statusTone(r.status)} size={200} />
          <p className="num mt-3 text-sm text-muted">Shield score {r.score}/100</p>
          <Button size="sm" variant="outline" className="mt-3" to="/app/plan">
            Re-check split
          </Button>
        </Card>
        <Card className="p-6">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-semibold">{ws.plan.company}</h2>
            <StatusBadge r={r} />
          </div>
          <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
            <Stat label="Recommended salary" value={money(r.recommendedSalary)} sub={`${money(r.range.low, true)}–${money(r.range.high, true)}`} />
            <Stat label="Tax kept a year" value={money(r.annualSavings)} tone="good" sub="vs. sole proprietor" />
            <Stat label="Distributions" value={money(r.distributions)} sub="after salary & payroll tax" />
            <Stat label="Next estimated tax" value={ws.quarterly.nextDueDate ? (ws.quarterlyInputs.ytdSalary === undefined && ws.quarterly.quartersLeft < 4 ? '—' : money(ws.quarterly.perQuarterSetAside)) : '—'} sub={ws.quarterly.nextDueDate ? (ws.quarterlyInputs.ytdSalary === undefined && ws.quarterly.quartersLeft < 4 ? <Link to="/app/quarterly" className="underline">add salary paid so far</Link> : `due ${dateLong(ws.quarterly.nextDueDate)}`) : 'none left this year'} />
          </div>
          <div className="mt-6">
            <SplitBar r={r} />
          </div>
        </Card>
      </div>

      {hasFeature(e, 'sixcans') ? <SixCans /> : <SixCansTeaser savings={r.annualSavings} />}

      {ws.pulseDue ? <PulseCard /> : null}

      <Card className="grid overflow-hidden p-0 md:grid-cols-[1fr_2fr]">
        <div className="bg-sand/70 p-6">
          <Moon className="size-5 text-emerald" />
          <h2 className="mt-3 text-2xl font-semibold">Done for today</h2>
          <p className="mt-1 text-sm text-muted">Here's where things stand. You can close the laptop.</p>
        </div>
        <div className="grid gap-5 p-6 sm:grid-cols-3">
          <DoneItem icon={<CheckCircle2 className="size-5 text-emerald" />} title="Set" body={ws.reports[0] ? `Salary documented at ${money(ws.reports[0].salary ?? r.recommendedSalary)} on ${dateLong(ws.reports[0].createdAt.slice(0, 10))}.` : `Salary planned at ${money(r.recommendedSalary)}. Download your Audit Shield to document it.`} />
          <DoneItem icon={<Coffee className="size-5 text-emerald" />} title="Being watched" body={hasFeature(e, 'drift') ? (ws.ledger ? 'Drift alerts are on. We\'ll only email you if something moves.' : 'Import your ledger to switch on drift alerts.') : 'Your plan includes a quarterly report — no background watching.'} />
          <DoneItem icon={<CalendarCheck className="size-5 text-emerald" />} title="Next" body={ws.quarterly.nextDueDate ? (ws.quarterlyInputs.ytdSalary === undefined && ws.quarterly.quartersLeft < 4 ? `Tell us what you've already paid yourself this year so we can give you the exact payroll and set-aside for ${dateLong(ws.quarterly.nextDueDate)}.` : `Set aside ${money(ws.quarterly.perQuarterSetAside)} federal by ${dateLong(ws.quarterly.nextDueDate)}. Run ${money(ws.quarterly.salaryPerMonth)}/month in payroll.`) : 'Nothing due this year. We\'ll check in when the new year starts.'} />
        </div>
      </Card>
    </div>
  );
}

function DoneItem({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <div>
      {icon}
      <p className="mt-2 font-semibold">{title}</p>
      <p className="mt-1 text-sm leading-relaxed text-muted">{body}</p>
    </div>
  );
}

function Triggers({ ws }: { ws: WS }) {
  const up = useUpgrade();
  const { navigate } = useRouter();
  const [hidden, setHidden] = useState<string[]>([]);
  const shown = ws.triggers.filter((t) => !hidden.includes(t.id)).slice(0, 2);
  if (!shown.length) return null;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {shown.map((t) => (
        <Card key={t.id} className={cx('relative p-5', t.kind === 'upgrade' && 'border-gold/40 bg-gold-soft/30')}>
          <button className="absolute top-3 right-4 text-xs text-muted hover:text-ink" onClick={() => setHidden([...hidden, t.id])}>
            Not now
          </button>
          <Sparkles className="size-5 text-gold" />
          <p className="mt-2 pr-12 font-semibold">{t.headline}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">{t.body}</p>
          <Button size="sm" className="mt-4" onClick={() => (t.kind === 'upgrade' ? up(t.target as Tier) : navigate(`/app/addons#${t.target}`))} icon={<ArrowRight className="size-4" />}>
            {t.cta}
          </Button>
        </Card>
      ))}
    </div>
  );
}

function SixCans() {
  const { ws, setWs } = useWS();
  const [pct, setPct] = useState<Record<CanId, number>>(ws.cans.percents as Record<CanId, number>);
  const [busy, setBusy] = useState(false);
  const savings = ws.result.annualSavings;
  const dirty = JSON.stringify(pct) !== JSON.stringify(ws.cans.percents);
  const icons: Record<string, ReactNode> = { stability: <ShieldCheck />, giving: <Heart />, freedom: <PiggyBank />, dream: <Star />, growth: <Sparkles />, play: <Coffee /> };
  return (
    <Card className="p-6">
      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Eyebrow>Six Cans</Eyebrow>
          <h2 className="mt-1 text-2xl font-semibold">Give every saved dollar a job</h2>
          <p className="mt-1 text-sm text-muted">Split the {money(savings)} your plan keeps. The cans always add up to 100%.</p>
        </div>
        {dirty ? (
          <Button
            size="sm"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                setWs(await api.put<WS>('/owner/cans', { percents: pct }));
                toast('Six Cans plan saved.');
              } catch (e) {
                toast(e instanceof ApiError ? e.message : 'Could not save.', 'bad');
              } finally {
                setBusy(false);
              }
            }}
          >
            Save plan
          </Button>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SIX_CANS.map((c) => {
          const others = SIX_CANS.filter((x) => x.id !== 'stability').reduce((s, x) => s + Math.round((savings * pct[x.id]) / 100), 0);
          const amount = c.id === 'stability' ? savings - others : Math.round((savings * pct[c.id]) / 100);
          const clickable = c.id === 'freedom';
          return (
            <div key={c.id} className="rounded-2xl border border-line p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-semibold [&_svg]:size-4 [&_svg]:text-emerald">
                  {icons[c.id]} {c.id === 'dream' && ws.dream.goal ? ws.dream.goal : c.label}
                </span>
                <span className="num text-sm font-bold">{pct[c.id]}%</span>
              </div>
              <p className="num serif mt-2 text-2xl font-semibold">{money(amount)}</p>
              <Slider label={c.label} value={pct[c.id]} onChange={(v) => setPct(rebalance(pct, c.id, v))} color={c.id === 'stability' ? '#122620' : '#D99B26'} />
              {clickable ? (
                <Link to="/app/addons#solo401k" className="mt-1 inline-block text-xs font-semibold text-emerald hover:underline">
                  Turn this into a Solo 401(k) →
                </Link>
              ) : null}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function SixCansTeaser({ savings }: { savings: number }) {
  const up = useUpgrade();
  return (
    <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <Eyebrow>Six Cans</Eyebrow>
        <p className="mt-1 text-lg font-semibold">Give the {money(savings)} you keep a job: stability, giving, freedom, your dream, growth and play.</p>
        <p className="text-sm text-muted">Included with Steady Cashflow, along with drift alerts and quarterly pacing.</p>
      </div>
      <Button variant="outline" onClick={() => up('steady')}>
        See Steady Cashflow
      </Button>
    </Card>
  );
}

function PulseCard() {
  const { reload } = useWS();
  const [text, setText] = useState('');
  const [chip, setChip] = useState('');
  const [busy, setBusy] = useState(false);
  const chips = ['Running payroll', 'Tracking expenses', 'Knowing what to set aside', 'Talking to my CPA'];
  return (
    <Card className="border-emerald/25 bg-sage/40 p-6">
      <p className="font-semibold">Quick one — what slowed you down most this fortnight?</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {chips.map((c) => (
          <button key={c} onClick={() => setChip(c)} className={cx('rounded-full border px-3 py-1.5 text-[13px]', chip === c ? 'border-ink bg-ink text-cream' : 'border-line bg-white')}>
            {c}
          </button>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <Input placeholder="If KAST could do one annoying task for you next month…" value={text} onChange={(e) => setText(e.target.value)} />
        <Button
          loading={busy}
          disabled={!chip && !text}
          onClick={async () => {
            setBusy(true);
            await api.post('/feedback', { kind: 'pulse', text: [chip, text].filter(Boolean).join(' — '), context: 'home' }).catch(() => null);
            toast('Thank you — this shapes what we build next.');
            await reload();
            setBusy(false);
          }}
        >
          Send
        </Button>
      </div>
    </Card>
  );
}

/* ================================================================== */
/* Pay split                                                           */
/* ================================================================== */

export function PlanView() {
  const { ws, setWs } = useWS();
  const { me } = useSession();
  const [plan, setPlan] = useState<OwnerPlan>(ws.plan);
  const [busy, setBusy] = useState(false);
  const r = useMemo(() => calculatePaySplit(plan), [plan]);
  const dirty = JSON.stringify(plan) !== JSON.stringify(ws.plan);
  const save = async () => {
    setBusy(true);
    try {
      setWs(await api.put<WS>('/owner/plan', { plan }));
      toast('Saved. Your dashboard is up to date.');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not save.', 'bad');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <SectionTitle
        eyebrow="Pay split"
        title="Your salary, worked out from your week"
        sub="Change anything and the numbers move with you. Save when it looks right — your Audit Shield uses the saved version."
        action={
          <Button disabled={!dirty} loading={busy} onClick={save}>
            {dirty ? 'Save changes' : 'Saved'}
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <Card className="p-6 sm:p-8">
          <Field label="Company name" className="mb-8">
            <Input value={plan.company} onChange={(e) => setPlan({ ...plan, company: e.target.value })} />
          </Field>
          <PlanInputs plan={plan} onChange={setPlan} />
        </Card>
        <div className="space-y-6 lg:sticky lg:top-8 lg:self-start">
          <ResultCard r={r} plan={plan} />
          {r.notes.length ? (
            <Card className="p-5">
              <p className="mb-2 text-sm font-semibold">Worth knowing</p>
              <ul className="space-y-2 text-[13px] leading-relaxed text-muted">
                {r.notes.map((n) => (
                  <li key={n}>• {n}</li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="p-6">
          <h3 className="mb-4 text-lg font-semibold">How your time is priced</h3>
          <RoleTable r={r} />
        </Card>
        <Card className="p-6">
          <h3 className="mb-4 text-lg font-semibold">What the split is worth</h3>
          <TaxCompare r={r} />
        </Card>
      </div>
      <div className="mt-6">{hasFeature(me?.entitlement, 'whatif') ? <WhatIf plan={plan} base={r} /> : <UpgradeLocked feature="The what-if simulator" target="steady" body="See what a big launch, a slow quarter or a new hire does to your salary and tax before it happens." />}</div>
    </div>
  );
}

function WhatIf({ plan, base }: { plan: OwnerPlan; base: ReturnType<typeof calculatePaySplit> }) {
  const [rev, setRev] = useState(0);
  const [hire, setHire] = useState(0);
  const sim = useMemo(() => calculatePaySplit({ ...plan, revenue: Math.max(0, plan.revenue * (1 + rev / 100)), expenses: plan.expenses + hire, currentSalary: null }), [plan, rev, hire]);
  const d = (a: number, b: number) => (a - b >= 0 ? '+' : '−') + money(Math.abs(a - b)).slice(1);
  return (
    <Card className="p-6">
      <Eyebrow>What-if simulator</Eyebrow>
      <h3 className="mt-1 text-xl font-semibold">Try a scenario before you live it</h3>
      <div className="mt-5 grid gap-8 lg:grid-cols-2">
        <div className="space-y-6">
          <Field label={<span className="flex justify-between">Revenue change <span className="num text-muted">{rev > 0 ? '+' : ''}{rev}%</span></span>}>
            <Slider label="Revenue change" min={-50} max={100} value={rev} onChange={setRev} color="#D99B26" />
          </Field>
          <Field label="New yearly cost (a hire, equipment, software)">
            <MoneyInput value={hire} onChange={(v) => setHire(v ?? 0)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-4 rounded-2xl bg-sand/60 p-5">
          <Stat label="Profit" value={money(sim.profit)} sub={d(sim.profit, base.profit)} />
          <Stat label="Recommended salary" value={money(sim.recommendedSalary)} sub={d(sim.recommendedSalary, base.recommendedSalary)} />
          <Stat label="Tax kept a year" value={money(sim.annualSavings)} sub={d(sim.annualSavings, base.annualSavings)} tone="good" />
          <Stat label="Distributions" value={money(sim.distributions)} sub={d(sim.distributions, base.distributions)} />
        </div>
      </div>
    </Card>
  );
}

/* ================================================================== */
/* Reports                                                             */
/* ================================================================== */

export function ReportsView() {
  const { ws, setWs } = useWS();
  const { me } = useSession();
  const [busy, setBusy] = useState(false);
  const [justMade, setJustMade] = useState<string | null>(null);
  const up = useUpgrade();
  const left = ws.pdf.allowance === null ? null : Math.max(0, ws.pdf.allowance - ws.pdf.used);
  const generate = async () => {
    setBusy(true);
    try {
      const res = await api.post<{ report: { id: string }; workspace: WS }>('/owner/reports');
      setWs(res.workspace);
      setJustMade(res.report.id);
      window.open(`/api/reports/${res.report.id}/pdf`, '_blank');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not create the report.', 'bad');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-6">
      <SectionTitle
        eyebrow="Audit Shield"
        title="Your documented salary position"
        sub="Each report is dated, fingerprinted and explains why your salary is reasonable — the thing you'd want to hand over if anyone ever asked."
        action={
          <Button loading={busy} disabled={left === 0} onClick={generate} icon={<FileText className="size-4" />}>
            Create today's Audit Shield
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {left === null ? <Badge tone="good">Unlimited reports</Badge> : <Badge tone={left ? 'neutral' : 'warn'}>{left} of {ws.pdf.allowance} left this year</Badge>}
        <span className="text-muted">Built from your saved pay split ({money(ws.result.recommendedSalary)} recommended).</span>
      </div>
      {left === 0 ? (
        <Notice tone="warn" action={<Button size="sm" onClick={() => up('steady')}>Upgrade for unlimited</Button>}>
          You've used this year's quarterly reports. Steady Cashflow gives you unlimited reports plus drift alerts that tell you when a new one is worth making.
        </Notice>
      ) : null}
      {justMade ? <ReportFeedback id={justMade} onDone={() => setJustMade(null)} /> : null}
      {ws.triggers.find((t) => t.id === 'solo-to-steady') && me?.entitlement?.tier === 'solo' ? (
        <Notice tone="warn" action={<Button size="sm" onClick={() => up('steady')}>Turn on drift alerts</Button>}>
          This report is locked to today's income. If a big month lands, it won't know. Steady Cashflow watches for that.
        </Notice>
      ) : null}
      <Card className="divide-y divide-line">
        {ws.reports.length === 0 ? (
          <div className="p-10 text-center">
            <ShieldCheck className="mx-auto size-10 text-line" />
            <p className="mt-3 font-semibold">No reports yet</p>
            <p className="mt-1 text-sm text-muted">Create your first Audit Shield — it takes a few seconds.</p>
          </div>
        ) : (
          ws.reports.map((r) => (
            <div key={r.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <span className="grid size-11 place-items-center rounded-xl bg-sand">
                  <FileText className="size-5 text-emerald" />
                </span>
                <div>
                  <p className="font-semibold">
                    {r.id} {r.countersignedAt ? <Badge tone="good" className="ml-2">CPA countersigned</Badge> : null}
                  </p>
                  <p className="num text-sm text-muted">
                    {new Date(r.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })} · {money(r.salary)} · {r.status}
                  </p>
                  <p className="font-mono text-[11px] text-muted/80" title={r.sha256}>
                    SHA-256 {r.sha256.slice(0, 20)}…
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => window.open(`/api/reports/${r.id}/pdf`, '_blank')}>
                  View
                </Button>
                <Button size="sm" variant="quiet" onClick={() => (window.location.href = `/api/reports/${r.id}/pdf?download=1`)} icon={<Download className="size-4" />}>
                  Download
                </Button>
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}

function ReportFeedback({ id, onDone }: { id: string; onDone: () => void }) {
  const [bad, setBad] = useState(false);
  const [text, setText] = useState('');
  const send = async (rating: number, t = '') => {
    await api.post('/feedback', { kind: 'report', rating, text: t, context: id }).catch(() => null);
    toast('Thanks for telling us.');
    onDone();
  };
  return (
    <Card className="p-5">
      <p className="font-semibold">Did this Audit Shield make sense?</p>
      {!bad ? (
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="outline" onClick={() => send(5)} icon={<ThumbsUp className="size-4" />}>
            Yes
          </Button>
          <Button size="sm" variant="outline" onClick={() => setBad(true)} icon={<ThumbsDown className="size-4" />}>
            Something was confusing
          </Button>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <Input autoFocus placeholder="What was confusing? One sentence is plenty." value={text} onChange={(e) => setText(e.target.value)} />
          <Button onClick={() => send(1, text)}>Send</Button>
        </div>
      )}
    </Card>
  );
}

/* ================================================================== */
/* Quarterly & drift                                                   */
/* ================================================================== */

export function QuarterlyView() {
  const { ws, setWs } = useWS();
  const { me } = useSession();
  const [ytd, setYtd] = useState<number>(Number(ws.quarterlyInputs.ytdSalary ?? ws.ledger?.ytdSalary ?? 0));
  const [paid, setPaid] = useState<number>(Number(ws.quarterlyInputs.estimatesPaid ?? 0));
  const [ledger, setLedger] = useState<{ ytdSalary: number; ytdDistributions: number; quarters: Array<{ label: string; revenue: number }> }>(
    ws.ledger ? { ytdSalary: ws.ledger.ytdSalary, ytdDistributions: ws.ledger.ytdDistributions, quarters: ws.ledger.quarters } : { ytdSalary: 0, ytdDistributions: 0, quarters: [] }
  );
  const [busy, setBusy] = useState<string | null>(null);
  if (!hasFeature(me?.entitlement, 'quarterly')) return <UpgradeLocked feature="Quarterly pacing and drift alerts" target="steady" body="Know exactly what to run in payroll each quarter and what to set aside before every IRS due date — and hear from us when your split starts to drift." />;
  const q = ws.quarterly;
  const saveQ = async () => {
    setBusy('q');
    try {
      setWs(await api.put<WS>('/owner/quarterly', { ytdSalary: ytd, estimatesPaid: paid }));
      toast('Pacing updated.');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not save.', 'bad');
    } finally {
      setBusy(null);
    }
  };
  const saveLedger = async (src: string) => {
    setBusy('l');
    try {
      const next = await api.post<WS>('/owner/ledger', { ...ledger, source: src });
      setWs(next);
      toast(next.drift?.alerts.length ? 'Imported — we found something to look at.' : 'Imported. Everything is in line.');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not import.', 'bad');
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Quarterly & drift" title="What to run, what to set aside" sub="Based on your recommended salary and the 2026 IRS estimated-tax dates." />
      {ws.quarterlyInputs.ytdSalary === undefined && q.quartersLeft < 4 ? <Notice tone="warn">These figures assume no salary has been paid yet this year. Enter what you've paid so far for an accurate pace.</Notice> : null}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card className="space-y-5 p-6">
          <h3 className="text-lg font-semibold">Where you are this year</h3>
          <Field label="W-2 salary paid so far this year">
            <MoneyInput value={ytd} onChange={(v) => setYtd(v ?? 0)} />
          </Field>
          <Field label="Federal estimated tax already paid">
            <MoneyInput value={paid} onChange={(v) => setPaid(v ?? 0)} />
          </Field>
          <Button loading={busy === 'q'} onClick={saveQ}>
            Update pacing
          </Button>
        </Card>
        <Card className="p-6">
          <div className="grid grid-cols-2 gap-5">
            <Stat label="Payroll per quarter" value={money(q.salaryPerQuarter)} sub={`${money(q.salaryPerMonth)} a month · ${q.quartersLeft} quarter${q.quartersLeft === 1 ? '' : 's'} left`} />
            <Stat label="Salary still to run" value={money(q.salaryRemaining)} />
            <Stat label="Federal set-aside per due date" value={money(q.perQuarterSetAside)} tone="warn" sub="after payroll withholding" />
            <Stat label="State set-aside per quarter" value={money(q.stateSetAsidePerQuarter)} sub={`at ${Math.round(ws.plan.stateRate * 100)}% — change in Settings`} />
          </div>
          <table className="mt-6 w-full text-sm">
            <tbody className="num">
              {q.schedule.map((s) => (
                <tr key={s.due} className="border-t border-line">
                  <td className={cx('py-2.5', s.past && 'text-muted line-through')}>{dateLong(s.due)}</td>
                  <td className="py-2.5 text-right font-semibold">{s.past ? '—' : money(s.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <SyncCard onApplied={setWs} />
      <Card className="p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold">Ledger & drift alerts</h3>
            <p className="mt-1 text-sm text-muted">Upload a CSV export from QuickBooks, Xero, your bank or a Gusto payroll register — or type the totals. We look for salary, owner draws and income by quarter.</p>
          </div>
          {ws.ledger ? <Badge tone="good">Imported {new Date(ws.ledger.importedAt).toLocaleDateString()}</Badge> : <Badge>Not connected</Badge>}
        </div>
        <div className="mt-5 grid gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line p-6 text-sm font-semibold text-muted hover:border-emerald hover:text-ink">
              <Upload className="size-4" /> Choose a CSV file
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const parsed = parseLedgerCsv(await f.text());
                    setLedger({
                      ytdSalary: parsed.ytdSalary || ledger.ytdSalary,
                      ytdDistributions: parsed.ytdDistributions || ledger.ytdDistributions,
                      quarters: parsed.quarters.length ? parsed.quarters : ledger.quarters,
                    });
                    toast(`${parsed.detected}: ${parsed.rowsUsed} rows read. Check the totals, then import.`);
                  } catch (err) {
                    toast((err as Error).message, 'bad');
                  }
                  e.target.value = '';
                }}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Salary year to date">
                <MoneyInput value={ledger.ytdSalary} onChange={(v) => setLedger({ ...ledger, ytdSalary: v ?? 0 })} />
              </Field>
              <Field label="Owner draws year to date">
                <MoneyInput value={ledger.ytdDistributions} onChange={(v) => setLedger({ ...ledger, ytdDistributions: v ?? 0 })} />
              </Field>
            </div>
            <div>
              <p className="mb-1.5 text-[13px] font-semibold">Revenue by quarter</p>
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 3, 4].map((n) => {
                  const cur = ledger.quarters.find((x) => x.label === `Q${n}`);
                  return (
                    <MoneyInput
                      key={n}
                      aria-label={`Q${n} revenue`}
                      placeholder={`Q${n}`}
                      allowEmpty
                      value={cur ? cur.revenue : null}
                      onChange={(v) => {
                        const rest = ledger.quarters.filter((x) => x.label !== `Q${n}`);
                        setLedger({ ...ledger, quarters: (v === null ? rest : [...rest, { label: `Q${n}`, revenue: v }]).sort((a, b) => a.label.localeCompare(b.label)) });
                      }}
                    />
                  );
                })}
              </div>
            </div>
            <Button loading={busy === 'l'} onClick={() => saveLedger('manual')}>
              Import & check for drift
            </Button>
          </div>
          <div className="rounded-2xl bg-sand/60 p-5">
            {ws.drift ? (
              <>
                <p className="text-sm font-semibold">Latest check</p>
                <div className="mt-3 grid grid-cols-2 gap-4">
                  <Stat label="Draws per $1 of salary" value={Number.isFinite(ws.drift.actualRatio) ? ws.drift.actualRatio.toFixed(2) : '∞'} sub={`plan: ${ws.drift.plannedRatio.toFixed(2)}`} />
                  <Stat label="Revenue vs first quarter" value={`${ws.drift.revenueChangePct > 0 ? '+' : ''}${ws.drift.revenueChangePct}%`} />
                </div>
                <div className="mt-4 space-y-2">
                  {ws.drift.alerts.length ? (
                    ws.drift.alerts.map((a) => (
                      <p key={a.message} className="flex gap-2 rounded-xl bg-gold-soft/70 p-3 text-sm">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-gold" /> {a.message}
                      </p>
                    ))
                  ) : (
                    <p className="flex gap-2 rounded-xl bg-sage p-3 text-sm">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald" /> Your salary and draws are in line with the plan.
                    </p>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">Import once and we'll compare every future import against your plan. If draws run more than 10% ahead of salary, or revenue moves more than 15%, you'll get an email.</p>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

/* ================================================================== */
/* Playbooks (bonus vault)                                             */
/* ================================================================== */

export function PlaybooksView() {
  const { ws } = useWS();
  const { me } = useSession();
  const up = useUpgrade();
  const [augusta, setAugusta] = useState(false);
  const kids = ws.intake?.kids7to17 ?? 0;
  const claim = () => api.post('/owner/bonus-claimed').catch(() => null);
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Tax-Savings Playbooks" title="The paperwork and shortcuts that make the savings real" sub="Everything in your plan is unlocked below. The rest shows what each upgrade adds." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {ws.bonuses.map((b) => (
          <Card key={b.id} className={cx('flex flex-col p-6', !b.unlocked && 'bg-white/60')}>
            <div className="flex items-start justify-between gap-3">
              <span className={cx('grid size-11 place-items-center rounded-xl', b.unlocked ? 'bg-sage text-emerald' : 'bg-sand text-muted')}>{b.unlocked ? <Gift className="size-5" /> : <Lock className="size-5" />}</span>
              <span className="num text-sm text-muted">{money(b.value)} value</span>
            </div>
            <h3 className={cx('mt-4 text-lg leading-snug font-semibold', !b.unlocked && 'text-ink/60')}>{b.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted italic">{b.fear}</p>
            <div className="mt-auto pt-5">
              {!b.unlocked ? (
                <Button size="sm" variant="outline" onClick={() => up(b.minTier as Tier)}>
                  🔒 {b.lockReason}
                </Button>
              ) : b.id === 'augusta' ? (
                <Button size="sm" onClick={() => setAugusta(true)}>
                  Open calculator
                </Button>
              ) : b.id === 'filing-voucher' ? (
                <p className="rounded-xl bg-sage p-3 text-sm">Applied automatically when you add done-for-you filing: {money(2400)} → {money(1900)}.</p>
              ) : b.url ? (
                <Button size="sm" onClick={() => (claim(), window.open(b.url!, '_blank', 'noopener'))} icon={<ExternalLink className="size-4" />}>
                  {b.format === 'video' ? 'Watch' : 'Open'}
                </Button>
              ) : (
                <p className="text-sm text-muted">Being finalised — it will appear here automatically.</p>
              )}
            </div>
          </Card>
        ))}
      </div>
      {kids > 0 && hasFeature(me?.entitlement, 'reports') ? <KidsCard kids={kids} /> : null}
      <AugustaModal open={augusta} onClose={() => setAugusta(false)} />
    </div>
  );
}

function KidsCard({ kids }: { kids: number }) {
  const { ws } = useWS();
  const [wage, setWage] = useState(8000);
  const rate = marginalRate(ws.result.sCorpRecommended.taxableIncome, ws.plan.filingStatus);
  const k = hireYourKids(kids, wage, rate);
  return (
    <Card className="p-6">
      <Eyebrow>Family payroll</Eyebrow>
      <h3 className="mt-1 text-xl font-semibold">Paying your {kids === 1 ? 'child' : `${kids} children`} for real work</h3>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
        In an S-Corp, children's wages still carry Social Security and Medicare tax — the exemption only applies to sole proprietors. The benefit is moving income from your {Math.round(rate * 100)}% bracket to theirs, where up to {money(16_100)} a year is usually income-tax free. Work must be real, age-appropriate and paid at a fair rate.
      </p>
      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Field label="Wage per child per year">
          <MoneyInput value={wage} onChange={(v) => setWage(v ?? 0)} />
        </Field>
        <div className="grid grid-cols-3 gap-4 rounded-2xl bg-sand/60 p-4">
          <Stat label="Income tax moved" value={money(k.incomeTaxShifted)} />
          <Stat label="Payroll tax added" value={money(k.ficaCost)} />
          <Stat label="Net effect" value={money(k.net)} tone={k.net > 0 ? 'good' : 'warn'} />
        </div>
      </div>
    </Card>
  );
}

function AugustaModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [rate, setRate] = useState(900);
  const [days, setDays] = useState(12);
  const [res, setRes] = useState<{ rent: number; estimatedTaxSaved: number; resolution: string; days: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    const h = setTimeout(() => {
      api.get(`/owner/bonus/augusta?days=${days}&rate=${rate}`).then(setRes).catch((e) => toast(e.message, 'bad'));
    }, 250);
    return () => clearTimeout(h);
  }, [open, rate, days]);
  return (
    <Modal open={open} onClose={onClose} title="14-day Augusta Rule calculator" wide>
      <p className="text-sm leading-relaxed text-muted">Your company can rent your home for genuine business meetings for up to 14 days a year. The company deducts the rent; under IRC §280A(g) you don't report it as income. The rate must match what comparable local venues charge.</p>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Field label="Fair daily rate (from local venue quotes)">
          <MoneyInput value={rate} onChange={(v) => setRate(v ?? 0)} />
        </Field>
        <Field label={<span className="flex justify-between">Meeting days <span className="num text-muted">{days}</span></span>}>
          <Slider label="Meeting days" min={1} max={14} value={days} onChange={setDays} />
        </Field>
      </div>
      {res ? (
        <>
          <div className="mt-5 grid grid-cols-2 gap-4 rounded-2xl bg-sand/60 p-4">
            <Stat label="Rent paid tax-free to you" value={money(res.rent)} />
            <Stat label="Estimated income tax saved" value={money(res.estimatedTaxSaved)} tone="good" />
          </div>
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold">Board resolution</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => (navigator.clipboard.writeText(res.resolution), toast('Copied.'))} icon={<Copy className="size-4" />}>
                  Copy
                </Button>
                <Button
                  size="sm"
                  variant="quiet"
                  onClick={() => {
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(new Blob([res.resolution], { type: 'text/plain' }));
                    a.download = 'augusta-rule-resolution.txt';
                    a.click();
                  }}
                  icon={<Download className="size-4" />}
                >
                  Download
                </Button>
              </div>
            </div>
            <pre className="max-h-72 overflow-y-auto rounded-2xl border border-line bg-white p-4 font-serif text-[13px] leading-relaxed whitespace-pre-wrap">{res.resolution}</pre>
          </div>
        </>
      ) : null}
    </Modal>
  );
}

/* ================================================================== */
/* Add-ons                                                             */
/* ================================================================== */

export function AddonsView() {
  const { ws, reload } = useWS();
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (h) document.getElementById(`addon-${h}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);
  const get = async (id: string) => {
    setBusy(id);
    try {
      const r = await api.post<{ url?: string; requested?: boolean }>(`/addons/${id}`);
      if (r.url) window.location.href = r.url;
      else {
        toast('Request received — we\'ll be in touch within one business day.');
        await reload();
      }
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not start that.', 'bad');
    } finally {
      setBusy(null);
    }
  };
  const triggered = new Set(ws.triggers.filter((t) => t.kind === 'addon').map((t) => t.target));
  const { me } = useSession();
  const up = useUpgrade();
  const needsVip = hasFeature(me?.entitlement, 'cpaMatch');
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Add-ons" title="When the next problem shows up" sub="Each add-on solves something that tends to appear once your salary is sorted. We'll flag the right one at the right time." />
      <div className="space-y-4">
        {ws.addons.map((a) => (
          <Card key={a.id} id={`addon-${a.id}`} className={cx('scroll-mt-24 p-6', triggered.has(a.id) && !a.owned && 'border-gold/50 ring-1 ring-gold/30')}>
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-semibold">{a.title}</h3>
                  {a.owned ? <Badge tone="good">Active</Badge> : triggered.has(a.id) ? <Badge tone="gold">Recommended now</Badge> : null}
                  {a.marketplace ? <Badge>Delivered by your matched CPA</Badge> : null}
                </div>
                <p className="mt-2 text-[15px]">{a.problem}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  <b className="text-ink">How you use it:</b> {a.delivery}
                </p>
                <p className="mt-1 text-xs text-muted">{a.trigger}</p>
              </div>
              <div className="shrink-0 lg:text-right">
                <p className="num serif text-3xl font-semibold">
                  {money(a.price)}
                  <span className="text-sm font-normal text-muted">{a.cadence === 'month' ? '/mo' : a.cadence === 'year' ? '/yr' : ''}</span>
                </p>
                {a.voucherApplied ? <p className="text-xs text-emerald">$500 VIP voucher applied</p> : null}
                {a.voucherNote ? <p className="mt-1 max-w-[220px] text-xs text-muted lg:ml-auto">{a.voucherNote}</p> : null}
                {!a.owned && a.marketplace && !needsVip ? (
                  <Button className="mt-3" size="sm" variant="outline" onClick={() => up('vip')}>
                    Needs Own Your Time
                  </Button>
                ) : !a.owned ? (
                  <Button className="mt-3" size="sm" loading={busy === a.id} disabled={a.requested === 'requested'} onClick={() => get(a.id)}>
                    {a.requested === 'requested' ? 'Requested' : a.purchasable ? 'Add to my plan' : 'Request this'}
                  </Button>
                ) : null}
              </div>
            </div>
            {a.owned ? <div className="mt-6 border-t border-line pt-6">{a.id === 'solo401k' ? <Solo401kPanel /> : a.id === 'audit-defense' ? <DefensePanel /> : a.id === 'filing' ? <FilingPanel /> : <BooksPanel />}</div> : null}
          </Card>
        ))}
      </div>
    </div>
  );
}

function Solo401kPanel() {
  const { ws } = useWS();
  const [age, setAge] = useState(ws.plan.age);
  const k = solo401k(ws.result.recommendedSalary, age);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.5fr]">
      <div className="space-y-4">
        <Field label={<span className="flex justify-between">Your age <span className="num text-muted">{age}</span></span>}>
          <Slider label="Age" min={21} max={75} value={age} onChange={setAge} />
        </Field>
        <p className="text-xs leading-relaxed text-muted">Based on your W-2 salary of {money(ws.result.recommendedSalary)}. In an S-Corp, the 25% employer contribution is calculated on W-2 wages only — distributions don't count. KAST calculates limits; your custodian handles the account and investments.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={<Download className="size-4" />} onClick={async () => {
            try {
              const r = await api.get<{ text: string }>('/owner/addon/solo401k/resolution');
              const el = document.createElement('a');
              el.href = URL.createObjectURL(new Blob([r.text], { type: 'text/plain' }));
              el.download = 'solo-401k-adoption-resolution.txt';
              el.click();
            } catch (e) {
              toast(e instanceof ApiError ? e.message : 'Could not download.', 'bad');
            }
          }}>
            Board resolution
          </Button>
          {ws.custodianUrl ? (
            <Button size="sm" onClick={() => window.open(ws.custodianUrl!, '_blank', 'noopener')} icon={<ExternalLink className="size-4" />}>
              Open account with custodian
            </Button>
          ) : null}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 rounded-2xl bg-sand/60 p-5 sm:grid-cols-4">
        <Stat label="Your deferral" value={money(k.deferral)} />
        <Stat label="Company contribution" value={money(k.employer)} />
        <Stat label="Catch-up" value={money(k.catchUp)} />
        <Stat label="Total sheltered" value={money(k.total)} tone="good" />
      </div>
    </div>
  );
}

function DefensePanel() {
  const { ws, setWs } = useWS();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const upload = async (file: File) => {
    if (file.size > 3_000_000) return toast('That file is over 3 MB. Try a lower-resolution photo.', 'bad');
    setBusy(true);
    try {
      const dataUrl = await new Promise<string>((ok, no) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result));
        r.onerror = no;
        r.readAsDataURL(file);
      });
      setWs(await api.post<WS>('/owner/notices', { dataUrl, filename: file.name, note }));
      setNote('');
      toast('Notice sent to your CPA. They\'ll be in touch within 24 hours.');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Upload failed.', 'bad');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="flex items-start gap-4">
        <ShieldCheck className="size-10 shrink-0 text-emerald" />
        <div>
          <p className="font-semibold">Audit defense active for tax year {new Date().getFullYear()}</p>
          <p className="mt-1 text-sm text-muted">Got a letter from the IRS? Don't reply to it yourself. Upload a photo or PDF here and {ws.match?.firmName ?? 'your CPA'} takes over all contact with the IRS.</p>
          {ws.notices.length ? (
            <ul className="mt-3 space-y-1 text-sm">
              {ws.notices.map((n) => (
                <li key={n.id} className="flex items-center gap-2">
                  <FileText className="size-4 text-muted" />
                  <a className="underline" href={`/api/notices/${n.id}`} target="_blank" rel="noreferrer">{n.filename}</a>
                  <Badge tone={n.status === 'resolved' ? 'good' : n.status === 'with_cpa' ? 'warn' : 'neutral'}>{n.status === 'with_cpa' ? 'With your CPA' : n.status === 'resolved' ? 'Resolved' : 'Sent'}</Badge>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
      <div className="space-y-2 rounded-2xl border border-line p-4">
        <Input placeholder="Anything we should know? (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <label className={cx('flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line p-4 text-sm font-semibold text-muted hover:border-emerald hover:text-ink', busy && 'pointer-events-none opacity-60')}>
          <Upload className="size-4" /> {busy ? 'Uploading…' : 'Upload IRS notice (PDF, JPG, PNG)'}
          <input type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
        </label>
      </div>
    </div>
  );
}

function FilingPanel() {
  const { ws } = useWS();
  const stage = ws.services.filing?.stage ?? 0;
  const stages = ['Documents synced', 'CPA reconciling', 'Draft ready to sign', 'E-filed with the IRS'];
  return (
    <div>
      <p className="mb-4 text-sm text-muted">Your CPA updates each stage as it happens. Form 1120-S is due March 15.{ws.services.filing?.note ? ` Latest note: "${ws.services.filing.note}"` : ''}</p>
      <div className="grid gap-3 sm:grid-cols-4">
        {stages.map((s, i) => (
          <div key={s} className={cx('rounded-xl border p-3 text-sm', i < stage ? 'border-emerald/30 bg-sage' : i === stage ? 'border-gold/50 bg-gold-soft/50' : 'border-line')}>
            <span className="num text-xs text-muted">{i < stage ? 'Done' : i === stage ? 'In progress' : `Stage ${i + 1}`}</span>
            <p className="font-semibold">{s}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function BooksPanel() {
  const { ws } = useWS();
  const last = ws.services.bookkeeping?.lastClose;
  return (
    <div className="flex items-center gap-3">
      <Badge tone={last ? 'good' : 'neutral'}>{last ? `Last reconciled ${dateLong(last)}` : 'First close in progress'}</Badge>
      <p className="text-sm text-muted">Your CPA's team closes your books by the 10th of each month and the new profit figure flows into your pay split and drift alerts.</p>
    </div>
  );
}

/* ================================================================== */
/* My CPA                                                              */
/* ================================================================== */

export function CpaView() {
  const { ws, setWs } = useWS();
  const { me } = useSession();
  const [results, setResults] = useState<Array<{ firmId: string; firmName: string; score: number; reasons: string[] }> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [stars, setStars] = useState(0);
  if (!hasFeature(me?.entitlement, 'cpaMatch')) return <UpgradeLocked feature="Your matched CPA" target="vip" body="Own Your Time matches you with a state-licensed S-Corp CPA within 48 hours: four quarterly reviews, a countersigned Audit Shield and $500 off your Form 1120-S." />;
  const m = ws.match;
  const search = async () => {
    setBusy('search');
    try {
      setResults((await api.post<{ matches: any[] }>('/owner/match/search')).matches);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Search failed.', 'bad');
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="My CPA" title={m ? m.firmName : 'Find your S-Corp CPA'} sub={m ? undefined : 'We look for firms licensed in your state, who know your industry and your tools, with capacity this month and strong member ratings.'} />
      {!m ? (
        <>
          <Button size="lg" loading={busy === 'search'} onClick={search} icon={<Users className="size-4" />}>
            Show my best matches
          </Button>
          {results ? (
            results.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {results.map((f, i) => (
                  <Card key={f.firmId} className="flex flex-col p-6">
                    <div className="flex items-center justify-between">
                      <Badge tone={i === 0 ? 'gold' : 'neutral'}>{i === 0 ? 'Best match' : 'Also a strong fit'}</Badge>
                      <span className="num text-sm font-semibold text-muted">{f.score}/100</span>
                    </div>
                    <h3 className="mt-3 text-2xl font-semibold">{f.firmName}</h3>
                    <ul className="mt-3 space-y-1.5 text-sm">
                      {f.reasons.map((r) => (
                        <li key={r} className="flex gap-2">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald" /> {r}
                        </li>
                      ))}
                    </ul>
                    <Button
                      className="mt-6"
                      loading={busy === f.firmId}
                      onClick={async () => {
                        setBusy(f.firmId);
                        try {
                          setWs(await api.post<WS>('/owner/match/choose', { firmId: f.firmId }));
                          toast('Dossier shared. They have 48 hours to respond.');
                        } catch (e) {
                          toast(e instanceof ApiError ? e.message : 'Could not share.', 'bad');
                        } finally {
                          setBusy(null);
                        }
                      }}
                    >
                      Book kickoff & share my dossier
                    </Button>
                  </Card>
                ))}
              </div>
            ) : (
              <Notice tone="warn">No verified firm in {ws.plan.state} has capacity right now. We've been notified and will email you as soon as one does — usually within a couple of days.</Notice>
            )
          ) : null}
        </>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <Card className="p-6">
            {m.status === 'pending' ? (
              <div className="flex items-start gap-3">
                <Clock className="mt-1 size-5 text-gold" />
                <div>
                  <p className="font-semibold">Waiting for {m.firmName} to accept</p>
                  <p className="mt-1 text-sm text-muted">Partner firms respond within 48 business hours. If they can't, we'll move you to the next best match.</p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-1 size-5 text-emerald" />
                <div>
                  <p className="font-semibold">{m.firmName} is your CPA</p>
                  <p className="mt-1 text-sm text-muted">Contact: {m.contact}. {m.kickoffAt ? `Kickoff held ${new Date(m.kickoffAt).toLocaleDateString()}.` : 'They\'ll reach out to book your kickoff.'}</p>
                </div>
              </div>
            )}
            <h3 className="mt-8 mb-3 text-lg font-semibold">Quarterly reviews</h3>
            <div className="grid grid-cols-4 gap-2">
              {m.reviews.map((r: any) => (
                <div key={r.quarter} className={cx('rounded-xl border p-3 text-center text-sm', r.done ? 'border-emerald/30 bg-sage' : 'border-line')}>
                  <p className="font-semibold">Q{r.quarter}</p>
                  <p className="text-xs text-muted">{r.done ? 'Done' : 'Upcoming'}</p>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-6">
            <h3 className="text-lg font-semibold">Countersigned Audit Shield</h3>
            <p className="mt-1 text-sm text-muted">{ws.reports[0]?.countersignedAt ? `Signed on ${new Date(ws.reports[0].countersignedAt).toLocaleDateString()}.` : ws.reports.length ? 'Your CPA reviews your latest report and adds their signature and license number.' : 'Create an Audit Shield first so your CPA has something to review.'}</p>
            {!ws.reports.length ? (
              <Button className="mt-4" size="sm" variant="outline" to="/app/reports">
                Create Audit Shield
              </Button>
            ) : null}
            {m.status === 'active' && m.kickoffAt && !m.rated ? (
              <div className="mt-6 border-t border-line pt-5">
                <p className="text-sm font-semibold">How was your kickoff call?</p>
                <div className="mt-2 flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} aria-label={`${n} stars`} onClick={() => setStars(n)}>
                      <Star className={cx('size-7', n <= stars ? 'fill-gold text-gold' : 'text-line')} />
                    </button>
                  ))}
                </div>
                <Button
                  size="sm"
                  className="mt-3"
                  disabled={!stars}
                  onClick={async () => {
                    try {
                      setWs(await api.post<WS>('/owner/match/rate', { stars }));
                      toast('Thanks — ratings keep the marketplace honest.');
                    } catch (e) {
                      toast(e instanceof ApiError ? e.message : 'Could not save.', 'bad');
                    }
                  }}
                >
                  Send rating
                </Button>
              </div>
            ) : null}
          </Card>
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/* Win your money back                                                 */
/* ================================================================== */

export function RewardsView() {
  const { ws, setWs } = useWS();
  const { me } = useSession();
  const c = ws.challenge;
  const link = `${window.location.origin}/?ref=${c.referralCode}`;
  const savings = money(ws.result.annualSavings);
  const scripts = [
    { icon: MessageCircle, label: 'Text or WhatsApp', body: `Hey — random question, are you still guessing your S-Corp salary vs. draws? I started using KAST and it showed me ${savings} a year I was leaving on the table, plus a documented salary report in about five minutes. Their free checkup takes a minute: ${link}` },
    { icon: Heart, label: 'Friends & family', body: `I know we were talking about business taxes. I set up my S-Corp pay through KAST and it's keeping me about ${savings} this year. My link gets you $100 off your first year and their Augusta Rule calculator free — wanted you to have it: ${link}` },
    { icon: Share2, label: 'LinkedIn / social post', body: `A small win for fellow S-Corp owners: most of us either overpay payroll tax or guess our salary and hope. I ran my numbers through KAST — documented split, about ${savings} a year kept, no more guessing. Free checkup here: ${link}` },
    { icon: Mail, label: 'Email', body: `Subject: The S-Corp salary tool I just used\n\nHi —\n\nThought of you since we both run S-Corps. I set my reasonable-comp salary with KAST. It took about five minutes, gave me a documented Audit Shield, and showed me how to keep about ${savings} more this year. Worth a look before your next payroll run: ${link}` },
  ];
  const eligible = c.eligible;
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Win your money back" title={eligible ? `${c.daysLeft} days left to win your ${money(c.credit)} back` : 'Introduce friends who\'ll thank you for it'} sub={eligible ? 'Finish three steps inside 60 days. Then take a full refund, or roll every dollar into Own Your Time.' : 'Every owner you introduce gets $100 off their first year and the Augusta Rule calculator free.'} />
      {!eligible ? (
        <Notice tone="neutral">
          The 60-day challenge is part of Steady Cashflow on annual billing{me?.entitlement?.tier === 'steady' && me.entitlement.billing === 'monthly' ? ' — switch to annual in Settings to start it' : ''}. Your referral link still works below.
        </Notice>
      ) : (
        <Card className="p-6">
          <div className="space-y-3">
            {c.steps.map((s) => (
              <div key={s.id} className={cx('flex items-center gap-3 rounded-2xl border p-4', s.done ? 'border-emerald/30 bg-sage/50' : 'border-line')}>
                {s.done ? <CheckCircle2 className="size-5 text-emerald" /> : <Circle className="size-5 text-line" />}
                <span className="text-[15px] font-medium">{s.label}</span>
              </div>
            ))}
          </div>
          {c.complete && !c.rewardChoice ? (
            <div className="mt-6 grid gap-4 rounded-2xl bg-ink p-6 text-cream md:grid-cols-2">
              <div>
                <p className="text-xs font-bold tracking-[0.16em] text-gold uppercase">Reward unlocked</p>
                <p className="serif mt-2 text-2xl font-semibold">Your {money(c.credit)} is yours to use.</p>
                <p className="mt-2 text-sm text-cream/70">Put all of it toward a year of Own Your Time and pay {money(c.upgradeCost)} more — or take the refund. Either is fine.</p>
              </div>
              <div className="flex flex-col justify-center gap-3">
                <Button
                  variant="gold"
                  onClick={async () => {
                    setWs(await api.post<WS>('/owner/challenge/claim', { choice: 'upgrade' }));
                    if (c.rolloverAvailable) await startCheckout('rollover', 'vip');
                    else toast('Noted — we\'ll send your upgrade link within one business day.');
                  }}
                >
                  Upgrade to Own Your Time for {money(c.upgradeCost)}
                </Button>
                <Button
                  variant="ghost"
                  className="text-cream hover:bg-white/10"
                  onClick={async () => {
                    setWs(await api.post<WS>('/owner/challenge/claim', { choice: 'refund' }));
                    toast('Refund requested. It lands within 5–10 business days.');
                  }}
                >
                  Refund my {money(c.credit)}
                </Button>
              </div>
            </div>
          ) : c.rewardChoice ? (
            <Notice tone="good">{c.rewardChoice === 'refund' ? 'Refund requested — we\'ll confirm by email.' : c.rewardStatus === 'fulfilled' ? 'Done — welcome to Own Your Time.' : 'Upgrade chosen — finish checkout to switch over.'}</Notice>
          ) : null}
        </Card>
      )}

      <Card className="p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold">Your personal link</p>
            <p className="num text-xs text-muted">
              {c.signedUpReferrals} signed up · {c.paidReferrals} joined
            </p>
          </div>
          <div className="flex min-w-0 gap-2">
            <code className="truncate rounded-xl border border-line bg-sand/50 px-3 py-2.5 text-sm">{link}</code>
            <Button variant="outline" onClick={() => (navigator.clipboard.writeText(link), toast('Link copied.'))} icon={<Copy className="size-4" />}>
              Copy
            </Button>
          </div>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {scripts.map((s) => (
            <div key={s.label} className="flex flex-col rounded-2xl border border-line p-4">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <s.icon className="size-4 text-emerald" /> {s.label}
              </p>
              <p className="mt-2 flex-1 text-[13px] leading-relaxed whitespace-pre-line text-muted">{s.body}</p>
              <Button size="sm" variant="quiet" className="mt-3 self-start" onClick={() => (navigator.clipboard.writeText(s.body), toast('Copied — paste it anywhere.'))} icon={<Copy className="size-3.5" />}>
                Copy message
              </Button>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted">A friend counts once their payment clears. Admin-comped and self-referred accounts don't count. {CHALLENGE.referralsNeeded} paid friends complete the challenge.</p>
      </Card>
    </div>
  );
}

/* ================================================================== */
/* Settings                                                            */
/* ================================================================== */

export function SettingsView() {
  const { ws, setWs } = useWS();
  const { me } = useSession();
  const e = me?.entitlement;
  const t = tierById(e?.status === 'active' ? e.tier : null);
  const nt = nextTier(t?.id);
  const up = useUpgrade();
  const [stateRate, setStateRate] = useState(Math.round(ws.plan.stateRate * 1000) / 10);
  const [age, setAge] = useState(ws.plan.age);
  const [fb, setFb] = useState('');
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="Settings" title="Your account" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h3 className="text-lg font-semibold">Plan & billing</h3>
          <p className="mt-3 text-[15px]">
            {t ? (
              <>
                <b>{t.name}</b>, billed {e?.billing}. {e?.status !== 'active' ? 'Inactive.' : ''}
              </>
            ) : (
              'No active plan.'
            )}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {t && e?.billing === 'monthly' ? (
              <Button onClick={() => startCheckout('tier', t.id, 'annual')}>Switch to annual — save {money(t.monthly * 12 - t.annual)}</Button>
            ) : null}
            {nt ? (
              <Button variant="outline" onClick={() => up(nt.id)}>
                Upgrade to {nt.name}
              </Button>
            ) : null}
            {!t ? <Button to="/plans">Choose a plan</Button> : null}
          </div>
          <p className="mt-4 text-xs text-muted">Payments, receipts and cancellations are handled securely by Whop. Use the link in your Whop receipt to manage your card.</p>
        </Card>
        <Card className="space-y-4 p-6">
          <h3 className="text-lg font-semibold">Tax details</h3>
          <Field label="State income tax rate for set-asides (%)" hint="Used only for the state set-aside estimate.">
            <Input type="number" step="0.1" min={0} max={15} value={stateRate} onChange={(ev) => setStateRate(Number(ev.target.value))} />
          </Field>
          <Field label="Your age" hint="Used for Solo 401(k) catch-up limits.">
            <Input type="number" min={18} max={99} value={age} onChange={(ev) => setAge(Number(ev.target.value))} />
          </Field>
          <Button
            variant="outline"
            onClick={async () => {
              try {
                setWs(await api.put<WS>('/owner/plan', { plan: { ...ws.plan, stateRate: stateRate / 100, age } }));
                toast('Saved.');
              } catch (err) {
                toast(err instanceof ApiError ? err.message : 'Could not save.', 'bad');
              }
            }}
          >
            Save
          </Button>
        </Card>
      </div>
      <Card className="p-6">
        <h3 className="text-lg font-semibold">Tell us what's missing</h3>
        <p className="mt-1 text-sm text-muted">Every message is read. The most-asked-for changes get built first.</p>
        <div className="mt-4 flex gap-2">
          <Input value={fb} onChange={(ev) => setFb(ev.target.value)} placeholder="What slowed you down this month?" />
          <Button
            disabled={!fb.trim()}
            onClick={async () => {
              await api.post('/feedback', { kind: 'feature', text: fb, context: 'settings' });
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
