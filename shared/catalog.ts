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
  /** The job the customer hires this plan for. */
  job: string;
  /** What they type into Google at 2am. */
  fear: string;
  /** The problem this tier fixes, and the next one it naturally creates. */
  fixes: string;
  nextProblem: string;
  /** "Buy X": the core thing they pay for. */
  buy: string[];
  /** Usage depth shown on the card. */
  usage: string;
  pdfPerYear: number | null; // null = unlimited
  seats: number | null; // CPA client seats, null = unlimited
  proposalsPerMonth: number | null; // AI proposals, null = unlimited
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
  | 'panicButton'
  | 'majorMove'
  | 'safeToSpend'
  | 'setupCall'
  | 'clients'
  | 'whiteLabel'
  | 'brandStudio'
  | 'scanner'
  | 'offerAgent'
  | 'leadRouting';

/**
 * Psychological "category king" price ladder. Every plan is priced against
 * the tax it saves (owners) or the advisory revenue it creates (CPA firms),
 * aiming for a 10x return, and never as the cheapest option.
 */
export const TIERS: TierSpec[] = [
  {
    id: 'solo',
    role: 'owner',
    rank: 1,
    name: 'Solo Paycheck',
    tagline: 'The salary you can stop second-guessing.',
    monthly: 89,
    annual: 797,
    job: 'Get compliant once a quarter',
    fear: '"Am I paying myself too little W-2 salary? S-Corp IRS audit risk"',
    fixes: 'For the owner who picked a salary because it felt about right. You get a number with the reasons written down, refreshed every quarter.',
    nextProblem: 'Income moves mid-year and a quarterly snapshot goes stale.',
    buy: ['4 Audit Shield reports a year (one per quarter)', 'BLS metro wage W-2 split calculator', '1 business entity'],
    usage: '4 Audit Shield PDFs a year',
    pdfPerYear: 4,
    seats: null,
    proposalsPerMonth: null,
    features: ['calculator', 'reports', 'playbooks'],
  },
  {
    id: 'steady',
    role: 'owner',
    rank: 2,
    name: 'Steady Cashflow',
    tagline: 'Watched all year, so you don\'t have to.',
    badge: 'Most popular',
    monthly: 159,
    annual: 1497,
    job: 'Automate and protect your savings all year',
    fear: '"My S-Corp income jumped this quarter — how much extra W-2 salary do I need?"',
    fixes: 'For the year that won\'t sit still. When a big month or a quiet one pulls your split out of line, KAST tells you before anyone else has to.',
    nextProblem: 'You know what to change, but you want a licensed CPA to sign off and handle it.',
    buy: ['Unlimited Audit Shield reports', 'Live drift alerts (checked in the background)', 'Quarterly paycheck recalculator + Six Cans allocator'],
    usage: 'Unlimited PDFs + live drift alerts',
    pdfPerYear: null,
    seats: null,
    proposalsPerMonth: null,
    features: ['calculator', 'reports', 'playbooks', 'quarterly', 'drift', 'whatif', 'sixcans', 'ledger'],
  },
  {
    id: 'vip',
    role: 'owner',
    rank: 3,
    name: 'Own Your Time',
    tagline: 'A CPA in your corner. Your evenings back.',
    badge: 'VIP',
    monthly: 249,
    annual: 2497,
    job: 'Hand the strategy to a verified CPA',
    fear: '"I just got an IRS letter — what do I do?" / "I\'m working 60 hours a week and falling behind on corporate taxes."',
    fixes: 'For the owner who wants to stop being the one who checks. A matched, state-licensed CPA reviews four times a year, signs the file and picks up the phone.',
    nextProblem: 'Savings pile up and you want to shelter them, protect them, and get the return filed.',
    buy: [
      'Verified, state-licensed CPA matched within 48 hours',
      '4 quarterly CPA strategy reviews + CPA-countersigned Audit Shield',
      'IRS Envelope Panic Button (24-hour notice triage)',
      '2 "major move" pre-purchase tax checks a year',
      'Safe-to-Spend family paycheck meter + white-glove setup call',
    ],
    usage: 'Unlimited PDFs + 4 live CPA reviews',
    pdfPerYear: null,
    seats: null,
    proposalsPerMonth: null,
    features: ['calculator', 'reports', 'playbooks', 'quarterly', 'drift', 'whatif', 'sixcans', 'ledger', 'cpaMatch', 'reviews', 'countersign', 'panicButton', 'majorMove', 'safeToSpend', 'setupCall'],
  },
  {
    id: 'scale',
    role: 'cpa',
    rank: 1,
    name: 'Practice Scale',
    tagline: 'The two-hour comp study, done before lunch.',
    monthly: 297,
    annual: 2997,
    job: 'Deliver reasonable-comp reports in 8 minutes',
    fear: '"How to calculate reasonable compensation fast without spending 3 hours per client"',
    fixes: 'For the firm answering "what should I pay myself?" for free. Hand it to a junior and get a branded study in eight minutes.',
    nextProblem: 'You hit 25 clients and want help packaging and selling the advisory.',
    buy: ['25 active S-Corp client seats', 'Deterministic BLS wage compensation engine', 'White-label Audit Shield reports'],
    usage: 'Up to 25 active clients',
    pdfPerYear: null,
    seats: 25,
    proposalsPerMonth: 0,
    features: ['clients', 'reports', 'whiteLabel', 'brandStudio', 'playbooks'],
  },
  {
    id: 'signature',
    role: 'cpa',
    rank: 2,
    name: 'Signature Advisory',
    tagline: 'Turn the study into a yes.',
    badge: 'Most popular',
    monthly: 597,
    annual: 5997,
    job: 'Convert tax clients into advisory retainers',
    fear: '"How to move tax-prep clients to monthly advisory retainers without sounding pushy"',
    fixes: 'For the partner who knows advisory is the margin but hates selling it. Proposals written from the client\'s own numbers, in your brand.',
    nextProblem: 'Your existing book is converted — now you want new S-Corp clients sent to you.',
    buy: ['75 active S-Corp client seats', 'KAST AI Offer & Bonus Agent (10 proposals a month)', 'Back-book revenue scanner'],
    usage: 'Up to 75 active clients',
    pdfPerYear: null,
    seats: 75,
    proposalsPerMonth: 10,
    features: ['clients', 'reports', 'whiteLabel', 'brandStudio', 'playbooks', 'scanner', 'offerAgent'],
  },
  {
    id: 'partner',
    role: 'cpa',
    rank: 3,
    name: 'Advisory Partner',
    tagline: 'Clients who arrive already convinced.',
    badge: 'VIP',
    monthly: 1197,
    annual: 11997,
    job: 'Scale with inbound VIP S-Corp leads',
    fear: '"How to get high-paying S-Corp advisory clients without cold calling or wasting money on ads"',
    fixes: 'For the firm that has converted its book and wants the next ten owners to find it. Paying VIP clients in your states, routed to you.',
    nextProblem: 'Growth outpaces your pricing and partner capacity.',
    buy: ['Unlimited client seats + unlimited AI proposals', 'Priority VIP marketplace lead routing in your states', '"No-ghosting" pre-qualified client dossiers'],
    usage: 'Unlimited clients',
    pdfPerYear: null,
    seats: null,
    proposalsPerMonth: null,
    features: ['clients', 'reports', 'whiteLabel', 'brandStudio', 'playbooks', 'scanner', 'offerAgent', 'leadRouting'],
  },
];

