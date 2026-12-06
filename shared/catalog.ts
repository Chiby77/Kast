/**
 * KAST offer catalog: tiers, bonuses, add-ons, entitlements and upgrade
 * triggers. Single source of truth for the server (what is unlocked) and the
 * client (what is shown). The server re-checks every entitlement.
 */

export type Role = 'owner' | 'cpa';
export type Billing = 'monthly' | 'annual';

export type OwnerTier = 'solo' | 'steady' | 'vip';
export type CpaTier = 'scale' | 'signature' | 'partner';
export type Tier = OwnerTier | CpaTier;

export interface TierSpec {
  id: Tier;
  role: Role;
  rank: number;
  name: string;
  tagline: string;
  badge?: string;
  monthly: number;
  annual: number;
  valueAnchor: number;
  /** The problem this tier fixes, and the next one it naturally creates. */
  fixes: string;
  nextProblem: string;
  highlights: string[];
  pdfPerYear: number | null; // null = unlimited
  seats: number | null; // CPA client seats, null = unlimited
  features: Feature[];
}

export type Feature =
  | 'calculator'
  | 'reports'
  | 'playbooks'
  | 'quarterly'
  | 'drift'
  | 'whatif'
  | 'sixcans'
  | 'ledger'
  | 'cpaMatch'
  | 'reviews'
  | 'countersign'
  | 'clients'
  | 'whiteLabel'
  | 'brandStudio'
  | 'offerAgent'
  | 'leadRouting';

export const TIERS: TierSpec[] = [
  {
    id: 'solo',
    role: 'owner',
    rank: 1,
    name: 'Solo Paycheck',
    tagline: 'The salary you can stop second-guessing.',
    monthly: 79,
    annual: 697,
    valueAnchor: 2450,
    fixes: 'For the owner who picked a salary because it felt about right. You get a number with the reasons written down, refreshed every quarter.',
    nextProblem: 'Income moves mid-year and a quarterly snapshot goes stale.',
    highlights: ['Role-based pay split with BLS wage benchmarks', '4 Audit Shield reports a year (one per quarter)', 'Payroll setup video + Accountable Plan kit'],
    pdfPerYear: 4,
    seats: null,
    features: ['calculator', 'reports', 'playbooks'],
  },
  {
    id: 'steady',
    role: 'owner',
    rank: 2,
    name: 'Steady Cashflow',
    tagline: 'Watched all year, so you don\'t have to.',
    badge: 'Most popular',
    monthly: 129,
    annual: 1197,
    valueAnchor: 5200,
    fixes: 'For the year that won\'t sit still. When a big month or a quiet one pulls your split out of line, KAST tells you before anyone else has to.',
    nextProblem: 'You know what to change, but you want a licensed CPA to sign off and handle it.',
    highlights: ['Unlimited Audit Shield reports', 'Drift alerts + quarterly paycheck & tax pacing', 'What-if simulator and Six Cans savings plan'],
    pdfPerYear: null,
    seats: null,
    features: ['calculator', 'reports', 'playbooks', 'quarterly', 'drift', 'whatif', 'sixcans', 'ledger'],
  },
  {
    id: 'vip',
    role: 'owner',
    rank: 3,
    name: 'Own Your Time',
    tagline: 'A CPA in your corner. Your evenings back.',
    badge: 'VIP',
    monthly: 219,
    annual: 1997,
    valueAnchor: 8900,
    fixes: 'For the owner who wants to stop being the one who checks. A matched, state-licensed CPA reviews four times a year, signs the file and picks up the phone.',
    nextProblem: 'Savings pile up and you want to shelter them, protect them, and get the return filed.',
    highlights: ['Matched state-licensed CPA within 48 hours', '4 quarterly reviews + CPA-countersigned Audit Shield', '$500 off your Form 1120-S filing (annual plan)'],
    pdfPerYear: null,
    seats: null,
    features: ['calculator', 'reports', 'playbooks', 'quarterly', 'drift', 'whatif', 'sixcans', 'ledger', 'cpaMatch', 'reviews', 'countersign'],
  },
  {
    id: 'scale',
    role: 'cpa',
    rank: 1,
    name: 'Practice Scale',
    tagline: 'The two-hour comp study, done before lunch.',
    monthly: 249,
    annual: 2400,
    valueAnchor: 7200,
    fixes: 'For the firm answering "what should I pay myself?" for free. Hand it to a junior and get a branded study in eight minutes.',
    nextProblem: 'You hit 25 clients and want help packaging and selling the advisory.',
    highlights: ['25 client seats', 'White-label Audit Shield reports', 'Junior-staff SOP + retainer pitch deck'],
    pdfPerYear: null,
    seats: 25,
    features: ['clients', 'reports', 'whiteLabel', 'playbooks'],
  },
  {
    id: 'signature',
    role: 'cpa',
    rank: 2,
    name: 'Signature Advisory',
    tagline: 'Turn the study into a yes.',
    badge: 'Most popular',
    monthly: 529,
    annual: 4997,
    valueAnchor: 16500,
    fixes: 'For the partner who knows advisory is the margin but hates selling it. Proposals written from the client\'s own numbers, in your brand.',
    nextProblem: 'Your existing book is converted — now you want new S-Corp clients sent to you.',
    highlights: ['75 client seats + Firm Brand Studio', 'Offer & Bonus Agent writes proposals from client data', '5-day client reactivation email engine (annual plan)'],
    pdfPerYear: null,
    seats: 75,
    features: ['clients', 'reports', 'whiteLabel', 'playbooks', 'brandStudio', 'offerAgent'],
  },
  {
    id: 'partner',
    role: 'cpa',
    rank: 3,
    name: 'Advisory Partner',
    tagline: 'Clients who arrive already convinced.',
    badge: 'Recommended',
    monthly: 1049,
    annual: 9997,
    valueAnchor: 32000,
    fixes: 'For the firm that has converted its book and wants the next ten owners to find it. Paying VIP clients in your states, routed to you.',
    nextProblem: 'Growth outpaces your pricing and partner capacity.',
    highlights: ['Unlimited client seats', 'Priority VIP marketplace lead routing', '2 pre-qualified VIP leads (annual plan)'],
    pdfPerYear: null,
    seats: null,
    features: ['clients', 'reports', 'whiteLabel', 'playbooks', 'brandStudio', 'offerAgent', 'leadRouting'],
  },
];

