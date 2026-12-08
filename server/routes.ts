import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import {
  ADDONS,
  GIFT_PASS,
  addonById,
  addonIncluded,
  cpaShareOf,
  CPA_TECH,
  PLEDGE_ITEMS,
  TIERS,
  bonusById,
  bonusUnlocked,
  evaluateTriggers,
  hasFeature,
  isActive,
  pdfAllowance,
  priceFor,
  seatLimit,
  tierById,
  validatePledge,
  type Billing,
  type CpaIntake,
  type OwnerIntake,
  type Tier,
  TRIAL,
  cpaValueUnlocked,
} from '../shared/catalog.js';
import { INDUSTRIES, US_STATES } from '../shared/constants.js';
import { calculatePaySplit, fmt, marginalRate, augustaRule } from '../shared/engine.js';
import { DEFAULT_PLAN, planFromIntake, sanitizePlan } from '../shared/defaults.js';
import { matchFirms } from '../shared/matching.js';
import { all, getEntitlement, getProfile, id, json, logEvent, now, one, run, saveEntitlement, saveProfile, tx, upsertLead, type UserRow } from './db.js';
import { createSession, createUser, currentUser, destroySession, isAdmin, rateLimit, requireAdmin, requireUser, verifyPassword } from './auth.js';
import { appUrl, sendEmail } from './email.js';
import { billingChecklist, billingConfigured, createCheckout, prepayEnvName, metaFromPlan, planEnvName, planId, verifyWebhook, type CheckoutKind, type CheckoutMeta } from './whop.js';
import { KAST_BRAND, voucherStatus, addonView, bonusView, canAddSeat, createReport, firmBrand, firmCandidates, firmSeatsUsed, ownerPlan, ownerWorkspace, pulseDue, reportPdf, yearStart } from './services.js';
import { ensureGiftPasses, memberStatusFor, firmActivationFor, guestPassValid, openPass, rolloverFor, startRolloverIfEligible } from './growth.js';
import { contactInfo } from './routes3.js';
import { deterministicOffer, groqOffer, type AgentPayload } from './agent.js';
import { augustaResolution } from './content.js';
import { notifyDrift } from './notify.js';
import { asyncRouter } from './router.js';

export const api = asyncRouter();

const bad = (res: Response, msg: string, code = 400) => res.status(code).json({ error: msg });
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

async function meJson(u: UserRow) {
  const e = await getEntitlement(u.id);
  const p = await getProfile(u.id);
  const firm = await one<any>('SELECT verified, paused, pledge_signed_at FROM cpa_firms WHERE user_id = ?', u.id);
  return {
    user: { id: u.id, email: u.email, name: u.name, role: u.role, referralCode: u.referral_code, createdAt: u.created_at, phone: u.phone ?? null },
    isAdmin: isAdmin(u),
    entitlement: e,
    onboarded: !!p.onboardedAt || (u.role === 'cpa' && !!firm),
    firm: firm ? { verified: firm.verified === 1, paused: firm.paused === 1, pledgeSigned: !!firm.pledge_signed_at } : null,
  };
}

function availability() {
  const plans: Record<string, boolean> = {};
  for (const t of TIERS) for (const b of ['annual', 'monthly'] as Billing[]) plans[`${t.id}:${b}`] = billingConfigured() && !!planId(planEnvName('tier', t.id, b));
  return { billingConfigured: billingConfigured(), plans };
}

/* ================================================================== */
/* Public                                                              */
/* ================================================================== */

api.get('/config', (_req, res) => res.json(availability()));

api.post('/leads', rateLimit(10, 60_000), async (req, res) => {
  const email = str(req.body?.email, 160).toLowerCase();
  if (!emailOk(email)) return bad(res, 'Enter a valid email address.');
  await upsertLead(email, { name: str(req.body?.name, 80) || undefined, role: req.body?.role === 'cpa' ? 'cpa' : 'owner', source: str(req.body?.source, 40) || 'checkup', stage: 'new', data: typeof req.body?.data === 'object' ? req.body.data : {} });
  const r = req.body?.data?.result;
  void await sendEmail(
    email,
    'Your KAST pay-split checkup',
    [
      'Here are the numbers from your checkup.',
      r?.recommendedSalary ? `Recommended W-2 salary: ${fmt(r.recommendedSalary)}. Estimated federal tax kept vs. a sole proprietorship: ${fmt(r.annualSavings ?? 0)} a year.` : 'Run the checkup again any time — it takes about a minute.',
      'When you are ready, KAST turns this into a documented Audit Shield and watches your split all year.',
    ],
    { label: 'See plans', url: appUrl('/#plans') }
  );
  res.json({ ok: true });
});

api.get('/verify/:id', async (req, res) => {
  const r = await one<any>('SELECT id, created_at, sha256, countersigned_at FROM reports WHERE id = ?', str(req.params.id, 40));
  if (!r) return bad(res, 'No report with that ID.', 404);
  res.json({ id: r.id, createdAt: r.created_at, sha256: r.sha256, countersigned: !!r.countersigned_at });
});

/* ================================================================== */
/* Auth                                                                */
/* ================================================================== */

api.post('/auth/signup', rateLimit(8, 10 * 60_000), async (req, res) => {
  const email = str(req.body?.email, 160).toLowerCase();
  const name = str(req.body?.name, 80);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role = req.body?.role === 'cpa' ? 'cpa' : 'owner';
  if (!name) return bad(res, 'Tell us your name.');
  if (!emailOk(email)) return bad(res, 'Enter a valid email address.');
  if (password.length < 10) return bad(res, 'Use at least 10 characters for your password.');
  if (await one('SELECT 1 FROM users WHERE email = ?', email)) return bad(res, 'An account with that email already exists. Sign in instead.', 409);
  // Gift pass: only counts (and unlocks guest pricing) while its 48-hour clock is running.
  const passCode = str(req.body?.pass, 60);
  const pass = passCode ? await openPass(passCode, true) : null;
  const passOwner = pass && pass.state === 'ticking' ? await one<{ referral_code: string }>('SELECT u.referral_code FROM gift_passes g JOIN users u ON u.id = g.owner_id WHERE g.code = ?', passCode) : null;
  const user = await createUser({ email, name, password, role, ip: req.ip, referralCode: passOwner?.referral_code ?? (str(req.body?.ref, 40) || null) });
  if (passOwner && user.referred_by) await run('UPDATE gift_passes SET redeemed_by = ?, redeemed_at = ? WHERE code = ? AND redeemed_by IS NULL', user.id, now(), passCode);
  await upsertLead(email, { name, role, source: user.referred_by ? 'referral' : 'signup', stage: 'account' });
  await createSession(res, user.id);
  void await sendEmail(email, 'Welcome to KAST', [`Hi ${name.split(' ')[0]},`, 'Your account is ready. Pick the plan that fits and you can be looking at your documented pay split in about five minutes.'], { label: 'Choose your plan', url: appUrl('/plans') });
  res.json(await meJson(user));
});