export const tierById = (id?: string | null) => TIERS.find((t) => t.id === id) ?? null;
export const tiersForRole = (role: Role) => TIERS.filter((t) => t.role === role);
export const priceFor = (t: TierSpec, billing: Billing) => (billing === 'annual' ? t.annual : t.monthly);
export const annualSaving = (t: TierSpec) => t.monthly * 12 - t.annual;

/* ------------------------------------------------------------------ */
/* Bonuses ("Get Y free")                                              */
/* ------------------------------------------------------------------ */

export interface Bonus {
  id: string;
  role: Role;
  order: number;
  title: string;
  /** Known market value: what a lawyer, CPA or agency charges for the same thing. */
  value: number;
  /** Why the buyer already knows that price. */
  marketPrice: string;
  /** The 2am fear or Google search it quiets. */
  fear: string;
  /** How they consume it on day one. */
  howToUse: string;
  format: 'generator' | 'walkthrough' | 'tool' | 'call' | 'voucher' | 'credit' | 'email-kit' | 'studio';
  /** Who delivers it. Software bonuses cost nothing to deliver; CPA ones are the partner CPA's door-opener. */
  deliveredBy: 'software' | 'cpa';
  minTier: Tier;
  annualOnly: boolean;
  /** Value split shown on the card, e.g. legal packet = veil protection + reimbursement policy. */
  parts?: Array<{ label: string; value: number }>;
}

export const BONUSES: Bonus[] = [
  {
    id: 'legal-packet', role: 'owner', order: 1, title: 'Corporate Minutes & Accountable Plan legal packet', value: 997,
    marketPrice: 'Business attorneys bill $300–$600 an hour, $750–$1,500 total, to draft S-Corp minutes and a reimbursement policy.',
    fear: '"How to deduct my home office and phone through my S-Corp legally"',
    howToUse: 'Type your company name and tick home office, phone and mileage. KAST builds a ready-to-sign PDF packet in about 10 seconds for your corporate binder.',
    format: 'generator', deliveredBy: 'software', minTier: 'solo', annualOnly: false,
    parts: [{ label: 'Corporate veil protection (annual minutes & resolutions)', value: 500 }, { label: 'Tax-free reimbursement compliance (Accountable Plan)', value: 497 }],
  },
  {
    id: 'payroll-blueprint', role: 'owner', order: 2, title: 'Gusto / ADP officer payroll setup blueprint', value: 300,
    marketPrice: 'Payroll specialists charge $250–$350 to configure S-Corp officer payroll so you don\'t double-pay payroll tax.',
    fear: '"I\'m not a tech person — what if I enter the numbers wrong?"',
    howToUse: 'Follow the 10-step walkthrough with your KAST salary already filled in, then print the one-page tax-code verification card.',
    format: 'walkthrough', deliveredBy: 'software', minTier: 'solo', annualOnly: false,
  },
  {
    id: 'augusta', role: 'owner', order: 3, title: '14-day Augusta Rule tax-free rent calculator + board resolution', value: 350,
    marketPrice: 'CPAs charge $350+ to document a Section 280A home-meeting rental.',
    fear: '"How do business owners pull money out of their company tax-free?"',
    howToUse: 'Enter a local venue\'s daily rate and your meeting days. KAST works out the tax-free rent and gives you a signed board resolution and meeting log PDF.',
    format: 'generator', deliveredBy: 'software', minTier: 'steady', annualOnly: true,
  },
  {
    id: 'cpa-review', role: 'owner', order: 4, title: '1-on-1 reasonable compensation review with a licensed CPA', value: 450,
    marketPrice: 'A private call with a licensed CPA costs $350–$500 an hour.',
    fear: '"Is my salary actually defensible if the IRS looks?"',
    howToUse: 'Book a 15–20 minute Zoom with your matched CPA. They review your Audit Shield and countersign it.',
    format: 'call', deliveredBy: 'cpa', minTier: 'vip', annualOnly: false,
  },
  {
    id: 'war-room', role: 'owner', order: 5, title: '"Year-end tax-drop war room" session', value: 450,
    marketPrice: 'Year-end planning with a senior CPA runs $450–$750 every November.',
    fear: '"How to lower my S-Corp tax bill before December 31"',
    howToUse: 'A 20-minute call with your CPA between November 1 and December 15 to lock in final W-2 bonuses, Augusta days and retirement contributions.',
    format: 'call', deliveredBy: 'cpa', minTier: 'vip', annualOnly: true,
  },
  {
    id: 'filing-voucher', role: 'owner', order: 6, title: '$500 Form 1120-S filing voucher', value: 500,
    marketPrice: 'Every S-Corp owner pays $1,500–$2,400 to file the corporate return each spring.',
    fear: '"Will I still pay full price to get my return filed?"',
    howToUse: 'Applied automatically when you add done-for-you filing with your matched CPA. Choose your CPA within 14 days of joining; use it by February 15.',
    format: 'voucher', deliveredBy: 'cpa', minTier: 'vip', annualOnly: true,
  },

  {
    id: 'white-label', role: 'cpa', order: 1, title: 'Firm-branded client portal & white-label Audit Shield engine', value: 750,
    marketPrice: 'Agencies charge $750–$1,500 to brand a client portal and report templates.',
    fear: '"Clients should see my firm, not some software company."',
    howToUse: 'Upload your logo and pick two colours once in the Brand Studio. Every report and portal page updates automatically.',
    format: 'studio', deliveredBy: 'software', minTier: 'scale', annualOnly: false,
  },
  {
    id: 'staff-sop', role: 'cpa', order: 2, title: '8-minute junior staff delegation system', value: 450,
    marketPrice: 'Practice-management coaches charge $400–$500 for a staff workflow SOP and training kit.',
    fear: '"I don\'t have time to run these reports myself."',
    howToUse: 'Hand the printable 5-step QuickBooks pull checklist (and the short training video) to a $25/hr bookkeeper.',
    format: 'walkthrough', deliveredBy: 'software', minTier: 'scale', annualOnly: false,
  },
  {
    id: 'backbook-scanner', role: 'cpa', order: 3, title: '25-client S-Corp back-book revenue scanner', value: 1250,
    marketPrice: 'Practice consultants charge $1,000–$2,000 to audit a client list for unbilled advisory work.',
    fear: '"How do I raise prices without losing clients?"',
    howToUse: 'Upload your client CSV. KAST ranks every S-Corp client by tax savings found and the retainer you could reasonably charge.',
    format: 'tool', deliveredBy: 'software', minTier: 'signature', annualOnly: false,
  },
  {
    id: 'ai-proposals', role: 'cpa', order: 4, title: 'AI client proposal & Zoom pitch script generator (first 10 clients)', value: 1000,
    marketPrice: 'B2B copywriters charge about $100 per custom advisory proposal.',
    fear: '"How do I pitch advisory without sounding pushy?"',
    howToUse: 'One click per client produces a three-option proposal in your brand plus a five-bullet call script, built from the client\'s own numbers.',
    format: 'tool', deliveredBy: 'software', minTier: 'signature', annualOnly: false,
  },
  {
    id: 'vip-leads', role: 'cpa', order: 5, title: '2 pre-qualified, paying VIP S-Corp client introductions', value: 2000,
    marketPrice: 'Lead agencies charge $750–$1,000+ per qualified S-Corp lead.',
    fear: '"What if I don\'t make my money back?"',
    howToUse: 'Two priority lead credits route paying VIP owners in your licensed states to your inbox, each with a verified financial dossier.',
    format: 'credit', deliveredBy: 'software', minTier: 'partner', annualOnly: true,
  },
  {
    id: 'upgrade-campaign', role: 'cpa', order: 6, title: 'Done-for-you 90-day existing client upgrade campaign', value: 1000,
    marketPrice: 'Marketing agencies charge $1,000–$2,500 for a multi-week reactivation campaign.',
    fear: '"How do I turn $600 tax-prep clients into $3,000 advisory clients?"',
    howToUse: 'Copy-paste a 5-day email sequence, a booking script and 12 weekly newsletter prompts. Send them from your own inbox.',
    format: 'email-kit', deliveredBy: 'software', minTier: 'partner', annualOnly: false,
  },
];

