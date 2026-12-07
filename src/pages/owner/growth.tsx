/**
 * Activation, bonuses, VIP tools and the 60-day challenge for owners.
 * Everything here is driven by the workspace payload; the server re-checks
 * every entitlement and deadline.
 */
import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowRight, CheckCircle2, Circle, Download, Lock, Gift, PartyPopper, Copy, MessageCircle, Share2, Star, Siren, ShoppingBag,
  Wallet, Clock, Upload, Phone, FileText, Sparkles, Trophy, Ticket,
} from 'lucide-react';
import { useWS, type WS } from './OwnerApp';
import { Badge, Button, Card, Eyebrow, Field, Input, Modal, MoneyInput, Notice, SectionTitle, Select, Stat, cx, money, toast } from '../../components/ui';
import { RoleSliders } from '../../components/PaySplit';
import { api, ApiError } from '../../lib/api';
import { Link } from '../../lib/router';
import { useSession } from '../../lib/session';
import { startCheckout } from '../../lib/checkout';
import { calculatePaySplit } from '../../../shared/engine';
import { INDUSTRIES, US_STATES } from '../../../shared/constants';
import { GIFT_PASS, STORE_CREDIT_PCT, hasFeature, tierById, upgradeDifference, type Tier } from '../../../shared/catalog';
import { KID_ROLES, PAYROLL_STEPS } from '../../../shared/playbooks';
import type { OwnerPlan } from '../../../shared/defaults';

type Bonus = WS['bonuses'][number];

const errMsg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const download = (fileId: string) => (window.location.href = `/api/docs/${encodeURIComponent(fileId)}`);
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const copy = (text: string, msg = 'Copied.') => {
  navigator.clipboard?.writeText(text).then(() => toast(msg), () => toast('Copy failed. Select the text and copy it manually.', 'bad'));
};

/* ================================================================== */
/* 3-visit progress signpost                                           */
/* ================================================================== */

export function ActivationBar() {
  const { ws } = useWS();
  const a = ws.activation;
  if (a.fully) return null;
  const done = a.visits.filter((v) => v.done).length;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Your setup · {done} of 3 wins</p>
        {a.nextCoupon ? <p className="text-xs text-emerald">{a.nextCoupon}</p> : null}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {a.visits.map((v) => {
          const current = a.current === v.n;
          return (
            <Link key={v.n} to={v.to} className={cx('rounded-2xl border p-4 transition', v.done ? 'border-emerald/30 bg-sage/50' : current ? 'border-ink ring-1 ring-ink' : 'border-line opacity-60')}>
              <div className="flex items-center gap-2 text-sm font-semibold">
                {v.done ? <CheckCircle2 className="size-5 text-emerald" /> : current ? <span className="num grid size-5 place-items-center rounded-full bg-ink text-[11px] text-cream">{v.n}</span> : <Lock className="size-4 text-muted" />}
                Visit {v.n}: {v.title}
              </div>
              <p className="mt-1.5 pl-7 text-xs leading-relaxed text-muted">{v.done ? `Done ${shortDate(v.doneAt!)}` : v.action}</p>
              {!v.done ? <p className="mt-1 pl-7 text-xs font-semibold text-ink/80">You get: {v.reward}</p> : null}
            </Link>
          );
        })}
      </div>
    </Card>
  );
}

/* ================================================================== */
/* Visit 1: the 3-step First Value wizard                              */
/* ================================================================== */

