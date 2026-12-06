import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  rebalance,
  incomeTax,
  ficaOnWages,
  selfEmploymentTax,
  qbiDeduction,
  calculatePaySplit,
  calculateQuarterlyPlan,
  evaluateDrift,
  allocateCans,
  defaultCans,
  solo401k,
  hireYourKids,
  augustaRule,
} from '../shared/engine';

const base = {
  state: 'TX',
  industry: 'consulting',
  revenue: 300_000,
  expenses: 80_000,
  weeklyHours: 40,
  weeksWorked: 48,
  shares: { delivery: 60, growth: 25, admin: 15 },
  filingStatus: 'single' as const,
};

test('rebalance always sums to exactly 100 with integers', () => {
  const cases: Array<[Record<string, number>, string, number]> = [
    [{ a: 60, b: 30, c: 10 }, 'a', 33],
    [{ a: 33, b: 33, c: 34 }, 'b', 77],
    [{ a: 100, b: 0, c: 0 }, 'a', 40],
    [{ a: 50, b: 25, c: 25 }, 'c', 150],
    [{ a: 50, b: 25, c: 25 }, 'c', -5],
  ];
  for (const [s, k, v] of cases) {
    const r = rebalance(s, k, v);
    assert.equal(Object.values(r).reduce((x, y) => x + y, 0), 100, JSON.stringify(r));
    Object.values(r).forEach((n) => assert.ok(Number.isInteger(n) && n >= 0));
  }
  // proportional: b and c keep their 3:1 ratio
  const r = rebalance({ a: 60, b: 30, c: 10 } as Record<string, number>, 'a', 20);
  assert.deepEqual(r, { a: 20, b: 60, c: 20 } as any);
  // all others at zero → split evenly
  assert.deepEqual(rebalance({ a: 100, b: 0, c: 0 } as Record<string, number>, 'a', 40), { a: 40, b: 30, c: 30 });
});

test('2026 brackets: single $100k taxable', () => {
  // 1,240 + 4,560 + 22% × 49,600 = 16,712
  assert.equal(Math.round(incomeTax(100_000, 'single')), 16_712);
  assert.equal(incomeTax(0, 'single'), 0);
});

test('FICA respects the 2026 wage base and Additional Medicare', () => {
  const f = ficaOnWages(100_000, 'single');
  assert.equal(Math.round(f.total), 15_300);
  const high = ficaOnWages(300_000, 'single');
  // SS capped at 184,500; Medicare uncapped; 0.9% over 200k
  const expected = 184_500 * 0.124 + 300_000 * 0.029 + 100_000 * 0.009;
  assert.equal(Math.round(high.total), Math.round(expected));
});

test('self-employment tax on $200k profit', () => {
  const se = selfEmploymentTax(200_000, 'single');
  const net = 200_000 * 0.9235; // 184,700 — just over the wage base
  const expected = 184_500 * 0.124 + net * 0.029;
  assert.equal(Math.round(se.total), Math.round(expected));
});

test('QBI: full 20% below threshold, SSTB fully phased out above range', () => {
  assert.equal(qbiDeduction({ qbi: 100_000, w2Wages: 0, taxableBeforeQbi: 150_000, status: 'single', sstb: true }), 20_000);
  assert.equal(qbiDeduction({ qbi: 400_000, w2Wages: 100_000, taxableBeforeQbi: 500_000, status: 'single', sstb: true }), 0);
  // Non-SSTB above range limited to 50% of W-2 wages
  assert.equal(qbiDeduction({ qbi: 400_000, w2Wages: 100_000, taxableBeforeQbi: 500_000, status: 'single', sstb: false }), 50_000);
  // Capped at 20% of taxable income
  assert.equal(qbiDeduction({ qbi: 100_000, w2Wages: 0, taxableBeforeQbi: 40_000, status: 'single', sstb: false }), 8_000);
});

test('pay split: recommended salary from role mix, savings positive and sane', () => {
  const r = calculatePaySplit(base);
  assert.equal(r.profit, 220_000);
  assert.equal(r.hours, 1920);
  assert.equal(r.lines.reduce((s, l) => s + l.share, 0), 100);
  assert.ok(r.recommendedSalary > 50_000 && r.recommendedSalary < 120_000, String(r.recommendedSalary));
  assert.equal(r.recommendedSalary, r.benchmarkSalary); // affordable
  assert.ok(r.annualSavings > 5_000 && r.annualSavings < 25_000, String(r.annualSavings));
  assert.equal(r.status, 'aligned');
});