export const tierById = (id?: string | null) => TIERS.find((t) => t.id === id) ?? null;
export const tiersForRole = (role: Role) => TIERS.filter((t) => t.role === role);
export const priceFor = (t: TierSpec, billing: Billing) => (billing === 'annual' ? t.annual : t.monthly);
export const annualSaving = (t: TierSpec) => t.monthly * 12 - t.annual;

/* ------------------------------------------------------------------ */
/* Bonuses                                                             */
/* ------------------------------------------------------------------ */

export interface Bonus {
  id: string;
  role: Role;
  order: number;
  title: string;
  value: number;
  fear: string;
  format: 'video' | 'document' | 'tool' | 'voucher' | 'credit' | 'deck' | 'email-kit';
  minTier: Tier;
  annualOnly: boolean;
  /** Built in code (true) or a link the admin pastes in the Bonus Manager. */
  inApp: boolean;
}

export const BONUSES: Bonus[] = [
  { id: 'payroll-video', role: 'owner', order: 1, title: 'Gusto / ADP 10-minute payroll setup video', value: 297, fear: '"I\'m not a tech person — what if I enter the numbers wrong?"', format: 'video', minTier: 'solo', annualOnly: false, inApp: false },
  { id: 'accountable-plan', role: 'owner', order: 2, title: 'Accountable Plan & Corporate Minutes kit', value: 497, fear: '"What if the IRS says I didn\'t keep the right company paperwork?"', format: 'document', minTier: 'solo', annualOnly: false, inApp: false },
  { id: 'augusta', role: 'owner', order: 3, title: '14-day Augusta Rule calculator + board resolution', value: 397, fear: '"Will this actually save me enough to be worth it?"', format: 'tool', minTier: 'steady', annualOnly: true, inApp: true },
  { id: 'irs-notice', role: 'owner', order: 4, title: 'IRS notice decoded cheat sheet', value: 297, fear: '"What if a scary letter from the IRS shows up?"', format: 'document', minTier: 'steady', annualOnly: true, inApp: false },
  { id: 'filing-voucher', role: 'owner', order: 5, title: '$500 Form 1120-S filing voucher', value: 500, fear: '"Will I still pay full price to get my return filed?"', format: 'voucher', minTier: 'vip', annualOnly: true, inApp: true },

  { id: 'staff-sop', role: 'cpa', order: 1, title: '8-minute junior bookkeeper delegation SOP', value: 797, fear: '"I don\'t have time to run these reports myself."', format: 'document', minTier: 'scale', annualOnly: false, inApp: false },
  { id: 'pitch-deck', role: 'cpa', order: 2, title: 'White-label $2,500 retainer pitch deck', value: 997, fear: '"How do I explain why clients should pay for this?"', format: 'deck', minTier: 'scale', annualOnly: false, inApp: false },
  { id: 'reactivation', role: 'cpa', order: 3, title: '5-day client reactivation engine (soap opera + 12 Seinfeld emails)', value: 2500, fear: '"What if nobody buys the advisory service?"', format: 'email-kit', minTier: 'signature', annualOnly: true, inApp: false },
  { id: 'vip-leads', role: 'cpa', order: 4, title: '2 pre-qualified VIP S-Corp leads', value: 2000, fear: '"What if I don\'t make my money back?"', format: 'credit', minTier: 'partner', annualOnly: true, inApp: true },
];

