import { useState } from 'react';
import { Check, ArrowRight, Sparkles } from 'lucide-react';
import { BONUSES, TIERS, annualSaving, priceFor, tierById, type Billing, type Role, type TierSpec } from '../../shared/catalog';
import { Badge, Button, Card, Toggle, cx, money } from './ui';
import { useSession } from '../lib/session';
import { useRouter } from '../lib/router';
import { startCheckout } from '../lib/checkout';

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
            { value: 'annual', label: <span>Annual <span className="ml-1 text-gold">save ~20%</span></span> },
          ]}
        />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        {tiers.map((t) => (
          <TierCard key={t.id} t={t} billing={billing} featured={t.rank === 2} />
        ))}
      </div>
      <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-relaxed text-muted">
        {billing === 'monthly'
          ? 'Monthly plans cancel any time. Bonuses marked "annual" and the filing voucher and lead credits are included with annual plans only.'
          : 'Annual plans are paid up front for 12 months and include every bonus listed. Switch from monthly any time and we credit your first month.'}
      </p>
    </div>
  );
}

function TierCard({ t, billing, featured }: { t: TierSpec; billing: Billing; featured: boolean }) {
  const { me } = useSession();
  const { navigate } = useRouter();
  const [busy, setBusy] = useState(false);
  const price = priceFor(t, billing);
  const bonuses = BONUSES.filter((b) => b.role === t.role && tierById(b.minTier)!.rank <= t.rank);
  const current = me?.entitlement?.status === 'active' && me.entitlement.tier === t.id && me.entitlement.billing === billing;
  const go = async () => {
    if (!me?.user) return navigate(`/signup?role=${t.role}&plan=${t.id}&billing=${billing}`);
    setBusy(true);
    await startCheckout('tier', t.id, billing);
    setBusy(false);
  };
  return (
    <Card className={cx('relative flex flex-col p-7', featured && 'border-ink ring-1 ring-ink lg:-my-3 lg:py-10')}>
      {t.badge ? (
        <Badge tone={featured ? 'gold' : 'neutral'} className="absolute -top-3 left-7">
          {t.badge}
        </Badge>
      ) : null}
      <h3 className="text-2xl font-semibold">{t.name}</h3>
      <p className="mt-1 text-sm text-muted">{t.tagline}</p>
      <div className="mt-6 flex items-baseline gap-1.5">
        <span className="num serif text-5xl font-semibold">{money(price)}</span>
        <span className="text-sm text-muted">/{billing === 'annual' ? 'year' : 'month'}</span>
      </div>
      <p className="num mt-1 h-5 text-xs text-muted">
        {billing === 'annual' ? (
          <>
            <span className="line-through">{money(t.valueAnchor)} value</span> · saves {money(annualSaving(t))} vs monthly
          </>
        ) : (
          <>or {money(t.annual)}/year paid annually</>
        )}
      </p>
      <p className="mt-5 border-l-2 border-gold bg-sand/60 p-3 text-[13px] leading-relaxed">{t.fixes}</p>
      <ul className="mt-5 space-y-2.5 text-sm">
        {t.highlights.map((h) => (
          <li key={h} className="flex gap-2.5">
            <Check className="mt-0.5 size-4 shrink-0 text-emerald" /> {h}
          </li>
        ))}
      </ul>
      <div className="mt-5 border-t border-dashed border-line pt-4">
        <p className="kicker mb-2 flex items-center gap-1.5 !text-[11px] text-muted">
          <Sparkles className="size-3.5 text-gold" /> Included bonuses
        </p>
        <ul className="space-y-1.5 text-[13px]">
          {bonuses.map((b) => {
            const off = b.annualOnly && billing === 'monthly';
            return (
              <li key={b.id} className={cx('flex justify-between gap-3', off && 'text-muted line-through decoration-line')}>
                <span>{b.title}</span>
                <span className="num shrink-0 text-muted">{money(b.value)}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt-auto pt-7">
        <Button className="w-full" variant={featured ? 'primary' : 'outline'} loading={busy} disabled={current} onClick={go} icon={<ArrowRight className="size-4" />}>
          {current ? 'Your current plan' : `Choose ${t.name}`}
        </Button>
      </div>
    </Card>
  );
}
