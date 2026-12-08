import { useState } from 'react';
import { Check, ArrowRight, Gift } from 'lucide-react';
import { BONUSES, PREPAY, TIERS, annualSaving, bonusValue, priceFor, tierById, totalValue, type Billing, type Role, type TierSpec } from '../../shared/catalog';
import { Badge, Button, Card, Modal, Toggle, cx, money } from './ui';
import { useSession } from '../lib/session';
import { useRouter } from '../lib/router';
import { startCheckout } from '../lib/checkout';

const FORMAT_LABEL: Record<string, string> = {
  generator: 'Fill-in generator that produces a signed PDF',
  walkthrough: 'Guided walkthrough with a printable checklist',
  tool: 'Built-in tool',
  call: 'Live session with a licensed CPA',
  voucher: 'Voucher',
  credit: 'Account credit',
  'email-kit': 'Done-for-you email and script kit',
  studio: 'Brand studio',
};

export function Pricing({ initialRole = 'owner', lockRole }: { initialRole?: Role; lockRole?: boolean }) {
  const [role, setRole] = useState<Role>(initialRole);
  const [billing, setBilling] = useState<Billing>('annual');
  const tiers = TIERS.filter((t) => t.role === role);
  return (
    <div>
      <div className="mb-10 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        {!lockRole ? (
          <Toggle
            value={role}
            onChange={setRole}
            options={[
              { value: 'owner', label: 'S-Corp owners & creators' },
              { value: 'cpa', label: 'CPA advisory firms' },
            ]}
          />
        ) : null}
        <Toggle
          value={billing}
          onChange={setBilling}
          options={[
            { value: 'monthly', label: 'Monthly' },
            { value: 'annual', label: <span>Prepay <span className="ml-1 text-gold">+2 months free</span></span> },
          ]}
        />
      </div>
      {role === 'cpa' ? <CpaAnchor /> : null}
      <div className="grid gap-5 lg:grid-cols-3">
        {tiers.map((t) => (
          <TierCard key={t.id} t={t} billing={billing} featured={t.rank === 2} />
        ))}
      </div>
      <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-relaxed text-muted">
        {billing === 'monthly'
          ? 'Monthly plans cancel any time. Crossed-out bonuses come with annual plans only. Tap any bonus to see exactly what you get.'
          : 'Prepaid plans: pay for 12 months, get 14 months of access and every bonus listed. Tap any bonus to see exactly what you get and how you use it.'}
      </p>
    </div>
  );
}