export const bonusById = (id: string) => BONUSES.find((b) => b.id === id);

/** Bonuses that come with a tier (any billing), and their combined known value. */
export function tierBonuses(t: TierSpec, billing: Billing = 'annual') {
  return BONUSES.filter((b) => b.role === t.role && tierById(b.minTier)!.rank <= t.rank && (!b.annualOnly || billing === 'annual'));
}
export const bonusValue = (t: TierSpec, billing: Billing = 'annual') => tierBonuses(t, billing).reduce((s, b) => s + b.value, 0);
/** "Total value": what you pay plus the free stack that comes with it. */
export const totalValue = (t: TierSpec, billing: Billing = 'annual') => t.annual + bonusValue(t, billing);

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
  /** What they type into Google at 2am. */
  search: string;
  delivery: string;
  trigger: string;
  /** Delivered by partner CPAs. Revenue split below. */
  marketplace: boolean;
  /** Firm share of each payment (0.8 = 80%), or a fixed dollar amount. */
  cpaShare?: number;
  phase: 'now' | 'later';
  /** Tiers that get this included at no charge. */
  includedIn?: Tier[];
  /** CPA lead credits added on purchase. */
  leadCredits?: number;
  /** Sign-up bonus for continuity add-ons. */
  signupBonus?: string;
  /** Price after the VIP filing voucher. */
  vipPrice?: number;
  /** What doing it the traditional way costs (real market ranges, shown before the price). */
  anchor?: string;
  /** Hidden until the customer has already had a win with KAST. */
  gate?: 'cpa-value';
  /** Continuity prepay: pay for `months`, get `free` extra months. */
  prepay?: Array<{ months: number; free: number }>;
  /** Extra lead credits granted once, on the first payment. */
  signupCredits?: number;
  /** Monthly alternative to an annual add-on. */
  monthlyAlt?: number;
}