api.post('/auth/login', rateLimit(10, 10 * 60_000), async (req, res) => {
  const email = str(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const u = await one<UserRow>('SELECT * FROM users WHERE email = ?', email);
  if (!u || !verifyPassword(password, u.password_hash)) return bad(res, 'That email and password don\'t match.', 401);
  await createSession(res, u.id);
  res.json(await meJson(u));
});

api.post('/auth/logout', async (req, res) => {
  await destroySession(req, res);
  res.json({ ok: true });
});

api.get('/me', async (req, res) => {
  const u = await currentUser(req);
  if (!u) return res.json({ user: null });
  res.json(await meJson(u));
});

/* ================================================================== */
/* Billing                                                             */
/* ================================================================== */

api.post('/billing/checkout', requireUser, async (req, res) => {
  const u = req.user!;
  const kind = str(req.body?.kind, 20) as CheckoutKind;
  const item = str(req.body?.item, 40);
  const billing: Billing = req.body?.billing === 'monthly' ? 'monthly' : 'annual';
  const e = await getEntitlement(u.id);
  if (!['tier', 'upgrade', 'rollover', 'addon', 'trial', 'trial-fee'].includes(kind)) return bad(res, 'Unknown checkout.');
  const term = Number(req.body?.term) || undefined;

  let envName: string;
  if (kind === 'tier' || kind === 'upgrade') {
    const t = tierById(item);
    if (!t) return bad(res, 'Unknown plan.');
    if (u.role && t.role !== u.role) return bad(res, `This account is set up for ${u.role === 'cpa' ? 'CPA firms' : 'S-Corp owners'}. Use a separate account for the other side.`);
    const current = isActive(e) ? tierById(e.tier) : null;
    if (current && current.role === t.role && current.rank >= t.rank && e.billing === billing) return bad(res, 'You already have this plan or a higher one.');
    // Upgrades cost the full new price unless the customer earned the rollover (then only the difference).
    const ro = current ? await rolloverFor(u) : null;
    const earned = !!ro && ro.status === 'earned' && ro.from === current?.id && ro.rule.to === t.id;
    if (earned && planId(ro!.from === 'steady' ? 'WHOP_PLAN_ROLLOVER_VIP' : planEnvName('upgrade', t.id, 'annual', ro!.from))) envName = ro!.from === 'steady' ? 'WHOP_PLAN_ROLLOVER_VIP' : planEnvName('upgrade', t.id, 'annual', ro!.from);
    // Gift pass: $100 off Steady Cashflow (annual) while the friend's 48-hour pass is running.
    else if (t.id === 'steady' && billing === 'annual' && !isActive(e) && (await guestPassValid(u.id)) && planId('WHOP_PLAN_GUEST_STEADY')) envName = 'WHOP_PLAN_GUEST_STEADY';
    else envName = planEnvName('tier', t.id, billing);
  } else if (kind === 'rollover') {
    const ro = await rolloverFor(u);
    if (!ro || ro.status !== 'earned' || ro.rewardChoice !== 'rollover') return bad(res, 'Earn the rollover first, then choose it as your reward.');
    envName = ro.from === 'steady' ? 'WHOP_PLAN_ROLLOVER_VIP' : planEnvName('upgrade', ro.rule.to, 'annual', ro.from);
  } else if (kind === 'trial') {
    // 90-day accountability trial: card on file, Steady Cashflow free for 90 days, terms agreed up front.
    if (u.role === 'cpa') return bad(res, 'The trial is for S-Corp owners.');
    if (isActive(e)) return bad(res, 'You already have a plan.');
    if (await one('SELECT 1 FROM trials WHERE user_id = ?', u.id)) return bad(res, 'The free trial can only be used once.');
    if (req.body?.acceptTerms !== true) return bad(res, 'Please confirm the trial terms first.');
    await logEvent(u.id, 'trial_terms_accepted', { fee: TRIAL.fee });
    envName = planEnvName('trial', 'steady');
  } else if (kind === 'trial-fee') {
    const t = await one<any>('SELECT * FROM trials WHERE user_id = ?', u.id);
    if (!t || t.fee_status !== 'due') return bad(res, 'There is no accountability fee due on your account.');
    envName = planEnvName('trial-fee', 'steady');
  } else {
    const a = ADDONS.find((x) => x.id === item);
    if (!a || a.phase !== 'now' || (u.role && a.role !== u.role)) return bad(res, 'Unknown add-on.');
    if (term && !a.prepay?.some((p) => p.months === term)) return bad(res, 'Unknown prepay option.');
    envName = term ? prepayEnvName(a.id, term) : planEnvName('addon', a.id);
  }

  const plan = planId(envName);
  if (!billingConfigured() || !plan) {
    await upsertLead(u.email, { stage: 'waitlist', data: { interest: `${kind}:${item}:${billing}` } });
    return bad(res, 'Checkout isn\'t switched on for this plan yet. We\'ve noted your interest and will email you as soon as it is.', 503);
  }
  const rolloverEnv = envName === 'WHOP_PLAN_ROLLOVER_VIP' || envName.startsWith('WHOP_PLAN_UPGRADE_');
  const meta: CheckoutMeta = {
    user_id: u.id,
    kind: envName === 'WHOP_PLAN_GUEST_STEADY' ? 'guest' : rolloverEnv ? 'rollover' : kind,
    item: kind === 'rollover' ? (await rolloverFor(u))!.rule.to : kind === 'trial' || kind === 'trial-fee' ? 'steady' : item,
    billing: rolloverEnv ? 'annual' : kind === 'trial' ? 'monthly' : billing,
    term: kind === 'addon' ? term : undefined,
  };
  try {
    const url = await createCheckout(plan, meta, appUrl('/welcome'));
    await upsertLead(u.email, { stage: 'checkout' });
    res.json({ url });
  } catch (err) {
    console.error(err);
    bad(res, 'We couldn\'t open checkout just now. Please try again in a minute.', 502);
  }
});

async function applyPurchase(userId: string, meta: Omit<CheckoutMeta, 'user_id'>, membershipId: string | null, source: 'whop' | 'admin' = 'whop', payment?: { id: string | null; amount: number | null }) {
  const u = await one<UserRow>('SELECT * FROM users WHERE id = ?', userId);
  if (!u) return;
  const e = await getEntitlement(userId);
  const admin = process.env.ADMIN_EMAILS?.split(',')[0];
  const paidAmount = payment?.amount && payment.amount > 0 ? payment.amount : 0;
  if (meta.kind === 'trial-fee') {
    if (payment) await run('INSERT INTO payments (id, user_id, kind, item, billing, amount, source, created_at) VALUES (?,?,?,?,?,?,?,?)', id('pmt'), userId, 'trial-fee', 'steady', null, paidAmount || TRIAL.fee, source, now());
    await run("UPDATE trials SET fee_status = 'paid', fee_paid_at = ? WHERE user_id = ?", now(), userId);
    return;
  }
  if (meta.kind === 'trial') {
    // Trial start (no charge) or a later monthly renewal on the same membership.
    if (!(await one('SELECT 1 FROM trials WHERE user_id = ?', userId))) {
      await run('INSERT INTO trials (user_id, started_at, data) VALUES (?,?,?)', userId, now(), '{}');
      await logEvent(userId, 'trial_started');
      await ensureGiftPasses(u);
      void await sendEmail(u.email, `Your ${TRIAL.days}-day trial has started`, [`Steady Cashflow is yours free for ${TRIAL.days} days, ${u.name.split(' ')[0]}.`, `Keep it free by finishing three things: your Audit Shield and new salary within ${TRIAL.setupDays} days, an honest review and one public post, and ${TRIAL.referrals} friends who join with your gift passes. Miss them and a one-time $${TRIAL.fee} accountability fee is due on day ${TRIAL.days}.`], { label: 'Start step 1', url: appUrl('/onboarding') });
    }
    if (paidAmount) await run('INSERT INTO payments (id, user_id, kind, item, billing, amount, source, created_at) VALUES (?,?,?,?,?,?,?,?)', id('pmt'), userId, 'tier', 'steady', 'monthly', paidAmount, source, now());
    if (!isActive(e) || e.tier !== 'steady') await saveEntitlement(userId, { role: 'owner', tier: 'steady', billing: 'monthly', status: 'active', source, whopMembershipId: membershipId });
    if (paidAmount) await creditReferral(u, source);
    return;
  }
  if (meta.kind === 'addon') {
    const addon = addonById(meta.item);
    const term = Number(meta.term) || 0;
    const prepay = term ? addon?.prepay?.find((p) => p.months === term) : undefined;
    if (payment) await run('INSERT INTO payments (id, user_id, kind, item, billing, amount, source, created_at) VALUES (?,?,?,?,?,?,?,?)', id('pmt'), userId, 'addon', meta.item, prepay ? `prepay-${term}` : null, payment.amount && payment.amount > 0 ? payment.amount : (addon?.price ?? 0) * (term || 1), source, now());
    const firstTime = !e.addons.includes(meta.item);
    if (prepay) await logEvent(userId, 'continuity_prepaid', { addon: meta.item, months: prepay.months + prepay.free });
    if (firstTime) await saveEntitlement(userId, { addons: [...e.addons, meta.item] });
    await run("UPDATE addon_requests SET status = 'purchased' WHERE user_id = ? AND addon_id = ?", userId, meta.item);
    await logEvent(userId, 'addon_purchased', { addon: meta.item });
    if (meta.item === 'filing' && (await voucherStatus(userId)).eligible) await logEvent(userId, 'voucher_used', { state: (await getProfile(userId)).workspace.plan?.state ?? null });
    // CPA lead packs and the monthly lead pass add priority routing credits (lead pass: 1 free lead on day 1, then 1 per month).
    if (addon?.leadCredits && (payment || firstTime)) {
      // A prepaid term buys a credit for every month of access (paid + free); the sign-up bonus is granted once.
      const credits = (prepay && addon.cadence === 'month' ? (prepay.months + prepay.free) * addon.leadCredits : addon.leadCredits) + (firstTime ? addon.signupCredits ?? 0 : 0);
      await run('UPDATE cpa_firms SET priority_credits = priority_credits + ? WHERE user_id = ?', credits, userId);
    }
    if (meta.item === 'white-label-launch' && firstTime) {
      await run('INSERT INTO cpa_launches (user_id, status, created_at) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING', userId, 'awaiting-files', now());
      if (admin) void await sendEmail(admin, `48-hour launch bought — ${u.name}`, [`${u.name} <${u.email}> bought the white-label launch. Their upload card is open; you'll see them in the setup queue once files arrive.`], { label: 'Open setup queue', url: appUrl('/admin/launches') });
    }
    if (meta.item === 'urgent-cpa' && admin) void await sendEmail(admin, `URGENT: 24-hour CPA match — ${u.name}`, [`${u.name} <${u.email}>${u.phone ? ` · ${u.phone}` : ''} bought the 24-hour emergency CPA match. Route their IRS letter to a verified CPA in their state now.`], { label: 'Open Admin', url: appUrl('/admin') });
    // Continuity sign-up bonus: free prior-quarter catch-up audit in week 1 of bookkeeping.
    if (meta.item === 'bookkeeping' && firstTime) {
      await logEvent(userId, 'bookkeeping_catchup_due');
      await run("INSERT INTO services (user_id, addon_id, stage, last_close, note, updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id, addon_id) DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at", userId, 'bookkeeping', 0, null, 'Sign-up bonus: free prior-quarter catch-up & clean-up audit in week 1.', now());
    }
    if (meta.item === 'setup-call' && admin) void await sendEmail(admin, `New setup call — ${u.name}`, [`${u.name} <${u.email}>${u.phone ? ` · ${u.phone}` : ''} bought the 30-minute payroll & shield setup call. They'll fill in the 5-question form before booking.`], { label: 'Open Admin', url: appUrl('/admin/calls') });
    // Marketplace add-ons: record what's owed to the matched CPA firm for every successful payment.
    if (addon?.marketplace && payment) {
      const match = await one<{ firm_id: string }>("SELECT firm_id FROM matches WHERE owner_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1", userId);
      const gross = payment.amount && payment.amount > 0 ? payment.amount : addon.price;
      const share = cpaShareOf(addon, gross);
      await run('INSERT INTO payouts (id, firm_id, owner_id, addon_id, gross, firm_share, kast_share, whop_payment_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)', id('pay'), match?.firm_id ?? null, userId, addon.id, gross, share, Math.round((gross - share) * 100) / 100, payment.id, now());
    }
    return;
  }
  const t = tierById(meta.item as Tier) ?? (meta.kind === 'rollover' ? tierById('vip') : null);
  if (!t) return;
  if (payment) await run('INSERT INTO payments (id, user_id, kind, item, billing, amount, source, created_at) VALUES (?,?,?,?,?,?,?,?)', id('pmt'), userId, meta.kind, t.id, meta.billing ?? 'annual', payment.amount && payment.amount > 0 ? payment.amount : priceFor(t, meta.billing ?? 'annual'), source, now());
  const prev = isActive(e) ? tierById(e.tier) : null;
  const granted = new Set(e.grantedBonuses);
  if (meta.kind === 'guest') granted.add(GIFT_PASS.bonus);
  await saveEntitlement(userId, { role: t.role, tier: t.id, billing: meta.billing ?? 'annual', status: 'active', grantedBonuses: [...granted], source, whopMembershipId: membershipId });
  if (prev && prev.role === t.role && prev.rank < t.rank) await logEvent(userId, 'upgraded', { from: prev.id, to: t.id, via: meta.kind });
  if (meta.kind === 'rollover' && prev) await run("UPDATE rollovers SET reward_status = 'fulfilled' WHERE user_id = ? AND from_tier = ?", userId, prev.id);
  if (t.id === 'partner' && (meta.billing ?? 'annual') === 'annual' && !await one("SELECT 1 FROM events WHERE user_id = ? AND type = 'lead_credits_granted'", userId)) {
    await run('UPDATE cpa_firms SET priority_credits = priority_credits + 2 WHERE user_id = ?', userId);
    await logEvent(userId, 'lead_credits_granted');
  }
  await startRolloverIfEligible(userId);
  await upsertLead(u.email, { stage: t.id, role: t.role });
  await creditReferral(u, source);
  void await sendEmail(u.email, `You're in — ${t.name}`, [`Thanks, ${u.name.split(' ')[0]}. Your ${t.name} plan is active.`, t.role === 'owner' ? 'Next: about three minutes to see your exact tax savings and download your first Audit Shield.' : 'Next: run your first client report. The sample client is ready.'], { label: 'Start now', url: appUrl('/onboarding') });
}


/** Referral credit only counts once the friend has actually paid (admin comps don't count). */
async function creditReferral(u: UserRow, source: 'whop' | 'admin') {
  const ref = source === 'whop' ? await one<any>("SELECT * FROM referrals WHERE referred_user_id = ? AND status = 'signed_up'", u.id) : undefined;
  if (ref) {
    const referrer = await one<UserRow>('SELECT * FROM users WHERE id = ?', ref.referrer_id);
    // Self-referral guard: same signup network as the referrer doesn't count.
    const selfRef = !!referrer && !!referrer.signup_ip && referrer.signup_ip === u.signup_ip;
    await run('UPDATE referrals SET status = ?, paid_at = ? WHERE id = ?', selfRef ? 'blocked' : 'paid', now(), ref.id);
    if (referrer && !selfRef) {
      const ro = await rolloverFor(referrer);
      const step = ro?.steps.find((x) => x.id === 'friends' || x.id === 'owner-referrals' || x.id === 'network-referrals' || x.id === 'firm-referrals');
      void await sendEmail(referrer.email, 'Someone you invited just joined KAST', [`${u.name.split(' ')[0]} joined KAST through your link.`, step ? `Challenge progress: ${step.progress ?? (step.done ? 'done' : '')}.` : 'Thank you for passing it on.'], { label: 'Open KAST', url: appUrl(referrer.role === 'cpa' ? '/firm' : '/app/rewards') });
    }
  }
}

async function revokePurchase(userId: string, meta: Omit<CheckoutMeta, 'user_id'> | null, reason: 'canceled' | 'refunded') {
  const e = await getEntitlement(userId);
  if (meta?.kind === 'addon') {
    await saveEntitlement(userId, { addons: e.addons.filter((a) => a !== meta.item) });
    return;
  }
  await saveEntitlement(userId, { status: 'canceled' });
  if (reason === 'refunded') await run("UPDATE referrals SET status = 'refunded' WHERE referred_user_id = ? AND status = 'paid'", userId);
}

/** Raw-body webhook handler, mounted before the JSON parser. */
export async function whopWebhook(req: Request, res: Response) {
  const secret = process.env.WHOP_WEBHOOK_SECRET;
  if (!secret) return res.status(503).json({ error: 'Webhook secret not configured.' });
  const raw = (req.body as Buffer).toString('utf8');
  if (!verifyWebhook(raw, req.headers, secret)) return res.status(401).json({ error: 'Bad signature.' });
  const msgId = String(req.headers['webhook-id']);
  if (await one('SELECT 1 FROM webhook_events WHERE id = ?', msgId)) return res.json({ ok: true, duplicate: true });
  const evt = json<any>(raw, {});
  const type: string = evt.type ?? evt.action ?? '';
  const data = evt.data ?? {};
  const md = { ...(data.membership?.metadata ?? {}), ...(data.checkout_configuration?.metadata ?? {}), ...(data.metadata ?? {}) };
  const planIdValue = data.plan?.id ?? data.plan_id ?? data.variant?.id ?? data.membership?.plan?.id;
  const fromPlan = metaFromPlan(planIdValue);
  const meta = md.kind && md.item ? { kind: md.kind as CheckoutKind, item: String(md.item), billing: md.billing as Billing | undefined } : fromPlan;
  let userId: string | null = md.user_id ?? null;
  if (!userId) {
    const email = (data.user?.email ?? data.email ?? data.member?.email ?? '').toLowerCase();
    userId = email ? (await one<{ id: string }>('SELECT id FROM users WHERE email = ?', email))?.id ?? null : null;
  }
  await tx(async () => {
    await run('INSERT INTO webhook_events (id, type, received_at, payload) VALUES (?,?,?,?)', msgId, type, now(), raw.slice(0, 20_000));
    if (!userId || !await one('SELECT 1 FROM users WHERE id = ?', userId)) return;
    const membershipId = data.membership_id ?? data.membership?.id ?? (String(data.id ?? '').startsWith('mem_') ? data.id : null);
    const rawAmount = data.final_amount ?? data.total ?? data.usd_total ?? data.subtotal ?? data.amount;
    const amount = rawAmount === undefined || rawAmount === null ? null : Number(rawAmount);
    if (type === 'payment.succeeded' && meta) await applyPurchase(userId, meta, membershipId, 'whop', { id: String(data.id ?? msgId), amount: Number.isFinite(amount) ? amount : null });
    else if ((type === 'membership.activated' || type === 'membership.went_valid') && meta) await applyPurchase(userId, meta, membershipId);
    else if (type === 'membership.deactivated' || type === 'membership.went_invalid') await revokePurchase(userId, meta, 'canceled');
    else if (type === 'payment.refunded' || type === 'refund.created') await revokePurchase(userId, meta, 'refunded');
  });
  res.json({ ok: true });
}

/* ================================================================== */
/* Onboarding                                                          */
/* ================================================================== */

api.post('/onboarding/owner', requireUser, async (req, res) => {
  const u = req.user!;
  const i = req.body?.intake ?? {};
  const states = new Set(US_STATES.map(([c]) => c));
  const intake: OwnerIntake = {
    entityStatus: ['active', 'electing', 'planning'].includes(i.entityStatus) ? i.entityStatus : 'active',
    registrationState: states.has(i.registrationState) ? i.registrationState : 'TX',
    residenceState: states.has(i.residenceState) ? i.residenceState : states.has(i.registrationState) ? i.registrationState : 'TX',
    industry: INDUSTRIES.some((x) => x.id === i.industry) ? i.industry : 'consulting',
    revenueBand: str(i.revenueBand, 40),
    profitBand: str(i.profitBand, 40),
    payrollTool: str(i.payrollTool, 40),
    booksTool: str(i.booksTool, 40),
    booksStatus: ['current', 'behind', 'shoebox'].includes(i.booksStatus) ? i.booksStatus : 'current',
    married: !!i.married,
    spouseInBusiness: !!i.married && !!i.spouseInBusiness,
    spouseHasW2: !!i.married && !!i.spouseHasW2,
    kids7to17: Math.max(0, Math.min(10, Math.round(Number(i.kids7to17) || 0))),
    bottleneck: str(i.bottleneck, 80),
    priorIrsNotice: !!i.priorIrsNotice,
    zeroSalaryBefore: !!i.zeroSalaryBefore,
    dreamGoal: str(i.dreamGoal, 160),
    dreamAmount: Math.max(0, Math.min(10_000_000, Math.round(Number(i.dreamAmount) || 0))),
    entities: Math.max(1, Math.min(10, Math.round(Number(i.entities) || 1))),
  };
  const phone = str(req.body?.phone, 30);
  if (!/^\+?[\d\s().-]{7,}$/.test(phone)) return bad(res, 'Add a mobile number so we can text your Audit Shield link and urgent drift alerts.');
  await run('UPDATE users SET phone = ? WHERE id = ?', phone, u.id);
  if (!intake.dreamGoal) return bad(res, 'Tell us what you\'re building for — it sits at the top of your dashboard.');
  const company = str(req.body?.company, 120) || 'My Company';
  const seeded = { ...planFromIntake(intake, u.name), company };
  // Carry over exact numbers from the landing-page checkup, but let intake answers decide state, industry and filing.
  const plan = req.body?.plan && typeof req.body.plan === 'object'
    ? sanitizePlan({ ...req.body.plan, state: seeded.state, industry: seeded.industry, filingStatus: seeded.filingStatus, company, ownerName: u.name, roles: undefined }, seeded)
    : seeded;
  await saveProfile(u.id, { intake, onboardedAt: now(), workspace: { plan } });
  if (!u.role) await run("UPDATE users SET role = 'owner' WHERE id = ?", u.id);
  await upsertLead(u.email, { data: { state: intake.residenceState, industry: intake.industry, profitBand: intake.profitBand, dream: intake.dreamGoal } });
  res.json({ ok: true });
});

api.post('/onboarding/cpa', requireUser, async (req, res) => {
  const u = req.user!;
  const i = req.body?.intake ?? {};
  const states = new Set(US_STATES.map(([c]) => c));
  const intake: CpaIntake = {
    firmName: str(i.firmName, 120),
    licenseNumber: str(i.licenseNumber, 40),
    credential: i.credential === 'EA' ? 'EA' : 'CPA',
    licensedStates: Array.isArray(i.licensedStates) ? i.licensedStates.filter((s: string) => states.has(s)).slice(0, 51) : [],
    returnsVolume: ['<15', '15-50', '50-150', '150+'].includes(i.returnsVolume) ? i.returnsVolume : '15-50',
    niches: Array.isArray(i.niches) ? i.niches.filter((n: string) => INDUSTRIES.some((x) => x.id === n)) : [],
    techStack: Array.isArray(i.techStack) ? i.techStack.filter((t: string) => CPA_TECH.includes(t)) : [],
    monthlyCapacity: Math.max(0, Math.min(100, Math.round(Number(i.monthlyCapacity) || 0))),
    dream: str(i.dream, 200),
    pledge: Object.fromEntries(PLEDGE_ITEMS.map((p) => [p.id, !!i.pledge?.[p.id]])) as CpaIntake['pledge'],
    signatureName: str(i.signatureName, 100),
  };
  if (!intake.firmName) return bad(res, 'Enter your firm name.');
  const phone = str(req.body?.phone, 30);
  if (!/^\+?[\d\s().-]{7,}$/.test(phone)) return bad(res, 'Add a mobile number so we can reach you about new VIP leads.');
  await run('UPDATE users SET phone = ? WHERE id = ?', phone, u.id);
  if (!intake.licensedStates.length) return bad(res, 'Choose at least one state where you\'re licensed.');
  const pledgeErrors = validatePledge(intake);
  const signed = pledgeErrors.length === 0;
  const existing = await one('SELECT 1 FROM cpa_firms WHERE user_id = ?', u.id);
  if (existing) await run('UPDATE cpa_firms SET intake = ?, pledge_signed_at = COALESCE(pledge_signed_at, ?) WHERE user_id = ?', JSON.stringify(intake), signed ? now() : null, u.id);
  else await run('INSERT INTO cpa_firms (user_id, intake, pledge_signed_at, brand) VALUES (?,?,?,?)', u.id, JSON.stringify(intake), signed ? now() : null, JSON.stringify({ displayName: intake.firmName, color: '#122620' }));
  if (!u.role) await run("UPDATE users SET role = 'cpa' WHERE id = ?", u.id);
  await saveProfile(u.id, { onboardedAt: now() });
  await upsertLead(u.email, { role: 'cpa', data: { firm: intake.firmName, states: intake.licensedStates.join(','), volume: intake.returnsVolume } });
  if (signed && process.env.ADMIN_EMAILS) void await sendEmail(process.env.ADMIN_EMAILS.split(',')[0], 'New CPA firm waiting for verification', [`${intake.firmName} (${intake.credential} ${intake.licenseNumber}) signed the partner pledge.`, `Licensed in: ${intake.licensedStates.join(', ')}.`], { label: 'Review in Admin', url: appUrl('/admin') });
  res.json({ ok: true, pledgeSigned: signed, pledgeErrors });
});

/* ================================================================== */
/* Owner                                                               */
/* ================================================================== */

async function requireOwner(req: Request, res: Response) {
  const e = await getEntitlement(req.user!.id);
  if (req.user!.role === 'cpa' || (isActive(e) && e.role !== 'owner')) {
    bad(res, 'This is the S-Corp owner workspace.', 403);
    return null;
  }
  return e;
}

api.get('/owner/workspace', requireUser, async (req, res) => {
  if (!await requireOwner(req, res)) return;
  res.json(await ownerWorkspace(req.user!));
});

api.put('/owner/plan', requireUser, async (req, res) => {
  const e = await requireOwner(req, res);
  if (!e) return;
  if (!isActive(e)) return bad(res, 'Choose a plan to save your numbers.', 402);
  const plan = sanitizePlan(req.body?.plan, await ownerPlan(req.user!));
  await saveProfile(req.user!.id, { workspace: { plan } });
  res.json(await ownerWorkspace(req.user!));
});

api.put('/owner/cans', requireUser, async (req, res) => {
  const e = await requireOwner(req, res);
  if (!e) return;
  if (!hasFeature(e, 'sixcans')) return bad(res, 'Six Cans is part of Steady Cashflow.', 402);
  const raw = req.body?.percents ?? {};
  const cans = Object.fromEntries(['stability', 'giving', 'freedom', 'dream', 'growth', 'play'].map((k) => [k, Math.max(0, Math.min(100, Math.round(Number(raw[k]) || 0)))]));
  const total = Object.values(cans).reduce((a, b) => a + b, 0);
  if (total !== 100) return bad(res, 'Your six cans need to add up to 100%.');
  await saveProfile(req.user!.id, { workspace: { cans } });
  res.json(await ownerWorkspace(req.user!));
});

api.put('/owner/quarterly', requireUser, async (req, res) => {
  const e = await requireOwner(req, res);
  if (!e) return;
  if (!hasFeature(e, 'quarterly')) return bad(res, 'Quarterly pacing is part of Steady Cashflow.', 402);
  const n = (v: unknown) => Math.max(0, Math.min(1e8, Number(v) || 0));
  await saveProfile(req.user!.id, { workspace: { quarterly: { ytdSalary: n(req.body?.ytdSalary), estimatesPaid: n(req.body?.estimatesPaid) } } });
  res.json(await ownerWorkspace(req.user!));
});

api.post('/owner/ledger', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await requireOwner(req, res);
  if (!e) return;
  if (!hasFeature(e, 'ledger')) return bad(res, 'Ledger import and drift alerts are part of Steady Cashflow.', 402);
  const n = (v: unknown) => Math.max(0, Math.min(1e9, Number(v) || 0));
  const quarters = (Array.isArray(req.body?.quarters) ? req.body.quarters : []).slice(0, 8).map((q: any) => ({ label: str(q?.label, 20), revenue: n(q?.revenue) }));
  const ledger = { ytdSalary: n(req.body?.ytdSalary), ytdDistributions: n(req.body?.ytdDistributions), quarters, source: str(req.body?.source, 40) || 'csv', importedAt: now() };
  await saveProfile(u.id, { workspace: { ledger } });
  const ws = await ownerWorkspace(u);
  void await notifyDrift(u, ws);
  res.json(ws);
});

