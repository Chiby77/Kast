/**
 * Activation (First Value + 3 visits), earned rollovers, 48-hour gift passes,
 * store credit and the VIP Safe-to-Spend meter.
 */
import crypto from 'node:crypto';
import { GIFT_PASS, ROLLOVERS, TRIAL, evaluateRollover, evaluateTrial, isActive, memberStatus, tierById, type RolloverFrom, type RolloverState, type Tier } from '../shared/catalog.js';
import { ownerActivation, firmActivation, type Activation } from '../shared/activation.js';
import { all, getEntitlement, getProfile, id, json, now, one, run, type UserRow } from './db.js';

const firstEvent = async (userId: string, type: string) => (await one<{ created_at: string }>('SELECT created_at FROM events WHERE user_id = ? AND type = ? ORDER BY created_at ASC LIMIT 1', userId, type))?.created_at ?? null;

export async function ownerActivationFor(user: UserRow): Promise<Activation> {
  const e = await getEntitlement(user.id);
  const ws = (await getProfile(user.id)).workspace;
  const firstReportAt = (await one<{ t: string }>('SELECT MIN(created_at) AS t FROM reports WHERE user_id = ? AND client_id IS NULL', user.id))?.t ?? null;
  const conn = (await one<{ t: string }>('SELECT MIN(created_at) AS t FROM connections WHERE user_id = ?', user.id))?.t ?? null;
  const ledgerAt = ws.ledger?.importedAt ?? null;
  const matchAt = (await one<{ t: string }>("SELECT MIN(created_at) AS t FROM matches WHERE owner_id = ? AND status IN ('pending','active')", user.id))?.t ?? null;
  return ownerActivation(isActive(e) ? e.tier : null, {
    firstReportAt,
    legalPacketAt: await firstEvent(user.id, 'legal_packet'),
    augustaAt: await firstEvent(user.id, 'augusta_pdf'),
    syncAt: [conn, ledgerAt].filter(Boolean).sort()[0] ?? null,
    matchAt,
    payrollDoneAt: await firstEvent(user.id, 'payroll_done'),
  });
}

export async function firmActivationFor(user: UserRow): Promise<Activation> {
  const e = await getEntitlement(user.id);
  const f = await one<any>('SELECT brand FROM cpa_firms WHERE user_id = ?', user.id);
  return firmActivation({
    firstReportAt: (await one<{ t: string }>('SELECT MIN(created_at) AS t FROM reports WHERE user_id = ? AND client_id IS NOT NULL', user.id))?.t ?? null,
    firstProposalAt: (await one<{ t: string }>('SELECT MIN(created_at) AS t FROM offers WHERE firm_id = ?', user.id))?.t ?? null,
    brandAt: (await firstEvent(user.id, 'brand_saved')) ?? (json<any>(f?.brand, {}).logoDataUrl ? 'set' : null),
    importAt: await firstEvent(user.id, 'clients_imported'),
    hasAgent: isActive(e) && tierById(e.tier)!.features.includes('offerAgent'),
  });
}

/* ------------------------------------------------------------------ */
/* Rollovers                                                           */
/* ------------------------------------------------------------------ */

export async function startRolloverIfEligible(userId: string) {
  const e = await getEntitlement(userId);
  if (!isActive(e) || e.billing !== 'annual' || !(e.tier in ROLLOVERS)) return;
  if (await one('SELECT 1 FROM rollovers WHERE user_id = ? AND from_tier = ?', userId, e.tier)) return;
  await run('INSERT INTO rollovers (user_id, from_tier, started_at) VALUES (?,?,?)', userId, e.tier, now());
}

/** Codes that count as "this user's link": their referral code plus their gift passes. */
export async function linkCodes(user: UserRow) {
  return [user.referral_code, ...(await all<{ code: string }>('SELECT code FROM gift_passes WHERE owner_id = ?', user.id)).map((r) => r.code)];
}