export const ADDONS: AddOn[] = [
  { id: 'setup-call', role: 'owner', title: '30-minute white-glove Gusto / ADP setup call', price: 197, cadence: 'one-time', problem: 'You\'re staring at your payroll login, scared one wrong button will cost you.', search: '"How do I set up S-Corp officer payroll in Gusto?"', delivery: 'Answer 5 quick questions, pick a time, and we enter your KAST salary, officer tax settings and pay schedule with you on screen. 30 minutes, done.', anchor: 'A CPA or payroll consultant bills 2–3 hours to review and fix officer payroll settings: usually $300–$750, plus days of back-and-forth email.', trigger: 'Offered right after checkout.', marketplace: false, phase: 'now', includedIn: ['vip'] },
  { id: 'urgent-cpa', role: 'owner', title: '24-hour emergency CPA match', price: 397, cadence: 'one-time', problem: 'An IRS letter arrived and you don\'t have a CPA yet.', search: '"Got an IRS letter about my S-Corp, who do I call?"', delivery: 'We route your letter to a verified S-Corp CPA licensed in your state within 24 business hours. They tell you what it means and what to do next.', anchor: 'Finding a CPA who will take a new client mid-season usually means a week of calls and a $300–$500 first consultation.', trigger: 'Shown when you upload an IRS letter or told us about a past one.', marketplace: true, cpaShare: 0.8, phase: 'now', includedIn: ['vip'] },
  { id: 'hire-kids', role: 'owner', title: '"Hire Your Kids" tax-free family payroll kit', price: 497, cadence: 'year', problem: 'Income your children could earn at a 0% federal rate is being taxed at your top rate.', search: '"Can I legally pay my kids through my S-Corp tax-free?"', delivery: 'Three inputs per child produce an employment agreement, an IRS-ready job description and a monthly timesheet PDF.', trigger: 'Shown after your first win when you have children aged 7–17.', marketplace: false, phase: 'now' },
  { id: 'extra-entity', role: 'owner', title: 'Extra company (per additional EIN)', price: 497, cadence: 'year', problem: 'You run more than one company and each needs its own documented split.', search: '"Reasonable compensation with two S-Corps"', delivery: 'A second pay split, Audit Shield and legal packet for the extra company.', trigger: 'Shown when you run more than one company.', marketplace: false, phase: 'now' },
  { id: 'solo401k', role: 'owner', title: 'Solo 401(k) profit shelter', price: 1497, cadence: 'year', problem: 'Extra profit is being taxed at your top rate.', search: '"How to shelter $50k from taxes as an S-Corp owner"', delivery: 'Contribution slider, plan adoption board resolution, and a partner custodian to open the account.', trigger: 'Shown after your first win when profit passes $120,000.', marketplace: false, phase: 'now' },
  { id: 'audit-defense', role: 'owner', title: 'Zero-deductible IRS audit defense', price: 997, cadence: 'year', problem: 'An IRS letter would mean $300–$500 an hour in professional fees.', search: '"How much does an S-Corp IRS audit lawyer cost?"', delivery: 'Your matched CPA represents you on IRS notices about the covered year. Upload a notice and they take it from there.', anchor: 'Paying a CPA or tax attorney by the hour for an audit typically runs $300–$500 an hour, often $3,000–$10,000 in total.', trigger: 'Shown at month 6, or sooner if your salary is under 40% of profit.', marketplace: true, cpaShare: 500, phase: 'now' },
  { id: 'filing', role: 'owner', title: 'Done-for-you Form 1120-S + clean books', price: 2400, vipPrice: 1900, cadence: 'year', problem: 'Year-end books aren\'t reconciled and the return is due March 15.', search: '"Behind on S-Corp bookkeeping, Form 1120-S deadline"', delivery: 'Your matched CPA reconciles the year and e-files the 1120-S and K-1. Track every stage in the app.', anchor: 'Tax preparers average about $800 for the 1120-S alone, before any year-end clean-up of the books.', trigger: 'Shown November 1 – February 15, or when your books are behind.', marketplace: true, cpaShare: 0.8, phase: 'now' },
  { id: 'clean-books', role: 'owner', title: 'Shoebox-to-clean-books sprint', price: 797, cadence: 'one-time', problem: 'Your books are a shoebox and the numbers in KAST are guesses.', search: '"Catch up on a year of QuickBooks fast"', delivery: 'Your matched CPA\'s team reconciles the year so your Audit Shield runs on real numbers.', trigger: 'Shown when you tell us your books are behind.', marketplace: true, cpaShare: 0.8, phase: 'now' },
  { id: 'bookkeeping', role: 'owner', title: 'Hands-off monthly bookkeeping', price: 297, cadence: 'month', problem: 'Receipts and categorising eat your evenings.', search: '"I hate categorizing QuickBooks receipts every weekend"', delivery: 'Your matched CPA\'s team closes your books by the 10th of each month and syncs profit back into KAST. Every month you also get a tax-reserve & profit scorecard.', trigger: 'Shown in tax season, when books are behind, or after your CPA kickoff.', marketplace: true, cpaShare: 0.8, phase: 'now', signupBonus: 'Free prior-quarter catch-up & clean-up audit in week 1 ($797 value).', prepay: [{ months: 6, free: 1 }, { months: 12, free: 2 }] },

  { id: 'white-label-launch', role: 'cpa', title: '48-hour white-label & client list launch', price: 1497, cadence: 'one-time', problem: 'Setup is the bottleneck between buying and billing.', search: '"How long does it take to onboard a new practice tool?"', delivery: 'Upload your logo, pick your colour and drop in your client spreadsheet. We build your branded portal and import every client within 48 hours.', anchor: 'Having staff key in 50–75 clients and brand a portal takes 15–25 hours of billable time.', trigger: 'Offered right after checkout.', marketplace: false, phase: 'now' },
  { id: 'lead-pack-5', role: 'cpa', title: '"Jump the line" pack: 5 VIP S-Corp clients', price: 2997, cadence: 'one-time', problem: 'You want new S-Corp clients now, not when the queue reaches you.', search: '"Buy qualified S-Corp leads for my accounting firm"', delivery: '#1 priority routing in your state for 5 paying VIP owners ($150k+ revenue), with a no-ghosting replacement guarantee. Capped at 2 firms per state.', trigger: 'Shown once you\'ve closed 3 clients.', marketplace: false, phase: 'now', leadCredits: 5 },
  { id: 'lead-flow', role: 'cpa', title: 'Monthly VIP lead flow', price: 997, cadence: 'month', problem: 'You want new S-Corp clients arriving every month, not in bursts.', search: '"Steady flow of S-Corp advisory clients"', delivery: '1 pre-qualified VIP S-Corp owner matched to your firm every month, with a no-ghosting replacement guarantee. Cancel any time.', trigger: 'Shown once you\'ve closed 3 clients.', marketplace: false, phase: 'now', leadCredits: 1, signupCredits: 2, signupBonus: '2 pre-qualified VIP S-Corp clients routed to you in your first 14 days ($2,000 value), more than double your first month.', prepay: [{ months: 12, free: 2 }] },
  { id: 'deal-desk-workshop', role: 'cpa', title: '"Close your next 5 retainers" live workshop', price: 597, cadence: 'one-time', problem: 'Proposals go out, but clients stall at $3k+ retainers.', search: '"How to price S-Corp advisory retainers"', delivery: 'One 90-minute live group session: we review your real proposals from the Offer & Bonus Agent, role-play objections and hand you our closing checklist.', anchor: 'A practice-growth consultant charges $250–$500 an hour for the same proposal reviews.', trigger: 'Shown in months 3–6.', marketplace: false, phase: 'now' },
  { id: 'deal-desk-club', role: 'cpa', title: 'Live Deal-Desk Club', price: 297, cadence: 'month', problem: 'You\'re closing clients and want help pricing the next ten at $5k–$10k.', search: '"Accounting firm pricing coaching group"', delivery: 'Two group deal-desk calls a month where we review your live client quotes. Cancel any time.', trigger: 'Unlocks after you\'ve closed 3 clients or been with us 60 days.', marketplace: false, phase: 'now', gate: 'cpa-value', signupBonus: 'Free 1-on-1 proposal & pricing audit on day 1 ($1,000 value).', prepay: [{ months: 12, free: 2 }] },
  { id: 'firm-audit-defense', role: 'cpa', title: 'Zero-surprise IRS audit protection for all your clients', price: 1997, monthlyAlt: 247, cadence: 'year', problem: 'Clients ask "what if I get audited?" and you have no easy answer.', search: '"White-label audit defense for CPA firms"', delivery: 'Include $0 out-of-pocket audit defense under your firm\'s logo in every package you sell. If a covered client is audited over their KAST salary split, the defense pool covers representation, so you never send an awkward hourly bill.', trigger: 'Tax season.', marketplace: false, phase: 'later' },
  { id: 'bulk-1120s', role: 'cpa', title: '"Tax-season ready" one-click filing exports', price: 1497, monthlyAlt: 197, cadence: 'year', problem: 'Every spring someone re-types each client\'s salary, draws and reimbursements into tax software.', search: '"Bulk export reasonable compensation to tax software"', delivery: 'One clean file with every client\'s W-2 salary, owner draws and reimbursements, ready for UltraTax, Drake or ProConnect, plus extra logins for seasonal preparers.', trigger: 'Tax season.', marketplace: false, phase: 'later' },
];

