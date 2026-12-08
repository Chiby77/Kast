/**
 * Menu upsell for the free calculator, the way a good vet prescribes:
 *   1. Unsell what they don't need (crossed out, with the reason).
 *   2. Prescribe what they do need: what it is, how to use it, what changes, why it fits.
 *   3. Anchor against what the traditional route really costs, then come to the rescue.
 *   4. Offer A or B (never yes/no), with our recommendation for their situation.
 *   5. If money is tight: trade, never discount (90-day accountability trial or a smaller plan,
 *      showing exactly what they'd give up).
 * Deterministic: built from their own numbers, no AI involved.
 */
import { BONUSES, TRIAL, addonById, bonusValue, tierById, type Tier } from './catalog.js';

export interface PrescribeInput {
  revenue: number;
  profit: number;
  annualSavings: number;
  kids: number;
  /** Revenue swings more than ~15% between quarters. */
  volatile: boolean;
  booksBehind: boolean;
  priorIrsNotice: boolean;
  entities?: number;
  /** Recommended W-2 salary from the calculator. */
  salary?: number;
  state?: string;
}

export interface Unsold {
  title: string;
  price: string;
  reason: string;
}

export interface Option {
  tier: Tier;
  label: string;
  line: string;
  recommended?: boolean;
}

export interface Prescription {
  unsell: Unsold[];
  /** One-paragraph summary (used in emails and tests). */
  prescription: string;
  /** The four parts of the prescription. */
  vet: { need: string; howToUse: string[]; benefits: string; whyFits: string; bookNow: string };
  anchor: { items: Array<{ label: string; range: string }>; total: string; rescue: string; offer: string };
  tier: Tier;
  addons: string[];
  optionA: Option;
  optionB: Option;
  recommendation: string;
  downsell: {
    trial: { title: string; body: string; terms: string[]; fee: number };
    scope: { tier: Tier; title: string; keeps: string[]; loses: string[]; lostValue: number } | null;
  };
}

const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

/*
 * Anchor prices: real US market ranges, kept conservative on purpose.
 * - Reasonable-compensation study from a CPA: commonly $500–$1,000 for a small S-Corp (can run higher for custom studies).
 * - Attorney-drafted annual minutes + accountable plan: about $500–$1,000.
 * - Quarterly tax planning with a solo CPA: advisory engagements typically start around $2,000 a year.
 * - Form 1120-S preparation: National Society of Accountants survey averages are around $800, before any book clean-up.
 */
export const OWNER_ANCHOR = [
  { label: 'Reasonable-compensation study from a CPA', low: 500, high: 1000 },
  { label: 'Attorney-drafted corporate minutes & accountable plan', low: 500, high: 1000 },
  { label: 'Quarterly tax planning with a CPA (4 meetings)', low: 2000, high: 4000 },
  { label: 'Form 1120-S preparation', low: 800, high: 1500 },
];