export const bonusById = (id: string) => BONUSES.find((b) => b.id === id);

/* ------------------------------------------------------------------ */
/* Add-ons                                                             */
/* ------------------------------------------------------------------ */

export interface AddOn {
  id: string;
  role: Role;
  title: string;
  price: number;
  cadence: 'year' | 'month' | 'one-time';
  problem: string;
  delivery: string;
  trigger: string;
  /** Delivered by partner CPAs through the 80/20 marketplace split. */
  marketplace: boolean;
  phase: 'now' | 'later';
}

export const ADDONS: AddOn[] = [
  { id: 'solo401k', role: 'owner', title: 'Solo 401(k) profit shelter', price: 1497, cadence: 'year', problem: 'Extra profit is being taxed at your top rate.', delivery: 'Contribution calculator, plan adoption resolution, and a partner custodian to open the account.', trigger: 'Shown when profit passes $120,000.', marketplace: false, phase: 'now' },
  { id: 'audit-defense', role: 'owner', title: 'IRS audit defense retainer', price: 997, cadence: 'year', problem: 'An IRS letter would mean $300–$500/hr in professional fees.', delivery: 'Your matched CPA handles IRS notices about the covered year. Upload a notice in the app and they take it from there.', trigger: 'Shown at month 6, or sooner if salary is under 40% of profit or you had a prior IRS notice.', marketplace: true, phase: 'now' },
  { id: 'filing', role: 'owner', title: 'Done-for-you Form 1120-S + clean books', price: 2400, cadence: 'year', problem: 'Year-end books aren\'t reconciled and the return is due March 15.', delivery: 'Your matched CPA reconciles the year and e-files the 1120-S and K-1. Track every stage in the app.', trigger: 'Shown November 1 – February 15, or when books are behind.', marketplace: true, phase: 'now' },
  { id: 'bookkeeping', role: 'owner', title: 'Monthly bookkeeping', price: 297, cadence: 'month', problem: 'Receipts and categorising eat your evenings.', delivery: 'Your matched CPA\'s team closes your books by the 10th of each month and syncs profit back into KAST.', trigger: 'Offered after your CPA kickoff call.', marketplace: true, phase: 'now' },
  { id: 'vip-verification', role: 'cpa', title: 'Done-for-you verification & roster import', price: 1497, cadence: 'one-time', problem: 'Setup is the bottleneck between buying and billing.', delivery: 'Our team imports your client CSV and activates your Verified badge within 48 hours.', trigger: 'Offered right after checkout.', marketplace: false, phase: 'now' },
  { id: 'lead-pass', role: 'cpa', title: 'Monthly VIP lead pass', price: 497, cadence: 'month', problem: 'You want predictable new S-Corp clients each month.', delivery: 'Priority routing for matched VIP owners in your licensed states.', trigger: 'Offered to Advisory Partner firms.', marketplace: false, phase: 'now' },
  { id: 'mastermind', role: 'cpa', title: 'CPA offer mastermind', price: 15000, cadence: 'year', problem: 'Retainers are underpriced and partners work 60-hour weeks.', delivery: 'Weekly offer teardowns and sales coaching on live calls.', trigger: 'Offered 90 days in, after 15+ reports.', marketplace: false, phase: 'now' },
];