api.post('/owner/reports', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await requireOwner(req, res);
  if (!e) return;
  if (!hasFeature(e, 'reports')) return bad(res, 'Choose a plan to generate your Audit Shield.', 402);
  const allowance = pdfAllowance(e);
  const used = (await one<{ n: number }>('SELECT COUNT(*) AS n FROM reports WHERE user_id = ? AND client_id IS NULL AND created_at >= ?', u.id, yearStart()))?.n ?? 0;
  if (allowance !== null && used >= allowance) return bad(res, `You've used all ${allowance} reports for this year. Steady Cashflow includes unlimited reports.`, 402);
  const r = await createReport({ userId: u.id, plan: await ownerPlan(u), brand: KAST_BRAND });
  await logEvent(u.id, 'pdf', { id: r.id });
  res.json({ report: r, workspace: await ownerWorkspace(u) });
});

api.get('/reports/:id/pdf', requireUser, async (req, res) => {
  const u = req.user!;
  const rid = str(req.params.id, 40);
  const r = await one<any>('SELECT * FROM reports WHERE id = ?', rid);
  if (!r) return bad(res, 'Report not found.', 404);
  const ownerMatchFirm = await one('SELECT 1 FROM matches WHERE owner_id = ? AND firm_id = ? AND status = ?', r.user_id, u.id, 'active');
  if (r.user_id !== u.id && !ownerMatchFirm && !isAdmin(u)) return bad(res, 'Report not found.', 404);
  const pdf = await reportPdf(rid);
  if (!pdf) return bad(res, 'Report file missing.', 404);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="KAST-Audit-Shield-${rid}.pdf"`);
  res.send(pdf);
});

api.post('/owner/match/search', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await requireOwner(req, res);
  if (!e) return;
  if (!hasFeature(e, 'cpaMatch')) return bad(res, 'CPA matching is part of Own Your Time.', 402);
  const ws = await ownerWorkspace(u);
  const intake = ws.intake;
  const matches = matchFirms(await firmCandidates(), {
    state: ws.plan.state,
    industry: ws.plan.industry,
    tools: [intake?.payrollTool, intake?.booksTool].filter(Boolean) as string[],
    profit: ws.result.profit,
  });
  res.json({ matches });
});

api.post('/owner/match/choose', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await requireOwner(req, res);
  if (!e) return;
  if (!hasFeature(e, 'cpaMatch')) return bad(res, 'CPA matching is part of Own Your Time.', 402);
  const firmId = str(req.body?.firmId, 40);
  const ws = await ownerWorkspace(u);
  const candidate = matchFirms(await firmCandidates(), { state: ws.plan.state, industry: ws.plan.industry, tools: [ws.intake?.payrollTool, ws.intake?.booksTool].filter(Boolean) as string[], profit: ws.result.profit }, 5).find((m) => m.firmId === firmId);
  if (!candidate) return bad(res, 'That firm is no longer available. Search again.');
  if (await one("SELECT 1 FROM matches WHERE owner_id = ? AND status IN ('pending','active')", u.id)) return bad(res, 'You already have a CPA match.');
  const reviews = [1, 2, 3, 4].map((q) => ({ quarter: q, done: false, doneAt: null }));
  await run('INSERT INTO matches (id, owner_id, firm_id, status, score, reasons, reviews, created_at) VALUES (?,?,?,?,?,?,?,?)', id('match'), u.id, firmId, 'pending', candidate.score, JSON.stringify(candidate.reasons), JSON.stringify(reviews), now());
  await run('UPDATE cpa_firms SET priority_credits = MAX(0, priority_credits - 1) WHERE user_id = ? AND priority_credits > 0', firmId);
  const firmUser = await one<UserRow>('SELECT * FROM users WHERE id = ?', firmId);
  if (firmUser) void await sendEmail(firmUser.email, 'New KAST VIP match — please respond within 48 hours', [`${u.name} (${ws.plan.company}, ${ws.plan.state}) chose your firm.`, `Profit ${fmt(ws.result.profit)}, recommended salary ${fmt(ws.result.recommendedSalary)}.`, 'Their dossier is waiting in your VIP leads.'], { label: 'Open VIP leads', url: appUrl('/firm/leads') });
  res.json(await ownerWorkspace(u));
});

api.post('/owner/match/rate', requireUser, async (req, res) => {
  const u = req.user!;
  const m = await one<any>("SELECT * FROM matches WHERE owner_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1", u.id);
  if (!m) return bad(res, 'No active match to rate.');
  const stars = Math.round(Number(req.body?.stars));
  if (!(stars >= 1 && stars <= 5)) return bad(res, 'Choose 1 to 5 stars.');
  if (await one('SELECT 1 FROM ratings WHERE match_id = ?', m.id)) return bad(res, 'You\'ve already rated this kickoff.');
  await run('INSERT INTO ratings (id, match_id, owner_id, firm_id, stars, note, created_at) VALUES (?,?,?,?,?,?,?)', id('rate'), m.id, u.id, m.firm_id, stars, str(req.body?.note, 500), now());
  res.json(await ownerWorkspace(u));
});

api.get('/owner/bonus/augusta', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await getEntitlement(u.id);
  const b = bonusById('augusta')!;
  if (!bonusUnlocked(e, b)) return bad(res, 'This bonus is included with Steady Cashflow (annual).', 402);
  const plan = await ownerPlan(u);
  const days = Number(req.query.days) || 14;
  const rate = Number(req.query.rate) || 0;
  const r = calculatePaySplit(plan);
  const calc = augustaRule(rate, days, marginalRate(r.sCorpRecommended.taxableIncome, plan.filingStatus));
  res.json({ ...calc, resolution: augustaResolution({ company: plan.company, owner: plan.ownerName, state: plan.state, days: calc.days, dailyRate: rate, year: new Date().getFullYear() }) });
});

api.post('/owner/bonus-claimed', requireUser, async (req, res) => {
  await saveProfile(req.user!.id, { workspace: { bonusClaimed: true } });
  res.json({ ok: true });
});

/* ================================================================== */
/* Add-ons (both roles)                                                */
/* ================================================================== */

async function firmStats(userId: string) {
  const e = await getEntitlement(userId);
  const closedWon = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM cpa_clients WHERE firm_id = ? AND status = 'closed_won' AND sample = 0", userId))?.n ?? 0;
  const daysActive = e.startedAt ? Math.floor((Date.now() - new Date(e.startedAt).getTime()) / 86_400_000) : 0;
  return { closedWon, daysActive };
}

api.post('/addons/:id', requireUser, async (req, res) => {
  const u = req.user!;
  const a = ADDONS.find((x) => x.id === req.params.id);
  const e = await getEntitlement(u.id);
  if (!a) return bad(res, 'Unknown add-on.', 404);
  if (!isActive(e) || e.role !== a.role) return bad(res, 'Add-ons are available once you have an active plan.', 402);
  if (e.addons.includes(a.id)) return bad(res, 'You already have this.');
  if (a.phase !== 'now') return bad(res, 'This add-on is coming soon.');
  if (addonIncluded(a, e.tier)) return bad(res, 'This is already included in your plan.');
  // The 24-hour emergency match is how owners without a CPA get one fast; everything else marketplace needs a match.
  if (a.marketplace && a.id !== 'urgent-cpa' && !hasFeature(e, 'cpaMatch')) return bad(res, 'This is delivered by your matched CPA, so it needs Own Your Time.', 402);
  if (a.gate === 'cpa-value') {
    const firm = await firmStats(u.id);
    if (!cpaValueUnlocked(firm.closedWon, firm.daysActive)) return bad(res, 'This unlocks once you\'ve closed 3 clients with KAST or been with us 60 days.', 402);
  }
  const term = Number(req.body?.term) || 0;
  if (term && !a.prepay?.some((p) => p.months === term)) return bad(res, 'Unknown prepay option.');
  if (term) {
    const pre = planId(prepayEnvName(a.id, term));
    if (billingConfigured() && pre) {
      try {
        return res.json({ url: await createCheckout(pre, { user_id: u.id, kind: 'addon', item: a.id, term }, appUrl('/welcome')) });
      } catch (err) {
        console.error(err);
      }
    }
  }
  if (a.id === 'filing' && (await voucherStatus(u.id)).eligible && !planId('WHOP_PLAN_ADDON_FILING_VIP') && billingConfigured()) {
    /* fall through to request flow so the $500 discount is honoured manually */
  }
  const plan = a.id === 'filing' && (await voucherStatus(u.id)).eligible ? planId('WHOP_PLAN_ADDON_FILING_VIP') : planId(planEnvName('addon', a.id));
  if (billingConfigured() && plan) {
    try {
      const url = await createCheckout(plan, { user_id: u.id, kind: 'addon', item: a.id }, appUrl('/welcome'));
      return res.json({ url });
    } catch (err) {
      console.error(err);
    }
  }
  if (!await one("SELECT 1 FROM addon_requests WHERE user_id = ? AND addon_id = ? AND status = 'requested'", u.id, a.id)) {
    await run('INSERT INTO addon_requests (id, user_id, addon_id, status, note, created_at) VALUES (?,?,?,?,?,?)', id('req'), u.id, a.id, 'requested', str(req.body?.note, 500) || (term ? `Prepay ${term} months` : ''), now());
    if (process.env.ADMIN_EMAILS) void await sendEmail(process.env.ADMIN_EMAILS.split(',')[0], `Add-on request: ${a.title}`, [`${u.name} <${u.email}> asked for ${a.title}.`], { label: 'Open Admin', url: appUrl('/admin') });
  }
  res.json({ requested: true });
});

/* ================================================================== */
/* Feedback & pulse                                                    */
/* ================================================================== */

api.post('/feedback', requireUser, rateLimit(20, 60_000), async (req, res) => {
  const kind = ['pulse', 'report', 'feature', 'general'].includes(req.body?.kind) ? req.body.kind : 'general';
  const rating = req.body?.rating === undefined ? null : Math.max(0, Math.min(5, Math.round(Number(req.body.rating) || 0)));
  await run('INSERT INTO feedback (id, user_id, kind, rating, text, context, created_at) VALUES (?,?,?,?,?,?,?)', id('fb'), req.user!.id, kind, rating, str(req.body?.text, 1000), str(req.body?.context, 200), now());
  res.json({ ok: true, pulseDue: await pulseDue(req.user!.id, req.user!.created_at) });
});

/* ================================================================== */
/* CPA firm                                                            */
/* ================================================================== */

async function requireFirm(req: Request, res: Response) {
  const u = req.user!;
  const e = await getEntitlement(u.id);
  if (u.role !== 'cpa') {
    bad(res, 'This is the CPA firm workspace.', 403);
    return null;
  }
  return e;
}

function clientPlan(data: any) {
  return sanitizePlan(data, { ...DEFAULT_PLAN, company: data?.company || 'Client' });
}

async function firmJson(u: UserRow) {
  const e = await getEntitlement(u.id);
  const f = await one<any>('SELECT * FROM cpa_firms WHERE user_id = ?', u.id);
  const clients = await Promise.all((await all<any>("SELECT * FROM cpa_clients WHERE firm_id = ? AND status != 'archived' ORDER BY sample DESC, updated_at DESC", u.id)).map(async (c) => {
    const data = json<any>(c.data, {});
    const plan = clientPlan(data);
    const r = calculatePaySplit(plan);
    const reports = await all<any>('SELECT id, created_at FROM reports WHERE client_id = ? ORDER BY created_at DESC', c.id);
    return { id: c.id, status: c.status, sample: c.sample === 1, data: { ...plan, email: data.email ?? '', notes: data.notes ?? '', married: !!data.married, kids: Number(data.kids ?? 0), bottleneck: data.bottleneck ?? '', dream: data.dream ?? '' }, result: { recommendedSalary: r.recommendedSalary, annualSavings: r.annualSavings, status: r.status, statusLabel: r.statusLabel, score: r.score, profit: r.profit, salaryUsed: r.salaryUsed }, reports, updatedAt: c.updated_at };
  }));
  const seatsUsed = await firmSeatsUsed(u.id);
  const closedWon = clients.filter((c) => c.status === 'closed_won' && !c.sample).length;
  const reportsGenerated = (await one<{ n: number }>('SELECT COUNT(*) AS n FROM reports WHERE user_id = ?', u.id))?.n ?? 0;
  const daysActive = e.startedAt ? Math.floor((Date.now() - new Date(e.startedAt).getTime()) / 86_400_000) : 0;
  const matches = await Promise.all((await all<any>('SELECT m.*, u.name AS owner_name, u.email AS owner_email FROM matches m JOIN users u ON u.id = m.owner_id WHERE m.firm_id = ? ORDER BY m.created_at DESC', u.id)).map(async (m) => {
    const owner = (await one<UserRow>('SELECT * FROM users WHERE id = ?', m.owner_id))!;
    const ws = m.status === 'declined' ? null : await ownerWorkspace(owner);
    const latestReport = await one<any>('SELECT id, created_at, countersigned_at FROM reports WHERE user_id = ? AND client_id IS NULL ORDER BY created_at DESC LIMIT 1', m.owner_id);
    return {
      id: m.id,
      status: m.status,
      score: m.score,
      reasons: json(m.reasons, []),
      reviews: json(m.reviews, []),
      kickoffAt: m.kickoff_at,
      createdAt: m.created_at,
      hoursLeft: m.status === 'pending' ? Math.max(0, 48 - Math.floor((Date.now() - new Date(m.created_at).getTime()) / 3_600_000)) : null,
      owner: m.status === 'pending' ? { name: owner.name.split(' ')[0], email: null } : { name: m.owner_name, email: m.owner_email },
      dossier: ws ? { ytdSalary: ws.ledger?.ytdSalary ?? null, ledgerAt: ws.ledger?.importedAt ?? null, services: ws.services, notices: ws.notices, company: ws.plan.company, state: ws.plan.state, industry: ws.plan.industry, profit: ws.result.profit, recommendedSalary: ws.result.recommendedSalary, currentSalary: ws.plan.currentSalary ?? null, savings: ws.result.annualSavings, status: ws.result.statusLabel, dream: ws.dream.goal, bottleneck: ws.intake?.bottleneck ?? '', booksStatus: ws.intake?.booksStatus ?? '', addons: (await getEntitlement(owner.id)).addons } : null,
      latestReport: m.status === 'active' ? latestReport : null,
    };
  }));
  const triggers = evaluateTriggers({ entitlement: e, pdfsThisYear: 0, revenueChangePct: 0, annualSavings: 0, driftAlertsLast30d: 0, profit: 0, salary: 0, priorIrsNotice: false, booksBehind: false, monthsActive: 0, today: new Date(), cpaKickoffDone: false, seatsUsed, closedWon, reportsGenerated, daysActive });
  const offers = (await all<any>('SELECT id, client_id, output, engine, outcome, created_at FROM offers WHERE firm_id = ? ORDER BY created_at DESC LIMIT 30', u.id)).map((o) => ({ id: o.id, clientId: o.client_id, output: json(o.output, {}), engine: o.engine, outcome: o.outcome, createdAt: o.created_at }));
  return {
    firm: f ? { intake: json<CpaIntake>(f.intake, {} as CpaIntake), verified: f.verified === 1, paused: f.paused === 1, pledgeSignedAt: f.pledge_signed_at, brand: json<any>(f.brand, {}), priorityCredits: f.priority_credits } : null,
    seats: { used: seatsUsed, limit: seatLimit(e) },
    clients,
    matches,
    offers,
    triggers,
    payouts: { owed: (await one<{ n: number }>("SELECT COALESCE(SUM(firm_share),0) AS n FROM payouts WHERE firm_id = ? AND status = 'owed'", u.id))?.n ?? 0, paid: (await one<{ n: number }>("SELECT COALESCE(SUM(firm_share),0) AS n FROM payouts WHERE firm_id = ? AND status = 'paid'", u.id))?.n ?? 0 },
    stats: { closedWon, reportsGenerated, pipelineValue: clients.filter((c) => !c.sample).reduce((s, c) => s + c.result.annualSavings, 0) },
    bonuses: await bonusView(e, 'cpa'),
    addons: await addonView(e, u.id, 'cpa', { cpaValue: cpaValueUnlocked(closedWon, daysActive) }),
    member: await memberStatusFor(u.id),
    launch: e.addons.includes('white-label-launch') ? await one<any>('SELECT status, csv_rows, submitted_at, done_at, logo_file_id IS NOT NULL AS has_logo, color FROM cpa_launches WHERE user_id = ?', u.id) : null,
    pulseDue: await pulseDue(u.id, u.created_at),
    activation: await firmActivationFor(u),
    rollover: await rolloverFor(u),
    kpis: {
      seatsUsed,
      seatLimit: seatLimit(e),
      savingsFound: clients.filter((c) => !c.sample).reduce((sum, c) => sum + c.result.annualSavings, 0),
      proposals: (await one<{ n: number }>('SELECT COUNT(*) AS n FROM offers WHERE firm_id = ?', u.id))?.n ?? 0,
      proposalsThisMonth: await proposalsThisMonth(u.id),
      proposalLimit: isActive(e) ? tierById(e.tier)?.proposalsPerMonth ?? null : 0,
      leadCredits: f?.priority_credits ?? 0,
    },
    referralCode: u.referral_code,
    majorMoves: await all<any>('SELECT mm.*, u.name AS owner_name FROM major_moves mm JOIN users u ON u.id = mm.owner_id WHERE mm.firm_id = ? ORDER BY mm.answered_at IS NOT NULL, mm.created_at DESC LIMIT 50', u.id),
    contact: contactInfo(),
  };
}

async function proposalsThisMonth(firmId: string) {
  const d = new Date();
  return (await one<{ n: number }>('SELECT COUNT(*) AS n FROM offers WHERE firm_id = ? AND created_at >= ?', firmId, new Date(d.getFullYear(), d.getMonth(), 1).toISOString()))?.n ?? 0;
}

api.get('/firm', requireUser, async (req, res) => {
  if (!await requireFirm(req, res)) return;
  res.json(await firmJson(req.user!));
});

api.put('/firm/brand', requireUser, async (req, res) => {
  const e = await requireFirm(req, res);
  if (!e) return;
  if (!hasFeature(e, 'whiteLabel')) return bad(res, 'Choose a plan to brand your reports.', 402);
  const b = req.body?.brand ?? {};
  const logo = typeof b.logoDataUrl === 'string' && /^data:image\/(png|jpeg);base64,/.test(b.logoDataUrl) && b.logoDataUrl.length < 700_000 ? b.logoDataUrl : null;
  const f0 = json<any>((await one<any>('SELECT brand FROM cpa_firms WHERE user_id = ?', req.user!.id))?.brand, {});
  const brand = {
    displayName: str(b.displayName, 80),
    color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#122620',
    color2: /^#[0-9a-f]{6}$/i.test(b.color2) ? b.color2 : '#D99B26',
    packages: Array.isArray(f0.packages) ? f0.packages : [],
    logoDataUrl: logo,
    disclaimer: str(b.disclaimer, 600),
    domain: hasFeature(e, 'brandStudio') ? str(b.domain, 120) : '',
    senderEmail: hasFeature(e, 'brandStudio') ? str(b.senderEmail, 120) : '',
    tone: hasFeature(e, 'brandStudio') ? str(b.tone, 60) : '',
  };
  await run('UPDATE cpa_firms SET brand = ? WHERE user_id = ?', JSON.stringify(brand), req.user!.id);
  await logEvent(req.user!.id, 'brand_saved');
  res.json(await firmJson(req.user!));
});

function clientData(body: any) {
  const d = body?.data ?? {};
  const plan = sanitizePlan(d, { ...DEFAULT_PLAN, company: 'Client' });
  return { ...plan, email: str(d.email, 160), notes: str(d.notes, 2000), married: !!d.married, kids: Math.max(0, Math.min(10, Number(d.kids) || 0)), bottleneck: str(d.bottleneck, 120), dream: str(d.dream, 160) };
}

api.post('/firm/clients', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await requireFirm(req, res);
  if (!e) return;
  if (!hasFeature(e, 'clients')) return bad(res, 'Choose a plan to add clients.', 402);
  const seat = await canAddSeat(e, u.id);
  if (!seat.ok) return bad(res, `All ${seat.limit} client seats are in use. Upgrade to add more.`, 402);
  await run('INSERT INTO cpa_clients (id, firm_id, data, status, sample, created_at, updated_at) VALUES (?,?,?,?,?,?,?)', id('cli'), u.id, JSON.stringify(clientData(req.body)), 'active', 0, now(), now());
  res.json(await firmJson(u));
});

api.post('/firm/clients/sample', requireUser, async (req, res) => {
  const u = req.user!;
  if (!await requireFirm(req, res)) return;
  if (await one('SELECT 1 FROM cpa_clients WHERE firm_id = ? AND sample = 1', u.id)) return res.json(await firmJson(u));
  const data = { company: 'Brightwater Studio LLC', ownerName: 'Sample Client', state: 'TX', industry: 'creator', revenue: 340_000, expenses: 95_000, weeklyHours: 45, weeksWorked: 48, shares: { delivery: 55, growth: 30, admin: 15 }, currentSalary: 48_000, filingStatus: 'mfj', age: 38, stateRate: 0, email: '', notes: 'Sample client — does not use a seat.', married: true, kids: 2, bottleneck: 'Fear of making an IRS mistake', dream: 'Take Fridays off with the kids' };
  await run('INSERT INTO cpa_clients (id, firm_id, data, status, sample, created_at, updated_at) VALUES (?,?,?,?,?,?,?)', id('cli'), u.id, JSON.stringify(data), 'active', 1, now(), now());
  res.json(await firmJson(u));
});

api.put('/firm/clients/:id', requireUser, async (req, res) => {
  const u = req.user!;
  if (!await requireFirm(req, res)) return;
  const c = await one<any>('SELECT * FROM cpa_clients WHERE id = ? AND firm_id = ?', req.params.id, u.id);
  if (!c) return bad(res, 'Client not found.', 404);
  const status = ['active', 'proposal', 'closed_won', 'lost', 'archived'].includes(req.body?.status) ? req.body.status : c.status;
  const data = req.body?.data ? JSON.stringify(clientData(req.body)) : c.data;
  await run('UPDATE cpa_clients SET data = ?, status = ?, updated_at = ? WHERE id = ?', data, status, now(), c.id);
  res.json(await firmJson(u));
});

api.post('/firm/clients/:id/report', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await requireFirm(req, res);
  if (!e) return;
  if (!hasFeature(e, 'reports')) return bad(res, 'Choose a plan to generate reports.', 402);
  const c = await one<any>('SELECT * FROM cpa_clients WHERE id = ? AND firm_id = ?', req.params.id, u.id);
  if (!c) return bad(res, 'Client not found.', 404);
  const r = await createReport({ userId: u.id, clientId: c.id, plan: clientPlan(json(c.data, {})), brand: await firmBrand(u.id) });
  await logEvent(u.id, 'pdf', { id: r.id, client: c.id });
  res.json({ report: r, firm: await firmJson(u) });
});

api.post('/firm/offers', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await requireFirm(req, res);
  if (!e) return;
  if (!hasFeature(e, 'offerAgent')) return bad(res, 'The Offer & Bonus Agent is part of Signature Advisory.', 402);
  const limit = tierById(e.tier)?.proposalsPerMonth ?? null;
  if (limit !== null && (await proposalsThisMonth(u.id)) >= limit) return bad(res, `You've used all ${limit} AI proposals for this month. Advisory Partner includes unlimited proposals.`, 402);
  const c = await one<any>('SELECT * FROM cpa_clients WHERE id = ? AND firm_id = ?', str(req.body?.clientId, 40), u.id);
  if (!c) return bad(res, 'Choose a client first.');
  const data = json<any>(c.data, {});
  const plan = clientPlan(data);
  const r = calculatePaySplit(plan);
  const f = (await firmJson(u)).firm;
  const won = (await all<any>("SELECT output FROM offers WHERE firm_id = ? AND outcome = 'won' ORDER BY created_at DESC LIMIT 10", u.id)).map((o) => {
    const out = json<any>(o.output, {});
    const t = out.tiers?.[out.chosenTier ?? out.recommendedTier ?? 1];
    return { tier: t?.name ?? '', price: Number(t?.price ?? 0) };
  });
  const payload: AgentPayload = {
    client_math: {
      client_name: plan.ownerName || plan.company,
      annual_revenue: plan.revenue,
      net_profit: r.profit,
      current_w2_salary: r.salaryUsed,
      optimal_w2_salary: r.recommendedSalary,
      annual_tax_savings: r.annualSavings,
      entity_state: plan.state,
      industry_niche: plan.industry,
      family_flags: { married: !!data.married, spouse_in_business: false, kids_7_to_17: Number(data.kids ?? 0), solo_401k_eligible: r.profit > 120_000 },
    },
    client_pain_and_dream: { biggest_bottleneck: data.bottleneck ?? '', dream_goal: data.dream ?? '' },
    cpa_firm_profile: { firm_name: f?.brand?.displayName || f?.intake?.firmName || 'Our firm', partner_name: u.name, brand_tone: f?.brand?.tone || 'warm and direct', past_won_offers: won },
    market_benchmarks: { retainer_low: 1500, retainer_high: 6000 },
    firm_packages: Array.isArray(f?.brand?.packages) ? f.brand.packages : undefined,
  };
  const base = deterministicOffer(payload);
  const out = await groqOffer(payload, base);
  const offerId = id('off');
  await run('INSERT INTO offers (id, firm_id, client_id, input, output, engine, created_at) VALUES (?,?,?,?,?,?,?)', offerId, u.id, c.id, JSON.stringify(payload), JSON.stringify(out), out.engine, now());
  await run("UPDATE cpa_clients SET status = CASE WHEN status = 'active' THEN 'proposal' ELSE status END, updated_at = ? WHERE id = ?", now(), c.id);
  res.json({ offerId, offer: out, firm: await firmJson(u) });
});