export function FirstValueWizard() {
  const { ws, setWs } = useWS();
  const { me } = useSession();
  const [step, setStep] = useState(1);
  const [plan, setPlan] = useState<OwnerPlan>(ws.plan);
  const [busy, setBusy] = useState(false);
  const [won, setWon] = useState<WS | null>(null);
  const r = calculatePaySplit(plan);
  const finish = async () => {
    setBusy(true);
    try {
      await api.put<WS>('/owner/plan', { plan });
      const res = await api.post<{ report: { id: string }; workspace: WS }>('/owner/reports');
      window.open(`/api/reports/${res.report.id}/pdf`, '_blank');
      setWon(res.workspace);
    } catch (e) {
      toast(errMsg(e, 'Could not create your Audit Shield.'), 'bad');
    } finally {
      setBusy(false);
    }
  };
  const steps = ['Confirm your state & work', 'Slide your week', 'Download your Audit Shield'];
  return (
    <Card className="overflow-hidden p-0">
      <div className="bg-ink px-6 py-5 text-cream">
        <p className="text-xs font-bold tracking-[0.16em] text-gold uppercase">Visit 1 · about 90 seconds</p>
        <h2 className="mt-1 text-2xl font-semibold">See exactly what your S-Corp saves you.</h2>
        <div className="mt-4 flex gap-2">
          {steps.map((s, i) => (
            <div key={s} className="flex-1">
              <div className={cx('h-1.5 rounded-full', i + 1 <= step ? 'bg-gold' : 'bg-white/15')} />
              <p className={cx('mt-1.5 hidden text-[11px] sm:block', i + 1 === step ? 'text-cream' : 'text-cream/50')}>{s}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="p-6">
        {step === 1 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Which state is your company in?">
              <Select value={plan.state} onChange={(e) => setPlan({ ...plan, state: e.target.value })}>
                {US_STATES.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="What kind of work do you do?">
              <Select value={plan.industry} onChange={(e) => setPlan({ ...plan, industry: e.target.value, roles: undefined })}>
                {INDUSTRIES.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <Button onClick={() => setStep(2)} icon={<ArrowRight className="size-4" />}>
                That's right
              </Button>
            </div>
          </div>
        ) : step === 2 ? (
          <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <RoleSliders plan={plan} onChange={setPlan} compact />
            <div className="space-y-3 rounded-2xl bg-sand/60 p-5">
              <Stat label="Tax you keep a year" value={money(r.annualSavings)} tone="good" />
              <Stat label="Recommended W-2 salary" value={money(r.recommendedSalary)} sub={`${money(r.range.low, true)}–${money(r.range.high, true)}`} />
              <div className="flex gap-2 pt-2">
                <Button variant="ghost" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button onClick={() => setStep(3)} icon={<ArrowRight className="size-4" />}>
                  Looks right
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-lg font-semibold">
                {money(r.annualSavings)} a year, documented at a {money(r.recommendedSalary)} salary.
              </p>
              <p className="text-sm text-muted">Your Audit Shield is a dated PDF showing the wage data and reasoning behind the number.</p>
            </div>
            <Button size="lg" loading={busy} onClick={finish} icon={<Download className="size-4" />}>
              Download my Audit Shield
            </Button>
          </div>
        )}
      </div>
      <Modal open={!!won} onClose={() => (setWs(won!), setWon(null))} title="Win #1 complete">
        <div className="text-center">
          <PartyPopper className="mx-auto size-12 text-gold" />
          <p className="serif mt-3 text-3xl font-semibold">{money(r.annualSavings)} a year</p>
          <p className="mt-1 text-sm text-muted">That's what paying yourself through your S-Corp keeps in your pocket, {(me?.user?.name ?? '').split(' ')[0] || 'friend'}. Your Audit Shield is downloading.</p>
          <div className="mt-5 rounded-2xl border border-dashed border-gold bg-gold/10 p-4 text-left">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Ticket className="size-4 text-gold" /> Your next-visit coupon
            </p>
            <p className="mt-1 text-sm text-muted">Come back for 2 minutes to unlock your <b className="text-ink">$997 Corporate Minutes & Accountable Plan packet</b>: tax-free reimbursement for your home office, phone and mileage.</p>
          </div>
          <div className="mt-5 flex justify-center gap-2">
            <Button variant="outline" onClick={() => (setWs(won!), setWon(null))}>
              I'll come back
            </Button>
            <Button to="/app/playbooks" onClick={() => (setWs(won!), setWon(null))} icon={<ArrowRight className="size-4" />}>
              Do it now
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}

/* ================================================================== */
/* Single recommended next step                                        */
/* ================================================================== */

export function NextStepCard() {
  const { ws } = useWS();
  const { me } = useSession();
  const e = me?.entitlement;
  let title: string;
  let body: string;
  let to: string;
  const visit = ws.activation.visits.find((v) => v.n === ws.activation.current);
  if (visit) {
    title = visit.title;
    body = visit.action;
    to = visit.to;
  } else if (ws.rollover && ws.rollover.status === 'active') {
    const next = ws.rollover.steps.find((s) => !s.done);
    title = 'Keep your challenge on track';
    body = next ? `${next.label}. Deadline ${shortDate(next.deadline)}.` : 'Every milestone is done.';
    to = '/app/rewards';
  } else if (ws.drift?.alerts.length) {
    title = 'Re-check your split';
    body = ws.drift.alerts[0].message;
    to = '/app/plan';
  } else if (hasFeature(e, 'cpaMatch') && !ws.match) {
    title = 'Choose your CPA';
    body = 'Your 48-hour kickoff starts the moment you choose.';
    to = '/app/cpa';
  } else {
    title = 'Nothing urgent';
    body = ws.quarterly.nextDueDate ? `Next estimated tax due ${shortDate(ws.quarterly.nextDueDate)}. We'll remind you.` : 'You can close the laptop.';
    to = '/app/quarterly';
  }
  return (
    <Card className="flex flex-col gap-3 border-emerald/30 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="kicker !text-[11px] text-emerald">Your one next step</p>
        <p className="mt-1 text-lg font-semibold">{title}</p>
        <p className="text-sm text-muted">{body}</p>
      </div>
      <Button to={to} icon={<ArrowRight className="size-4" />} className="shrink-0">
        Go
      </Button>
    </Card>
  );
}

/* ================================================================== */
/* Bonuses strip + locked-bonus upgrade modal                          */
/* ================================================================== */

export function BonusStrip() {
  const { ws } = useWS();
  const [locked, setLocked] = useState<Bonus | null>(null);
  const unlocked = ws.bonuses.filter((b) => b.unlocked);
  const value = unlocked.reduce((s, b) => s + b.value, 0);
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold">
          <Gift className="mr-1.5 inline size-4 text-gold" />
          Your bonuses · <span className="num">{money(value)}</span> unlocked
        </p>
        <Link to="/app/playbooks" className="text-xs font-semibold text-emerald hover:underline">
          Open playbooks →
        </Link>
      </div>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {ws.bonuses.map((b) =>
          b.unlocked ? (
            <Link key={b.id} to="/app/playbooks" className="min-w-[170px] rounded-xl border border-emerald/30 bg-sage/40 p-3">
              <p className="text-[13px] leading-snug font-semibold">{b.title}</p>
              <p className="num mt-1 text-xs text-muted">{money(b.value)} value</p>
            </Link>
          ) : (
            <button key={b.id} type="button" onClick={() => setLocked(b)} className="min-w-[170px] rounded-xl border border-line bg-white/60 p-3 text-left">
              <p className="text-[13px] leading-snug font-semibold text-ink/60">🔒 {b.title}</p>
              <p className="num mt-1 text-xs text-muted">{money(b.value)} value</p>
            </button>
          ),
        )}
      </div>
      <LockedBonusModal bonus={locked} onClose={() => setLocked(null)} />
    </Card>
  );
}

export function LockedBonusModal({ bonus, onClose }: { bonus: Bonus | null; onClose: () => void }) {
  const { ws } = useWS();
  const { me } = useSession();
  const [busy, setBusy] = useState(false);
  if (!bonus) return null;
  const e = me?.entitlement;
  const target = bonus.minTier as Tier;
  const t = tierById(target)!;
  const cur = e?.status === 'active' ? e.tier : null;
  const sameTierAnnual = cur === target && e?.billing === 'monthly';
  const diff = cur && !sameTierAnnual ? upgradeDifference(cur, target, 'annual') : t.annual;
  const challenge = ws.rollover && ws.rollover.rule.to === target && ws.rollover.status === 'active' ? ws.rollover : null;
  const go = async () => {
    setBusy(true);
    if (sameTierAnnual) await startCheckout('tier', target, 'annual');
    else await startCheckout(cur ? 'upgrade' : 'tier', target, 'annual');
    setBusy(false);
  };
  return (
    <Modal open onClose={onClose} title={`🔒 ${bonus.title}`}>
      <p className="num text-sm text-muted">{money(bonus.value)} value · {bonus.marketPrice}</p>
      <p className="mt-3 text-[15px] leading-relaxed italic">{bonus.fear}</p>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        <b className="text-ink">How you'd use it:</b> {bonus.howToUse}
      </p>
      <div className="mt-5 space-y-3">
        <Button className="w-full" loading={busy} onClick={go} icon={<ArrowRight className="size-4" />}>
          {sameTierAnnual ? `Switch to annual ${t.name} to unlock it` : `Unlock with ${t.name} for ${money(diff)} more`}
        </Button>
        {challenge ? (
          <Button className="w-full" variant="outline" to="/app/rewards" onClick={onClose}>
            Or earn it free: {challenge.daysLeft} days left in your challenge
          </Button>
        ) : null}
      </div>
    </Modal>
  );
}

/* ================================================================== */
/* Playbook generators                                                 */
/* ================================================================== */

export function LegalPacketCard() {
  const { ws, setWs } = useWS();
  const { me } = useSession();
  const [company, setCompany] = useState(ws.plan.company);
  const [title, setTitle] = useState('President');
  const [home, setHome] = useState(true);
  const [phone, setPhone] = useState(true);
  const [mileage, setMileage] = useState(false);
  const [h, setH] = useState({ officeSqft: 150, homeSqft: 1800, monthlyCosts: 2500 });
  const [p, setP] = useState({ monthly: 90, businessPct: 60 });
  const [m, setM] = useState({ milesPerMonth: 300 });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ annual: number } | null>(null);
  const gen = async () => {
    setBusy(true);
    try {
      const res = await api.post<{ fileId: string; numbers: { annual: number }; workspace: WS }>('/owner/docs/legal-packet', {
        company,
        title,
        owner: me?.user?.name,
        homeOffice: home ? h : null,
        phone: phone ? p : null,
        internet: phone ? { monthly: 70, businessPct: p.businessPct } : null,
        mileage: mileage ? { milesPerMonth: m.milesPerMonth, ratePerMile: 0.7 } : null,
      });
      setResult(res.numbers);
      download(res.fileId);
      setWs(res.workspace);
    } catch (e) {
      toast(errMsg(e, 'Could not build the packet.'), 'bad');
    } finally {
      setBusy(false);
    }
  };
  const done = ws.docs.legal_packet;
  return (
    <Card id="legal-packet" className="scroll-mt-24 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Eyebrow>$997 bonus · Corporate Veil & Accountable Plan</Eyebrow>
          <h3 className="mt-1 text-xl font-semibold">Your annual minutes + tax-free reimbursement policy</h3>
          <p className="mt-1 max-w-2xl text-sm text-muted">Type your company name, tick what you use, download a signed-ready PDF. Lawyers charge about $500 for the minutes and $497 for the policy.</p>
        </div>
        {done ? <Badge tone="good">Generated {shortDate(done)}</Badge> : null}
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Company legal name">
          <Input value={company} onChange={(e) => setCompany(e.target.value)} />
        </Field>
        <Field label="Your officer title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <Tick on={home} set={setHome} label="Home office">
          <div className="grid grid-cols-3 gap-2">
            <Mini label="Office sq ft" value={h.officeSqft} on={(v) => setH({ ...h, officeSqft: v })} />
            <Mini label="Home sq ft" value={h.homeSqft} on={(v) => setH({ ...h, homeSqft: v })} />
            <Mini label="Home $/mo" value={h.monthlyCosts} on={(v) => setH({ ...h, monthlyCosts: v })} />
          </div>
        </Tick>
        <Tick on={phone} set={setPhone} label="Phone & internet">
          <div className="grid grid-cols-2 gap-2">
            <Mini label="Phone $/mo" value={p.monthly} on={(v) => setP({ ...p, monthly: v })} />
            <Mini label="Business %" value={p.businessPct} on={(v) => setP({ ...p, businessPct: Math.min(100, v) })} />
          </div>
        </Tick>
        <Tick on={mileage} set={setMileage} label="Personal car for business">
          <Mini label="Business miles/mo" value={m.milesPerMonth} on={(v) => setM({ milesPerMonth: v })} />
        </Tick>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button loading={busy} onClick={gen} icon={<Download className="size-4" />}>
          {done ? 'Regenerate packet' : 'Generate my $997 packet'}
        </Button>
        {result ? <p className="text-sm text-emerald">About {money(result.annual)} a year reimbursed to you tax-free.</p> : null}
      </div>
    </Card>
  );
}

function Tick({ on, set, label, children }: { on: boolean; set: (v: boolean) => void; label: string; children: ReactNode }) {
  return (
    <div className={cx('rounded-2xl border p-4', on ? 'border-ink/30' : 'border-line opacity-70')}>
      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="size-4 accent-[#122620]" /> {label}
      </label>
      {on ? <div className="mt-3">{children}</div> : null}
    </div>
  );
}

function Mini({ label, value, on }: { label: string; value: number; on: (v: number) => void }) {
  return (
    <label className="block">
      <span className="text-[11px] text-muted">{label}</span>
      <Input type="number" min={0} value={value} onChange={(e) => on(Math.max(0, Number(e.target.value) || 0))} className="!py-1.5 !text-sm" />
    </label>
  );
}

export function PayrollBlueprintCard() {
  const { ws, setWs } = useWS();
  const [freq, setFreq] = useState('semimonthly');
  const [tool, setTool] = useState(String(ws.intake?.payrollTool ?? 'Gusto'));
  const [busy, setBusy] = useState<string | null>(null);
  const done = ws.docs.payroll_done;
  return (
    <Card id="payroll" className="scroll-mt-24 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Eyebrow>$300 bonus · Officer payroll blueprint</Eyebrow>
          <h3 className="mt-1 text-xl font-semibold">Put {money(ws.result.recommendedSalary)} into Gusto or ADP, step by step</h3>
        </div>
        {done ? <Badge tone="good">Payroll running · {shortDate(done)}</Badge> : null}
      </div>
      <ol className="mt-4 grid gap-2 text-sm md:grid-cols-2">
        {PAYROLL_STEPS.map((s, i) => (
          <li key={s} className="flex gap-2.5">
            <span className="num grid size-5 shrink-0 place-items-center rounded-full bg-sand text-[11px] font-bold">{i + 1}</span>
            <span className="leading-relaxed text-ink/80">{s}</span>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap items-end gap-3">
        <Field label="Payroll tool" className="w-40">
          <Select value={tool} onChange={(e) => setTool(e.target.value)}>
            {['Gusto', 'ADP Run', 'Rippling', 'QuickBooks Payroll', 'OnPay'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <Field label="Pay frequency" className="w-44">
          <Select value={freq} onChange={(e) => setFreq(e.target.value)}>
            <option value="biweekly">Bi-weekly</option>
            <option value="semimonthly">Twice a month</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
          </Select>
        </Field>
        <Button
          variant="outline"
          loading={busy === 'card'}
          onClick={async () => {
            setBusy('card');
            try {
              download((await api.post<{ fileId: string }>('/owner/docs/payroll-card', { frequency: freq, tool })).fileId);
            } catch (e) {
              toast(errMsg(e, 'Could not build the card.'), 'bad');
            }
            setBusy(null);
          }}
          icon={<Download className="size-4" />}
        >
          Payroll setup card (PDF)
        </Button>
        {!done ? (
          <Button
            loading={busy === 'done'}
            onClick={async () => {
              setBusy('done');
              try {
                setWs(await api.post<WS>('/owner/payroll-done'));
                toast('Nice. Your salary is officially running.');
              } catch (e) {
                toast(errMsg(e, 'Could not save.'), 'bad');
              }
              setBusy(null);
            }}
            icon={<CheckCircle2 className="size-4" />}
          >
            My payroll is set up
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

export function AugustaPdfButton({ days, rate }: { days: number; rate: number }) {
  const { setWs } = useWS();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const res = await api.post<{ fileId: string; workspace: WS }>('/owner/docs/augusta', { days, rate });
          download(res.fileId);
          setWs(res.workspace);
        } catch (e) {
          toast(errMsg(e, 'Could not build the PDF.'), 'bad');
        }
        setBusy(false);
      }}
      icon={<FileText className="size-4" />}
    >
      Rental agreement & minutes (PDF)
    </Button>
  );
}

export function KidsKitCard() {
  const [kids, setKids] = useState([{ name: '', age: 12, role: 'office', hourlyRate: 15, hoursPerWeek: 5 }]);
  const [busy, setBusy] = useState(false);
  const set = (i: number, patch: Partial<(typeof kids)[number]>) => setKids(kids.map((k, j) => (j === i ? { ...k, ...patch } : k)));
  return (
    <div>
      <p className="text-sm text-muted">Pick a job for each child. We write the employment agreement, the job description and a monthly timesheet, one per child.</p>
      <div className="mt-4 space-y-3">
        {kids.map((k, i) => (
          <div key={i} className="grid gap-2 rounded-2xl border border-line p-3 sm:grid-cols-[1.3fr_0.6fr_1.4fr_0.7fr_0.7fr]">
            <Input placeholder="First name" value={k.name} onChange={(e) => set(i, { name: e.target.value })} />
            <Input type="number" min={7} max={17} value={k.age} onChange={(e) => set(i, { age: Number(e.target.value) })} aria-label="Age" />
            <Select value={k.role} onChange={(e) => set(i, { role: e.target.value })}>
              {Object.entries(KID_ROLES).map(([id, r]) => (
                <option key={id} value={id}>
                  {r.title}
                </option>
              ))}
            </Select>
            <Input type="number" min={0} value={k.hourlyRate} onChange={(e) => set(i, { hourlyRate: Number(e.target.value) })} aria-label="Hourly rate" />
            <Input type="number" min={0} value={k.hoursPerWeek} onChange={(e) => set(i, { hoursPerWeek: Number(e.target.value) })} aria-label="Hours per week" />
          </div>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-muted">Columns: name · age · job · $/hour · hours/week</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {kids.length < 6 ? (
          <Button size="sm" variant="ghost" onClick={() => setKids([...kids, { name: '', age: 10, role: 'model', hourlyRate: 15, hoursPerWeek: 3 }])}>
            + Add a child
          </Button>
        ) : null}
        <Button
          size="sm"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              download((await api.post<{ fileId: string }>('/owner/docs/kids', { children: kids })).fileId);
            } catch (e) {
              toast(errMsg(e, 'Could not build the kit.'), 'bad');
            }
            setBusy(false);
          }}
          icon={<Download className="size-4" />}
        >
          Generate family payroll kit
        </Button>
      </div>
    </div>
  );
}

/* ================================================================== */
/* VIP tools                                                           */
/* ================================================================== */

export function VipTools() {
  const { ws } = useWS();
  const { me } = useSession();
  const e = me?.entitlement;
  if (!hasFeature(e, 'panicButton')) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {ws.safeToSpend ? <SafeToSpend s={ws.safeToSpend} /> : null}
      <PanicButton />
      <MajorMove />
    </div>
  );
}

function SafeToSpend({ s }: { s: NonNullable<WS['safeToSpend']> }) {
  return (
    <Card className="p-5">
      <Wallet className="size-5 text-emerald" />
      <p className="mt-2 text-sm font-semibold">Safe-to-Spend family paycheck</p>
      <p className="num serif mt-1 text-3xl font-semibold">{money(s.weekly)}<span className="text-sm font-normal text-muted">/week</span></p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        {money(s.remaining)} of planned distributions left this year, {money(s.heldForTax)} held back for tax, over {s.weeksLeft} weeks.
      </p>
    </Card>
  );
}

function PanicButton() {
  const { ws, setWs } = useWS();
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
      setWs(await api.post<WS>('/owner/notices', { dataUrl, filename: file.name, note: 'Panic button' }));
      toast('Got it. Your CPA triages this within 24 hours. Don\'t reply to the IRS yourself.');
    } catch (err) {
      toast(errMsg(err, 'Upload failed.'), 'bad');
    } finally {
      setBusy(false);
    }
  };
  const open = ws.notices.filter((n) => n.status !== 'resolved').length;
  return (
    <Card className="border-rust/30 p-5">
      <Siren className="size-5 text-rust" />
      <p className="mt-2 text-sm font-semibold">IRS Envelope Panic Button</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">Photograph the letter. Your CPA tells you what it means and what to do within 24 hours.</p>
      <label className={cx('mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-rust px-3 py-2.5 text-sm font-semibold text-white', busy && 'pointer-events-none opacity-60')}>
        <Upload className="size-4" /> {busy ? 'Uploading…' : 'Upload the letter'}
        <input type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={(ev) => { const f = ev.target.files?.[0]; if (f) upload(f); ev.target.value = ''; }} />
      </label>
      {open ? <p className="mt-2 text-xs text-muted">{open} letter{open > 1 ? 's' : ''} with your CPA.</p> : null}
    </Card>
  );
}

function MajorMove() {
  const { ws, setWs } = useWS();
  const [open, setOpen] = useState(false);
  const [question, setQ] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Card className="p-5">
      <ShoppingBag className="size-5 text-gold" />
      <p className="mt-2 text-sm font-semibold">"Major move" check · {ws.majorMovesLeft} of 2 left</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">Before you buy a truck, sign a lease or hire, ask your CPA how to do it tax-smart.</p>
      <Button size="sm" variant="outline" className="mt-3" disabled={!ws.majorMovesLeft} onClick={() => setOpen(true)}>
        Ask before I buy
      </Button>
      {ws.majorMoves.slice(0, 2).map((m: any) => (
        <div key={m.id} className="mt-3 rounded-xl bg-sand/60 p-3 text-xs">
          <p className="font-semibold">{m.question}</p>
          <p className="mt-1 text-muted">{m.answer ?? 'Waiting for your CPA…'}</p>
        </div>
      ))}
      <Modal open={open} onClose={() => setOpen(false)} title="Ask before a major move">
        <Field label="What are you planning?">
          <Input value={question} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Buying a $60k work truck in March" />
        </Field>
        <Field label="Rough amount (optional)" className="mt-3">
          <MoneyInput value={amount} onChange={setAmount} allowEmpty />
        </Field>
        <Button
          className="mt-4"
          loading={busy}
          disabled={question.trim().length < 8}
          onClick={async () => {
            setBusy(true);
            try {
              setWs(await api.post<WS>('/owner/major-move', { question, amount }));
              setOpen(false);
              setQ('');
              toast('Sent to your CPA.');
            } catch (e) {
              toast(errMsg(e, 'Could not send.'), 'bad');
            }
            setBusy(false);
          }}
        >
          Send to my CPA
        </Button>
      </Modal>
    </Card>
  );
}

/* ================================================================== */
/* Pre-call form (white-glove setup call)                              */
/* ================================================================== */

interface PrecallPayload {
  questions: Array<{ id: string; label: string; options: readonly string[] }>;
  submitted: { answers: Record<string, string>; createdAt: string } | null;
  bookingUrl?: string | null;
  whatsappLink?: string | null;
  whatsapp?: string | null;
  supportEmail?: string | null;
}

export function PrecallForm() {
  const [data, setData] = useState<PrecallPayload | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [nextPayDate, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get<PrecallPayload>('/owner/precall').then(setData).catch(() => setData(null));
  }, []);
  if (!data) return null;
  if (data.submitted)
    return (
      <div className="space-y-3">
        <Notice tone="good">Your answers are with our team. Book a time below. Your call-prep sheet is ready on our side.</Notice>
        <ContactButtons c={data} />
      </div>
    );
  const ready = data.questions.every((q) => (answers[q.id] ?? '').trim());
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Five quick questions so the 30 minutes are spent fixing things, not finding logins. Booking unlocks when you submit.</p>
      {data.questions.map((q, i) => (
        <Field key={q.id} label={`${i + 1}. ${q.label}`}>
          {q.options.length ? (
            <div className="flex flex-wrap gap-2">
              {q.options.map((o) => (
                <button key={o} type="button" onClick={() => setAnswers({ ...answers, [q.id]: o })} className={cx('rounded-full border px-3 py-1.5 text-[13px]', answers[q.id] === o ? 'border-ink bg-ink text-cream' : 'border-line bg-white')}>
                  {o}
                </button>
              ))}
            </div>
          ) : (
            <Input value={answers[q.id] ?? ''} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} />
          )}
        </Field>
      ))}
      <Field label="When should your next paycheck run?">
        <Input type="date" value={nextPayDate} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <Button
        loading={busy}
        disabled={!ready}
        onClick={async () => {
          setBusy(true);
          try {
            const res = await api.post<Omit<PrecallPayload, 'questions' | 'submitted'>>('/owner/precall', { answers, nextPayDate });
            setData({ ...data, ...res, submitted: { answers, createdAt: new Date().toISOString() } });
          } catch (e) {
            toast(errMsg(e, 'Could not submit.'), 'bad');
          }
          setBusy(false);
        }}
      >
        Submit and unlock booking
      </Button>
    </div>
  );
}

