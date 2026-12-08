import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, LogOut } from 'lucide-react';
import { Logo } from '../components/brand';
import { Pricing } from '../components/Pricing';
import { Button, Card, Eyebrow, Notice } from '../components/ui';
import { useSession } from '../lib/session';
import { useRouter } from '../lib/router';
import { api } from '../lib/api';
import { nextPathFor } from './Auth';
import { TRIAL, addonById, tierById } from '../../shared/catalog';
import { startCheckout } from '../lib/checkout';
import { money } from '../components/ui';

export function SlimHeader() {
  const { me, setMe } = useSession();
  const { navigate } = useRouter();
  return (
    <header className="border-b border-line bg-cream">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Logo />
        {me?.user ? (
          <button
            className="flex items-center gap-2 text-sm text-muted hover:text-ink"
            onClick={async () => {
              await api.post('/auth/logout');
              setMe({ user: null });
              navigate('/');
            }}
          >
            <LogOut className="size-4" /> Sign out
          </button>
        ) : null}
      </div>
    </header>
  );
}

export function PlansPage() {
  const { me, config } = useSession();
  const role = me?.user?.role === 'cpa' ? 'cpa' : 'owner';
  return (
    <div className="min-h-screen">
      <SlimHeader />
      <main className="mx-auto max-w-6xl px-5 py-14">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <Eyebrow>Step 1 of 2</Eyebrow>
          <h1 className="mt-3 text-4xl font-semibold sm:text-5xl">Choose your plan{me?.user ? `, ${me.user.name.split(' ')[0]}` : ''}.</h1>
          <p className="mt-3 text-muted">You'll answer a few quick questions straight after, and your dashboard will be built around them.</p>
        </div>
        {config && !config.billingConfigured ? (
          <div className="mx-auto mb-8 max-w-2xl">
            <Notice tone="warn">Online checkout is being switched on. Pick a plan and we'll email you the moment it's live — or ask your KAST contact to activate your account.</Notice>
          </div>
        ) : null}
        {role === 'owner' && new URLSearchParams(window.location.search).get('trial') ? <TrialCard /> : null}
        <Pricing initialRole={role} lockRole />
      </main>
    </div>
  );
}

/** Return page after Whop checkout: waits for the webhook to land. */
export function WelcomePage() {
  const { refresh } = useSession();
  const { navigate } = useRouter();
  const [tries, setTries] = useState(0);
  const [tier, setTier] = useState<string | null>(null);
  const [offer, setOffer] = useState<{ id: string; next: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let stop = false;
    const tick = async (n: number) => {
      const me = await refresh();
      if (stop) return;
      if (me.entitlement?.status === 'active' && me.entitlement.tier) {
        setTier(me.entitlement.tier);
        // Post-purchase: one relevant offer, shown once, while buying intent is highest.
        const offerId = me.user?.role === 'cpa' ? 'white-label-launch' : me.entitlement.tier === 'vip' ? null : 'setup-call';
        const seen = (() => {
          try {
            return localStorage.getItem('kast_post_offer') === me.user?.id;
          } catch {
            return false;
          }
        })();
        if (offerId && !seen && !me.entitlement.addons.includes(offerId)) {
          try {
            localStorage.setItem('kast_post_offer', me.user!.id);
          } catch {
            /* ignore */
          }
          setOffer({ id: offerId, next: nextPathFor(me) });
          return;
        }
        setTimeout(() => !stop && navigate(nextPathFor(me), true), 1600);
        return;
      }
      setTries(n + 1);
      if (n < 20) setTimeout(() => tick(n + 1), 2000);
    };
    tick(0);
    return () => {
      stop = true;
    };
  }, [refresh, navigate]);
  return (
    <div className="min-h-screen">
      <SlimHeader />
      <main className="mx-auto max-w-lg px-5 py-24 text-center">
        <Card className="p-10">
          {tier && offer ? (
            <PostPurchaseOffer id={offer.id} tierName={tierById(tier)?.name ?? ''} busy={busy} onYes={async () => { setBusy(true); const ok = await startCheckout('addon', offer.id, 'annual'); if (!ok) setBusy(false); }} onNo={() => navigate(offer.next, true)} />
          ) : tier ? (
            <>
              <CheckCircle2 className="mx-auto size-12 text-emerald" />
              <h1 className="mt-5 text-3xl font-semibold">You're in — {tierById(tier)?.name}.</h1>
              <p className="mt-2 text-muted">Taking you to a minute of setup…</p>
            </>
          ) : tries > 20 ? (
            <>
              <h1 className="text-3xl font-semibold">Still confirming your payment</h1>
              <p className="mt-2 text-muted">This usually takes seconds. If you've been charged, your plan will appear shortly — we'll also email you.</p>
              <Button className="mt-6" onClick={() => window.location.reload()}>
                Check again
              </Button>
            </>
          ) : (
            <>
              <Loader2 className="mx-auto size-10 animate-spin text-emerald" />
              <h1 className="mt-5 text-3xl font-semibold">Confirming your payment…</h1>
              <p className="mt-2 text-muted">Hang on a moment while Whop lets us know.</p>
            </>
          )}
        </Card>
      </main>
    </div>
  );
}