/** Annual prepay framing: pay for 12 months, get 2 more free (14 months of access). */
export const PREPAY = { months: 12, free: 2 } as const;
export const prepayLine = (monthly: number) => `${PREPAY.months} months + ${PREPAY.free} months free (${PREPAY.months + PREPAY.free} months total, ${'$' + (monthly * PREPAY.free).toLocaleString('en-US')} value)`;

export const addonById = (id: string) => ADDONS.find((a) => a.id === id);
export const MARKETPLACE_SPLIT = { cpa: 0.8, kast: 0.2 } as const;
export const VIP_FILING_DISCOUNT = 500;

/** Firm share of a marketplace payment. */
export function cpaShareOf(a: AddOn, gross: number) {
  if (!a.marketplace) return 0;
  const share = a.cpaShare ?? MARKETPLACE_SPLIT.cpa;
  return share > 1 ? Math.min(gross, share) : Math.round(gross * share * 100) / 100;
}

export function addonIncluded(a: AddOn, tier: Tier | null | undefined) {
  return !!tier && !!a.includedIn?.includes(tier);
}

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
  kids?: number;
  entities?: number;
  /** Has the owner downloaded their first Audit Shield (their first win)? */
  firstValue?: boolean;
  /** Has a CPA match? */
  hasMatch?: boolean;
}

export interface TriggerPrompt {
  id: string;
  kind: 'upgrade' | 'addon';
  target: string; // tier or add-on id
  headline: string;
  body: string;
  cta: string;
  priority: number;
  /** Which moment in the customer journey this belongs to. */
  moment?: 'first-win' | 'halfway' | 'last-chance' | 'upgrade' | 'emergency';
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
  const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