test('pay split: unaffordable benchmark is capped by profit', () => {
  const r = calculatePaySplit({ ...base, industry: 'medical', revenue: 90_000, expenses: 30_000 });
  assert.ok(r.benchmarkSalary > r.affordableMax);
  assert.equal(r.recommendedSalary, r.affordableMax);
  assert.ok(r.recommendedSalary * 1.0765 <= r.profit + 1);
  assert.ok(r.notes.some((n) => n.includes('more than the business can afford')));
});

test('pay split: no profit → no-profit status, zero salary', () => {
  const r = calculatePaySplit({ ...base, revenue: 50_000, expenses: 60_000 });
  assert.equal(r.status, 'no-profit');
  assert.equal(r.recommendedSalary, 0);
  assert.equal(r.annualSavings, 0);
});

test('pay split: underpaying is flagged, overpaying costs money', () => {
  const rec = calculatePaySplit(base).recommendedSalary;
  const low = calculatePaySplit({ ...base, currentSalary: Math.round(rec * 0.5) });
  assert.equal(low.status, 'review');
  assert.ok(low.score < 60);
  const high = calculatePaySplit({ ...base, currentSalary: Math.round(rec * 1.4) });
  assert.equal(high.status, 'overpaying');
  assert.ok(high.currentVsRecommended > 0);
  const ok = calculatePaySplit({ ...base, currentSalary: rec });
  assert.equal(ok.status, 'aligned');
  assert.equal(ok.score, 100);
});

test('pay split: higher wage state raises the benchmark', () => {
  const tx = calculatePaySplit(base).benchmarkSalary;
  const ca = calculatePaySplit({ ...base, state: 'CA' }).benchmarkSalary;
  assert.ok(ca > tx);
});

test('pay split handles garbage input without NaN', () => {
  const r = calculatePaySplit({ ...base, revenue: NaN, expenses: undefined as any, weeklyHours: -4, shares: { delivery: 0, growth: 0, admin: 0 } });
  for (const v of [r.profit, r.recommendedSalary, r.annualSavings, r.score]) assert.ok(Number.isFinite(v));
});

test('quarterly plan spreads remaining salary and lists due dates', () => {
  const p = calculateQuarterlyPlan({ targetSalary: 100_000, ytdSalary: 50_000, profitBeforeSalary: 220_000, filingStatus: 'single', sstb: true, today: new Date('2026-07-10') });
  assert.equal(p.quarterNow, 3);
  assert.equal(p.quartersLeft, 2);
  assert.equal(p.salaryPerQuarter, 25_000);
  assert.equal(p.nextDueDate, '2026-09-15');
  assert.equal(p.schedule.filter((s) => s.past).length, 2);
});

test('drift fires on draws ahead of plan and revenue swings', () => {
  const ok = evaluateDrift({ plannedSalary: 100_000, plannedProfit: 200_000, ytdSalary: 50_000, ytdDistributions: 50_000 });
  assert.equal(ok.alerts.length, 0);
  const bad = evaluateDrift({ plannedSalary: 100_000, plannedProfit: 200_000, ytdSalary: 25_000, ytdDistributions: 60_000, baselineQuarterRevenue: 50_000, latestQuarterRevenue: 70_000 });
  assert.equal(bad.alerts.length, 2);
  const noSalary = evaluateDrift({ plannedSalary: 100_000, plannedProfit: 200_000, ytdSalary: 0, ytdDistributions: 10_000 });
  assert.match(noSalary.alerts[0].message, /no W-2 salary/);
});

test('six cans sum to savings', () => {
  const cans = allocateCans(12_000, defaultCans());
  assert.equal(cans.reduce((s, c) => s + c.amount, 0), 12_000);
  assert.equal(cans[0].amount, 6_000);
});

test('solo 401(k) 2026 limits', () => {
  const r = solo401k(100_000, 40);
  assert.equal(r.deferral, 24_500);
  assert.equal(r.employer, 25_000);
  assert.equal(r.total, 49_500);
  const big = solo401k(250_000, 55);
  assert.equal(big.deferral + big.employer, 72_000);
  assert.equal(big.catchUp, 8_000);
  const small = solo401k(20_000, 30);
  assert.ok(small.total <= 20_000);
});

test('hire your kids nets out FICA in an S-Corp', () => {
  const k = hireYourKids(2, 20_000, 0.24);
  assert.equal(k.perChild, 16_100);
  assert.ok(k.ficaCost > 0);
  assert.equal(k.net, k.incomeTaxShifted - k.ficaCost);
});

test('augusta rule caps at 14 days', () => {
  assert.equal(augustaRule(1000, 20, 0.24).days, 14);
  assert.equal(augustaRule(1000, 20, 0.24).rent, 14_000);
});
