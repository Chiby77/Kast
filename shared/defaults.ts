import { industryById } from './constants.js';
import { PROFIT_BAND_MID, REVENUE_BAND_MID, type OwnerIntake } from './catalog.js';
import type { PaySplitInput } from './engine.js';

export interface OwnerPlan extends PaySplitInput {
  company: string;
  ownerName: string;
  age: number;
  stateRate: number;
}

export const DEFAULT_PLAN: OwnerPlan = {
  company: 'My Company',
  ownerName: '',
  state: 'TX',
  industry: 'consulting',
  revenue: 300_000,
  expenses: 80_000,
  weeklyHours: 40,
  weeksWorked: 48,
  shares: { delivery: 60, growth: 25, admin: 15 },
  currentSalary: null,
  filingStatus: 'single',
  age: 40,
  stateRate: 0.05,
};

/** First plan for a new owner, seeded from their onboarding answers. */
export function planFromIntake(intake: OwnerIntake | null, name = ''): OwnerPlan {
  if (!intake) return { ...DEFAULT_PLAN, ownerName: name };
  const revenue = REVENUE_BAND_MID[intake.revenueBand] ?? DEFAULT_PLAN.revenue;
  const profit = Math.min(revenue, PROFIT_BAND_MID[intake.profitBand] ?? 180_000);
  return {
    ...DEFAULT_PLAN,
    ownerName: name,
    state: intake.residenceState || intake.registrationState || DEFAULT_PLAN.state,
    industry: industryById(intake.industry).id,
    revenue,
    expenses: Math.max(0, revenue - profit),
    filingStatus: intake.married ? 'mfj' : 'single',
    currentSalary: intake.zeroSalaryBefore ? 0 : null,
  };
}

/** Coerce untrusted JSON into a valid plan. */
export function sanitizePlan(raw: any, fallback: OwnerPlan = DEFAULT_PLAN): OwnerPlan {
  const n = (v: any, d: number, lo = 0, hi = 1e9) => {
    const x = Number(v);
    return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;
  };
  const s = (v: any, d: string, max = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : d);
  const shares = raw?.shares ?? fallback.shares;
  const cur = raw?.currentSalary;
  return {
    company: s(raw?.company, fallback.company),
    ownerName: s(raw?.ownerName, fallback.ownerName),
    state: s(raw?.state, fallback.state, 2).toUpperCase(),
    industry: industryById(s(raw?.industry, fallback.industry)).id,
    sstb: typeof raw?.sstb === 'boolean' ? raw.sstb : undefined,
    revenue: n(raw?.revenue, fallback.revenue),
    expenses: n(raw?.expenses, fallback.expenses),
    weeklyHours: n(raw?.weeklyHours, fallback.weeklyHours, 1, 80),
    weeksWorked: n(raw?.weeksWorked, fallback.weeksWorked, 1, 52),
    shares: { delivery: n(shares?.delivery, 60, 0, 100), growth: n(shares?.growth, 25, 0, 100), admin: n(shares?.admin, 15, 0, 100) },
    roles: raw?.roles && typeof raw.roles === 'object' ? { delivery: raw.roles.delivery, growth: raw.roles.growth, admin: raw.roles.admin } : fallback.roles,
    currentSalary: cur === null || cur === '' || cur === undefined ? null : n(cur, 0),
    filingStatus: raw?.filingStatus === 'mfj' ? 'mfj' : 'single',
    age: n(raw?.age, fallback.age, 18, 99),
    stateRate: n(raw?.stateRate, fallback.stateRate, 0, 0.15),
    runningCosts: n(raw?.runningCosts, 0),
  };
}
