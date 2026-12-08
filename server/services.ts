import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  ADDONS,
  BONUSES,
  bonusLockReason,
  bonusUnlocked,
  evaluateTriggers,
  addonIncluded,
  hasFeature,
  isActive,
  pdfAllowance,
  seatLimit,
  tierById,
  type Entitlement,
  type OwnerIntake,
} from '../shared/catalog.js';
import { calculatePaySplit, calculateQuarterlyPlan, evaluateDrift, defaultCans, allocateCans } from '../shared/engine.js';
import { planFromIntake, sanitizePlan, type OwnerPlan } from '../shared/defaults.js';
import { ratingStatus, type FirmCandidate } from '../shared/matching.js';
import { DATA_DIR, putFile, getFile, all, countEvents, getEntitlement, getProfile, id, json, now, one, run, type UserRow } from './db.js';
import { renderReport, dataFingerprint, type ReportBrand } from './pdf.js';
import { planEnvName, planId, billingConfigured, prepayEnvName } from './whop.js';
import { creditBalance, ensureGiftPasses, memberStatusFor, ownerActivationFor, rolloverFor, safeToSpend, trialFor } from './growth.js';

export const yearStart = (d = new Date()) => `${d.getFullYear()}-01-01T00:00:00.000Z`;

export async function ownerPlan(user: UserRow): Promise<OwnerPlan> {
  const p = await getProfile(user.id);
  const seeded = planFromIntake(p.intake as OwnerIntake | null, user.name);
  return p.workspace.plan ? sanitizePlan(p.workspace.plan, seeded) : seeded;
}

export async function pulseDue(userId: string, createdAt: string, today = new Date()): Promise<boolean> {
  const day = today.getDate();
  const inWindow = (day >= 1 && day <= 3) || (day >= 15 && day <= 17);
  if (!inWindow) return false;
  if (Date.now() - new Date(createdAt).getTime() < 7 * 86_400_000) return false;
  const cycleStart = new Date(today.getFullYear(), today.getMonth(), day >= 15 ? 15 : 1).toISOString();
  return !await one('SELECT 1 FROM feedback WHERE user_id = ? AND kind = ? AND created_at >= ?', userId, 'pulse', cycleStart);
}

export async function bonusView(e: Entitlement, role: 'owner' | 'cpa') {
  const links = Object.fromEntries((await all<{ bonus_id: string; url: string }>('SELECT bonus_id, url FROM bonus_links')).map((r) => [r.bonus_id, r.url]));
  return BONUSES.filter((b) => b.role === role).map((b) => {
    const unlocked = bonusUnlocked(e, b);
    return { ...b, unlocked, lockReason: bonusLockReason(e, b), url: unlocked ? links[b.id] ?? null : null };
  });
}

/**
 * $500 Form 1120-S voucher rules (VIP annual only):
 *  - activate within 14 days: a CPA match must be chosen within 14 days of starting Own Your Time
 *  - use by Feb 15 following the start of the VIP year
 *  - capped at 25 vouchers per state per calendar quarter
 */
