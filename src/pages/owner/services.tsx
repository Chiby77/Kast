/**
 * Services & Add-Ons (active services on top, upgrades below with a drawer),
 * the VIP CPA Marketplace preview, the setup-call concierge and the
 * 90-day accountability trial.
 */
import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Circle, Headphones, Lock, Star, Ticket, Mail } from 'lucide-react';
import { useWS, type WS } from './OwnerApp';
import { Badge, Button, Card, Modal, Notice, SectionTitle, cx, money, toast } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { useSession } from '../../lib/session';
import { startCheckout } from '../../lib/checkout';
import { TRIAL, hasFeature, tierById } from '../../../shared/catalog';
import { ContactButtons, PrecallForm, UseCreditButton, type Contact } from './growth';

type Addon = WS['addons'][number];
const errMsg = (e: unknown, f: string) => (e instanceof ApiError ? e.message : f);
const per = (a: { cadence: string }) => (a.cadence === 'month' ? '/mo' : a.cadence === 'year' ? '/yr' : ' one-time');

/* ================================================================== */
/* Services & Add-Ons                                                  */
/* ================================================================== */

export function ServicesView({ panels }: { panels: (a: Addon) => React.ReactNode }) {
  const { ws } = useWS();
  const [open, setOpen] = useState<Addon | null>(null);
  useEffect(() => {
    const h = window.location.hash.slice(1);
    const a = h ? ws.addons.find((x) => x.id === h && !x.owned) : null;
    if (a) setOpen(a);
  }, []);
  const active = ws.addons.filter((a) => a.owned);
  const triggered = new Set(ws.triggers.filter((t) => t.kind === 'addon').map((t) => t.target));
  const available = ws.addons.filter((a) => !a.owned && a.phase === 'now').sort((a, b) => Number(triggered.has(b.id)) - Number(triggered.has(a.id)));
  return (
    <div className="space-y-8">
      <SectionTitle eyebrow="Services & Add-Ons" title="Everything you've added, and what's available" sub="We only recommend one when your numbers say you need it." />
      {ws.credit > 0 ? <Notice tone="good">You have {money(ws.credit)} in KAST store credit to use on any add-on.</Notice> : null}

      <section>
        <h3 className="mb-3 text-lg font-semibold">My active services</h3>
        {active.length ? (
          <div className="space-y-4">
            {active.map((a) => (
              <Card key={a.id} id={`addon-${a.id}`} className="scroll-mt-24 p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-lg font-semibold">{a.title}</h4>
                  <Badge tone="good">{a.included ? 'Included in your plan' : 'Active'}</Badge>
                </div>
                <div className="mt-4">{panels(a)}</div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="p-6 text-sm text-muted">Nothing extra yet. That's fine: your plan covers the essentials.</Card>
        )}
      </section>

      <section>
        <h3 className="mb-3 text-lg font-semibold">Available upgrades</h3>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {available.map((a) => (
            <button key={a.id} type="button" onClick={() => setOpen(a)} className={cx('flex flex-col rounded-3xl border bg-white p-5 text-left transition hover:-translate-y-0.5 hover:shadow-lift', triggered.has(a.id) ? 'border-gold/60 ring-1 ring-gold/30' : 'border-line')}>
              {triggered.has(a.id) ? <Badge tone="gold" className="mb-2 self-start">Recommended for you</Badge> : null}
              <p className="font-semibold">{a.title}</p>
              <p className="mt-1 flex-1 text-sm text-muted">{a.problem}</p>
              <p className="num mt-3 text-sm font-semibold">
                {money(a.price)}
                <span className="font-normal text-muted">{per(a)}</span>
              </p>
            </button>
          ))}
        </div>
      </section>
      <AddonDrawer a={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function AddonDrawer({ a, onClose }: { a: Addon | null; onClose: () => void }) {
  const { reload } = useWS();
  const { me } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  if (!a) return null;
  const needsVip = a.marketplace && a.id !== 'urgent-cpa' && !hasFeature(me?.entitlement, 'cpaMatch');
  const buy = async (term?: number) => {
    setBusy(String(term ?? 'one'));
    try {
      const r = await api.post<{ url?: string; requested?: boolean }>(`/addons/${a.id}`, term ? { term } : {});
      if (r.url) window.location.href = r.url;
      else {
        toast('Request received. We\'ll be in touch within one business day.');
        await reload();
        onClose();
      }
    } catch (e) {
      toast(errMsg(e, 'Could not start that.'), 'bad');
    } finally {
      setBusy(null);
    }
  };
  const isContinuity = a.cadence === 'month';
  return (
    <Modal open onClose={onClose} title={a.title}>
      <div className="space-y-4 text-sm">
        {isContinuity && a.signupBonus ? (
          <div className="rounded-2xl border border-gold/60 bg-gold/10 p-4">
            <p className="kicker !text-[11px] text-gold">Join today and get</p>
            <p className="mt-1 text-[15px] font-semibold">{a.signupBonus}</p>
          </div>
        ) : null}
        <div>
          <p className="font-semibold">What it fixes</p>
          <p className="mt-1 text-muted">{a.problem}</p>
        </div>
        <div>
          <p className="font-semibold">What you get</p>
          <p className="mt-1 text-muted">{a.delivery}</p>
        </div>
        {a.anchor ? (
          <div className="rounded-xl bg-sand/70 p-3">
            <p className="font-semibold">The usual way</p>
            <p className="mt-1 text-muted">{a.anchor}</p>
          </div>
        ) : null}
        {a.voucherNote ? <p className="text-xs text-muted">{a.voucherNote}</p> : null}
      </div>
      <div className="mt-5 space-y-2">
        {needsVip ? (
          <Button className="w-full" onClick={() => startCheckout('upgrade', 'vip', 'annual')}>
            Delivered by your CPA: get it with {tierById('vip')!.name}
          </Button>
        ) : (
          <>
            <Button className="w-full" loading={busy === 'one'} disabled={a.requested === 'requested'} onClick={() => buy()} icon={<ArrowRight className="size-4" />}>
              {a.requested === 'requested' ? 'Requested' : `${a.purchasable ? 'Add it' : 'Request it'}: ${money(a.price)}${per(a)}`}
            </Button>
            {a.prepayOptions.map((p) => (
              <Button key={p.months} className="w-full" variant="outline" loading={busy === String(p.months)} onClick={() => buy(p.months)}>
                Prepay {p.months} months ({money(p.price)}) and get {p.free} more free{p.months + p.free >= 12 ? ' · Diamond status' : ' · Gold status'}
              </Button>
            ))}
            <UseCreditButton id={a.id} price={a.cadence === 'month' ? a.price * 12 : a.price} />
          </>
        )}
        {isContinuity ? <p className="text-center text-xs text-muted">Cancel any time. Prepaid months aren't refunded.</p> : null}
      </div>
    </Modal>
  );
}

/* ================================================================== */
/* Setup call concierge: 5 questions → booking + direct contact         */
/* ================================================================== */

export function SetupConcierge() {
  const { me } = useSession();
  const [c, setC] = useState<(Contact & { submitted?: boolean }) | null>(null);
  useEffect(() => {
    api.get<any>('/owner/precall').then((d) => setC(d.submitted ? { ...d, submitted: true } : d), () => setC({}));
  }, []);
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sage text-emerald">
          <Headphones className="size-5" />
        </span>
        <div>
          <p className="font-semibold">Your 30-minute white-glove Gusto / ADP setup</p>
          <p className="mt-1 text-sm text-muted">We enter your exact KAST salary and officer settings with you, on screen, so you don't make a single payroll mistake.</p>
        </div>
      </div>
      {!c?.submitted ? (
        <>
          <p className="text-sm font-semibold">Step 1: five quick questions (about 60 seconds)</p>
          <PrecallForm />
        </>
      ) : (
        <>
          <p className="text-sm font-semibold">Step 2: pick your 30-minute slot</p>
          {c.bookingUrl && /cal\.com/.test(c.bookingUrl) ? (
            <iframe
              title="Book your setup call"
              src={`${c.bookingUrl}${c.bookingUrl.includes('?') ? '&' : '?'}embed=true&name=${encodeURIComponent(me?.user?.name ?? '')}&email=${encodeURIComponent(me?.user?.email ?? '')}`}
              className="h-[640px] w-full rounded-2xl border border-line bg-white"
            />
          ) : null}
          <ContactButtons c={c} />
          {c.supportEmail ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Mail className="size-4" /> {c.supportEmail}
            </p>
          ) : null}
          <div className="rounded-xl bg-sand/70 p-3 text-sm">
            <b>Have these open for the call:</b> your KAST dashboard and your Gusto, ADP, Rippling or QuickBooks Payroll login.
          </div>
        </>
      )}
    </div>
  );
}

/* ================================================================== */
/* VIP CPA Marketplace: locked preview for Solo / Steady                */
/* ================================================================== */

export function MarketplacePreview() {
  const { ws } = useWS();
  const [d, setD] = useState<{ state: string; total: number; firms: Array<{ credential: string; verified: boolean; sCorpsServed: number; rating: number | null; niches: string[] }> } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get<any>('/owner/cpa-preview').then(setD, () => setD(null));
  }, []);
  const vip = tierById('vip')!;
  const urgent = ws.addons.find((a) => a.id === 'urgent-cpa');
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow="VIP CPA Marketplace" title="Your dedicated tax team" sub={`A state-licensed S-Corp CPA who reviews your numbers four times a year, countersigns your Audit Shield and answers IRS letters within 24 hours.`} />
      <Card className="p-6">
        <p className="text-sm font-semibold">Verified CPAs licensed in {d?.state ?? ws.plan.state}</p>
        {d && d.firms.length ? (
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {d.firms.map((f, i) => (
              <div key={i} className="rounded-2xl border border-line p-4">
                <div className="flex items-center gap-2">
                  <span className="grid size-10 place-items-center rounded-full bg-sand text-sm font-bold text-muted">
                    <Lock className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">Verified {d.state} S-Corp {f.credential}</p>
                    <p className="text-xs text-muted">{f.verified ? 'License verified' : 'Pledge signed'} · 48-hour response</p>
                  </div>
                </div>
                <p className="mt-3 text-xs text-muted">
                  {f.sCorpsServed ? `${f.sCorpsServed} S-Corp clients on KAST` : 'New to KAST'}
                  {f.rating ? ` · ${f.rating}★` : ''}
                  {f.niches.length ? ` · ${f.niches.join(', ')}` : ''}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">We match you with a verified CPA licensed in your state within 48 hours of joining {vip.name}.</p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={() => startCheckout('upgrade', 'vip', 'annual')} icon={<ArrowRight className="size-4" />}>
            Get {vip.name}: 4 reviews + $500 filing voucher
          </Button>
          {urgent && !urgent.owned ? (
            <Button
              variant="outline"
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await api.post<{ url?: string }>('/addons/urgent-cpa');
                  if (r.url) window.location.href = r.url;
                  else toast('Request received. A CPA will be in touch within 24 business hours.');
                } catch (e) {
                  toast(errMsg(e, 'Could not start that.'), 'bad');
                }
                setBusy(false);
              }}
            >
              Need help now? 24-hour CPA match ({money(urgent.price)})
            </Button>
          ) : urgent?.owned ? (
            <Badge tone="good">24-hour CPA match requested</Badge>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

/** $500 filing voucher with its Feb 15 countdown (VIP annual). */
export function VoucherStrip() {
  const { ws } = useWS();
  const filing = ws.addons.find((a) => a.id === 'filing');
  if (!filing || filing.owned || !filing.voucherApplied) return null;
  const feb15 = new Date(new Date().getMonth() >= 2 ? new Date().getFullYear() + 1 : new Date().getFullYear(), 1, 15);
  const days = Math.max(0, Math.ceil((feb15.getTime() - Date.now()) / 86_400_000));
  return (
    <Card className="flex flex-col gap-3 border-gold/50 bg-gold/5 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <Ticket className="size-5 text-gold" />
        <div>
          <p className="font-semibold">$500 Form 1120-S filing voucher</p>
          <p className="text-sm text-muted">Valid until February 15 · {days} days left</p>
        </div>
      </div>
      <Button size="sm" to="/app/addons#filing">
        Apply it
      </Button>
    </Card>
  );
}

/* ================================================================== */
/* Member status badge                                                 */
/* ================================================================== */

export function MemberBadge({ m }: { m: NonNullable<WS['member']> }) {
  const [open, setOpen] = useState(false);
  const style = { silver: 'bg-[#E5E7EB] text-[#374151]', gold: 'bg-gold/25 text-[#8A5A00]', diamond: 'bg-[#DCEBFF] text-[#1E3A8A]' }[m.level];
  const icon = { silver: '🥈', gold: '🥇', diamond: '💎' }[m.level];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cx('rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase', style)}>
        {icon} {m.label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`${icon} ${m.label}`}>
        <ul className="space-y-2 text-sm">
          {m.perks.map((p) => (
            <li key={p} className="flex gap-2">
              <Star className="mt-0.5 size-4 shrink-0 text-gold" /> {p}
            </li>
          ))}
        </ul>
        {m.next ? <p className="mt-4 text-sm text-muted">Next: {m.next}.</p> : null}
      </Modal>
    </>
  );
}

/* ================================================================== */
/* 90-day accountability trial                                         */
/* ================================================================== */

export function TrialCard() {
  const { ws } = useWS();
  const t = ws.trial;
  if (!t || t.feeStatus === 'paid' || t.feeStatus === 'waived') return null;
  const done = t.steps.filter((s) => s.done).length;
  return (
    <Card className={cx('p-5', t.status === 'missed' || t.status === 'fee-due' ? 'border-rust/40' : 'border-gold/50')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="kicker !text-[11px] text-gold">Your {TRIAL.days}-day trial · {t.daysLeft} days left</p>
          <p className="mt-1 font-semibold">{done} of 3 terms done{t.status === 'met' ? ': your 90 days are free.' : ''}</p>
        </div>
        <Button size="sm" to="/app/trial" icon={<ArrowRight className="size-4" />}>
          {t.feeStatus === 'due' ? 'Settle the fee' : 'See my terms'}
        </Button>
      </div>
    </Card>
  );
}

export function TrialView() {
  const { ws, reload } = useWS();
  const t = ws.trial;
  const [text, setText] = useState('');
  const [rurl, setRurl] = useState('');
  const [surl, setSurl] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  if (!t) return <Notice>No trial on this account.</Notice>;
  const post = async (path: string, body: object, key: string) => {
    setBusy(key);
    try {
      await api.post(path, body);
      toast('Saved.');
      await reload();
    } catch (e) {
      toast(errMsg(e, 'Could not save.'), 'bad');
    }
    setBusy(null);
  };
  return (
    <div className="space-y-6">
      <SectionTitle eyebrow={`${TRIAL.days}-day trial`} title={t.status === 'met' ? 'All three done. Your 90 days are free.' : `${t.daysLeft} days left to keep your trial free`} sub={`Finish the three terms and the trial costs nothing. Miss them (or cancel early) and the one-time ${money(t.fee)} accountability fee you agreed to is due on day ${TRIAL.days}.`} />
      {t.feeStatus === 'due' ? (
        <Card className="flex flex-col gap-3 border-rust/40 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">Your {money(t.fee)} accountability fee is due. Money tight? Use the help button and we'll work out timing together.</p>
          <Button onClick={() => startCheckout('trial-fee', 'steady', 'annual')}>Pay {money(t.fee)}</Button>
        </Card>
      ) : null}
      <Card className="space-y-3 p-6">
        {t.steps.map((s) => (
          <div key={s.id} className={cx('rounded-2xl border p-4', s.done ? 'border-emerald/30 bg-sage/50' : s.missed ? 'border-rust/40' : 'border-line')}>
            <div className="flex flex-wrap items-center gap-3">
              {s.done ? <CheckCircle2 className="size-5 text-emerald" /> : <Circle className="size-5 text-line" />}
              <span className="flex-1 font-medium">{s.label}</span>
              <Badge tone={s.done ? 'good' : s.missed ? 'bad' : 'neutral'}>{s.done ? 'Done' : s.missed ? 'Missed' : `Due ${new Date(s.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}</Badge>
            </div>
            {!s.done ? <p className="mt-2 pl-8 text-sm text-muted">{s.progress}</p> : null}
            {!s.done && s.id === 'setup' ? (
              <div className="mt-2 pl-8">
                <Button size="sm" variant="outline" to="/app/playbooks#payroll">
                  Open the payroll blueprint
                </Button>
              </div>
            ) : null}
            {!s.done && s.id === 'story' ? (
              <div className="mt-3 space-y-2 pl-8">
                {!t.data.reviewAt ? (
                  <>
                    <textarea className="min-h-20 w-full rounded-xl border border-line bg-white p-3 text-sm" placeholder="Two or three honest sentences about what changed for you." value={text} onChange={(e) => setText(e.target.value)} />
                    <div className="flex gap-2">
                      <input className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm" placeholder="Link to your public review (optional)" value={rurl} onChange={(e) => setRurl(e.target.value)} />
                      <Button size="sm" loading={busy === 'r'} onClick={() => post('/trial/review', { text, url: rurl }, 'r')}>
                        Submit
                      </Button>
                    </div>
                  </>
                ) : null}
                {!t.data.socialAt ? (
                  <div className="flex gap-2">
                    <input className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm" placeholder="Link to your public post" value={surl} onChange={(e) => setSurl(e.target.value)} />
                    <Button size="sm" loading={busy === 's'} onClick={() => post('/trial/social', { url: surl }, 's')}>
                      Save
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}
            {!s.done && s.id === 'friends' ? (
              <div className="mt-2 pl-8">
                <Button size="sm" variant="outline" to="/app/rewards">
                  Send my gift passes
                </Button>
              </div>
            ) : null}
          </div>
        ))}
      </Card>
    </div>
  );
}

