import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BONUSES,
  TIERS,
  bonusUnlocked,
  entitledBonusIds,
  evaluateTriggers,
  evaluateRollover,
  bonusValue,
  tierById,
  cpaShareOf,
  addonById,
  hasFeature,
  pdfAllowance,
  seatLimit,
  upgradeDifference,
  validatePledge,
  type Entitlement,
  type TriggerContext,
} from '../shared/catalog';
import { matchFirms, ratingStatus, type FirmCandidate } from '../shared/matching';
import { prescribe } from '../shared/prescribe';
import { ownerActivation } from '../shared/activation';

const ent = (tier: any, billing: 'monthly' | 'annual' = 'annual', role: any = undefined): Entitlement => ({
  role: role ?? TIERS.find((t) => t.id === tier)!.role,
  tier,
  billing,
  status: 'active',
  addons: [],
  grantedBonuses: [],
});

test('bonus isolation per tier and billing', () => {
  assert.deepEqual(entitledBonusIds(ent('solo')), ['legal-packet', 'payroll-blueprint']);
  assert.deepEqual(entitledBonusIds(ent('steady')), ['legal-packet', 'payroll-blueprint', 'augusta']);
  // Continuity: the $997 legal packet is a day-1 bonus on monthly plans too
  assert.deepEqual(entitledBonusIds(ent('steady', 'monthly')), ['legal-packet', 'payroll-blueprint']);
  assert.equal(entitledBonusIds(ent('vip')).length, 6);
  assert.deepEqual(entitledBonusIds(ent('scale')), ['white-label', 'staff-sop']);
  assert.deepEqual(entitledBonusIds(ent('signature')), ['white-label', 'staff-sop', 'backbook-scanner', 'ai-proposals']);
  assert.equal(entitledBonusIds(ent('partner')).length, 6);
  assert.ok(!entitledBonusIds(ent('partner', 'monthly')).includes('vip-leads'));
});

test('category-king prices and bonus stacks', () => {
  assert.deepEqual(TIERS.map((t) => t.annual), [797, 1497, 2497, 2997, 5997, 11997]);
  assert.deepEqual(TIERS.map((t) => t.monthly), [89, 159, 249, 297, 597, 1197]);
  assert.equal(bonusValue(tierById('solo')!), 1297);
  assert.equal(bonusValue(tierById('steady')!), 1647);
  assert.equal(bonusValue(tierById('vip')!), 3047);
  assert.equal(bonusValue(tierById('scale')!), 1200);
  assert.equal(bonusValue(tierById('signature')!), 3450);
  assert.equal(bonusValue(tierById('partner')!), 6450);
  // every bonus says what it's worth, why, and how it's used
  for (const b of BONUSES) assert.ok(b.value > 0 && b.marketPrice && b.howToUse && b.fear, b.id);
});

test('CPA split: 80/20 on filing, fixed $500 on audit defense', () => {
  assert.equal(cpaShareOf(addonById('filing')!, 1900), 1520);
  assert.equal(cpaShareOf(addonById('audit-defense')!, 997), 500);
  assert.equal(cpaShareOf(addonById('bookkeeping')!, 297), 237.6);
  assert.equal(cpaShareOf(addonById('solo401k')!, 1497), 0);
});

test('categories never leak across roles', () => {
  const vip = ent('vip');
  for (const b of BONUSES.filter((b) => b.role === 'cpa')) assert.equal(bonusUnlocked(vip, b), false);
  assert.equal(hasFeature(ent('partner'), 'cpaMatch'), false);
  assert.equal(hasFeature(ent('vip'), 'clients'), false);
});

test('guest pass grants one bonus even without a plan', () => {
  const e: Entitlement = { role: null, tier: null, billing: null, status: 'none', addons: [], grantedBonuses: ['augusta'] };
  assert.deepEqual(entitledBonusIds(e), ['augusta']);
});

test('quotas and seats', () => {
  assert.equal(pdfAllowance(ent('solo')), 4);
  assert.equal(pdfAllowance(ent('steady')), null);
  assert.equal(seatLimit(ent('scale')), 25);
  assert.equal(seatLimit(ent('signature')), 75);
  assert.equal(seatLimit(ent('partner')), null);
  assert.equal(pdfAllowance({ ...ent('vip'), status: 'canceled' }), 0);
});