/** Gasp, then rescue: what building advisory the traditional way really costs a firm. */
function CpaAnchor() {
  const sig = tierById('signature')!;
  const rows: Array<[string, string]> = [
    ['Fractional marketing agency for advisory packages, emails and scripts', '$2,000–$4,000 / month'],
    ['Partner time on manual comp studies (3 hrs × $150, per client)', '$450 per client'],
    ['Bought-in S-Corp leads from lead-generation agencies', '$500–$1,000+ per lead'],
  ];
  return (
    <div className="mx-auto mb-10 grid max-w-5xl gap-6 rounded-3xl border border-line bg-white p-6 sm:p-8 md:grid-cols-[1.2fr_1fr]">
      <div>
        <p className="kicker !text-[11px] text-gold">What firms usually spend to build advisory</p>
        <ul className="mt-3 divide-y divide-line text-sm">
          {rows.map(([l, r]) => (
            <li key={l} className="flex justify-between gap-4 py-2.5">
              <span>{l}</span>
              <span className="num shrink-0 text-muted">{r}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm font-semibold">Easily $30,000+ a year for a 50-client advisory push.</p>
        <p className="mt-1 text-[11px] text-muted">Typical US ranges; your market may differ.</p>
      </div>
      <div className="flex flex-col justify-center rounded-2xl bg-sand/60 p-5">
        <p className="text-sm leading-relaxed text-muted">If you don't want an agency or partner hours on spreadsheets, and all you care about is turning existing S-Corp clients into $3,000+ retainers in about 8 minutes a report, you don't need to spend $30,000.</p>
        <p className="mt-3 text-[15px] leading-relaxed font-semibold">{sig.name}: 75 client seats, the Offer & Bonus Agent, the back-book scanner and white-label Audit Shields for {money(sig.annual)}, with {PREPAY.free} extra months free when you prepay.</p>
      </div>
    </div>
  );
}

function TierCard({ t, billing, featured }: { t: TierSpec; billing: Billing; featured: boolean }) {
  const { me } = useSession();
  const { navigate } = useRouter();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const price = priceFor(t, billing);
  const all = BONUSES.filter((b) => b.role === t.role && tierById(b.minTier)!.rank <= t.rank).sort((a, b) => a.order - b.order);
  const free = bonusValue(t, billing);
  const current = me?.entitlement?.status === 'active' && me.entitlement.tier === t.id && me.entitlement.billing === billing;
  const [trade, setTrade] = useState(false);
  const bigger = TIERS.find((x) => x.role === t.role && x.rank === t.rank + 1) ?? null;
  const proceed = async () => {
    if (!me?.user) return navigate(`/signup?role=${t.role}&plan=${t.id}&billing=${billing}`);
    setBusy(true);
    await startCheckout('tier', t.id, billing);
    setBusy(false);
  };
  // Scope trade: before someone picks the entry plan, show what they keep and exactly what they'd miss.
  const go = () => (t.rank === 1 && bigger && !trade ? setTrade(true) : proceed());
  const missed = bigger ? BONUSES.filter((b) => b.role === t.role && tierById(b.minTier)!.rank === bigger.rank && !(b.annualOnly && billing === 'monthly')) : [];
  return (
    <Card className={cx('relative flex flex-col p-7', featured && 'border-ink ring-1 ring-ink lg:-my-3 lg:py-10')}>
      {t.badge ? (
        <Badge tone={featured ? 'gold' : 'neutral'} className="absolute -top-3 left-7">
          {t.badge}
        </Badge>
      ) : null}
      <p className="kicker !text-[11px] text-muted">{t.job}</p>
      <h3 className="mt-1 text-2xl font-semibold">{t.name}</h3>
      <p className="mt-1 text-sm text-muted">{t.tagline}</p>
      <div className="mt-6 flex items-baseline gap-1.5">
        <span className="num serif text-5xl font-semibold">{money(price)}</span>
        <span className="text-sm text-muted">/{billing === 'annual' ? 'year' : 'month'}</span>
      </div>
      <p className="num mt-1 min-h-5 text-xs leading-relaxed text-muted">
        {billing === 'annual' ? (
          <>
            Standard {money(t.monthly)}/month. Prepay {PREPAY.months} months and get <b className="text-emerald">{PREPAY.free} more months free</b> ({PREPAY.months + PREPAY.free} months total) + every bonus.
          </>
        ) : (
          <>or {money(t.annual)} prepaid for {PREPAY.months + PREPAY.free} months, with every bonus</>
        )}
      </p>
      <p className="mt-4 rounded-lg bg-sand/70 p-3 text-[12.5px] italic leading-relaxed text-ink/80">{t.fear}</p>
      <p className="mt-4 text-[13px] leading-relaxed">{t.fixes}</p>

      <p className="kicker mt-6 mb-2 !text-[11px] text-ink">Buy</p>
      <ul className="space-y-2 text-sm">
        {t.buy.map((h) => (
          <li key={h} className="flex gap-2.5">
            <Check className="mt-0.5 size-4 shrink-0 text-emerald" /> {h}
          </li>
        ))}
      </ul>

      <div className="mt-5 rounded-xl border border-gold/50 bg-gold/5 p-4">
        <p className="kicker mb-2 flex items-center gap-1.5 !text-[11px] text-ink">
          <Gift className="size-3.5 text-gold" /> Get {money(free)} free
        </p>
        <ul className="space-y-1.5 text-[13px]">
          {all.map((b) => {
            const off = b.annualOnly && billing === 'monthly';
            const isOpen = open === b.id;
            return (
              <li key={b.id}>
                <button type="button" onClick={() => setOpen(isOpen ? null : b.id)} className={cx('flex w-full justify-between gap-3 text-left', off && 'text-muted line-through decoration-line')}>
                  <span className="underline decoration-dotted decoration-line underline-offset-4">{b.title}</span>
                  <span className="num shrink-0 text-muted">{money(b.value)}</span>
                </button>
                {isOpen ? (
                  <div className="mt-1.5 mb-2 space-y-1 rounded-lg bg-white p-2.5 text-[12px] leading-relaxed text-muted">
                    <p><b className="text-ink">What it is:</b> {FORMAT_LABEL[b.format]} · {b.deliveredBy === 'cpa' ? 'delivered by your CPA' : 'inside KAST'}</p>
                    <p><b className="text-ink">Market price:</b> {b.marketPrice}</p>
                    <p><b className="text-ink">How you use it:</b> {b.howToUse}</p>
                    <p><b className="text-ink">Why it matters:</b> {b.fear}</p>
                    {off ? <p className="text-gold">Annual plans only.</p> : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        {billing === 'annual' ? (
          <p className="num mt-3 border-t border-dashed border-gold/40 pt-2 text-[12px]">
            Total value <span className="line-through">{money(totalValue(t))}</span> · you pay <b>{money(t.annual)}</b>
          </p>
        ) : (
          <p className="mt-3 border-t border-dashed border-gold/40 pt-2 text-[12px] text-muted">Go annual to unlock every bonus.</p>
        )}
      </div>
      <p className="mt-3 text-[12px] text-muted">Usage: {t.usage}</p>
      <div className="mt-auto pt-6">
        <Button className="w-full" variant={featured ? 'primary' : 'outline'} loading={busy} disabled={current} onClick={go} icon={<ArrowRight className="size-4" />}>
          {current ? 'Your current plan' : `Choose ${t.name}`}
        </Button>
      </div>
      {trade && bigger ? (
        <Modal open onClose={() => setTrade(false)} title={`Before you choose ${t.name}`}>
          <p className="text-sm text-muted">No pressure either way. Here's everything on the table.</p>
          <p className="mt-4 text-sm font-semibold">With {t.name} you keep</p>
          <ul className="mt-1 space-y-1 text-sm">
            {t.buy.map((b) => (
              <li key={b} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-emerald" /> {b}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm font-semibold">Compared with {bigger.name}, you'd miss</p>
          <ul className="mt-1 space-y-1 text-sm text-muted">
            {bigger.buy.filter((b) => !t.buy.includes(b)).slice(0, 3).map((b) => (
              <li key={b} className="flex gap-2">
                <span className="font-bold text-rust">✕</span> {b}
              </li>
            ))}
            {missed.map((b) => (
              <li key={b.id} className="flex gap-2">
                <span className="font-bold text-rust">✕</span> {b.title} ({money(b.value)})
              </li>
            ))}
          </ul>
          <div className="mt-5 grid gap-2">
            <Button
              onClick={async () => {
                setTrade(false);
                if (!me?.user) return navigate(`/signup?role=${bigger.role}&plan=${bigger.id}&billing=${billing}`);
                setBusy(true);
                await startCheckout('tier', bigger.id, billing);
                setBusy(false);
              }}
            >
              Keep everything with {bigger.name} ({money(priceFor(bigger, billing))})
            </Button>
            <Button variant="ghost" onClick={() => (setTrade(false), proceed())}>
              Start with {t.name} ({money(price)})
            </Button>
          </div>
        </Modal>
      ) : null}
    </Card>
  );
}