api.post('/firm/offers/:id/outcome', requireUser, async (req, res) => {
  const u = req.user!;
  if (!await requireFirm(req, res)) return;
  const o = await one<any>('SELECT * FROM offers WHERE id = ? AND firm_id = ?', req.params.id, u.id);
  if (!o) return bad(res, 'Offer not found.', 404);
  const outcome = req.body?.outcome === 'won' ? 'won' : 'lost';
  const output = json<any>(o.output, {});
  if (typeof req.body?.tier === 'number') output.chosenTier = Math.max(0, Math.min(2, req.body.tier));
  await run('UPDATE offers SET outcome = ?, output = ? WHERE id = ?', outcome, JSON.stringify(output), o.id);
  if (o.client_id) await run('UPDATE cpa_clients SET status = ?, updated_at = ? WHERE id = ?', outcome === 'won' ? 'closed_won' : 'lost', now(), o.client_id);
  res.json(await firmJson(u));
});

async function firmMatch(req: Request, res: Response) {
  const m = await one<any>('SELECT * FROM matches WHERE id = ? AND firm_id = ?', req.params.id, req.user!.id);
  if (!m) {
    bad(res, 'Match not found.', 404);
    return null;
  }
  return m;
}

api.post('/firm/matches/:id/respond', requireUser, async (req, res) => {
  const u = req.user!;
  const m = await firmMatch(req, res);
  if (!m) return;
  if (m.status !== 'pending') return bad(res, 'Already answered.');
  const accept = req.body?.accept !== false;
  await run('UPDATE matches SET status = ?, responded_at = ? WHERE id = ?', accept ? 'active' : 'declined', now(), m.id);
  const owner = await one<UserRow>('SELECT * FROM users WHERE id = ?', m.owner_id);
  const firmName = (await firmJson(u)).firm?.intake?.firmName ?? 'Your CPA';
  if (owner) void await sendEmail(owner.email, accept ? `${firmName} accepted your match` : 'Let\'s find you another CPA', accept ? [`${firmName} has your dossier and will reach out to book your kickoff.`] : ['That firm can\'t take you on right now. Search again and we\'ll show the next best match.'], { label: 'Open KAST', url: appUrl('/app/cpa') });
  res.json(await firmJson(u));
});