export const VOUCHER_SLOTS_PER_STATE_QUARTER = 25;
export async function voucherStatus(userId: string, today = new Date()): Promise<{ eligible: boolean; reason: string | null; expires: string | null }> {
  const e = await getEntitlement(userId);
  if (!(e.status === 'active' && e.tier === 'vip' && e.billing === 'annual')) return { eligible: false, reason: 'Included with Own Your Time on annual billing.', expires: null };
  if (e.addons.includes('filing') || await one("SELECT 1 FROM events WHERE user_id = ? AND type = 'voucher_used'", userId)) return { eligible: false, reason: 'Voucher already used.', expires: null };
  const start = new Date(e.startedAt ?? today.toISOString());
  const match = await one<{ created_at: string }>("SELECT created_at FROM matches WHERE owner_id = ? AND status IN ('pending','active') ORDER BY created_at ASC LIMIT 1", userId);
  const activateBy = new Date(start.getTime() + 14 * 86_400_000);
  if (!match && today > activateBy) return { eligible: false, reason: 'The voucher activates when you choose your CPA within 14 days of joining — that window has passed.', expires: null };
  if (match && new Date(match.created_at) > activateBy) return { eligible: false, reason: 'Your CPA was chosen after the 14-day activation window.', expires: null };
  const feb15 = new Date(start.getMonth() >= 1 && !(start.getMonth() === 1 && start.getDate() <= 15) ? start.getFullYear() + 1 : start.getFullYear(), 1, 15, 23, 59, 59);
  if (today > feb15) return { eligible: false, reason: 'Voucher expired on February 15.', expires: feb15.toISOString() };
  const state = (await getProfile(userId)).workspace.plan?.state ?? null;
  const qStart = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1).toISOString();
  const used = (await all<{ data: string }>("SELECT data FROM events WHERE type = 'voucher_used' AND created_at >= ?", qStart)).filter((r) => json<any>(r.data, {}).state === state).length;
  if (used >= VOUCHER_SLOTS_PER_STATE_QUARTER) return { eligible: false, reason: `This quarter's ${VOUCHER_SLOTS_PER_STATE_QUARTER} voucher slots for your state are taken. New slots open next quarter.`, expires: feb15.toISOString() };
  return { eligible: true, reason: match ? null : `Choose your CPA by ${activateBy.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} to keep it.`, expires: feb15.toISOString() };
}

export async function addonView(e: Entitlement, userId: string, role: 'owner' | 'cpa', unlocked = { cpaValue: false }) {
  const requests = await all<{ addon_id: string; status: string }>('SELECT addon_id, status FROM addon_requests WHERE user_id = ?', userId);
  const voucher = role === 'owner' ? await voucherStatus(userId) : null;
  // Value-first gate: hidden offers stay hidden until the customer has already had a win.
  return ADDONS.filter((a) => a.role === role && (a.gate !== 'cpa-value' || unlocked.cpaValue || e.addons.includes(a.id))).map((a) => {
    const voucherApplied = a.id === 'filing' && !!voucher?.eligible;
    return {
      ...a,
      owned: e.addons.includes(a.id) || addonIncluded(a, e.tier),
      included: addonIncluded(a, e.tier),
      requested: requests.find((r) => r.addon_id === a.id)?.status ?? null,
      purchasable: billingConfigured() && !!planId(voucherApplied ? 'WHOP_PLAN_ADDON_FILING_VIP' : planEnvName('addon', a.id)),
      price: voucherApplied ? a.vipPrice ?? a.price - 500 : a.price,
      voucherApplied,
      voucherNote: a.id === 'filing' ? voucher?.reason ?? null : null,
      prepayOptions: (a.prepay ?? []).map((p) => ({ ...p, price: a.price * p.months, purchasable: billingConfigured() && !!planId(prepayEnvName(a.id, p.months)) })),
    };
  });
}

