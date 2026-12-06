/**
 * KAST deterministic tax & pay-split engine.
 *
 * Pure functions only: no AI, no network, no randomness. Every dollar figure
 * the product shows (dashboard, PDF, AI offer agent payload) comes from here.
 * Results are estimates for planning; they are not a tax return or legal opinion.
 */
import {
  BRACKETS,
  ESTIMATED_TAX_DUE_DATES,
  PAYROLL,
  QBI,
  RETIREMENT,
  STANDARD_DEDUCTION,
  STATE_WAGE_INDEX,
  industryById,
  roleById,
  type FilingStatus,
} from './constants.js';

const round = (n: number) => Math.round(n);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const nz = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

/* ------------------------------------------------------------------ */
/* 100% auto-balancing shares                                          */
/* ------------------------------------------------------------------ */

export type ShareKey = 'delivery' | 'growth' | 'admin';
export type Shares = Record<ShareKey, number>;
export const SHARE_KEYS: ShareKey[] = ['delivery', 'growth', 'admin'];

/**
 * Set one share and redistribute the remainder across the others in
 * proportion to their current values. Always returns integers summing to 100.
 */
export function rebalance<K extends string>(shares: Record<K, number>, key: K, value: number): Record<K, number> {
  const keys = Object.keys(shares) as K[];
  const target = clamp(Math.round(nz(value)), 0, 100);
  const others = keys.filter((k) => k !== key);
  const remaining = 100 - target;
  const othersTotal = others.reduce((s, k) => s + Math.max(0, nz(shares[k])), 0);

  const next = { ...shares, [key]: target } as Record<K, number>;
  if (others.length === 0) {
    next[key] = 100;
    return next;
  }
  // Largest-remainder allocation so integers sum exactly to `remaining`.
  const raw = others.map((k) => ({
    k,
    v: othersTotal > 0 ? (Math.max(0, nz(shares[k])) / othersTotal) * remaining : remaining / others.length,
  }));
  let allocated = 0;
  raw.forEach((r) => {
    next[r.k] = Math.floor(r.v);
    allocated += next[r.k];
  });
  raw
    .sort((a, b) => (b.v - Math.floor(b.v)) - (a.v - Math.floor(a.v)))
    .slice(0, remaining - allocated)
    .forEach((r) => (next[r.k] += 1));
  return next;
}

/* ------------------------------------------------------------------ */
/* Federal tax primitives                                              */
/* ------------------------------------------------------------------ */

export function incomeTax(taxable: number, status: FilingStatus): number {
  let tax = 0;
  let lower = 0;
  for (const [upper, rate] of BRACKETS[status]) {
    if (taxable <= lower) break;
    tax += (Math.min(taxable, upper) - lower) * rate;
    lower = upper;
  }
  return tax;
}

export function marginalRate(taxable: number, status: FilingStatus): number {
  for (const [upper, rate] of BRACKETS[status]) if (taxable <= upper) return rate;
  return 0.37;
}

/** Employer + employee FICA on W-2 wages, plus employee Additional Medicare. */
export function ficaOnWages(wages: number, status: FilingStatus) {
  const w = Math.max(0, wages);
  const ssBase = Math.min(w, PAYROLL.socialSecurityWageBase);
  const employer = ssBase * PAYROLL.socialSecurityRate + w * PAYROLL.medicareRate;
  const additional = Math.max(0, w - PAYROLL.additionalMedicareThreshold[status]) * PAYROLL.additionalMedicareRate;
  const employee = employer + additional;
  return { employer, employee, total: employer + employee };
}

/** Self-employment tax for a sole proprietor / default LLC. */
export function selfEmploymentTax(netProfit: number, status: FilingStatus) {
  const se = Math.max(0, netProfit) * PAYROLL.selfEmploymentFactor;
  const social = Math.min(se, PAYROLL.socialSecurityWageBase) * PAYROLL.socialSecurityRate * 2;
  const medicare = se * PAYROLL.medicareRate * 2;
  const additional = Math.max(0, se - PAYROLL.additionalMedicareThreshold[status]) * PAYROLL.additionalMedicareRate;
  return { base: social + medicare, additional, total: social + medicare + additional, deductibleHalf: (social + medicare) / 2 };
}