api.post('/firm/matches/:id/kickoff', requireUser, async (req, res) => {
  const m = await firmMatch(req, res);
  if (!m) return;
  if (m.status !== 'active') return bad(res, 'Accept the match first.');
  await run('UPDATE matches SET kickoff_at = COALESCE(kickoff_at, ?) WHERE id = ?', now(), m.id);
  res.json(await firmJson(req.user!));
});

api.post('/firm/matches/:id/review', requireUser, async (req, res) => {
  const m = await firmMatch(req, res);
  if (!m) return;
  if (m.status !== 'active') return bad(res, 'Accept the match first.');
  const q = Math.round(Number(req.body?.quarter));
  const reviews = json<any[]>(m.reviews, []).map((r) => (r.quarter === q ? { ...r, done: true, doneAt: now(), note: str(req.body?.note, 500) } : r));
  await run('UPDATE matches SET reviews = ? WHERE id = ?', JSON.stringify(reviews), m.id);
  res.json(await firmJson(req.user!));
});

api.post('/firm/matches/:id/countersign', requireUser, async (req, res) => {
  const u = req.user!;
  const m = await firmMatch(req, res);
  if (!m) return;
  if (m.status !== 'active') return bad(res, 'Accept the match first.');
  const owner = (await one<UserRow>('SELECT * FROM users WHERE id = ?', m.owner_id))!;
  const rep = await one<any>('SELECT * FROM reports WHERE user_id = ? AND client_id IS NULL ORDER BY created_at DESC LIMIT 1', owner.id);
  if (!rep) return bad(res, 'The owner hasn\'t generated an Audit Shield yet.');
  const firm = (await firmJson(u)).firm!;
  const signer = str(req.body?.name, 100) || u.name;
  const countersign = { name: signer, firm: firm.intake.firmName, license: `${firm.intake.credential} ${firm.intake.licenseNumber}`, date: now() };
  const summary = json<any>(rep.summary, {});
  await createReport({ userId: owner.id, plan: summary.plan ?? await ownerPlan(owner), brand: KAST_BRAND, countersign, reportId: rep.id, createdAt: rep.created_at });
  void await sendEmail(owner.email, 'Your Audit Shield has been countersigned', [`${signer} at ${firm.intake.firmName} reviewed and countersigned your Audit Shield.`], { label: 'Download it', url: appUrl('/app/reports') });
  res.json(await firmJson(u));
});