export const MARKETPLACE_SPLIT = { cpa: 0.8, kast: 0.2 } as const;
export const VIP_FILING_DISCOUNT = 500;

/* ------------------------------------------------------------------ */
/* Entitlements                                                        */
/* ------------------------------------------------------------------ */

export interface Entitlement {
  role: Role | null;
  tier: Tier | null;
  billing: Billing | null;
  status: 'active' | 'none' | 'canceled';
  addons: string[];
  /** Extra bonus unlocks (e.g. referral guest pass). */
  grantedBonuses: string[];
}

export const EMPTY_ENTITLEMENT: Entitlement = { role: null, tier: null, billing: null, status: 'none', addons: [], grantedBonuses: [] };

export function isActive(e: Entitlement | null | undefined): e is Entitlement & { tier: Tier } {
  return !!e && e.status === 'active' && !!e.tier;
}

export function hasFeature(e: Entitlement | null | undefined, f: Feature): boolean {
  if (!isActive(e)) return false;
  return tierById(e.tier)?.features.includes(f) ?? false;
}

export function bonusUnlocked(e: Entitlement | null | undefined, b: Bonus): boolean {
  if (!e) return false;
  if (e.grantedBonuses?.includes(b.id)) return true;
  if (!isActive(e)) return false;
  const tier = tierById(e.tier);
  const min = tierById(b.minTier);
  if (!tier || !min || tier.role !== b.role) return false;
  if (tier.rank < min.rank) return false;
  if (b.annualOnly && e.billing !== 'annual') return false;
  return true;
}

export function bonusLockReason(e: Entitlement | null | undefined, b: Bonus): string | null {
  if (bonusUnlocked(e, b)) return null;
  const min = tierById(b.minTier)!;
  if (!isActive(e) || (tierById(e.tier)?.rank ?? 0) < min.rank) return `Included with ${min.name}${b.annualOnly ? ' (annual)' : ''}`;
  if (b.annualOnly && e.billing !== 'annual') return 'Included when you switch to annual billing';
  return 'Locked';
}

export function entitledBonusIds(e: Entitlement | null | undefined): string[] {
  return BONUSES.filter((b) => bonusUnlocked(e, b)).map((b) => b.id);
}

export function pdfAllowance(e: Entitlement | null | undefined): number | null {
  if (!isActive(e)) return 0;
  return tierById(e.tier)?.pdfPerYear ?? null;
}

export function seatLimit(e: Entitlement | null | undefined): number | null {
  if (!isActive(e)) return 0;
  return tierById(e.tier)?.seats ?? null;
}

export function nextTier(tier: Tier | null | undefined): TierSpec | null {
  const t = tierById(tier);
  if (!t) return null;
  return TIERS.find((x) => x.role === t.role && x.rank === t.rank + 1) ?? null;
}

/** Price difference to move up, on the same billing cycle. */
export function upgradeDifference(from: Tier, to: Tier, billing: Billing): number {
  const a = tierById(from);
  const b = tierById(to);
  if (!a || !b || a.role !== b.role || b.rank <= a.rank) return b ? priceFor(b, billing) : 0;
  return priceFor(b, billing) - priceFor(a, billing);
}