/** §199A deduction with the 2026 (OBBBA) phase-in for SSTBs and the W-2 wage limit. */
export function qbiDeduction(params: {
  qbi: number;
  w2Wages: number;
  taxableBeforeQbi: number;
  status: FilingStatus;
  sstb: boolean;
}): number {
  const { qbi, w2Wages, taxableBeforeQbi, status, sstb } = params;
  if (qbi <= 0 || taxableBeforeQbi <= 0) return 0;
  const threshold = QBI.threshold[status];
  const range = QBI.phaseInRange[status];
  const over = taxableBeforeQbi - threshold;
  const f = clamp(over / range, 0, 1);

  let deduction: number;
  if (over <= 0) {
    deduction = QBI.rate * qbi;
  } else {
    const applicable = sstb ? 1 - f : 1;
    const tentative = QBI.rate * qbi * applicable;
    const wageLimit = QBI.wageLimitRate * w2Wages * applicable;
    if (f >= 1) deduction = Math.min(tentative, wageLimit);
    else deduction = wageLimit >= tentative ? tentative : tentative - f * (tentative - wageLimit);
  }
  return Math.max(0, Math.min(deduction, QBI.rate * taxableBeforeQbi));
}

export interface TaxPicture {
  incomeTax: number;
  payrollTax: number;
  qbiDeduction: number;
  taxableIncome: number;
  total: number;
  marginalRate: number;
}

export function soleProprietorTaxes(profit: number, status: FilingStatus, sstb: boolean): TaxPicture {
  const se = selfEmploymentTax(profit, status);
  const agi = Math.max(0, profit - se.deductibleHalf);
  const before = Math.max(0, agi - STANDARD_DEDUCTION[status]);
  const q = qbiDeduction({ qbi: Math.max(0, profit - se.deductibleHalf), w2Wages: 0, taxableBeforeQbi: before, status, sstb });
  const taxable = Math.max(0, before - q);
  const it = incomeTax(taxable, status);
  return {
    incomeTax: it,
    payrollTax: se.total,
    qbiDeduction: q,
    taxableIncome: taxable,
    total: it + se.total,
    marginalRate: marginalRate(taxable, status),
  };
}

export function sCorpTaxes(profitBeforeSalary: number, salary: number, status: FilingStatus, sstb: boolean): TaxPicture {
  const fica = ficaOnWages(salary, status);
  const businessIncome = profitBeforeSalary - salary - fica.employer; // K-1 ordinary income
  const agi = Math.max(0, salary + businessIncome);
  const before = Math.max(0, agi - STANDARD_DEDUCTION[status]);
  const q = qbiDeduction({ qbi: Math.max(0, businessIncome), w2Wages: salary, taxableBeforeQbi: before, status, sstb });
  const taxable = Math.max(0, before - q);
  const it = incomeTax(taxable, status);
  return {
    incomeTax: it,
    payrollTax: fica.total,
    qbiDeduction: q,
    taxableIncome: taxable,
    total: it + fica.total,
    marginalRate: marginalRate(taxable, status),
  };
}

/* ------------------------------------------------------------------ */
/* Reasonable compensation — cost ("many hats") approach               */
/* ------------------------------------------------------------------ */

export interface PaySplitInput {
  state: string;
  industry: string;
  sstb?: boolean;
  revenue: number;
  expenses: number;
  weeklyHours: number;
  weeksWorked: number;
  shares: Shares;
  roles?: Partial<Record<ShareKey, string>>;
  /** The W-2 salary the owner pays (or plans to pay) today. */
  currentSalary?: number | null;
  filingStatus: FilingStatus;
  /** Annual cost of running payroll + the 1120-S return, shown for honesty. */
  runningCosts?: number;
}

export interface RoleLine {
  key: ShareKey;
  label: string;
  roleId: string;
  roleTitle: string;
  soc: string;
  share: number;
  hours: number;
  hourly: number;
  annual: number;
}