/* ================================================================== */
/* Admin                                                               */
/* ================================================================== */

api.get('/admin/overview', requireAdmin, async (_req, res) => {
  const tiers = await all<any>("SELECT tier, billing, COUNT(*) AS n FROM entitlements WHERE status = 'active' GROUP BY tier, billing");
  const arr = tiers.reduce((s, t) => {
    const spec = tierById(t.tier);
    return s + (spec ? (t.billing === 'monthly' ? spec.monthly * 12 : spec.annual) * t.n : 0);
  }, 0);
  res.json({
    users: (await one<{ n: number }>('SELECT COUNT(*) AS n FROM users'))?.n ?? 0,
    tiers,
    annualRecurring: arr,
    leadsByStage: await all('SELECT stage, COUNT(*) AS n FROM leads GROUP BY stage'),
    pendingFirms: (await one<{ n: number }>('SELECT COUNT(*) AS n FROM cpa_firms WHERE verified = 0 AND pledge_signed_at IS NOT NULL'))?.n ?? 0,
    openRequests: (await one<{ n: number }>("SELECT COUNT(*) AS n FROM addon_requests WHERE status = 'requested'"))?.n ?? 0,
    rewardsToFulfil: await all("SELECT r.user_id, r.from_tier, r.reward_choice, r.reward_status, u.email, u.name FROM rollovers r JOIN users u ON u.id = r.user_id WHERE r.reward_status = 'chosen'"),
    dreams: await all("SELECT json_extract(intake, '$.dreamGoal') AS dream, updated_at FROM profiles WHERE intake IS NOT NULL AND json_extract(intake, '$.dreamGoal') != '' ORDER BY updated_at DESC LIMIT 20"),
    billing: billingChecklist(),
  });
});