  if (e.tier === 'solo' && (c.pdfsThisYear >= 2 || Math.abs(c.revenueChangePct) > 15)) {
    const moved = Math.abs(c.revenueChangePct) > 15;
    out.push({
      id: 'solo-to-steady',
      kind: 'upgrade',
      target: 'steady',
      headline: moved ? `Your income moved ${Math.abs(Math.round(c.revenueChangePct))}% — your last report no longer reflects it.` : 'Your report is a snapshot of one day.',
      body: 'Steady Cashflow watches your split all year and adds the Augusta Rule kit. Earn the rollover and you only pay the difference.',
      cta: 'See upgrade options',
      priority: 90,
    });
  }
  if (e.tier === 'steady' && (c.annualSavings >= 5000 || c.driftAlertsLast30d >= 2)) {
    out.push({
      id: 'steady-to-vip',
      kind: 'upgrade',
      target: 'vip',
      headline: c.annualSavings >= 5000 ? `You're keeping ${money(c.annualSavings)} a year. Want a CPA to sign off on it?` : 'Your split drifted twice this month.',
      body: 'Own Your Time matches you with a state-licensed S-Corp CPA, four quarterly reviews, a countersigned Audit Shield and the $500 filing voucher.',
      cta: 'See upgrade options',
      priority: 85,
    });
  }
  if (e.role === 'owner') {
    const has = (id: string) => e.addons.includes(id);
    // Defense, filing and bookkeeping are delivered by a matched CPA: VIPs buy them directly, everyone else is shown the VIP route.
    const vip = e.tier === 'vip';
    const viaVip = (p: TriggerPrompt): TriggerPrompt => (vip ? p : { ...p, kind: 'upgrade', target: 'vip', cta: 'Get it with Own Your Time', body: `${p.body} Delivered by your matched CPA on Own Your Time.` });
    // Emergency: an IRS letter with no CPA yet.
    if (c.priorIrsNotice && !vip && !has('urgent-cpa'))
      out.push({ id: 'addon-urgent', kind: 'addon', target: 'urgent-cpa', moment: 'emergency', headline: 'Got an IRS letter? Don\'t answer it alone.', body: 'A verified S-Corp CPA licensed in your state looks at it within 24 business hours and tells you exactly what to do.', cta: 'Get a CPA in 24 hours', priority: 99 });
    // First big win: only after the first Audit Shield.
    if (c.firstValue) {
      if (!has('solo401k') && c.profit > 120_000)
        out.push({ id: 'addon-401k', kind: 'addon', target: 'solo401k', moment: 'first-win', headline: 'Your profit is high enough to shelter a real amount.', body: 'A Solo 401(k) can take up to $72,000 a year before tax, based on your W-2 salary.', cta: 'See what you could shelter', priority: 70 });
      if (!has('hire-kids') && (c.kids ?? 0) > 0)
        out.push({ id: 'addon-kids', kind: 'addon', target: 'hire-kids', moment: 'first-win', headline: `Your ${c.kids === 1 ? 'child' : `${c.kids} children`} could earn up to $16,100 each at a 0% federal rate.`, body: 'The family payroll kit writes the employment agreement, job description and timesheet for you.', cta: 'See the kit', priority: 68 });
      if (!has('extra-entity') && (c.entities ?? 1) > 1)
        out.push({ id: 'addon-entity', kind: 'addon', target: 'extra-entity', moment: 'first-win', headline: 'Your other company needs its own documented split.', body: 'Add a second pay split, Audit Shield and legal packet per extra EIN.', cta: 'Add a company', priority: 55 });
    }
    // Last chance: tax season or books behind.
    if (!has('filing') && (inFilingSeason(c.today) || c.booksBehind))
      out.push(viaVip({ id: 'addon-filing', kind: 'addon', target: 'filing', moment: 'last-chance', headline: 'Form 1120-S is due March 15.', body: vip && e.billing === 'annual' ? 'Your $500 VIP voucher applies automatically: $2,400 becomes $1,900.' : 'Your CPA reconciles the books and files for you.', cta: 'Get it filed', priority: 80 }));
    if (vip && !has('clean-books') && c.booksBehind)
      out.push({ id: 'addon-clean', kind: 'addon', target: 'clean-books', moment: 'last-chance', headline: 'Your Audit Shield is only as good as your books.', body: 'Your matched CPA\'s team reconciles the year so the numbers are real before filing.', cta: 'Clean up my books', priority: 66 });
    if (vip && !has('bookkeeping') && (c.cpaKickoffDone || inFilingSeason(c.today) || c.booksBehind))
      out.push({ id: 'addon-books', kind: 'addon', target: 'bookkeeping', moment: 'last-chance', headline: 'Never do another month of receipts.', body: 'Your CPA\'s team closes the month by the 10th. Sign up and the prior-quarter catch-up audit ($797 value) is free.', cta: 'Hand off my books', priority: 45 });
    // Halfway point: month 6, or salary under 40% of profit.
    if (!has('audit-defense') && (c.monthsActive >= 6 || (c.profit > 0 && c.salary / c.profit < 0.4)))
      out.push(viaVip({ id: 'addon-defense', kind: 'addon', target: 'audit-defense', moment: 'halfway', headline: 'Lock in $0 out-of-pocket IRS defense before you file.', body: 'If a notice arrives about the covered year, a CPA handles it with no deductible.', cta: 'Add audit defense', priority: 60 }));
  }
  if (e.tier === 'scale' && c.seatsUsed >= 22)
    out.push({ id: 'scale-to-signature', kind: 'upgrade', target: 'signature', moment: 'upgrade', headline: `${c.seatsUsed} of 25 client seats are in use.`, body: 'Signature Advisory gives you 75 seats, the back-book scanner and the Offer & Bonus Agent.', cta: 'See upgrade options', priority: 95 });
  if (e.tier === 'signature' && c.closedWon >= 3)
    out.push({ id: 'signature-to-partner', kind: 'upgrade', target: 'partner', moment: 'first-win', headline: `${c.closedWon} clients said yes. Time to get new ones sent to you.`, body: 'Advisory Partner removes seat caps and routes paying VIP owners in your states to your firm.', cta: 'See upgrade options', priority: 85 });
  if (e.tier === 'partner' && c.closedWon >= 3 && !e.addons.includes('lead-flow') && !e.addons.includes('lead-pack-5'))
    out.push({ id: 'addon-leads', kind: 'addon', target: 'lead-flow', moment: 'first-win', headline: `${c.closedWon} clients closed. Want new ones arriving every month?`, body: 'Monthly VIP lead flow: 2 pre-qualified clients in your first 14 days, then 1 every month.', cta: 'See lead flow', priority: 80 });
  if (e.role === 'cpa' && !e.addons.includes('deal-desk-workshop') && c.daysActive >= 90 && c.daysActive <= 200)
    out.push({ id: 'addon-workshop', kind: 'addon', target: 'deal-desk-workshop', moment: 'halfway', headline: 'Proposals out, retainers stuck at $3k?', body: 'One 90-minute live session reviewing your real proposals and objections.', cta: 'See the workshop', priority: 40 });
  return out.sort((a, b) => b.priority - a.priority);
}

/** Value-first gate: the Deal-Desk Club only appears after KAST has made the firm money. */
export function cpaValueUnlocked(closedWon: number, daysActive: number) {
  return closedWon >= 3 || daysActive >= 60;
}

/* ------------------------------------------------------------------ */
/* Member status (continuity loyalty titles)                           */
/* ------------------------------------------------------------------ */

export type MemberLevel = 'silver' | 'gold' | 'diamond';
export interface MemberStatus {
  level: MemberLevel;
  label: string;
  perks: string[];
  next: string | null;
}

/** Silver months 1–5, Gold month 6+ (or a 6-month prepay), Diamond month 12+ (or an annual prepay). */
export function memberStatus(p: { billing: Billing | null; monthsActive: number; prepaidMonths?: number }): MemberStatus {
  const prepaid = p.prepaidMonths ?? 0;
  const level: MemberLevel = p.billing === 'annual' || prepaid >= 12 || p.monthsActive >= 12 ? 'diamond' : prepaid >= 6 || p.monthsActive >= 6 ? 'gold' : 'silver';
  const perks: Record<MemberLevel, string[]> = {
    silver: ['Every sign-up bonus in your plan', 'Full KAST software'],
    gold: ['Priority support: your help requests jump the queue', 'Free yearly Audit Shield re-certification', 'Everything in Silver'],
    diamond: ['Rate lock: your price never goes up while you stay', 'Founder WhatsApp line', 'Everything in Gold'],
  };
  const label = { silver: 'Silver member', gold: 'Gold member', diamond: 'Diamond member' }[level];
  const next = level === 'silver' ? `Gold at month 6 (or switch to annual for Diamond now)` : level === 'gold' ? 'Diamond at month 12 (or switch to annual now)' : null;
  return { level, label, perks: perks[level], next };
}

/* ------------------------------------------------------------------ */
/* 90-day accountability trial (cash-tight owners)                     */
/* ------------------------------------------------------------------ */
/*
 * Steady Cashflow free for 90 days with a card on file. Hit the three terms
 * and the 90 days cost nothing; then normal monthly billing starts. Miss them
 * and a one-time accountability fee is due on day 90. The terms are things
 * that get the owner results and bring in customers (lower CAC).
 */