export type ShieldStatus = 'aligned' | 'watch' | 'review' | 'overpaying' | 'no-profit';

export interface PaySplitResult {
  profit: number;
  hours: number;
  stateIndex: number;
  lines: RoleLine[];
  benchmarkSalary: number;
  affordableMax: number;
  recommendedSalary: number;
  range: { low: number; high: number };
  salaryUsed: number;
  distributions: number;
  status: ShieldStatus;
  statusLabel: string;
  score: number;
  gapPercent: number;
  soleProp: TaxPicture;
  sCorpRecommended: TaxPicture;
  sCorpCurrent: TaxPicture | null;
  annualSavings: number;
  netSavings: number;
  currentVsRecommended: number;
  sstb: boolean;
  notes: string[];
}

export const SHARE_LABELS: Record<ShareKey, string> = {
  delivery: 'Client delivery & content',
  growth: 'Growth, sales & leadership',
  admin: 'Admin & operations',
};

export const STATUS_LABELS: Record<ShieldStatus, string> = {
  aligned: 'Steady & aligned',
  watch: 'Watch salary balance',
  review: 'Needs review',
  overpaying: 'Paying more payroll tax than needed',
  'no-profit': 'No profit to split yet',
};

export function calculatePaySplit(input: PaySplitInput): PaySplitResult {
  const status: FilingStatus = input.filingStatus === 'mfj' ? 'mfj' : 'single';
  const industry = industryById(input.industry);
  const sstb = input.sstb ?? industry.sstb;
  const profit = round(nz(input.revenue) - nz(input.expenses));
  const hours = round(clamp(nz(input.weeklyHours), 1, 80) * clamp(nz(input.weeksWorked), 1, 52));
  const benchmarkHours = Math.min(hours, 2600);
  const stateIndex = STATE_WAGE_INDEX[input.state] ?? 1;

  const roleIds: Record<ShareKey, string> = {
    delivery: input.roles?.delivery ?? industry.delivery,
    growth: input.roles?.growth ?? industry.growth,
    admin: input.roles?.admin ?? industry.admin,
  };

  const shareTotal = SHARE_KEYS.reduce((s, k) => s + Math.max(0, nz(input.shares[k])), 0) || 1;
  const lines: RoleLine[] = SHARE_KEYS.map((key) => {
    const role = roleById(roleIds[key]) ?? roleById('gm')!;
    const share = Math.max(0, nz(input.shares[key])) / shareTotal;
    const hourly = role.medianHourly * stateIndex;
    const lineHours = benchmarkHours * share;
    return {
      key,
      label: SHARE_LABELS[key],
      roleId: role.id,
      roleTitle: role.title,
      soc: role.soc,
      share: Math.round(share * 100),
      hours: round(lineHours),
      hourly: Math.round(hourly * 100) / 100,
      annual: round(lineHours * hourly),
    };
  });

  const benchmarkSalary = lines.reduce((s, l) => s + l.annual, 0);
  // Salary + employer payroll tax cannot exceed what the business earned.
  const employerRate = PAYROLL.socialSecurityRate + PAYROLL.medicareRate;
  const affordableMax = Math.max(0, round(profit / (1 + employerRate)));
  const recommendedSalary = Math.max(0, Math.min(benchmarkSalary, affordableMax));
  const range = {
    low: round(recommendedSalary * 0.9),
    high: round(Math.min(affordableMax, recommendedSalary * 1.1)),
  };

  const hasCurrent = input.currentSalary !== null && input.currentSalary !== undefined && Number.isFinite(input.currentSalary);
  const salaryUsed = hasCurrent ? Math.max(0, round(nz(input.currentSalary))) : recommendedSalary;
  const distributions = Math.max(0, round(profit - salaryUsed - ficaOnWages(salaryUsed, status).employer));

  const soleProp = soleProprietorTaxes(Math.max(0, profit), status, sstb);
  const sCorpRecommended = sCorpTaxes(Math.max(0, profit), recommendedSalary, status, sstb);
  const sCorpCurrent = hasCurrent ? sCorpTaxes(Math.max(0, profit), salaryUsed, status, sstb) : null;
  const annualSavings = Math.max(0, round(soleProp.total - sCorpRecommended.total));
  const runningCosts = Math.max(0, nz(input.runningCosts));
  const netSavings = round(annualSavings - runningCosts);
  const currentVsRecommended = sCorpCurrent ? round(sCorpCurrent.total - sCorpRecommended.total) : 0;

  // Shield status
  let st: ShieldStatus;
  let gapPercent = 0;
  let score: number;
  if (profit <= 0) {
    st = 'no-profit';
    score = 100;
  } else if (recommendedSalary === 0) {
    st = 'aligned';
    score = 100;
  } else {
    gapPercent = Math.round(((salaryUsed - recommendedSalary) / recommendedSalary) * 1000) / 10;
    if (gapPercent < -25) st = 'review';
    else if (gapPercent < -10) st = 'watch';
    else if (gapPercent > 10) st = 'overpaying';
    else st = 'aligned';
    const penalty = gapPercent < 0 ? Math.max(0, -gapPercent - 5) * 2.2 : Math.max(0, gapPercent - 10) * 0.6;
    score = Math.round(clamp(100 - penalty, 12, 100));
  }

  const notes: string[] = [];
  if (profit <= 0) notes.push('The business shows no profit after expenses, so there is nothing to split yet. Distributions should wait until profit exists.');
  if (benchmarkSalary > affordableMax && profit > 0)
    notes.push(`Market pay for your roles (${fmt(benchmarkSalary)}) is more than the business can afford, so the plan caps salary at what profit supports (${fmt(affordableMax)}). Ability to pay is one of the factors the IRS and courts weigh.`);
  if (salaryUsed > 0 && profit > 0 && salaryUsed / profit < 0.3)
    notes.push('Salary is under 30% of profit. That is not an IRS rule, but very low ratios draw attention — keep your role documentation current.');
  if (hours > 2600) notes.push('Benchmarks are capped at 2,600 hours a year (50 hrs/week).');
  if (sstb) notes.push('Your industry is treated as a specified service business for the 20% QBI deduction. Above the income threshold that deduction phases out.');
  if (salaryUsed > PAYROLL.socialSecurityWageBase)
    notes.push(`Salary above the ${fmt(PAYROLL.socialSecurityWageBase)} Social Security wage base only carries Medicare tax, so savings flatten out at this level.`);

  return {
    profit,
    hours,
    stateIndex,
    lines,
    benchmarkSalary,
    affordableMax,
    recommendedSalary,
    range,
    salaryUsed,
    distributions,
    status: st,
    statusLabel: STATUS_LABELS[st],
    score,
    gapPercent,
    soleProp,
    sCorpRecommended,
    sCorpCurrent,
    annualSavings,
    netSavings,
    currentVsRecommended,
    sstb,
    notes,
  };
}