api.get('/admin/users', requireAdmin, async (req, res) => {
  const q = `%${str(req.query.q, 80).toLowerCase()}%`;
  res.json(await all("SELECT u.id, u.email, u.name, u.role, u.is_admin, u.created_at, e.tier, e.billing, e.status, e.source, e.addons FROM users u LEFT JOIN entitlements e ON e.user_id = u.id WHERE lower(u.email) LIKE ? OR lower(u.name) LIKE ? ORDER BY u.created_at DESC LIMIT 200", q, q));
});

api.post('/admin/users/:id/grant', requireAdmin, async (req, res) => {
  const target = await one<UserRow>('SELECT * FROM users WHERE id = ?', req.params.id);
  if (!target) return bad(res, 'User not found.', 404);
  const t = tierById(str(req.body?.tier, 20));
  const status = req.body?.status === 'canceled' ? 'canceled' : 'active';
  if (!t && status === 'active') return bad(res, 'Choose a plan.');
  const billing: Billing = req.body?.billing === 'monthly' ? 'monthly' : 'annual';
  if (t) {
    if (target.role && target.role !== t.role) return bad(res, `This account is a ${target.role === 'cpa' ? 'CPA firm' : 'S-Corp owner'} account.`);
    await applyPurchase(target.id, { kind: 'tier', item: t.id, billing }, null, 'admin');
  } else await saveEntitlement(target.id, { status: 'canceled', source: 'admin' });
  res.json({ ok: true });
});