export const TRIAL = { tier: 'steady' as const, days: 90, setupDays: 14, referrals: 3, fee: 297 };

export interface TrialFacts {
  startedAt: string;
  today: Date;
  firstReportAt: string | null;
  payrollDoneAt: string | null;
  reviewAt: string | null;
  socialAt: string | null;
  paidReferrals: number;
}

export function evaluateTrial(f: TrialFacts) {
  const start = new Date(f.startedAt).getTime();
  const day = 86_400_000;
  const setupBy = new Date(start + TRIAL.setupDays * day).toISOString();
  const endsAt = new Date(start + TRIAL.days * day).toISOString();
  const within = (t: string | null, by: string) => !!t && t <= by;
  const steps = [
    { id: 'setup', label: `Download your Audit Shield and set your new salary in payroll within ${TRIAL.setupDays} days`, done: within(f.firstReportAt, setupBy) && within(f.payrollDoneAt, setupBy), deadline: setupBy, progress: `${f.firstReportAt ? 'Audit Shield ✓' : 'Audit Shield —'} · ${f.payrollDoneAt ? 'payroll ✓' : 'payroll —'}` },
    { id: 'story', label: 'Leave an honest review and share one public post about your result', done: !!f.reviewAt && !!f.socialAt, deadline: endsAt, progress: `${f.reviewAt ? 'review ✓' : 'review —'} · ${f.socialAt ? 'post ✓' : 'post —'}` },
    { id: 'friends', label: `Bring ${TRIAL.referrals} business friends who join with your gift passes`, done: f.paidReferrals >= TRIAL.referrals, deadline: endsAt, progress: `${Math.min(f.paidReferrals, TRIAL.referrals)}/${TRIAL.referrals} joined` },
  ];
  const nowIso = f.today.toISOString();
  const missed = steps.some((s) => !s.done && s.deadline < nowIso);
  const allDone = steps.every((s) => s.done);
  // 'missed': a deadline passed, so the fee will apply on day 90 (they keep using KAST until then).
  const status: 'active' | 'met' | 'missed' | 'fee-due' = allDone ? 'met' : nowIso >= endsAt ? 'fee-due' : missed ? 'missed' : 'active';
  const daysLeft = Math.max(0, Math.ceil((new Date(endsAt).getTime() - f.today.getTime()) / day));
  return { steps: steps.map((s) => ({ ...s, missed: !s.done && s.deadline < nowIso })), status, endsAt, daysLeft, fee: TRIAL.fee };
}

/* ------------------------------------------------------------------ */
/* Earned rollovers                                                    */
/* ------------------------------------------------------------------ */
/*
 * Upgrading normally costs the full price of the next plan. Customers who do
 * the things that make KAST work for them (and grow it) earn a rollover: 100%
 * of what they paid counts toward the next plan, so they pay only the
 * difference. Steady Cashflow's version is the 60-day "Earn Your VIP Upgrade"
 * challenge, which also offers 125% store credit instead. No cash refunds.
 */

export const GIFT_PASS = { perChallenger: 3, hours: 48, discount: 100, bonus: 'augusta', bonusValue: 350 } as const;
export const STORE_CREDIT_PCT = 1.25;

export type RolloverFrom = 'solo' | 'steady' | 'scale' | 'signature';

export interface RolloverStepSpec {
  id: string;
  label: string;
  howTo: string;
  deadlineDays: number;
  verification: string;
}

export interface RolloverRule {
  from: RolloverFrom;
  to: Tier;
  name: string;
  days: number;
  rewards: Array<'rollover' | 'store-credit'>;
  steps: RolloverStepSpec[];
}

export const ROLLOVERS: Record<RolloverFrom, RolloverRule> = {
  solo: {
    from: 'solo', to: 'steady', name: 'Earn your Steady Cashflow rollover', days: 30, rewards: ['rollover'],
    steps: [
      { id: 'first-report', label: 'Download your first Audit Shield within 7 days', howTo: 'Open Your Paycheck Split and click "Download my Audit Shield".', deadlineDays: 7, verification: 'Checked automatically.' },
      { id: 'owner-referrals', label: '2 S-Corp owners you invite join a paid plan within 30 days', howTo: 'Share your gift link from Rewards. Your friend gets $100 off and the Augusta Rule kit free.', deadlineDays: 30, verification: 'Checked automatically when their payment clears.' },
    ],
  },
  steady: {
    from: 'steady', to: 'vip', name: 'The 60-day "Earn Your VIP Upgrade" challenge', days: 60, rewards: ['rollover', 'store-credit'],
    steps: [
      { id: 'first-result', label: 'Milestone 1 — Get your first real result (within 7 days)', howTo: 'Download your Audit Shield (your W-2 split and annual tax savings), then generate your $997 Corporate Minutes & Accountable Plan packet.', deadlineDays: 7, verification: 'Checked automatically.' },
      { id: 'review', label: 'Milestone 2 — Leave a verified review and your result story (within 21 days)', howTo: 'Write 2–3 honest sentences about what you saved or the peace of mind you got, post it on our public review page, and paste the link here.', deadlineDays: 21, verification: 'You submit your review and the public link; we check it.' },
      { id: 'social', label: 'Milestone 3 — Share your win in 1 public post (within 60 days)', howTo: 'Post on LinkedIn, X, Instagram, Facebook or a business community using your personal link, then paste the post URL here. At least 3 different people must click your link.', deadlineDays: 60, verification: 'You paste the post URL; KAST counts unique clicks on your link.' },
      { id: 'friends', label: 'Milestone 4 — 3 business friends join with your gift passes (within 60 days)', howTo: 'Send your 3 VIP & Family Gift Passes. Each friend has 48 hours after opening it to join a paid annual plan.', deadlineDays: 60, verification: 'Checked automatically when each payment clears. Self-referrals and repeat devices don\'t count.' },
    ],
  },
  scale: {
    from: 'scale', to: 'signature', name: 'Earn your Signature Advisory rollover', days: 45, rewards: ['rollover'],
    steps: [
      { id: 'client-reports', label: 'Run 10 client Audit Shield reports within 45 days', howTo: 'Import your client list and generate a white-label report for each.', deadlineDays: 45, verification: 'Checked automatically.' },
      { id: 'firm-referrals', label: 'Refer 2 CPA firms who join, or publish a case study, within 45 days', howTo: 'Share your link with peer firms, or post a short LinkedIn/video case study about KAST and paste the URL.', deadlineDays: 45, verification: 'Referrals are checked when payment clears; case-study links are reviewed.' },
    ],
  },
  signature: {
    from: 'signature', to: 'partner', name: 'Earn your Advisory Partner rollover', days: 60, rewards: ['rollover'],
    steps: [
      { id: 'pledge', label: 'Sign the 6-point Win-Win partner pledge', howTo: 'Complete the pledge in Settings.', deadlineDays: 60, verification: 'Checked automatically.' },
      { id: 'network-referrals', label: 'Refer 3 S-Corp owners or 2 CPA firms who join, within 60 days', howTo: 'Share your link with clients who aren\'t on your books yet, or with peer firms.', deadlineDays: 60, verification: 'Checked automatically when payment clears.' },
    ],
  },
};