export async function rolloverFor(user: UserRow): Promise<(RolloverState & { from: RolloverFrom; rewardChoice: string | null; rewardStatus: string | null; data: any }) | null> {
  const e = await getEntitlement(user.id);
  const row =
    (isActive(e) ? await one<any>('SELECT * FROM rollovers WHERE user_id = ? AND from_tier = ?', user.id, e.tier) : null) ??
    (await one<any>("SELECT * FROM rollovers WHERE user_id = ? AND reward_status IS NOT NULL ORDER BY started_at DESC LIMIT 1", user.id));
  if (!row) return null;
  const from = row.from_tier as RolloverFrom;
  const data = json<any>(row.data, {});
  const codes = await linkCodes(user);
  const marks = codes.map(() => '?').join(',');
  const uniqueClicks = (await one<{ n: number }>(`SELECT COUNT(DISTINCT visitor) AS n FROM ref_clicks WHERE code IN (${marks}) AND created_at >= ?`, ...codes, row.started_at))?.n ?? 0;
  const paid = await all<{ paid_at: string; role: string | null }>("SELECT r.paid_at, u.role FROM referrals r JOIN users u ON u.id = r.referred_user_id WHERE r.referrer_id = ? AND r.status = 'paid' AND r.paid_at >= ?", user.id, row.started_at);
  const firstReportAt = (await one<{ t: string }>('SELECT MIN(created_at) AS t FROM reports WHERE user_id = ? AND client_id IS NULL AND created_at >= ?', user.id, row.started_at))?.t ?? null;
  const legal = (await one<{ t: string }>("SELECT MIN(created_at) AS t FROM events WHERE user_id = ? AND type = 'legal_packet' AND created_at >= ?", user.id, row.started_at))?.t ?? null;
  const clientReportDates = (await all<{ created_at: string }>('SELECT created_at FROM reports WHERE user_id = ? AND client_id IS NOT NULL AND created_at >= ?', user.id, row.started_at)).map((r) => r.created_at);
  const pledgeAt = (await one<{ pledge_signed_at: string | null }>('SELECT pledge_signed_at FROM cpa_firms WHERE user_id = ?', user.id))?.pledge_signed_at ?? null;
  const state = evaluateRollover(from, {
    startedAt: row.started_at,
    today: new Date(),
    // Reports made just before the challenge started still count as the first result.
    firstReportAt: firstReportAt ?? (await one<{ t: string }>('SELECT MIN(created_at) AS t FROM reports WHERE user_id = ? AND client_id IS NULL', user.id))?.t ?? null,
    legalPacketAt: legal ?? (await firstEvent(user.id, 'legal_packet')),
    reviewAt: data.reviewAt ?? null,
    socialAt: data.socialAt ?? null,
    uniqueClicks,
    paidOwnerReferralDates: paid.filter((p) => p.role !== 'cpa').map((p) => p.paid_at),
    paidFirmReferralDates: paid.filter((p) => p.role === 'cpa').map((p) => p.paid_at),
    clientReportDates,
    caseStudyAt: data.caseStudyAt ?? null,
    pledgeAt,
  });
  // The earliest possible "start" for steps done before the window: treat as done at start.
  return { ...state, from, rewardChoice: row.reward_choice, rewardStatus: row.reward_status, data };
}

export async function updateRolloverData(userId: string, from: string, patch: Record<string, unknown>) {
  const row = await one<any>('SELECT data FROM rollovers WHERE user_id = ? AND from_tier = ?', userId, from);
  if (!row) return false;
  await run('UPDATE rollovers SET data = ? WHERE user_id = ? AND from_tier = ?', JSON.stringify({ ...json<any>(row.data, {}), ...patch }), userId, from);
  return true;
}

/* ------------------------------------------------------------------ */
/* Gift passes                                                         */
/* ------------------------------------------------------------------ */

const PASS_MS = GIFT_PASS.hours * 3_600_000;