export async function ownerWorkspace(user: UserRow) {
  const e = await getEntitlement(user.id);
  const profile = await getProfile(user.id);
  const plan = await ownerPlan(user);
  const result = calculatePaySplit(plan);
  const ws = profile.workspace;
  const quarterlyInputs = ws.quarterly ?? {};
  const quarterly = calculateQuarterlyPlan({
    targetSalary: result.recommendedSalary,
    ytdSalary: Number(quarterlyInputs.ytdSalary ?? ws.ledger?.ytdSalary ?? 0),
    profitBeforeSalary: result.profit,
    filingStatus: plan.filingStatus,
    sstb: result.sstb,
    estimatesPaid: Number(quarterlyInputs.estimatesPaid ?? 0),
    stateRate: plan.stateRate,
  });
  const ledger = ws.ledger ?? null;
  const quarters: Array<{ label: string; revenue: number }> = ledger?.quarters ?? [];
  const drift = ledger
    ? evaluateDrift({
        plannedSalary: result.recommendedSalary,
        plannedProfit: result.profit,
        ytdSalary: Number(ledger.ytdSalary ?? 0),
        ytdDistributions: Number(ledger.ytdDistributions ?? 0),
        baselineQuarterRevenue: quarters[0]?.revenue,
        latestQuarterRevenue: quarters[quarters.length - 1]?.revenue,
      })
    : null;

  const reports = (await all<any>('SELECT id, created_at, sha256, summary, countersigned_by, countersigned_at FROM reports WHERE user_id = ? AND client_id IS NULL ORDER BY created_at DESC', user.id)).map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    sha256: r.sha256,
    countersignedBy: r.countersigned_by,
    countersignedAt: r.countersigned_at,
    salary: json<any>(r.summary, {}).result?.recommendedSalary ?? null,
    status: json<any>(r.summary, {}).result?.statusLabel ?? null,
  }));
  const pdfsThisYear = reports.filter((r) => r.createdAt >= yearStart()).length;
  const allowance = pdfAllowance(e);
  const intake = profile.intake as OwnerIntake | null;
  const monthsActive = e.startedAt ? Math.floor((Date.now() - new Date(e.startedAt).getTime()) / (30 * 86_400_000)) : 0;
  const match = await one<any>("SELECT m.*, u.name AS firm_contact, f.intake AS firm_intake FROM matches m JOIN users u ON u.id = m.firm_id LEFT JOIN cpa_firms f ON f.user_id = m.firm_id WHERE m.owner_id = ? AND m.status IN ('pending','active') ORDER BY m.created_at DESC LIMIT 1", user.id);

  const triggers = evaluateTriggers({
    entitlement: e,
    pdfsThisYear,
    revenueChangePct: drift?.revenueChangePct ?? 0,
    annualSavings: result.annualSavings,
    driftAlertsLast30d: await countEvents(user.id, 'drift_alert', new Date(Date.now() - 30 * 86_400_000).toISOString()),
    profit: result.profit,
    salary: result.salaryUsed,
    priorIrsNotice: !!intake?.priorIrsNotice || !!(await one('SELECT 1 FROM notices WHERE user_id = ? LIMIT 1', user.id)),
    booksBehind: intake?.booksStatus === 'behind' || intake?.booksStatus === 'shoebox',
    monthsActive,
    firstValue: reports.length > 0,
    hasMatch: !!match,
    today: new Date(),
    cpaKickoffDone: !!match?.kickoff_at,
    seatsUsed: 0,
    closedWon: 0,
    reportsGenerated: reports.length,
    daysActive: monthsActive * 30,
    kids: intake?.kids7to17 ?? 0,
    entities: intake?.entities ?? 1,
  });

  const rollover = await rolloverFor(user);
  const activation = await ownerActivationFor(user);
  const passes = isActive(e) ? await ensureGiftPasses(user) : [];
  const precall = await one<any>('SELECT created_at, status FROM precall_forms WHERE user_id = ?', user.id);
  const majorMoves = hasFeature(e, 'majorMove') ? await all<any>('SELECT id, question, amount, answer, answered_at, created_at FROM major_moves WHERE owner_id = ? ORDER BY created_at DESC', user.id) : [];
  const docs = Object.fromEntries((await all<{ type: string; t: string }>("SELECT type, MAX(created_at) AS t FROM events WHERE user_id = ? AND type IN ('legal_packet','augusta_pdf','kids_kit','payroll_done') GROUP BY type", user.id)).map((r) => [r.type, r.t]));
  const challenge = {
    referralCode: user.referral_code,
    signedUpReferrals: (await one<{ n: number }>('SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ?', user.id))?.n ?? 0,
    paidReferrals: (await one<{ n: number }>("SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ? AND status = 'paid'", user.id))?.n ?? 0,
    rolloverAvailable: billingConfigured() && !!planId('WHOP_PLAN_ROLLOVER_VIP'),
  };

  const cansPct = ws.cans ?? defaultCans();
  return {
    plan,
    result,
    quarterly,
    quarterlyInputs: { ...quarterlyInputs, ytdSalary: quarterlyInputs.ytdSalary ?? ws.ledger?.ytdSalary } as { ytdSalary?: number; estimatesPaid?: number },
    ledger,
    drift,
    reports,
    pdf: { used: pdfsThisYear, allowance },
    triggers,
    challenge,
    cans: { percents: cansPct, allocation: allocateCans(result.annualSavings, cansPct) },
    bonuses: await bonusView(e, 'owner'),
    addons: await addonView(e, user.id, 'owner'),
    match: match
      ? {
          id: match.id,
          status: match.status,
          firmName: json<any>(match.firm_intake, {}).firmName ?? 'Your CPA',
          contact: match.firm_contact,
          reasons: json<string[]>(match.reasons, []),
          reviews: json<any[]>(match.reviews, []),
          kickoffAt: match.kickoff_at,
          rated: !!await one('SELECT 1 FROM ratings WHERE match_id = ?', match.id),
        }
      : null,
    activation,
    rollover,
    passes,
    credit: await creditBalance(user.id),
    docs,
    precall: precall ? { createdAt: precall.created_at, status: precall.status } : null,
    majorMoves,
    majorMovesLeft: hasFeature(e, 'majorMove') ? Math.max(0, 2 - majorMoves.filter((m) => !e.startedAt || m.created_at >= e.startedAt).length) : 0,
    safeToSpend: hasFeature(e, 'safeToSpend') ? safeToSpend({ distributions: result.distributions, ytdDistributions: Number(ledger?.ytdDistributions ?? 0), estimatedRemaining: quarterly.estimatedRemaining }) : null,
    phone: user.phone ?? null,
    member: await memberStatusFor(user.id),
    trial: await trialFor(user),
    dream: { goal: intake?.dreamGoal ?? '', amount: Number(intake?.dreamAmount ?? 0) },
    services: Object.fromEntries((await all<any>('SELECT addon_id, stage, last_close, note, updated_at FROM services WHERE user_id = ?', user.id)).map((r) => [r.addon_id, { stage: r.stage, lastClose: r.last_close, note: r.note, updatedAt: r.updated_at }])) as Record<string, { stage: number; lastClose: string | null; note: string | null; updatedAt: string }>,
    notices: await all<{ id: string; filename: string; status: string; created_at: string }>('SELECT id, filename, status, created_at FROM notices WHERE user_id = ? ORDER BY created_at DESC', user.id),
    custodianUrl: process.env.SOLO401K_CUSTODIAN_URL || null,
    pulseDue: await pulseDue(user.id, user.created_at),
    intake,
  };
}

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