export interface RolloverFacts {
  startedAt: string;
  today: Date;
  firstReportAt?: string | null;
  legalPacketAt?: string | null;
  reviewAt?: string | null;
  socialAt?: string | null;
  uniqueClicks?: number;
  paidOwnerReferralDates?: string[];
  paidFirmReferralDates?: string[];
  clientReportDates?: string[];
  caseStudyAt?: string | null;
  pledgeAt?: string | null;
}

export interface RolloverStep extends RolloverStepSpec {
  done: boolean;
  progress: string | null;
  deadline: string;
  missed: boolean;
}

export interface RolloverState {
  rule: RolloverRule;
  status: 'active' | 'earned' | 'disqualified' | 'expired';
  startedAt: string;
  endsAt: string;
  daysLeft: number;
  steps: RolloverStep[];
  credit: number;
  difference: number;
  storeCredit: number | null;
}

const DAY = 86_400_000;

export function evaluateRollover(from: RolloverFrom, f: RolloverFacts): RolloverState {
  const rule = ROLLOVERS[from];
  const start = new Date(f.startedAt).getTime();
  const by = (days: number) => start + days * DAY;
  const within = (iso: string | null | undefined, days: number) => !!iso && new Date(iso).getTime() <= by(days);
  const countWithin = (dates: string[] | undefined, days: number) => (dates ?? []).filter((d) => within(d, days)).length;
  const today = f.today.getTime();

  const steps: RolloverStep[] = rule.steps.map((s) => {
    let done = false;
    let progress: string | null = null;
    switch (s.id) {
      case 'first-report':
        done = within(f.firstReportAt, s.deadlineDays);
        break;
      case 'first-result': {
        const a = within(f.firstReportAt, s.deadlineDays);
        const b = within(f.legalPacketAt, s.deadlineDays);
        done = a && b;
        progress = `${a ? '✓' : '○'} Audit Shield · ${b ? '✓' : '○'} legal packet`;
        break;
      }
      case 'owner-referrals': {
        const n = countWithin(f.paidOwnerReferralDates, s.deadlineDays);
        done = n >= 2;
        progress = `${Math.min(n, 2)}/2 joined`;
        break;
      }
      case 'review':
        done = within(f.reviewAt, s.deadlineDays);
        break;
      case 'social': {
        const posted = within(f.socialAt, s.deadlineDays);
        const clicks = f.uniqueClicks ?? 0;
        done = posted && clicks >= 3;
        progress = `${posted ? 'Post linked' : 'No post yet'} · ${Math.min(clicks, 3)}/3 unique clicks`;
        break;
      }
      case 'friends': {
        const n = countWithin(f.paidOwnerReferralDates, s.deadlineDays);
        done = n >= GIFT_PASS.perChallenger;
        progress = `${Math.min(n, GIFT_PASS.perChallenger)}/${GIFT_PASS.perChallenger} friends joined`;
        break;
      }
      case 'client-reports': {
        const n = countWithin(f.clientReportDates, s.deadlineDays);
        done = n >= 10;
        progress = `${Math.min(n, 10)}/10 reports`;
        break;
      }
      case 'firm-referrals': {
        const n = countWithin(f.paidFirmReferralDates, s.deadlineDays);
        done = n >= 2 || within(f.caseStudyAt, s.deadlineDays);
        progress = within(f.caseStudyAt, s.deadlineDays) ? 'Case study submitted' : `${Math.min(n, 2)}/2 firms joined`;
        break;
      }
      case 'pledge':
        done = within(f.pledgeAt, s.deadlineDays) || (!!f.pledgeAt && new Date(f.pledgeAt).getTime() <= start);
        break;
      case 'network-referrals': {
        const o = countWithin(f.paidOwnerReferralDates, s.deadlineDays);
        const c = countWithin(f.paidFirmReferralDates, s.deadlineDays);
        done = o >= 3 || c >= 2;
        progress = `${Math.min(o, 3)}/3 owners or ${Math.min(c, 2)}/2 firms`;
        break;
      }
    }
    const deadline = new Date(by(s.deadlineDays)).toISOString();
    return { ...s, done, progress, deadline, missed: !done && today > by(s.deadlineDays) };
  });

  const fromTier = tierById(rule.from)!;
  const toTier = tierById(rule.to)!;
  const endsAt = new Date(by(rule.days)).toISOString();
  const allDone = steps.every((s) => s.done);
  const status: RolloverState['status'] = allDone ? 'earned' : steps.some((s) => s.missed) ? (today > by(rule.days) ? 'expired' : 'disqualified') : 'active';
  return {
    rule,
    status,
    startedAt: f.startedAt,
    endsAt,
    daysLeft: Math.max(0, Math.ceil((by(rule.days) - today) / DAY)),
    steps,
    credit: fromTier.annual,
    difference: toTier.annual - fromTier.annual,
    storeCredit: rule.rewards.includes('store-credit') ? Math.round(fromTier.annual * STORE_CREDIT_PCT) : null,
  };
}

/** Kept for older call sites: the Steady challenge settings. */
export const CHALLENGE = {
  days: ROLLOVERS.steady.days,
  referralsNeeded: GIFT_PASS.perChallenger,
  eligibleTier: 'steady' as Tier,
  rolloverTarget: 'vip' as Tier,
  friendDiscount: GIFT_PASS.discount,
  friendBonus: GIFT_PASS.bonus,
};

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
  /** Number of companies (EINs) the owner runs. */
  entities?: number;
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