/* ------------------------------------------------------------------ */
/* Upgrade triggers                                                    */
/* ------------------------------------------------------------------ */

export interface TriggerContext {
  entitlement: Entitlement;
  pdfsThisYear: number;
  revenueChangePct: number; // vs baseline quarter
  annualSavings: number;
  driftAlertsLast30d: number;
  profit: number;
  salary: number;
  priorIrsNotice: boolean;
  booksBehind: boolean;
  monthsActive: number;
  today: Date;
  cpaKickoffDone: boolean;
  seatsUsed: number;
  closedWon: number;
  reportsGenerated: number;
  daysActive: number;
}

export interface TriggerPrompt {
  id: string;
  kind: 'upgrade' | 'addon';
  target: string; // tier or add-on id
  headline: string;
  body: string;
  cta: string;
  priority: number;
}

function inFilingSeason(d: Date) {
  const m = d.getMonth(); // 0-based
  const day = d.getDate();
  return m === 10 || m === 11 || m === 0 || (m === 1 && day <= 15);
}

export function evaluateTriggers(c: TriggerContext): TriggerPrompt[] {
  const out: TriggerPrompt[] = [];
  const e = c.entitlement;
  if (!isActive(e)) return out;
  const billing = e.billing ?? 'annual';
  const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

  if (e.tier === 'solo' && (c.pdfsThisYear >= 2 || Math.abs(c.revenueChangePct) > 15)) {
    const moved = Math.abs(c.revenueChangePct) > 15;
    out.push({
      id: 'solo-to-steady',
      kind: 'upgrade',
      target: 'steady',
      headline: moved ? `Your income moved ${Math.abs(Math.round(c.revenueChangePct))}% — your last report no longer reflects it.` : 'Your report is a snapshot of one day.',
      body: 'Steady Cashflow watches your split all year and tells you before a big month throws it off.',
      cta: `Upgrade for ${money(upgradeDifference('solo', 'steady', billing))} more`,
      priority: 90,
    });
  }
  if (e.tier === 'steady' && (c.annualSavings >= 5000 || c.driftAlertsLast30d >= 2)) {
    out.push({
      id: 'steady-to-vip',
      kind: 'upgrade',
      target: 'vip',
      headline: c.annualSavings >= 5000 ? `You're keeping ${money(c.annualSavings)} a year. Want a CPA to sign off on it?` : 'Your split drifted twice this month.',
      body: 'Own Your Time matches you with a state-licensed S-Corp CPA for four quarterly reviews and a countersigned Audit Shield.',
      cta: `Upgrade for ${money(upgradeDifference('steady', 'vip', billing))} more`,
      priority: 85,
    });
  }
  if (e.role === 'owner') {
    const has = (id: string) => e.addons.includes(id);
    // Defense, filing and bookkeeping are delivered by a matched CPA, so they're offered on Own Your Time only.
    const vip = e.tier === 'vip';
    if (!has('solo401k') && c.profit > 120_000)
      out.push({ id: 'addon-401k', kind: 'addon', target: 'solo401k', headline: 'Profit is high enough to shelter a real amount.', body: 'A Solo 401(k) can take up to $72,000 a year before tax, based on your W-2 salary.', cta: 'See what you could shelter', priority: 60 });
    if (vip && !has('audit-defense') && (c.monthsActive >= 6 || (c.profit > 0 && c.salary / c.profit < 0.4) || c.priorIrsNotice))
      out.push({ id: 'addon-defense', kind: 'addon', target: 'audit-defense', headline: 'Put a professional between you and any IRS letter.', body: 'If a notice arrives about the covered year, your matched CPA handles it.', cta: 'Add audit defense', priority: c.priorIrsNotice ? 70 : 50 });
    if (vip && !has('filing') && (inFilingSeason(c.today) || c.booksBehind))
      out.push({ id: 'addon-filing', kind: 'addon', target: 'filing', headline: 'Form 1120-S is due March 15.', body: e.tier === 'vip' && billing === 'annual' ? 'Your $500 VIP voucher applies automatically.' : 'Your matched CPA reconciles the books and files for you.', cta: 'Get it filed', priority: 65 });
    if (vip && !has('bookkeeping') && c.cpaKickoffDone)
      out.push({ id: 'addon-books', kind: 'addon', target: 'bookkeeping', headline: 'Hand off the monthly books.', body: 'Your CPA\'s team closes the month by the 10th and syncs profit back here.', cta: 'Add monthly bookkeeping', priority: 40 });
  }
  if (e.tier === 'scale' && c.seatsUsed >= 25)
    out.push({ id: 'scale-to-signature', kind: 'upgrade', target: 'signature', headline: 'All 25 client seats are in use.', body: 'Signature Advisory adds 50 seats, the Brand Studio and the Offer & Bonus Agent.', cta: `Upgrade for ${money(upgradeDifference('scale', 'signature', billing))} more`, priority: 95 });
  if (e.tier === 'signature' && c.closedWon >= 3)
    out.push({ id: 'signature-to-partner', kind: 'upgrade', target: 'partner', headline: `${c.closedWon} clients said yes. Time to get new ones sent to you.`, body: 'Advisory Partner removes seat caps and routes matched VIP owners in your states to your firm.', cta: `Upgrade for ${money(upgradeDifference('signature', 'partner', billing))} more`, priority: 85 });
  if (e.role === 'cpa' && !e.addons.includes('mastermind') && c.daysActive >= 90 && c.reportsGenerated >= 15)
    out.push({ id: 'addon-mastermind', kind: 'addon', target: 'mastermind', headline: 'You\'ve run 15+ comp studies. Price them like advisory.', body: 'Weekly offer teardowns to package $6k–$10k retainers.', cta: 'Learn about the mastermind', priority: 40 });
  return out.sort((a, b) => b.priority - a.priority);
}