/* ------------------------------------------------------------------ */
/* Quarterly paycheck & estimated-tax pacing                           */
/* ------------------------------------------------------------------ */

export interface QuarterlyInput {
  targetSalary: number;
  ytdSalary: number;
  profitBeforeSalary: number;
  filingStatus: FilingStatus;
  sstb: boolean;
  today?: Date;
  /** Federal income tax already withheld through payroll this year. */
  ytdWithholding?: number;
  estimatesPaid?: number;
  stateRate?: number;
}

export interface QuarterlyPlan {
  quarterNow: number;
  quartersLeft: number;
  salaryRemaining: number;
  salaryPerQuarter: number;
  salaryPerMonth: number;
  federalIncomeTax: number;
  withholdingOnSalary: number;
  estimatedRemaining: number;
  perQuarterSetAside: number;
  stateSetAsidePerQuarter: number;
  nextDueDate: string | null;
  schedule: Array<{ due: string; amount: number; past: boolean }>;
}

export function quarterOf(d: Date) {
  return Math.floor(d.getMonth() / 3) + 1;
}

export function calculateQuarterlyPlan(input: QuarterlyInput): QuarterlyPlan {
  const today = input.today ?? new Date();
  const q = quarterOf(today);
  const quartersLeft = 4 - q + 1;
  const salaryRemaining = Math.max(0, round(nz(input.targetSalary) - nz(input.ytdSalary)));
  const salaryPerQuarter = round(salaryRemaining / quartersLeft);
  const tax = sCorpTaxes(Math.max(0, input.profitBeforeSalary), input.targetSalary, input.filingStatus, input.sstb);
  // Payroll withholding covers roughly the salary's share of income tax.
  const agiShare = tax.taxableIncome > 0 ? Math.min(1, input.targetSalary / Math.max(1, input.profitBeforeSalary)) : 0;
  const withholdingOnSalary = round(tax.incomeTax * agiShare);
  const alreadyCovered = nz(input.estimatesPaid);
  const estimatedRemaining = Math.max(0, round(tax.incomeTax - withholdingOnSalary - alreadyCovered));

  const dueDates = ESTIMATED_TAX_DUE_DATES.map((d) => new Date(d + 'T23:59:59'));
  const upcoming = dueDates.filter((d) => d >= today);
  const perQuarterSetAside = upcoming.length ? round(estimatedRemaining / upcoming.length) : 0;
  const stateRate = clamp(nz(input.stateRate), 0, 0.15);
  const stateSetAsidePerQuarter = round(((Math.max(0, input.profitBeforeSalary) - input.targetSalary) * stateRate) / 4);
  return {
    quarterNow: q,
    quartersLeft,
    salaryRemaining,
    salaryPerQuarter,
    salaryPerMonth: round(salaryPerQuarter / 3),
    federalIncomeTax: round(tax.incomeTax),
    withholdingOnSalary,
    estimatedRemaining,
    perQuarterSetAside,
    stateSetAsidePerQuarter: Math.max(0, stateSetAsidePerQuarter),
    nextDueDate: upcoming[0] ? ESTIMATED_TAX_DUE_DATES[dueDates.indexOf(upcoming[0])] : null,
    schedule: ESTIMATED_TAX_DUE_DATES.map((d, i) => ({
      due: d,
      amount: dueDates[i] >= today ? perQuarterSetAside : 0,
      past: dueDates[i] < today,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Drift                                                               */
/* ------------------------------------------------------------------ */

export interface DriftInput {
  plannedSalary: number;
  plannedProfit: number;
  ytdSalary: number;
  ytdDistributions: number;
  baselineQuarterRevenue?: number;
  latestQuarterRevenue?: number;
}

export interface DriftResult {
  plannedRatio: number;
  actualRatio: number;
  distributionOverrunPct: number;
  revenueChangePct: number;
  alerts: Array<{ kind: 'distributions' | 'revenue'; message: string }>;
}

/** Fires when YTD distributions outpace the planned salary ratio by >10%, or quarterly revenue moves >15%. */
export function evaluateDrift(i: DriftInput): DriftResult {
  const plannedDist = Math.max(0, i.plannedProfit - i.plannedSalary);
  const plannedRatio = i.plannedSalary > 0 ? plannedDist / i.plannedSalary : 0;
  const actualRatio = i.ytdSalary > 0 ? i.ytdDistributions / i.ytdSalary : i.ytdDistributions > 0 ? Infinity : 0;
  const distributionOverrunPct =
    plannedRatio > 0 && Number.isFinite(actualRatio) ? Math.round(((actualRatio - plannedRatio) / plannedRatio) * 1000) / 10 : actualRatio === Infinity ? 100 : 0;
  const base = nz(i.baselineQuarterRevenue);
  const latest = nz(i.latestQuarterRevenue);
  const revenueChangePct = base > 0 && latest > 0 ? Math.round(((latest - base) / base) * 1000) / 10 : 0;
  const alerts: DriftResult['alerts'] = [];
  if (actualRatio === Infinity)
    alerts.push({ kind: 'distributions', message: 'You have taken distributions but no W-2 salary has run yet this year. Run payroll before the next draw.' });
  else if (distributionOverrunPct > 10)
    alerts.push({ kind: 'distributions', message: `Draws are running ${distributionOverrunPct}% ahead of your planned split. Catch up salary in the next payroll run.` });
  if (Math.abs(revenueChangePct) > 15)
    alerts.push({ kind: 'revenue', message: `Revenue moved ${revenueChangePct > 0 ? 'up' : 'down'} ${Math.abs(revenueChangePct)}% from your baseline quarter. Re-run your pay split.` });
  return { plannedRatio, actualRatio, distributionOverrunPct, revenueChangePct, alerts };
}

/* ------------------------------------------------------------------ */
/* Six Cans                                                            */
/* ------------------------------------------------------------------ */

export const SIX_CANS = [
  { id: 'stability', label: 'Business & family stability', default: 50 },
  { id: 'giving', label: 'Generosity & giving', default: 10 },
  { id: 'freedom', label: 'Financial freedom (Solo 401(k))', default: 10 },
  { id: 'dream', label: 'Your big dream', default: 10 },
  { id: 'growth', label: 'Skills & growth', default: 10 },
  { id: 'play', label: 'Guilt-free family play', default: 10 },
] as const;

export type CanId = (typeof SIX_CANS)[number]['id'];

export function defaultCans(): Record<CanId, number> {
  return Object.fromEntries(SIX_CANS.map((c) => [c.id, c.default])) as Record<CanId, number>;
}

export function allocateCans(savings: number, pct: Record<CanId, number>) {
  const total = SIX_CANS.reduce((s, c) => s + nz(pct[c.id]), 0) || 100;
  return SIX_CANS.map((c) => ({ ...c, percent: nz(pct[c.id]), amount: round((Math.max(0, savings) * nz(pct[c.id])) / total) }));
}

/* ------------------------------------------------------------------ */
/* Add-on calculators                                                  */
/* ------------------------------------------------------------------ */

export function solo401k(salary: number, age: number) {
  const comp = Math.min(Math.max(0, salary), RETIREMENT.compensationCap);
  const deferral = Math.min(RETIREMENT.employeeDeferral, comp);
  const employer = Math.min(round(comp * RETIREMENT.employerRate), Math.max(0, RETIREMENT.annualAdditions - deferral));
  const base = Math.min(deferral + employer, comp);
  const catchUp = age >= 60 && age <= 63 ? RETIREMENT.catchUp60to63 : age >= 50 ? RETIREMENT.catchUp50 : 0;
  const catchUpAllowed = Math.min(catchUp, Math.max(0, comp - base));
  return { deferral, employer, catchUp: catchUpAllowed, total: base + catchUpAllowed, limit: RETIREMENT.annualAdditions + catchUp };
}

export function augustaRule(dailyRate: number, days: number, marginal: number) {
  const d = clamp(Math.round(nz(days)), 0, 14);
  const rent = round(Math.max(0, nz(dailyRate)) * d);
  return { days: d, rent, estimatedTaxSaved: round(rent * clamp(nz(marginal), 0, 0.37)) };
}

/**
 * Paying your children through an S-Corp: their wages ARE subject to FICA
 * (the family-employment exemption only covers sole props and parent-only
 * partnerships). Income tax is usually zero up to the standard deduction.
 */
export function hireYourKids(kids: number, wagePerChild: number, ownerMarginal: number) {
  const perChild = Math.min(Math.max(0, wagePerChild), STANDARD_DEDUCTION.single);
  const wages = perChild * Math.max(0, Math.round(kids));
  const incomeTaxShifted = wages * ownerMarginal;
  const fica = ficaOnWages(perChild, 'single').total * Math.max(0, Math.round(kids));
  return { wages, perChild, incomeTaxShifted: round(incomeTaxShifted), ficaCost: round(fica), net: round(incomeTaxShifted - fica) };
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

export function fmt(n: number, opts: { compact?: boolean } = {}) {
  if (!Number.isFinite(n)) return '—';
  if (opts.compact && Math.abs(n) >= 1000)
    return '$' + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  return (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
}