test('upgrade differences', () => {
  assert.equal(upgradeDifference('solo', 'steady', 'annual'), 700);
  assert.equal(upgradeDifference('steady', 'vip', 'annual'), 1000);
  assert.equal(upgradeDifference('scale', 'signature', 'annual'), 3000);
  assert.equal(upgradeDifference('signature', 'partner', 'annual'), 6000);
});

const ctx = (over: Partial<TriggerContext>): TriggerContext => ({
  entitlement: ent('solo'),
  pdfsThisYear: 0,
  revenueChangePct: 0,
  annualSavings: 0,
  driftAlertsLast30d: 0,
  profit: 100_000,
  salary: 60_000,
  priorIrsNotice: false,
  booksBehind: false,
  monthsActive: 1,
  today: new Date('2026-05-01'),
  cpaKickoffDone: false,
  seatsUsed: 0,
  closedWon: 0,
  reportsGenerated: 0,
  daysActive: 10,
  ...over,
});

test('triggers fire at the agreed moments only', () => {
  assert.equal(evaluateTriggers(ctx({})).length, 0);
  assert.equal(evaluateTriggers(ctx({ pdfsThisYear: 2 }))[0].id, 'solo-to-steady');
  assert.equal(evaluateTriggers(ctx({ revenueChangePct: 22 }))[0].id, 'solo-to-steady');
  assert.equal(evaluateTriggers(ctx({ entitlement: ent('steady'), annualSavings: 6000 }))[0].id, 'steady-to-vip');
  assert.ok(!evaluateTriggers(ctx({ profit: 150_000 })).some((t) => t.id === 'addon-401k'));
  assert.ok(evaluateTriggers(ctx({ profit: 150_000, firstValue: true })).some((t) => t.id === 'addon-401k'));
  const vip = ent('vip');
  assert.ok(evaluateTriggers(ctx({ entitlement: vip, salary: 30_000 })).some((t) => t.id === 'addon-defense'));
  assert.ok(evaluateTriggers(ctx({ entitlement: vip, today: new Date('2026-11-05') })).some((t) => t.id === 'addon-filing'));
  assert.ok(!evaluateTriggers(ctx({ entitlement: vip, today: new Date('2026-05-05') })).some((t) => t.id === 'addon-filing'));
  // CPA-delivered add-ons point owners without a CPA to Own Your Time instead
  assert.ok(evaluateTriggers(ctx({ salary: 30_000, today: new Date('2026-11-05') })).filter((t) => t.id === 'addon-defense' || t.id === 'addon-filing').every((t) => t.kind === 'upgrade' && t.target === 'vip'));
  assert.equal(evaluateTriggers(ctx({ entitlement: ent('scale'), seatsUsed: 22 }))[0].id, 'scale-to-signature');
  assert.equal(evaluateTriggers(ctx({ entitlement: ent('signature'), closedWon: 3 }))[0].id, 'signature-to-partner');
  // CPA never sees owner add-ons
  assert.ok(!evaluateTriggers(ctx({ entitlement: ent('partner'), profit: 900_000 })).some((t) => t.kind === 'addon' && t.target === 'solo401k'));
});

test('60-day challenge: all 4 milestones, on time, no cash refund', () => {
  const start = '2026-05-01T00:00:00.000Z';
  const ok = {
    startedAt: start,
    today: new Date('2026-06-01'),
    firstReportAt: '2026-05-02T00:00:00Z',
    legalPacketAt: '2026-05-03T00:00:00Z',
    reviewAt: '2026-05-10T00:00:00Z',
    socialAt: '2026-05-12T00:00:00Z',
    uniqueClicks: 4,
    paidOwnerReferralDates: ['2026-05-20T00:00:00Z', '2026-05-21T00:00:00Z', '2026-05-25T00:00:00Z'],
  };
  const done = evaluateRollover('steady', ok);
  assert.equal(done.status, 'earned');
  assert.equal(done.difference, 1000);
  assert.equal(done.storeCredit, 1871);
  assert.deepEqual(done.rule.rewards, ['rollover', 'store-credit']);
  // only 2 friends → still active
  assert.equal(evaluateRollover('steady', { ...ok, paidOwnerReferralDates: ok.paidOwnerReferralDates.slice(0, 2) }).status, 'active');
  // social post without 3 unique clicks doesn't count
  assert.equal(evaluateRollover('steady', { ...ok, uniqueClicks: 2 }).steps.find((s) => s.id === 'social')!.done, false);
  // legal packet on day 9 misses milestone 1's 7-day deadline → disqualified
  assert.equal(evaluateRollover('steady', { ...ok, legalPacketAt: '2026-05-09T00:00:00Z' }).status, 'disqualified');
  // nothing done by day 61 → expired
  assert.equal(evaluateRollover('steady', { startedAt: start, today: new Date('2026-07-05') }).status, 'expired');
});