function PostPurchaseOffer({ id, tierName, busy, onYes, onNo }: { id: string; tierName: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  const a = addonById(id)!;
  return (
    <div className="text-left">
      <CheckCircle2 className="size-10 text-emerald" />
      <h1 className="mt-4 text-2xl font-semibold">You're in: {tierName}.</h1>
      <p className="mt-1 text-sm text-muted">One optional thing before you start.</p>
      <div className="mt-5 rounded-2xl border border-gold/60 bg-gold/5 p-5">
        <p className="kicker !text-[11px] text-gold">One-time offer · {money(a.price)}</p>
        <p className="mt-1 text-lg font-semibold">{a.title}</p>
        <p className="mt-2 text-sm leading-relaxed text-muted">{a.problem} {a.delivery}</p>
        {a.anchor ? <p className="mt-2 text-sm leading-relaxed"><b>The usual way:</b> {a.anchor}</p> : null}
      </div>
      <Button className="mt-5 w-full" size="lg" loading={busy} onClick={onYes} icon={<ArrowRight className="size-4" />}>
        Yes, add it for {money(a.price)}
      </Button>
      <button type="button" onClick={onNo} className="mt-3 w-full text-center text-sm text-muted hover:text-ink">
        No thanks, take me to my workspace
      </button>
    </div>
  );
}

function TrialCard() {
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const steady = tierById('steady')!;
  return (
    <div className="mx-auto mb-12 max-w-2xl rounded-3xl border border-gold/60 bg-gold/5 p-6 text-left sm:p-8">
      <p className="kicker !text-[11px] text-gold">For owners whose cash is tight right now</p>
      <h2 className="mt-2 text-2xl font-semibold">Use {steady.name} free for {TRIAL.days} days</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">Put a card on file to reserve your spot. This is how we've always done it, so we only work with owners who follow through. Keep the 90 days free by doing three things:</p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
        <li>Download your Audit Shield and set your new salary in payroll within {TRIAL.setupDays} days</li>
        <li>Leave an honest review and share one public post about your result</li>
        <li>Bring {TRIAL.referrals} business friends who join with your gift passes</li>
      </ol>
      <p className="mt-3 text-[13px] text-muted">Miss them (or cancel early) and a one-time {money(TRIAL.fee)} accountability fee is due on day {TRIAL.days}. After day {TRIAL.days}, {steady.name} continues at {money(steady.monthly)}/month; cancel any time.</p>
      <label className="mt-4 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 size-4 accent-[#122620]" />
        I understand the terms and the {money(TRIAL.fee)} fee if I don't complete them.
      </label>
      <Button
        className="mt-4"
        disabled={!agree}
        loading={busy}
        onClick={async () => {
          setBusy(true);
          await startCheckout('trial', 'steady', 'monthly', { acceptTerms: true });
          setBusy(false);
        }}
      >
        Put my card on file and start
      </Button>
    </div>
  );
}