export function prescribe(p: PrescribeInput): Prescription {
  const unsell: Unsold[] = [];
  const solo = tierById('solo')!;
  const steady = tierById('steady')!;
  const vip = tierById('vip')!;
  const moving = p.volatile || p.revenue > 150_000;
  const handsOff = p.profit > 250_000 || p.booksBehind || p.priorIrsNotice;

  if (p.profit < 120_000) unsell.push({ title: 'Solo 401(k) profit shelter', price: `${money(addonById('solo401k')!.price)}/yr`, reason: 'Cancelled. At your profit it wouldn\'t shelter enough to pay for itself. Revisit when profit passes $120,000.' });
  if (p.kids === 0) unsell.push({ title: '"Hire Your Kids" family payroll kit', price: `${money(addonById('hire-kids')!.price)}/yr`, reason: 'Cancelled. It only helps owners with children aged 7–17.' });
  if ((p.entities ?? 1) <= 1) unsell.push({ title: 'Extra company add-on', price: `${money(addonById('extra-entity')!.price)}/yr`, reason: 'Cancelled. You run one company.' });
  if (moving) unsell.push({ title: `${solo.name} (one report a quarter)`, price: `${money(solo.annual)}/yr`, reason: 'Cancelled. Your income moves too fast; a once-a-quarter PDF goes stale before summer.' });
  else if (!handsOff) unsell.push({ title: `${vip.name} (a CPA on call)`, price: `${money(vip.annual)}/yr`, reason: 'Not yet. Your numbers are steady enough to run on software.' });

  const tier: Tier = handsOff ? 'vip' : moving ? 'steady' : 'solo';
  const addons: string[] = [];
  if (p.kids > 0) addons.push('hire-kids');
  if (p.profit > 120_000) addons.push('solo401k');
  if (p.booksBehind) addons.push('clean-books');
  if ((p.entities ?? 1) > 1) addons.push('extra-entity');

  const t = tierById(tier)!;
  const monthly = p.annualSavings / 12;
  const salary = p.salary ? money(p.salary) : 'your recommended salary';
  const where = p.state ? ` in ${p.state}` : '';
  const whyFits =
    tier === 'vip'
      ? p.booksBehind
        ? 'Your books are behind and the return is due March 15, so you need a licensed CPA doing the work, not another spreadsheet.'
        : p.priorIrsNotice
          ? 'You\'ve had an IRS letter before, so you want a licensed CPA who answers the next one within 24 hours.'
          : 'At your profit, one mistake costs more than a year of help, so you want a licensed CPA signing off.'
      : tier === 'steady'
        ? 'Your income shifts across quarters, so a once-a-year number goes out of date by summer. Steady Cashflow adjusts with you automatically.'
        : 'Your numbers are steady, so a documented salary refreshed each quarter is all you need. No point paying for more.';
  const vet = {
    need: `On about ${money(p.revenue)} of revenue${where}, you're losing about ${money(p.annualSavings)} a year in extra payroll tax. Your plan: ${t.name}, plus the Corporate Minutes & Accountable Plan packet that comes with it.`,
    howToUse: [
      `Today: set your W-2 salary to ${salary} in Gusto or ADP (about 5 minutes; we show you where).`,
      tier === 'solo' ? 'Every quarter: refresh your Audit Shield report with your latest profit.' : 'Every 90 days: confirm your profit when KAST texts you. One tap.',
      'On the 1st of each month: pay yourself back for your home office and phone, tax-free.',
    ],
    benefits: `You keep about ${money(monthly)} more every month, your house and savings sit behind proper corporate minutes, and Sunday nights stop being about the IRS.`,
    whyFits,
    bookNow: tier === 'vip' ? 'Let\'s get your CPA matched and your 30-minute setup call booked now.' : 'Let\'s lock in your first Audit Shield today, then book your payroll setup.',
  };
  const extra = addons.length ? ` Add ${addons.map((a) => addonById(a)!.title).join(' and ')} when you're ready.` : '';
  const prescription = `You're leaving about ${money(p.annualSavings)} a year on the table. ${whyFits} Your prescription: ${t.name} (${money(t.annual)}/yr).${extra}`;

  const low = OWNER_ANCHOR.reduce((s, a) => s + a.low, 0);
  const high = OWNER_ANCHOR.reduce((s, a) => s + a.high, 0);
  const anchor = {
    items: OWNER_ANCHOR.map((a) => ({ label: a.label, range: `${money(a.low)}–${money(a.high)}` })),
    total: `${money(low)}–${money(high)} a year`,
    rescue: `If you don't need a firm billing you by the hour, and all you care about is keeping that ${money(p.annualSavings)}, having a paper trail the IRS respects and knowing your paycheck is right, you don't need to spend ${money(low)}+.`,
    offer: `${t.name} gives you the documented salary, the Audit Shield and ${money(bonusValue(t))} in kits for ${money(t.annual)} a year.`,
  };

  const line = (id: Tier) => {
    const x = tierById(id)!;
    return `${money(x.annual)}/yr with ${money(bonusValue(x))} in bonuses free.`;
  };
  const optionA: Option = tier === 'vip' ? { tier: 'steady', label: 'Run it yourself, watched', line: `${steady.name}: you run payroll with KAST's quarterly alerts. ${line('steady')}` } : { tier, label: 'Run it yourself', line: `${t.name}: ${line(tier)}` };
  const optionB: Option = tier === 'vip' ? { tier: 'vip', label: 'A CPA signs off for you', line: `${vip.name}: a state-licensed CPA reviews your numbers 4 times a year and countersigns your Audit Shield. ${line('vip')}`, recommended: true } : { tier: 'vip', label: 'A CPA signs off for you', line: `${vip.name}: a verified CPA reviews your numbers 4 times a year. ${line('vip')} Includes the $500 filing voucher.` };
  if (tier !== 'vip') optionA.recommended = true;
  const recommendation = tier === 'vip' ? `For owners at your profit level we recommend Option B, so a licensed CPA is on your side.` : `For owners with numbers like yours we recommend Option A. Choose B if you'd rather a CPA check everything.`;

  // Downsell trades: never cut the price of the same thing.
  const smaller: Tier | null = tier === 'vip' ? 'steady' : tier === 'steady' ? 'solo' : null;
  let scope: Prescription['downsell']['scope'] = null;
  if (smaller) {
    const s = tierById(smaller)!;
    const lostBonuses = BONUSES.filter((b) => b.role === 'owner' && tierById(b.minTier)!.rank > s.rank && tierById(b.minTier)!.rank <= t.rank);
    const loses = [
      ...(tier === 'steady' ? ['Live drift alerts (you\'d track mid-year income changes yourself)', 'Eligibility for the 60-day "Win your VIP" rollover'] : ['Your matched, state-licensed CPA and 4 quarterly reviews', 'The 24-hour IRS Envelope Panic Button']),
      ...lostBonuses.map((b) => `${b.title} (${money(b.value)})`),
    ];
    scope = { tier: smaller, title: `Start with ${s.name} at ${money(s.annual)}/yr`, keeps: s.buy, loses, lostValue: lostBonuses.reduce((x, b) => x + b.value, 0) };
  }
  const trial = {
    title: `Use ${steady.name} free for ${TRIAL.days} days`,
    body: `If cash is tight because the IRS or messy taxes hit you hard, money shouldn't stop you fixing it. Put a card on file to reserve your spot; this is how we've always done it, so we only work with owners who follow through.`,
    terms: [
      `Download your Audit Shield and set your new salary in payroll within ${TRIAL.setupDays} days`,
      'Leave an honest review and share one public post about your result',
      `Bring ${TRIAL.referrals} business friends who join with your gift passes`,
    ],
    fee: TRIAL.fee,
  };
  return { unsell, prescription, vet, anchor, tier, addons, optionA, optionB, recommendation, downsell: { trial, scope } };
}