export async function firmBrand(firmUserId: string): Promise<ReportBrand> {
  const f = await one<any>('SELECT * FROM cpa_firms WHERE user_id = ?', firmUserId);
  const brand = json<any>(f?.brand, {});
  const intake = json<any>(f?.intake, {});
  return {
    name: brand.displayName || intake.firmName || 'Your CPA firm',
    color: brand.color || '#122620',
    color2: brand.color2 || null,
    logoDataUrl: brand.logoDataUrl || null,
    disclaimer: brand.disclaimer || null,
    preparedBy: `${intake.firmName || brand.displayName || 'CPA firm'}${intake.licenseNumber ? ` · License ${intake.licenseNumber}` : ''}`,
  };
}

export const KAST_BRAND: ReportBrand = { name: 'KAST', color: '#122620' };

export async function createReport(p: { userId: string; clientId?: string | null; plan: OwnerPlan; brand: ReportBrand; countersign?: any; reportId?: string; createdAt?: string }) {
  const result = calculatePaySplit(p.plan);
  const quarterly = calculateQuarterlyPlan({ targetSalary: result.recommendedSalary, ytdSalary: 0, profitBeforeSalary: result.profit, filingStatus: p.plan.filingStatus, sstb: result.sstb, stateRate: p.plan.stateRate });
  const reportId = p.reportId ?? `AS-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const createdAt = p.createdAt ?? now();
  const input = { reportId, company: p.plan.company, ownerName: p.plan.ownerName, state: p.plan.state, industry: p.plan.industry, filingStatus: p.plan.filingStatus, result, quarterly, brand: p.brand, countersign: p.countersign ?? null, createdAt };
  const pdf = await renderReport(input);
  const sha = crypto.createHash('sha256').update(pdf).digest('hex');
  await putFile(`report:${reportId}`, 'report', 'application/pdf', pdf);
  const summary = JSON.stringify({ plan: p.plan, result: { recommendedSalary: result.recommendedSalary, statusLabel: result.statusLabel, annualSavings: result.annualSavings, score: result.score }, brand: p.brand, fingerprint: dataFingerprint(input) });
  if (p.reportId) {
    await run('UPDATE reports SET sha256 = ?, summary = ?, countersigned_by = ?, countersigned_at = ? WHERE id = ?', sha, summary, p.countersign ? JSON.stringify(p.countersign) : null, p.countersign?.date ?? null, reportId);
  } else {
    await run('INSERT INTO reports (id, user_id, client_id, created_at, sha256, summary) VALUES (?,?,?,?,?,?)', reportId, p.userId, p.clientId ?? null, createdAt, sha, summary);
  }
  return { id: reportId, createdAt, sha256: sha, result };
}

/** Report PDF bytes: database first, then the old on-disk location for installs that predate it. */
export async function reportPdf(reportId: string): Promise<Buffer | null> {
  const safe = reportId.replace(/[^A-Za-z0-9-]/g, '');
  const f = await getFile(`report:${safe}`);
  if (f) return f.data;
  const legacy = path.join(DATA_DIR, 'reports', `${safe}.pdf`);
  return fs.existsSync(legacy) ? fs.readFileSync(legacy) : null;
}

/* ------------------------------------------------------------------ */
/* Firms                                                               */
/* ------------------------------------------------------------------ */

export async function firmCandidates(): Promise<FirmCandidate[]> {
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  return await Promise.all((await all<any>('SELECT f.*, e.tier, e.status AS ent_status FROM cpa_firms f LEFT JOIN entitlements e ON e.user_id = f.user_id')).map(async (f) => {
    const intake = json<any>(f.intake, {});
    const ratings = (await all<{ stars: number }>('SELECT stars FROM ratings WHERE firm_id = ?', f.user_id)).map((r) => r.stars);
    const rs = ratingStatus(ratings);
    const activeThisMonth = (await one<{ n: number }>('SELECT COUNT(*) AS n FROM matches WHERE firm_id = ? AND created_at >= ?', f.user_id, monthStart))?.n ?? 0;
    return {
      firmId: f.user_id,
      firmName: intake.firmName || 'CPA firm',
      licensedStates: intake.licensedStates ?? [],
      niches: intake.niches ?? [],
      techStack: intake.techStack ?? [],
      returnsVolume: intake.returnsVolume ?? '15-50',
      monthlyCapacity: Number(intake.monthlyCapacity ?? 0),
      activeMatchesThisMonth: activeThisMonth,
      rating: rs.rating,
      // Marketplace routing is an Advisory Partner feature; the firm must also be verified by an admin.
      verified: f.verified === 1 && f.ent_status === 'active' && f.tier === 'partner',
      pledgeSigned: !!f.pledge_signed_at,
      paused: f.paused === 1 || rs.paused,
      priorityCredits: f.priority_credits ?? 0,
    };
  }));
}

export async function firmSeatsUsed(firmId: string) {
  return (await one<{ n: number }>("SELECT COUNT(*) AS n FROM cpa_clients WHERE firm_id = ? AND sample = 0 AND status != 'archived'", firmId))?.n ?? 0;
}

export async function canAddSeat(e: Entitlement, firmId: string) {
  const limit = seatLimit(e);
  const used = await firmSeatsUsed(firmId);
  return { ok: limit === null || used < limit, used, limit };
}

export { tierById, id };