test('rollover rules for the other tiers', () => {
  const start = '2026-05-01T00:00:00.000Z';
  assert.equal(evaluateRollover('solo', { startedAt: start, today: new Date('2026-05-20'), firstReportAt: '2026-05-03T00:00:00Z', paidOwnerReferralDates: ['2026-05-10T00:00:00Z', '2026-05-11T00:00:00Z'] }).status, 'earned');
  assert.equal(evaluateRollover('scale', { startedAt: start, today: new Date('2026-06-01'), clientReportDates: Array(10).fill('2026-05-05T00:00:00Z'), caseStudyAt: '2026-05-06T00:00:00Z' }).status, 'earned');
  assert.equal(evaluateRollover('signature', { startedAt: start, today: new Date('2026-06-01'), pledgeAt: '2026-04-01T00:00:00Z', paidFirmReferralDates: ['2026-05-07T00:00:00Z', '2026-05-08T00:00:00Z'] }).status, 'earned');
  assert.equal(evaluateRollover('signature', { startedAt: start, today: new Date('2026-06-01'), pledgeAt: '2026-04-01T00:00:00Z', paidOwnerReferralDates: ['2026-05-07T00:00:00Z'] }).status, 'active');
});

test('menu upsell: unsell, prescribe, A or B', () => {
  const lean = prescribe({ revenue: 120_000, profit: 90_000, annualSavings: 6_000, kids: 0, volatile: false, booksBehind: false, priorIrsNotice: false });
  assert.equal(lean.tier, 'solo');
  assert.ok(lean.unsell.some((u) => u.title.includes('Solo 401(k)')));
  assert.ok(lean.unsell.some((u) => u.title.includes('family payroll')));
  assert.ok(lean.anchor.total.includes('$3,800'));
  assert.equal(lean.downsell.scope, null);
  const moving = prescribe({ revenue: 220_000, profit: 160_000, annualSavings: 11_400, kids: 2, volatile: true, booksBehind: false, priorIrsNotice: false });
  assert.equal(moving.tier, 'steady');
  assert.deepEqual(moving.addons, ['hire-kids', 'solo401k']);
  assert.equal(moving.optionB.tier, 'vip');
  assert.equal(moving.downsell.scope?.tier, 'solo');
  assert.ok(moving.downsell.scope!.loses.some((l) => l.includes('Augusta')));
  assert.ok(moving.prescription.includes('$11,400'));
  const messy = prescribe({ revenue: 400_000, profit: 300_000, annualSavings: 20_000, kids: 0, volatile: true, booksBehind: true, priorIrsNotice: false });
  assert.equal(messy.optionB.tier, 'vip');
  assert.equal(messy.optionB.recommended, true);
  assert.ok(messy.addons.includes('clean-books'));
});

test('3-visit activation', () => {
  const none = { firstReportAt: null, legalPacketAt: null, augustaAt: null, syncAt: null, matchAt: null, payrollDoneAt: null };
  assert.equal(ownerActivation('steady', none).current, 1);
  const v1 = ownerActivation('steady', { ...none, firstReportAt: '2026-05-01' });
  assert.equal(v1.current, 2);
  assert.ok(v1.nextCoupon?.includes('$997'));
  assert.equal(ownerActivation('steady', { ...none, firstReportAt: 'a', legalPacketAt: 'b', syncAt: 'c' }).fully, true);
  assert.equal(ownerActivation('vip', { ...none, firstReportAt: 'a', legalPacketAt: 'b' }).visits[2].key, 'cpa');
});

test('pledge requires every box, a name and a license', () => {
  assert.ok(validatePledge({ pledge: {} as any, signatureName: '', licenseNumber: '' }).length >= 8);
  const all = { practitioner: true, voucher: true, reviews: true, sla: true, platform: true, defense: true };
  assert.deepEqual(validatePledge({ pledge: all, signatureName: 'Jane Doe', licenseNumber: 'CPA-12345' }), []);
});

