import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BONUSES,
  TIERS,
  bonusUnlocked,
  entitledBonusIds,
  evaluateTriggers,
  evaluateChallenge,
  hasFeature,
  pdfAllowance,
  seatLimit,
  upgradeDifference,
  validatePledge,
  type Entitlement,
  type TriggerContext,
} from '../shared/catalog';
import { matchFirms, ratingStatus, type FirmCandidate } from '../shared/matching';

const ent = (tier: any, billing: 'monthly' | 'annual' = 'annual', role: any = undefined): Entitlement => ({
  role: role ?? TIERS.find((t) => t.id === tier)!.role,
  tier,
  billing,
  status: 'active',
  addons: [],
  grantedBonuses: [],
});

test('bonus isolation per tier and billing', () => {
  assert.deepEqual(entitledBonusIds(ent('solo')), ['payroll-video', 'accountable-plan']);
  assert.deepEqual(entitledBonusIds(ent('steady')), ['payroll-video', 'accountable-plan', 'augusta', 'irs-notice']);
  assert.deepEqual(entitledBonusIds(ent('steady', 'monthly')), ['payroll-video', 'accountable-plan']);
  assert.equal(entitledBonusIds(ent('vip')).length, 5);
  assert.deepEqual(entitledBonusIds(ent('scale')), ['staff-sop', 'pitch-deck']);
  assert.deepEqual(entitledBonusIds(ent('signature')), ['staff-sop', 'pitch-deck', 'reactivation']);
  assert.equal(entitledBonusIds(ent('partner')).length, 4);
  assert.deepEqual(entitledBonusIds(ent('partner', 'monthly')), ['staff-sop', 'pitch-deck']);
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
  assert.equal(upgradeDifference('solo', 'steady', 'annual'), 500);
  assert.equal(upgradeDifference('steady', 'vip', 'annual'), 800);
  assert.equal(upgradeDifference('scale', 'signature', 'annual'), 2597);
  assert.equal(upgradeDifference('signature', 'partner', 'annual'), 5000);
  assert.equal(upgradeDifference('steady', 'vip', 'monthly'), 90);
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
  assert.ok(evaluateTriggers(ctx({ profit: 150_000 })).some((t) => t.id === 'addon-401k'));
  const vip = ent('vip');
  assert.ok(evaluateTriggers(ctx({ entitlement: vip, salary: 30_000 })).some((t) => t.id === 'addon-defense'));
  assert.ok(evaluateTriggers(ctx({ entitlement: vip, today: new Date('2026-11-05') })).some((t) => t.id === 'addon-filing'));
  assert.ok(!evaluateTriggers(ctx({ entitlement: vip, today: new Date('2026-05-05') })).some((t) => t.id === 'addon-filing'));
  // CPA-delivered add-ons aren't pushed to owners who have no CPA
  assert.ok(!evaluateTriggers(ctx({ salary: 30_000, today: new Date('2026-11-05') })).some((t) => t.id === 'addon-defense' || t.id === 'addon-filing'));
  assert.equal(evaluateTriggers(ctx({ entitlement: ent('scale'), seatsUsed: 25 }))[0].id, 'scale-to-signature');
  assert.equal(evaluateTriggers(ctx({ entitlement: ent('signature'), closedWon: 3 }))[0].id, 'signature-to-partner');
  // CPA never sees owner add-ons
  assert.ok(!evaluateTriggers(ctx({ entitlement: ent('partner'), profit: 900_000 })).some((t) => t.kind === 'addon' && t.target === 'solo401k'));
});

test('challenge only completes with 2 paid referrals inside 60 days', () => {
  const base = { entitlement: ent('steady'), startedAt: '2026-05-01', onboarded: true, reportGenerated: true, ledgerConnected: true, today: new Date('2026-06-01') };
  assert.equal(evaluateChallenge({ ...base, paidReferrals: 1 }).complete, false);
  const done = evaluateChallenge({ ...base, paidReferrals: 2 });
  assert.equal(done.complete, true);
  assert.equal(done.upgradeCost, 800);
  assert.equal(evaluateChallenge({ ...base, paidReferrals: 2, today: new Date('2026-07-15') }).complete, false);
  assert.equal(evaluateChallenge({ ...base, entitlement: ent('steady', 'monthly'), paidReferrals: 2 }).eligible, false);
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
