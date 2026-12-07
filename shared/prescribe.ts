/**
 * Menu upsell for the free calculator: unsell what they don't need,
 * prescribe what they do (from their own numbers), then offer an A-or-B
 * choice instead of a yes/no. Deterministic: no AI involved.
 */
import { addonById, tierById, bonusValue, type Tier } from './catalog.js';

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
}

export interface Prescription {
  unsell: string[];
  prescription: string;
  tier: Tier;
  addons: string[];
  optionA: { tier: Tier; label: string; line: string };
  optionB: { tier: Tier; label: string; line: string };
}

const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

export function prescribe(p: PrescribeInput): Prescription {
  const unsell: string[] = [];
  const solo = tierById('solo')!;
  const steady = tierById('steady')!;
  const vip = tierById('vip')!;
  const moving = p.volatile || p.revenue > 150_000;
  const handsOff = p.profit > 250_000 || p.booksBehind || p.priorIrsNotice;

  if (p.profit < 120_000) unsell.push(`You do NOT need the ${money(addonById('solo401k')!.price)} Solo 401(k) shelter yet. At your profit, a retirement plan wouldn't shelter enough to pay for itself.`);
  if (p.kids === 0) unsell.push(`You do NOT need the ${money(addonById('hire-kids')!.price)} family payroll kit. It only helps owners with children aged 7–17.`);
  if (moving) unsell.push(`You do NOT want a static ${money(solo.annual)} quarterly report. Your income moves too fast, and a once-a-quarter PDF goes stale before summer.`);
  else if (!handsOff) unsell.push(`You do NOT need a CPA on call yet. Your numbers are steady enough to run on software.`);

  const tier: Tier = handsOff ? 'vip' : moving ? 'steady' : 'solo';
  const addons: string[] = [];
  if (p.kids > 0) addons.push('hire-kids');
  if (p.profit > 120_000) addons.push('solo401k');
  if (p.booksBehind) addons.push('clean-books');
  if ((p.entities ?? 1) > 1) addons.push('extra-entity');

  const t = tierById(tier)!;
  const why =
    tier === 'vip'
      ? p.booksBehind
        ? 'Your books are behind and the return is due March 15, so you need a licensed CPA doing the work, not another spreadsheet.'
        : p.priorIrsNotice
          ? 'You\'ve had an IRS letter before, so you want a licensed CPA who answers the next one within 24 hours.'
          : 'At your profit, one mistake costs more than a year of help, so you want a licensed CPA signing off.'
      : tier === 'steady'
        ? 'Your income shifts across quarters, so you need KAST watching your payroll ratio automatically.'
        : 'Your numbers are steady, so a documented salary refreshed each quarter is all you need.';
  const extra = addons.length ? ` Add ${addons.map((a) => addonById(a)!.title).join(' and ')} when you're ready.` : '';
  const prescription = `You're leaving about ${money(p.annualSavings)} a year on the table. ${why} Your prescription: ${t.name} (${money(t.annual)}/yr).${extra}`;

  const line = (id: Tier) => {
    const x = tierById(id)!;
    return `${money(x.annual)}/yr with ${money(bonusValue(x))} in bonuses included free.`;
  };
  const optionA = tier === 'vip' ? { tier: 'vip' as Tier, label: 'Done-for-you VIP', line: `Let a verified CPA handle it: ${vip.name}, ${line('vip')}` } : { tier, label: 'Fastest & most popular', line: `Lock in ${t.name} today: ${line(tier)}` };
  const optionB = tier === 'vip' ? { tier: 'steady' as Tier, label: 'Do it yourself, watched', line: `${steady.name}: ${line('steady')}` } : { tier: 'vip' as Tier, label: 'Done-for-you VIP', line: `Let a verified CPA handle everything: ${vip.name}, ${line('vip')} Plus the $500 filing voucher.` };
  return { unsell, prescription, tier, addons, optionA, optionB };
}