api.post('/admin/users/:id/addon', requireAdmin, async (req, res) => {
  const e = await getEntitlement(req.params.id);
  const a = ADDONS.find((x) => x.id === req.body?.addon);
  if (!a) return bad(res, 'Unknown add-on.');
  const has = e.addons.includes(a.id);
  await saveEntitlement(req.params.id, { addons: req.body?.remove ? e.addons.filter((x) => x !== a.id) : has ? e.addons : [...e.addons, a.id] });
  await run("UPDATE addon_requests SET status = ? WHERE user_id = ? AND addon_id = ? AND status = 'requested'", req.body?.remove ? 'declined' : 'fulfilled', req.params.id, a.id);
  res.json({ ok: true });
});

api.get('/admin/firms', requireAdmin, async (_req, res) => {
  const cands = await firmCandidates();
  res.json((await all<any>('SELECT f.*, u.email, u.name, e.tier, e.status FROM cpa_firms f JOIN users u ON u.id = f.user_id LEFT JOIN entitlements e ON e.user_id = f.user_id ORDER BY f.verified ASC')).map((f) => ({ ...f, intake: json(f.intake, {}), brand: undefined, rating: cands.find((c) => c.firmId === f.user_id)?.rating ?? null })));
});

api.post('/admin/firms/:id', requireAdmin, async (req, res) => {
  const f = await one<any>('SELECT * FROM cpa_firms WHERE user_id = ?', req.params.id);
  if (!f) return bad(res, 'Firm not found.', 404);
  if (typeof req.body?.verified === 'boolean') await run('UPDATE cpa_firms SET verified = ? WHERE user_id = ?', req.body.verified ? 1 : 0, f.user_id);
  if (typeof req.body?.paused === 'boolean') await run('UPDATE cpa_firms SET paused = ? WHERE user_id = ?', req.body.paused ? 1 : 0, f.user_id);
  if (Number.isFinite(Number(req.body?.priorityCredits))) await run('UPDATE cpa_firms SET priority_credits = ? WHERE user_id = ?', Math.max(0, Math.round(Number(req.body.priorityCredits))), f.user_id);
  if (req.body?.verified === true) {
    const u = await one<UserRow>('SELECT * FROM users WHERE id = ?', f.user_id);
    if (u) void await sendEmail(u.email, 'Your firm is verified on KAST', ['Your Verified KAST CPA badge is live. Matched VIP owners in your licensed states can now choose your firm.'], { label: 'Open your firm workspace', url: appUrl('/firm') });
  }
  res.json({ ok: true });
});

api.get('/admin/leads', requireAdmin, async (_req, res) => res.json((await all('SELECT * FROM leads ORDER BY updated_at DESC LIMIT 500')).map((l: any) => ({ ...l, data: json(l.data, {}) }))));
api.get('/admin/feedback', requireAdmin, async (_req, res) => res.json(await all('SELECT f.*, u.email FROM feedback f LEFT JOIN users u ON u.id = f.user_id ORDER BY f.created_at DESC LIMIT 300')));
api.get('/admin/outbox', requireAdmin, async (_req, res) => res.json(await all('SELECT id, to_email, subject, status, error, created_at FROM email_outbox ORDER BY created_at DESC LIMIT 200')));
api.get('/admin/requests', requireAdmin, async (_req, res) => res.json(await all('SELECT r.*, u.email, u.name FROM addon_requests r JOIN users u ON u.id = r.user_id ORDER BY r.created_at DESC LIMIT 200')));

api.get('/admin/bonus-links', requireAdmin, async (_req, res) => res.json(await all('SELECT * FROM bonus_links')));
api.put('/admin/bonus-links/:id', requireAdmin, async (req, res) => {
  const b = bonusById(req.params.id);
  if (!b) return bad(res, 'Unknown bonus.');
  const url = str(req.body?.url, 500);
  if (url && !/^https:\/\//.test(url)) return bad(res, 'Use an https:// link.');
  if (!url) await run('DELETE FROM bonus_links WHERE bonus_id = ?', b.id);
  else await run('INSERT INTO bonus_links (bonus_id, url, updated_at) VALUES (?,?,?) ON CONFLICT(bonus_id) DO UPDATE SET url = excluded.url, updated_at = excluded.updated_at', b.id, url, now());
  res.json({ ok: true });
});

api.post('/admin/rewards/:userId', requireAdmin, async (req, res) => {
  const status = ['fulfilled', 'declined'].includes(req.body?.status) ? req.body.status : 'fulfilled';
  await run("UPDATE rollovers SET reward_status = ? WHERE user_id = ? AND reward_status = 'chosen'", status, req.params.userId);
  res.json({ ok: true });
});