/* ------------------------------------------------------------------ */
/* Win Your Money Back (60-day rollover challenge)                     */
/* ------------------------------------------------------------------ */

export const CHALLENGE = {
  days: 60,
  referralsNeeded: 2,
  eligibleTier: 'steady' as Tier,
  rolloverTarget: 'vip' as Tier,
  friendDiscount: 100,
  friendBonus: 'augusta',
};

export interface ChallengeState {
  eligible: boolean;
  daysLeft: number;
  steps: Array<{ id: string; label: string; done: boolean }>;
  complete: boolean;
  credit: number;
  upgradeCost: number;
}

export function evaluateChallenge(p: {
  entitlement: Entitlement;
  startedAt: string | null;
  onboarded: boolean;
  reportGenerated: boolean;
  ledgerConnected: boolean;
  paidReferrals: number;
  today: Date;
}): ChallengeState {
  const e = p.entitlement;
  const eligible = isActive(e) && e.tier === CHALLENGE.eligibleTier && e.billing === 'annual' && !!p.startedAt;
  const start = p.startedAt ? new Date(p.startedAt) : p.today;
  const daysLeft = Math.max(0, CHALLENGE.days - Math.floor((p.today.getTime() - start.getTime()) / 86_400_000));
  const steps = [
    { id: 'setup', label: 'Finish setup and download your first Audit Shield', done: p.onboarded && p.reportGenerated },
    { id: 'ledger', label: 'Import your ledger so drift alerts can watch your split', done: p.ledgerConnected },
    { id: 'referrals', label: `Introduce ${CHALLENGE.referralsNeeded} S-Corp owners who join KAST (${Math.min(p.paidReferrals, CHALLENGE.referralsNeeded)}/${CHALLENGE.referralsNeeded})`, done: p.paidReferrals >= CHALLENGE.referralsNeeded },
  ];
  const vip = tierById('vip')!;
  const steady = tierById('steady')!;
  return {
    eligible,
    daysLeft,
    steps,
    complete: eligible && daysLeft > 0 && steps.every((s) => s.done),
    credit: steady.annual,
    upgradeCost: vip.annual - steady.annual,
  };
}

/* ------------------------------------------------------------------ */
/* Intake schemas                                                      */
/* ------------------------------------------------------------------ */