export interface Contact {
  bookingUrl?: string | null;
  whatsappLink?: string | null;
  whatsapp?: string | null;
  supportEmail?: string | null;
}

export function ContactButtons({ c }: { c: Contact }) {
  return (
    <div className="flex flex-wrap gap-2">
      {c.bookingUrl ? (
        <Button onClick={() => window.open(c.bookingUrl!, '_blank', 'noopener')} icon={<Clock className="size-4" />}>
          Book my call
        </Button>
      ) : null}
      {c.whatsappLink ? (
        <Button variant="outline" onClick={() => window.open(c.whatsappLink!, '_blank', 'noopener')} icon={<MessageCircle className="size-4" />}>
          WhatsApp us
        </Button>
      ) : null}
      {c.whatsapp ? (
        <Button variant="outline" onClick={() => (window.location.href = `tel:${c.whatsapp}`)} icon={<Phone className="size-4" />}>
          Call {c.whatsapp}
        </Button>
      ) : null}
      {!c.bookingUrl && !c.whatsappLink ? <p className="text-sm text-muted">We'll email you within one business day to set a time{c.supportEmail ? ` (or write to ${c.supportEmail})` : ''}.</p> : null}
    </div>
  );
}

/* ================================================================== */
/* Rewards: the challenge, gift passes and scripts                     */
/* ================================================================== */

export function RewardsView() {
  const { ws, reload } = useWS();
  const { me } = useSession();
  const c = ws.challenge;
  const ro = ws.rollover;
  const link = `${window.location.origin}/?ref=${c.referralCode}`;
  const savings = money(ws.result.annualSavings);
  const first = (me?.user?.name ?? '').split(' ')[0];
  const reviewPrompt = `Before KAST I was [guessing my salary / worried about an audit / overpaying payroll tax]. In about 5 minutes it showed me ${savings} a year I was leaving on the table and gave me a dated Audit Shield report. What I liked most: [one thing].`;
  const socialPost = `Small win for S-Corp owners: I stopped guessing my salary. KAST priced my role against Bureau of Labor Statistics wage data and showed me ${savings} a year in tax I was leaving on the table, with an Audit Shield report to back it up. If you run an S-Corp, the free checkup takes a minute: ${link}`;
  const whatsapp = (code: string) => `Hey! I've been using KAST for my S-Corp taxes and it's keeping me about ${savings} a year. They gave me 3 VIP & Family Gift Passes: $${GIFT_PASS.discount} off plus their $${GIFT_PASS.bonusValue} Augusta Rule kit free. The pass only lasts 48 hours once you open it, so open it when you've got 10 minutes: ${window.location.origin}/?pass=${code}`;

  return (
    <div className="space-y-6">
      <SectionTitle
        eyebrow="Rewards"
        title={ro ? (ro.status === 'earned' ? 'You earned it. Pick your reward.' : ro.status === 'active' ? `${ro.daysLeft} days left: ${ro.rule.name}` : 'Your challenge has ended') : 'Introduce friends who\'ll thank you for it'}
        sub={ro ? `Finish every milestone before its deadline to unlock ${tierById(ro.rule.to)!.name}.` : 'Every owner you introduce gets $100 off their first year and the Augusta Rule kit free.'}
      />

      {!ro ? (
        <Notice>
          {me?.entitlement?.billing === 'monthly'
            ? 'Challenges start with annual plans. Switch to annual in Settings to start yours. Your referral link still works below.'
            : 'Your referral link and gift passes are below.'}
        </Notice>
      ) : (
        <Card className="p-6">
          <div className="space-y-3">
            {ro.steps.map((s, i) => (
              <div key={s.id} className={cx('rounded-2xl border p-4', s.done ? 'border-emerald/30 bg-sage/50' : s.missed ? 'border-rust/40 bg-rust/5' : 'border-line')}>
                <div className="flex flex-wrap items-center gap-3">
                  {s.done ? <CheckCircle2 className="size-5 text-emerald" /> : <Circle className="size-5 text-line" />}
                  <span className="flex-1 text-[15px] font-medium">{s.label}</span>
                  <Badge tone={s.done ? 'good' : s.missed ? 'bad' : 'neutral'}>{s.done ? 'Done' : s.missed ? 'Missed' : `Due ${shortDate(s.deadline)}`}</Badge>
                </div>
                {!s.done ? (
                  <div className="mt-2 pl-8 text-sm text-muted">
                    <p>{s.howTo}</p>
                    {s.progress ? <p className="mt-1 font-semibold text-ink">{s.progress}</p> : null}
                    {ro.status === 'active' && s.id === 'review' ? <ReviewForm prompt={reviewPrompt} onDone={reload} /> : null}
                    {ro.status === 'active' && s.id === 'social' && !ro.data?.socialAt ? <UrlForm path="/rollover/social" label="Paste your post URL" onDone={reload} /> : null}
                    {ro.status === 'active' && s.id === 'firm-referrals' ? <UrlForm path="/rollover/case-study" label="Or paste your case-study URL" onDone={reload} /> : null}
                    {s.id === 'first-result' || s.id === 'first-report' ? (
                      <Link to={ws.activation.firstValueAt ? '/app/playbooks' : '/app'} className="mt-1 inline-block font-semibold text-emerald hover:underline">
                        Do it now →
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
          {ro.status === 'earned' ? <ClaimReward /> : null}
          {ro.status === 'disqualified' ? <Notice tone="bad">A milestone deadline passed, so this year's challenge has closed. Your plan and bonuses are unaffected.</Notice> : null}
          <p className="mt-5 rounded-xl bg-sand/70 p-3 text-xs leading-relaxed text-muted">
            <b className="text-ink">No cash refunds.</b> Rewards are a rollover{ro.rule.rewards.includes('store-credit') ? ` or ${Math.round(STORE_CREDIT_PCT * 100)}% store credit` : ''} only. Each milestone has its own deadline; missing one ends the challenge. Friends must be new, paying customers outside your household and businesses. Self-referrals, duplicate accounts or devices, and refunded or charged-back payments disqualify the challenge.
          </p>
        </Card>
      )}

      {ws.passes.length ? (
        <Card className="p-6">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <Ticket className="size-5 text-gold" /> Your 3 VIP & Family Gift Passes
          </h3>
          <p className="mt-1 text-sm text-muted">
            Each friend gets {money(GIFT_PASS.discount)} off and the {money(GIFT_PASS.bonusValue)} Augusta Rule kit free. The {GIFT_PASS.hours}-hour clock starts when they open it, so send it when they have 10 minutes.
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {ws.passes.map((p, i) => (
              <div key={p.code} className="flex flex-col rounded-2xl border border-line p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">Pass {i + 1}</p>
                  <Badge tone={p.state === 'redeemed' ? (p.paid ? 'good' : 'gold') : p.state === 'ticking' ? 'warn' : p.state === 'expired' ? 'bad' : 'neutral'}>
                    {p.state === 'redeemed' ? (p.paid ? `${p.friend ?? 'Friend'} joined` : `${p.friend ?? 'Friend'} signed up`) : p.state === 'ticking' ? `Opened · ends ${shortDate(p.expiresAt!)}` : p.state === 'expired' ? 'Expired' : 'Not sent yet'}
                  </Badge>
                </div>
                <code className="mt-2 truncate text-xs text-muted">{`${window.location.origin}/?pass=${p.code}`}</code>
                {p.state === 'unopened' ? (
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => copy(whatsapp(p.code), 'Message copied.')} icon={<Copy className="size-3.5" />}>
                      Copy message
                    </Button>
                    <Button size="sm" variant="quiet" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(whatsapp(p.code))}`, '_blank', 'noopener')} icon={<MessageCircle className="size-3.5" />}>
                      WhatsApp
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold">Your public link</p>
            <p className="num text-xs text-muted">
              {c.signedUpReferrals} signed up · {c.paidReferrals} joined
            </p>
          </div>
          <div className="flex min-w-0 gap-2">
            <code className="truncate rounded-xl border border-line bg-sand/50 px-3 py-2.5 text-sm">{link}</code>
            <Button variant="outline" onClick={() => copy(link, 'Link copied.')} icon={<Copy className="size-4" />}>
              Copy
            </Button>
          </div>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {[
            { icon: Star, label: 'Review prompt (fill in the brackets)', body: reviewPrompt },
            { icon: Share2, label: 'Social post', body: socialPost },
          ].map((s) => (
            <div key={s.label} className="flex flex-col rounded-2xl border border-line p-4">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <s.icon className="size-4 text-emerald" /> {s.label}
              </p>
              <p className="mt-2 flex-1 text-[13px] leading-relaxed whitespace-pre-line text-muted">{s.body}</p>
              <Button size="sm" variant="quiet" className="mt-3 self-start" onClick={() => copy(s.body, 'Copied. Paste it anywhere.')} icon={<Copy className="size-3.5" />}>
                Copy
              </Button>
            </div>
          ))}
        </div>
        {first ? <p className="mt-4 text-xs text-muted">Tip, {first}: personal messages to 3 people beat one post to 300.</p> : null}
      </Card>
    </div>
  );
}

function ReviewForm({ prompt, onDone }: { prompt: string; onDone: () => Promise<void> }) {
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-3 space-y-2">
      <textarea className="min-h-24 w-full rounded-xl border border-line bg-white p-3 text-sm text-ink" placeholder={prompt} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex gap-2">
        <Input placeholder="Link to your public review" value={url} onChange={(e) => setUrl(e.target.value)} />
        <Button
          size="sm"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api.post('/rollover/review', { text, url });
              toast('Review saved.');
              await onDone();
            } catch (e) {
              toast(errMsg(e, 'Could not save.'), 'bad');
            }
            setBusy(false);
          }}
        >
          Submit
        </Button>
      </div>
    </div>
  );
}

function UrlForm({ path, label, onDone }: { path: string; label: string; onDone: () => Promise<void> }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-3 flex gap-2">
      <Input placeholder={label} value={url} onChange={(e) => setUrl(e.target.value)} />
      <Button
        size="sm"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await api.post(path, { url });
            toast('Saved.');
            await onDone();
          } catch (e) {
            toast(errMsg(e, 'Could not save.'), 'bad');
          }
          setBusy(false);
        }}
      >
        Save
      </Button>
    </div>
  );
}

function ClaimReward() {
  const { ws, reload } = useWS();
  const ro = ws.rollover!;
  const [busy, setBusy] = useState<string | null>(null);
  const to = tierById(ro.rule.to)!;
  if (ro.rewardChoice)
    return (
      <div className="mt-6 space-y-3">
        <Notice tone="good">
          {ro.rewardChoice === 'store-credit' ? `${money(ro.storeCredit ?? 0)} store credit added. Use it on any add-on.` : ro.rewardStatus === 'fulfilled' ? `Welcome to ${to.name}.` : `Rollover chosen. Pay ${money(ro.difference)} to switch to ${to.name}.`}
        </Notice>
        {ro.rewardChoice === 'rollover' && ro.rewardStatus !== 'fulfilled' ? (
          <Button variant="gold" onClick={() => startCheckout('upgrade', to.id, 'annual')}>
            Finish upgrade for {money(ro.difference)}
          </Button>
        ) : null}
      </div>
    );
  const claim = async (choice: 'rollover' | 'store-credit') => {
    setBusy(choice);
    try {
      await api.post('/rollover/claim', { choice });
      await reload();
      if (choice === 'rollover') await startCheckout('upgrade', to.id, 'annual');
      else toast('Store credit added.');
    } catch (e) {
      toast(errMsg(e, 'Could not claim.'), 'bad');
    }
    setBusy(null);
  };
  return (
    <div className="mt-6 grid gap-4 rounded-2xl bg-ink p-6 text-cream md:grid-cols-2">
      <div>
        <p className="text-xs font-bold tracking-[0.16em] text-gold uppercase">
          <Trophy className="mr-1 inline size-3.5" /> Reward unlocked
        </p>
        <p className="serif mt-2 text-2xl font-semibold">Your {money(ro.credit)} rolls into {to.name}.</p>
        <p className="mt-2 text-sm text-cream/70">Pay just {money(ro.difference)} for the upgrade{ro.storeCredit ? `, or take ${money(ro.storeCredit)} in store credit instead` : ''}.</p>
      </div>
      <div className="flex flex-col justify-center gap-3">
        <Button variant="gold" loading={busy === 'rollover'} onClick={() => claim('rollover')}>
          Reward A: upgrade for {money(ro.difference)}
        </Button>
        {ro.storeCredit ? (
          <Button variant="light" loading={busy === 'store-credit'} onClick={() => claim('store-credit')}>
            Reward B: {money(ro.storeCredit)} store credit
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/* ================================================================== */
/* Store credit on add-ons                                             */
/* ================================================================== */

export function UseCreditButton({ id, price }: { id: string; price: number }) {
  const { ws, reload } = useWS();
  const [busy, setBusy] = useState(false);
  if (ws.credit < price) return null;
  return (
    <Button
      size="sm"
      variant="gold"
      loading={busy}
      className="mt-2"
      onClick={async () => {
        setBusy(true);
        try {
          await api.post(`/addons/${id}/use-credit`);
          toast('Added with your store credit.');
          await reload();
        } catch (e) {
          toast(errMsg(e, 'Could not use credit.'), 'bad');
        }
        setBusy(false);
      }}
      icon={<Sparkles className="size-3.5" />}
    >
      Use {money(price)} credit
    </Button>
  );
}