export async function ensureGiftPasses(user: UserRow) {
  const have = await all<any>('SELECT * FROM gift_passes WHERE owner_id = ? ORDER BY created_at ASC', user.id);
  for (let k = have.length; k < GIFT_PASS.perChallenger; k++) {
    const code = `${user.referral_code}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    await run('INSERT INTO gift_passes (code, owner_id, created_at) VALUES (?,?,?)', code, user.id, now());
  }
  return await giftPassesFor(user.id);
}

export function passState(p: { first_opened_at: string | null; redeemed_by: string | null }, nowMs = Date.now()) {
  if (p.redeemed_by) return { state: 'redeemed' as const, expiresAt: null };
  if (!p.first_opened_at) return { state: 'unopened' as const, expiresAt: null };
  const exp = new Date(p.first_opened_at).getTime() + PASS_MS;
  return exp > nowMs ? { state: 'ticking' as const, expiresAt: new Date(exp).toISOString() } : { state: 'expired' as const, expiresAt: new Date(exp).toISOString() };
}

export async function giftPassesFor(userId: string) {
  const rows = await all<any>('SELECT g.*, u.name AS friend_name, (SELECT status FROM referrals r WHERE r.referred_user_id = g.redeemed_by) AS ref_status FROM gift_passes g LEFT JOIN users u ON u.id = g.redeemed_by WHERE g.owner_id = ? ORDER BY g.created_at ASC', userId);
  return rows.map((r) => ({ code: r.code, ...passState(r), friend: r.friend_name ? String(r.friend_name).split(' ')[0] : null, paid: r.ref_status === 'paid' }));
}

/** Public lookup; opening the link for the first time starts the 48-hour clock. */
export async function openPass(code: string, start: boolean) {
  const p = await one<any>('SELECT g.*, u.name AS owner_name FROM gift_passes g JOIN users u ON u.id = g.owner_id WHERE g.code = ?', code);
  if (!p) return null;
  if (start && !p.first_opened_at && !p.redeemed_by) {
    p.first_opened_at = now();
    await run('UPDATE gift_passes SET first_opened_at = ? WHERE code = ? AND first_opened_at IS NULL', p.first_opened_at, code);
  }
  const s = passState(p);
  return { code, from: String(p.owner_name).split(' ')[0], ...s, discount: GIFT_PASS.discount, bonusValue: GIFT_PASS.bonusValue };
}

/** A friend's guest pricing is valid only while their pass is ticking. */
export async function guestPassValid(userId: string) {
  const p = await one<any>('SELECT * FROM gift_passes WHERE redeemed_by = ?', userId);
  if (!p?.first_opened_at) return false;
  return Date.now() < new Date(p.first_opened_at).getTime() + PASS_MS;
}

export function visitorKey(ip: string | undefined, ua: string | undefined) {
  return crypto.createHash('sha256').update(`${ip ?? ''}|${ua ?? ''}`).digest('hex').slice(0, 24);
}

/* ------------------------------------------------------------------ */
/* Store credit                                                        */
/* ------------------------------------------------------------------ */

export async function creditBalance(userId: string) {
  return Math.round(((await one<{ n: number }>('SELECT COALESCE(SUM(amount), 0) AS n FROM credits WHERE user_id = ?', userId))?.n ?? 0) * 100) / 100;
}

export async function addCredit(userId: string, amount: number, reason: string) {
  await run('INSERT INTO credits (id, user_id, amount, reason, created_at) VALUES (?,?,?,?,?)', id('crd'), userId, amount, reason, now());
}

/* ------------------------------------------------------------------ */
/* VIP Safe-to-Spend meter                                             */
/* ------------------------------------------------------------------ */

export function safeToSpend(p: { distributions: number; ytdDistributions: number; estimatedRemaining: number; today?: Date }) {
  const today = p.today ?? new Date();
  const yearEnd = new Date(today.getFullYear(), 11, 31);
  const weeksLeft = Math.max(1, Math.ceil((yearEnd.getTime() - today.getTime()) / (7 * 86_400_000)));
  const remaining = Math.max(0, p.distributions - p.ytdDistributions);
  // Distributions are already after salary and payroll tax; hold back the
  // estimated personal tax still due on this year's income before spending.
  const spendable = Math.max(0, remaining - p.estimatedRemaining);
  return { weekly: Math.round(spendable / weeksLeft), weeksLeft, remaining: Math.round(remaining), heldForTax: Math.round(Math.min(remaining, p.estimatedRemaining)) };
}

/* ------------------------------------------------------------------ */
/* 90-day accountability trial                                         */
/* ------------------------------------------------------------------ */

export async function trialFor(user: UserRow) {
  const row = await one<any>('SELECT * FROM trials WHERE user_id = ?', user.id);
  if (!row) return null;
  const data = json<any>(row.data, {});
  const paid = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ? AND status = 'paid' AND paid_at >= ?", user.id, row.started_at))?.n ?? 0;
  const state = evaluateTrial({
    startedAt: row.started_at,
    today: new Date(),
    firstReportAt: (await one<{ t: string }>('SELECT MIN(created_at) AS t FROM reports WHERE user_id = ? AND client_id IS NULL', user.id))?.t ?? null,
    payrollDoneAt: await firstEvent(user.id, 'payroll_done'),
    reviewAt: data.reviewAt ?? null,
    socialAt: data.socialAt ?? null,
    paidReferrals: paid,
  });
  return { ...state, startedAt: row.started_at, feeStatus: row.fee_status as string | null, data };
}

export async function updateTrialData(userId: string, patch: Record<string, unknown>) {
  const row = await one<any>('SELECT data FROM trials WHERE user_id = ?', userId);
  if (!row) return false;
  await run('UPDATE trials SET data = ? WHERE user_id = ?', JSON.stringify({ ...json<any>(row.data, {}), ...patch }), userId);
  return true;
}

export { TRIAL };

/* ------------------------------------------------------------------ */
/* Member status (Silver / Gold / Diamond)                             */
/* ------------------------------------------------------------------ */

export async function memberStatusFor(userId: string) {
  const e = await getEntitlement(userId);
  if (!isActive(e)) return null;
  const first = (await one<{ t: string }>('SELECT MIN(created_at) AS t FROM payments WHERE user_id = ?', userId))?.t ?? e.startedAt ?? null;
  const monthsActive = first ? Math.floor((Date.now() - new Date(first).getTime()) / (30.44 * 86_400_000)) : 0;
  const prepaid = await all<{ data: string }>("SELECT data FROM events WHERE user_id = ? AND type = 'continuity_prepaid'", userId);
  const prepaidMonths = Math.max(0, ...prepaid.map((r) => Number(json<any>(r.data, {}).months) || 0));
  return memberStatus({ billing: e.billing, monthsActive, prepaidMonths });
}

export { tierById, type Tier };