export interface OwnerIntake {
  entityStatus: 'active' | 'electing' | 'planning';
  registrationState: string;
  residenceState: string;
  industry: string;
  revenueBand: string;
  profitBand: string;
  payrollTool: string;
  booksTool: string;
  booksStatus: 'current' | 'behind' | 'shoebox';
  married: boolean;
  spouseInBusiness: boolean;
  spouseHasW2: boolean;
  kids7to17: number;
  bottleneck: string;
  priorIrsNotice: boolean;
  zeroSalaryBefore: boolean;
  dreamGoal: string;
  dreamAmount: number;
}

export interface CpaIntake {
  firmName: string;
  licenseNumber: string;
  credential: 'CPA' | 'EA';
  licensedStates: string[];
  returnsVolume: '<15' | '15-50' | '50-150' | '150+';
  niches: string[];
  techStack: string[];
  monthlyCapacity: number;
  dream: string;
  pledge: Record<PledgeKey, boolean>;
  signatureName: string;
}

export const PLEDGE_ITEMS = [
  { id: 'practitioner', title: 'Independent practitioner', body: 'Our firm holds an active CPA license or EA credential in good standing and carries professional liability (E&O) insurance. We are the preparer of record, not KAST.' },
  { id: 'voucher', title: 'Honor the $500 filing voucher', body: 'We take $500 off our published Form 1120-S fee when a matched KAST VIP member hires us to file.' },
  { id: 'reviews', title: 'Four quarterly reviews + countersignature', body: 'We deliver four 15–20 minute quarterly check-ins (live or recorded) and countersign the client\'s Audit Shield when we agree with it.' },
  { id: 'sla', title: '48-hour response', body: 'We reach out within 48 business hours of a match. If we don\'t, the lead moves to the next verified firm.' },
  { id: 'platform', title: 'Keep matched work on KAST', body: 'For 24 months, retainers, bookkeeping and filings sold to KAST-matched clients are billed through KAST: 80% to us, 20% platform fee.' },
  { id: 'defense', title: 'Audit defense representation', body: 'When a matched client buys audit defense, we represent them on IRS notices for the covered year without hourly billing, in exchange for a $500 annual retainer credit.' },
] as const;

export type PledgeKey = (typeof PLEDGE_ITEMS)[number]['id'];

export const REVENUE_BANDS = ['Under $100k', '$100k–$250k', '$250k–$500k', '$500k–$1M', '$1M+'];
export const PROFIT_BANDS = ['Under $75k', '$75k–$120k', '$120k–$250k', '$250k–$500k', '$500k+'];
export const PROFIT_BAND_MID: Record<string, number> = { 'Under $75k': 60_000, '$75k–$120k': 100_000, '$120k–$250k': 180_000, '$250k–$500k': 350_000, '$500k+': 600_000 };
export const REVENUE_BAND_MID: Record<string, number> = { 'Under $100k': 80_000, '$100k–$250k': 175_000, '$250k–$500k': 375_000, '$500k–$1M': 750_000, '$1M+': 1_250_000 };
export const TOOLS = ['Gusto', 'ADP', 'QuickBooks Online', 'Xero', 'Rippling', 'Spreadsheets', 'Nothing yet'];
export const CPA_TECH = ['QuickBooks Online', 'Xero', 'Gusto', 'ADP', 'UltraTax', 'Drake', 'Lacerte', 'ProConnect'];
export const BOTTLENECKS = ['Running payroll', 'Tracking receipts & expenses', 'Remembering quarterly estimated taxes', 'Fear of making an IRS mistake'];

export function validatePledge(i: Pick<CpaIntake, 'pledge' | 'signatureName' | 'licenseNumber'>): string[] {
  const errors: string[] = [];
  PLEDGE_ITEMS.forEach((p) => {
    if (!i.pledge?.[p.id]) errors.push(`Please confirm: ${p.title}`);
  });
  if (!i.signatureName || i.signatureName.trim().length < 3) errors.push('Type your full legal name to sign.');
  if (!i.licenseNumber || i.licenseNumber.trim().length < 3) errors.push('Enter your license or EA number.');
  return errors;
}