const firm = (o: Partial<FirmCandidate>): FirmCandidate => ({
  firmId: 'f',
  firmName: 'Firm',
  licensedStates: ['TX'],
  niches: [],
  techStack: [],
  returnsVolume: '50-150',
  monthlyCapacity: 5,
  activeMatchesThisMonth: 0,
  rating: null,
  verified: true,
  pledgeSigned: true,
  paused: false,
  priorityCredits: 0,
  ...o,
});

test('matching: hard filters then weighted score', () => {
  const firms = [
    firm({ firmId: 'a', firmName: 'A', niches: ['tech'], techStack: ['Gusto', 'QuickBooks Online'] }),
    firm({ firmId: 'b', firmName: 'B', niches: ['consulting'] }),
    firm({ firmId: 'c', firmName: 'C', licensedStates: ['CA'], niches: ['tech'] }),
    firm({ firmId: 'd', firmName: 'D', niches: ['tech'], activeMatchesThisMonth: 5 }),
    firm({ firmId: 'e', firmName: 'E', niches: ['tech'], pledgeSigned: false }),
    firm({ firmId: 'f', firmName: 'F', niches: ['tech'], rating: 3.9 }),
  ];
  const m = matchFirms(firms, { state: 'TX', industry: 'tech', tools: ['Gusto'], profit: 200_000 });
  assert.deepEqual(m.map((x) => x.firmId), ['a', 'b']);
  assert.ok(m[0].score > m[1].score);
});

test('rating auto-pause below 4.3 after 3 ratings', () => {
  assert.deepEqual(ratingStatus([5, 4, 3]), { rating: 4, paused: true });
  assert.deepEqual(ratingStatus([3]), { rating: 3, paused: false });
  assert.deepEqual(ratingStatus([5, 5, 4]), { rating: 4.7, paused: false });
});

test('point-of-pain triggers', async () => {
  const { evaluateTriggers, memberStatus, evaluateTrial, cpaValueUnlocked } = await import('../shared/catalog');
  const base = { pdfsThisYear: 0, revenueChangePct: 0, annualSavings: 9000, driftAlertsLast30d: 0, profit: 180_000, salary: 90_000, priorIrsNotice: false, booksBehind: false, monthsActive: 1, today: new Date('2026-07-01'), cpaKickoffDone: false, seatsUsed: 0, closedWon: 0, reportsGenerated: 0, daysActive: 10, kids: 2 };
  const steady = { role: 'owner' as const, tier: 'steady' as const, billing: 'annual' as const, status: 'active' as const, addons: [], grantedBonuses: [] };
  // No first win yet: no 401(k)/kids pitch.
  assert.ok(!evaluateTriggers({ ...base, entitlement: steady }).some((t) => t.target === 'solo401k'));
  const won = evaluateTriggers({ ...base, entitlement: steady, firstValue: true });
  assert.ok(won.some((t) => t.target === 'solo401k') && won.some((t) => t.target === 'hire-kids'));
  // Tax season for a non-VIP points to VIP.
  const season = evaluateTriggers({ ...base, entitlement: steady, today: new Date('2026-12-01') });
  assert.equal(season.find((t) => t.id === 'addon-filing')?.target, 'vip');
  assert.equal(memberStatus({ billing: 'monthly', monthsActive: 2 }).level, 'silver');
  assert.equal(memberStatus({ billing: 'monthly', monthsActive: 7 }).level, 'gold');
  assert.equal(memberStatus({ billing: 'annual', monthsActive: 0 }).level, 'diamond');
  const t = evaluateTrial({ startedAt: '2026-01-01T00:00:00Z', today: new Date('2026-01-20T00:00:00Z'), firstReportAt: null, payrollDoneAt: null, reviewAt: null, socialAt: null, paidReferrals: 0 });
  assert.equal(t.status, 'missed');
  assert.equal(evaluateTrial({ startedAt: '2026-01-01T00:00:00Z', today: new Date('2026-02-01T00:00:00Z'), firstReportAt: '2026-01-02T00:00:00Z', payrollDoneAt: '2026-01-05T00:00:00Z', reviewAt: 'x', socialAt: 'y', paidReferrals: 3 }).status, 'met');
  assert.equal(cpaValueUnlocked(1, 20), false);
  assert.equal(cpaValueUnlocked(3, 20), true);
});
