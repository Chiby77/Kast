/**
 * Growth endpoints: bonus generators, the earn-it challenge, gift passes,
 * click tracking, store credit, help, pre-call forms, major-move checks,
 * the CPA back-book scanner, and the admin "god-mode" analytics.
 */
import type { Response } from 'express';
import { ADDONS, BONUSES, GIFT_PASS, TIERS, addonById, bonusById, bonusUnlocked, cpaShareOf, hasFeature, isActive, tierById, type Tier } from '../shared/catalog.js';
import { STANDARD_DEDUCTION, TAX_YEAR } from '../shared/constants.js';
import { augustaRule, calculatePaySplit, marginalRate } from '../shared/engine.js';
import { all, getEntitlement, getFile, getProfile, id, json, logEvent, now, one, putFile, run, saveEntitlement, type UserRow } from './db.js';
import { currentUser, isAdmin, rateLimit, requireAdmin, requireUser } from './auth.js';
import { appUrl, sendEmail } from './email.js';
import { augustaResolution, upgradeCampaign } from './content.js';
import { augustaPdf, callPrepPdf, kidsKitPdf, legalPacketNumbers, legalPacketPdf, payrollCardPdf, PRECALL_QUESTIONS, KID_ROLES, type LegalPacketInput } from './docs.js';
import { addCredit, creditBalance, ensureGiftPasses, firmActivationFor, openPass, ownerActivationFor, rolloverFor, updateRolloverData, visitorKey } from './growth.js';
import { ownerPlan, ownerWorkspace } from './services.js';
import { sendSms, whatsappLink } from './sms.js';
import { asyncRouter } from './router.js';

export const api3 = asyncRouter();

const bad = (res: Response, msg: string, code = 400) => res.status(code).json({ error: msg });
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v: unknown, min = 0, max = 1e9) => Math.min(max, Math.max(min, Number(v) || 0));
const urlOk = (u: string) => /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(u);
const adminEmail = () => (process.env.ADMIN_EMAILS || '').split(',')[0]?.trim() || null;
export const contactInfo = () => ({ whatsapp: process.env.SUPPORT_WHATSAPP || null, whatsappLink: whatsappLink(process.env.SUPPORT_WHATSAPP, 'Hi, I need help with KAST'), bookingUrl: process.env.BOOKING_URL || null, supportEmail: process.env.EMAIL_REPLY_TO || adminEmail() });

async function storeDoc(userId: string, kind: string, pdf: Buffer) {
  const fileId = `doc~${kind}~${userId}~${Date.now().toString(36)}`;
  await putFile(fileId, kind, 'application/pdf', pdf);
  return fileId;
}

async function bonusOk(u: UserRow, bonusId: string) {
  const b = bonusById(bonusId)!;
  return bonusUnlocked(await getEntitlement(u.id), b);
}

/* ================================================================== */
/* Documents                                                           */
/* ================================================================== */

api3.get('/docs/:fileId', requireUser, async (req, res) => {
  const u = req.user!;
  const fid = str(req.params.fileId, 120);
  const [prefix, kind, owner] = fid.split('~');
  if (prefix !== 'doc' || !kind || (owner !== u.id && !isAdmin(u))) return bad(res, 'Not found.', 404);
  const f = await getFile(fid);
  if (!f) return bad(res, 'Not found.', 404);
  res.setHeader('Content-Type', f.mime);
  res.setHeader('Content-Disposition', `attachment; filename="kast-${kind}-${TAX_YEAR}.pdf"`);
  res.send(f.data);
});

api3.post('/owner/docs/legal-packet', requireUser, rateLimit(20, 60_000), async (req, res) => {
  const u = req.user!;
  if (!(await bonusOk(u, 'legal-packet'))) return bad(res, 'The legal packet is included with every owner plan.', 402);
  const plan = await ownerPlan(u);
  const r = calculatePaySplit(plan);
  const b = req.body ?? {};
  const input: LegalPacketInput = {
    company: str(b.company, 120) || plan.company,
    state: plan.state,
    owner: str(b.owner, 80) || u.name,
    title: str(b.title, 40) || 'President',
    salary: r.recommendedSalary,
    year: TAX_YEAR,
    meetingDate: str(b.meetingDate, 40) || new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    homeOffice: b.homeOffice ? { officeSqft: num(b.homeOffice.officeSqft, 0, 5000), homeSqft: num(b.homeOffice.homeSqft, 1, 50000), monthlyCosts: num(b.homeOffice.monthlyCosts, 0, 100000) } : null,
    phone: b.phone ? { monthly: num(b.phone.monthly, 0, 2000), businessPct: num(b.phone.businessPct, 0, 100) } : null,
    internet: b.internet ? { monthly: num(b.internet.monthly, 0, 2000), businessPct: num(b.internet.businessPct, 0, 100) } : null,
    mileage: b.mileage ? { milesPerMonth: num(b.mileage.milesPerMonth, 0, 20000), ratePerMile: num(b.mileage.ratePerMile, 0, 2) } : null,
  };
  const fileId = await storeDoc(u.id, 'legal-packet', await legalPacketPdf(input));
  await logEvent(u.id, 'legal_packet', { annual: legalPacketNumbers(input).annual });
  res.json({ fileId, numbers: legalPacketNumbers(input), workspace: await ownerWorkspace(u) });
});

api3.post('/owner/docs/augusta', requireUser, async (req, res) => {
  const u = req.user!;
  if (!(await bonusOk(u, 'augusta'))) return bad(res, 'The Augusta Rule kit is part of Steady Cashflow (annual) and above.', 402);
  const plan = await ownerPlan(u);
  const r = calculatePaySplit(plan);
  const days = Math.round(num(req.body?.days, 1, 14));
  const rate = Math.round(num(req.body?.rate, 0, 10000));
  const a = augustaRule(rate, days, marginalRate(r.sCorpRecommended.taxableIncome, plan.filingStatus));
  const resolution = augustaResolution({ company: plan.company, owner: u.name, state: plan.state, days: a.days, dailyRate: rate, year: TAX_YEAR });
  const fileId = await storeDoc(u.id, 'augusta', await augustaPdf({ company: plan.company, owner: u.name, state: plan.state, days: a.days, dailyRate: rate, year: TAX_YEAR, taxSaved: a.estimatedTaxSaved, resolution }));
  await logEvent(u.id, 'augusta_pdf', { rent: a.rent });
  res.json({ fileId, ...a, workspace: await ownerWorkspace(u) });
});

api3.post('/owner/docs/kids', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await getEntitlement(u.id);
  if (!isActive(e) || !e.addons.includes('hire-kids')) return bad(res, 'The family payroll kit is an add-on.', 402);
  const plan = await ownerPlan(u);
  const children = (Array.isArray(req.body?.children) ? req.body.children : []).slice(0, 6).map((c: any) => ({ name: str(c?.name, 60), age: Math.round(num(c?.age, 7, 17)), role: KID_ROLES[c?.role] ? c.role : 'office', hourlyRate: num(c?.hourlyRate, 0, 100), hoursPerWeek: num(c?.hoursPerWeek, 0, 30) })).filter((c: any) => c.name);
  if (!children.length) return bad(res, 'Add at least one child.');
  const fileId = await storeDoc(u.id, 'family-payroll', await kidsKitPdf({ company: plan.company, owner: u.name, state: plan.state, year: TAX_YEAR, children, standardDeduction: STANDARD_DEDUCTION.single }));
  await logEvent(u.id, 'kids_kit', { children: children.length });
  res.json({ fileId });
});

api3.post('/owner/docs/payroll-card', requireUser, async (req, res) => {
  const u = req.user!;
  if (!(await bonusOk(u, 'payroll-blueprint'))) return bad(res, 'Included with every owner plan.', 402);
  const plan = await ownerPlan(u);
  const r = calculatePaySplit(plan);
  const freq = ({ biweekly: ['Bi-weekly', 26], semimonthly: ['Twice a month', 24], monthly: ['Monthly', 12], quarterly: ['Quarterly', 4] } as Record<string, [string, number]>)[str(req.body?.frequency, 20)] ?? ['Twice a month', 24];
  const intake = (await getProfile(u.id)).intake as any;
  const fileId = await storeDoc(u.id, 'payroll-card', await payrollCardPdf({ company: plan.company, owner: u.name, state: plan.state, salary: r.recommendedSalary, frequency: freq[0], periods: freq[1], tool: str(req.body?.tool, 40) || intake?.payrollTool || 'Gusto', year: TAX_YEAR }));
  res.json({ fileId });
});

api3.post('/owner/payroll-done', requireUser, async (req, res) => {
  const u = req.user!;
  if (!(await one("SELECT 1 FROM events WHERE user_id = ? AND type = 'payroll_done'", u.id))) await logEvent(u.id, 'payroll_done');
  res.json(await ownerWorkspace(u));
});

/* ================================================================== */
/* Earn-it challenge / rollovers                                       */
/* ================================================================== */

async function currentRollover(u: UserRow, res: Response) {
  const r = await rolloverFor(u);
  if (!r || r.status === 'expired') {
    bad(res, 'There\'s no active challenge on your account.', 404);
    return null;
  }
  return r;
}

api3.post('/rollover/review', requireUser, async (req, res) => {
  const u = req.user!;
  const r = await currentRollover(u, res);
  if (!r) return;
  const text = str(req.body?.text, 1200);
  const url = str(req.body?.url, 400);
  if (text.length < 40) return bad(res, 'Write at least two honest sentences about your result.');
  if (!urlOk(url)) return bad(res, 'Paste the link to your public review.');
  await updateRolloverData(u.id, r.from, { reviewAt: now(), reviewText: text, reviewUrl: url });
  await run('INSERT INTO feedback (id, user_id, kind, rating, text, context, created_at) VALUES (?,?,?,?,?,?,?)', id('fb'), u.id, 'review', 5, text, url, now());
  res.json(await ownerWorkspace(u));
});

api3.post('/rollover/social', requireUser, async (req, res) => {
  const u = req.user!;
  const r = await currentRollover(u, res);
  if (!r) return;
  const url = str(req.body?.url, 400);
  if (!urlOk(url)) return bad(res, 'Paste the full link to your public post.');
  await updateRolloverData(u.id, r.from, { socialAt: now(), socialUrl: url });
  res.json(await ownerWorkspace(u));
});

api3.post('/rollover/case-study', requireUser, async (req, res) => {
  const u = req.user!;
  const r = await currentRollover(u, res);
  if (!r) return;
  const url = str(req.body?.url, 400);
  if (!urlOk(url)) return bad(res, 'Paste the full link to your case study.');
  await updateRolloverData(u.id, r.from, { caseStudyAt: now(), caseStudyUrl: url });
  res.json({ ok: true });
});

api3.post('/rollover/claim', requireUser, async (req, res) => {
  const u = req.user!;
  const r = await rolloverFor(u);
  if (!r || r.status !== 'earned') return bad(res, 'Finish every step first.');
  if (r.rewardChoice) return bad(res, 'You already chose your reward.');
  const choice = req.body?.choice === 'store-credit' && r.rule.rewards.includes('store-credit') ? 'store-credit' : 'rollover';
  if (choice === 'store-credit') {
    await addCredit(u.id, r.storeCredit!, `Challenge reward (${Math.round((r.storeCredit! / r.credit) * 100)}% of ${tierById(r.from)!.name})`);
    await run("UPDATE rollovers SET reward_choice = 'store-credit', reward_status = 'fulfilled' WHERE user_id = ? AND from_tier = ?", u.id, r.from);
  } else {
    await run("UPDATE rollovers SET reward_choice = 'rollover', reward_status = 'chosen' WHERE user_id = ? AND from_tier = ?", u.id, r.from);
  }
  await logEvent(u.id, 'rollover_claimed', { from: r.from, choice });
  res.json({ ok: true, choice });
});

/* ================================================================== */
/* Gift passes & link clicks                                           */
/* ================================================================== */

api3.post('/ref/click', rateLimit(30, 60_000), async (req, res) => {
  const code = str(req.body?.code, 60);
  if (!code) return res.json({ ok: false });
  const known = (await one('SELECT 1 FROM users WHERE referral_code = ?', code)) || (await one('SELECT 1 FROM gift_passes WHERE code = ?', code));
  if (!known) return res.json({ ok: false });
  await run('INSERT OR IGNORE INTO ref_clicks (code, visitor, created_at) VALUES (?,?,?)', code, visitorKey(req.ip, req.get('user-agent')), now());
  res.json({ ok: true, pass: await openPass(code, true) });
});

api3.get('/pass/:code', async (req, res) => {
  const p = await openPass(str(req.params.code, 60), false);
  if (!p) return bad(res, 'That pass doesn\'t exist.', 404);
  res.json(p);
});

api3.get('/owner/passes', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await getEntitlement(u.id);
  if (!isActive(e) || e.role !== 'owner') return res.json([]);
  res.json(await ensureGiftPasses(u));
});

/* ================================================================== */
/* Store credit                                                        */
/* ================================================================== */

api3.post('/addons/:id/use-credit', requireUser, async (req, res) => {
  const u = req.user!;
  const a = addonById(str(req.params.id, 40));
  if (!a || a.phase !== 'now' || (u.role && a.role !== u.role)) return bad(res, 'Unknown add-on.');
  const e = await getEntitlement(u.id);
  if (e.addons.includes(a.id)) return bad(res, 'You already have this.');
  if (a.marketplace && !(isActive(e) && e.tier === 'vip')) return bad(res, 'This add-on is delivered by your matched CPA, so it needs Own Your Time.');
  const balance = await creditBalance(u.id);
  const price = a.cadence === 'month' ? a.price * 12 : a.price;
  if (balance < price) return bad(res, `Your credit (${'$' + balance.toLocaleString('en-US')}) doesn't cover this add-on (${'$' + price.toLocaleString('en-US')}).`);
  await addCredit(u.id, -price, `Used for ${a.title}`);
  await saveEntitlement(u.id, { addons: [...e.addons, a.id] });
  await logEvent(u.id, 'addon_purchased', { addon: a.id, via: 'credit' });
  if (a.marketplace) {
    const match = await one<{ firm_id: string }>("SELECT firm_id FROM matches WHERE owner_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1", u.id);
    const share = cpaShareOf(a, price);
    await run('INSERT INTO payouts (id, firm_id, owner_id, addon_id, gross, firm_share, kast_share, whop_payment_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)', id('pay'), match?.firm_id ?? null, u.id, a.id, price, share, price - share, 'store-credit', now());
  }
  res.json(await ownerWorkspace(u));
});

/* ================================================================== */
/* Help, phone, pre-call form, major-move checks                       */
/* ================================================================== */

api3.post('/help', rateLimit(10, 60_000), async (req, res) => {
  const u = await currentUser(req);
  const message = str(req.body?.message, 2000);
  const email = u?.email ?? str(req.body?.email, 160);
  if (!message) return bad(res, 'Tell us what you\'re stuck on.');
  await run('INSERT INTO help_requests (id, user_id, email, page, step, message, created_at) VALUES (?,?,?,?,?,?,?)', id('hlp'), u?.id ?? null, email || null, str(req.body?.page, 200), str(req.body?.step, 120), message, now());
  const to = adminEmail();
  if (to) await sendEmail(to, `Help request${u ? ` — ${u.name}` : ''}`, [`${u ? `${u.name} <${u.email}>${u.phone ? ` · ${u.phone}` : ''}` : email || 'A visitor'} is stuck.`, `Page: ${str(req.body?.page, 200) || '—'} · Step: ${str(req.body?.step, 120) || '—'}`, message], { label: 'Open Admin', url: appUrl('/admin/calls') });
  res.json({ ok: true, ...contactInfo() });
});

api3.get('/contact', (_req, res) => res.json(contactInfo()));

api3.put('/me/phone', requireUser, async (req, res) => {
  const phone = str(req.body?.phone, 30);
  if (!/^\+?[\d\s().-]{7,}$/.test(phone)) return bad(res, 'Enter a mobile number with country code, like +1 512 555 0100.');
  await run('UPDATE users SET phone = ? WHERE id = ?', phone, req.user!.id);
  res.json({ ok: true, phone });
});

api3.get('/owner/precall', requireUser, async (req, res) => {
  const row = await one<any>('SELECT * FROM precall_forms WHERE user_id = ?', req.user!.id);
  res.json({ questions: PRECALL_QUESTIONS, submitted: row ? { answers: json(row.answers, {}), createdAt: row.created_at } : null, ...(row ? contactInfo() : {}) });
});

api3.post('/owner/precall', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await getEntitlement(u.id);
  if (!isActive(e) || !(e.addons.includes('setup-call') || hasFeature(e, 'setupCall'))) return bad(res, 'Add the 30-minute setup call first.', 402);
  const answers: Record<string, string> = {};
  for (const q of PRECALL_QUESTIONS) {
    const v = str(req.body?.answers?.[q.id], 600);
    if (!v) return bad(res, `Please answer: ${q.label}`);
    answers[q.id] = v;
  }
  const nextPayDate = str(req.body?.nextPayDate, 40);
  const ws = await ownerWorkspace(u);
  const pdf = await callPrepPdf({ name: u.name, email: u.email, phone: u.phone ?? null, company: ws.plan.company, state: ws.plan.state, tier: tierById(e.tier)!.name, answers, nextPayDate, salary: ws.result.recommendedSalary, savings: ws.result.annualSavings, distributions: ws.result.distributions, ytdSalary: ws.quarterlyInputs.ytdSalary ?? null });
  const fileId = await storeDoc(u.id, 'call-prep', pdf);
  await run('INSERT INTO precall_forms (user_id, answers, file_id, status, created_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET answers = excluded.answers, file_id = excluded.file_id, created_at = excluded.created_at', u.id, JSON.stringify({ ...answers, nextPayDate }), fileId, 'submitted', now());
  const to = adminEmail();
  if (to) await sendEmail(to, `Setup call prep — ${u.name}`, [`${u.name} (${u.email}${u.phone ? `, ${u.phone}` : ''}) finished the 5-question pre-call form.`, `#1 question: ${answers.goal}`], { label: 'Open the prep sheet', url: appUrl('/admin/calls') });
  res.json({ ok: true, ...contactInfo() });
});

const VIP_YEAR_MOVES = 2;
api3.post('/owner/major-move', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await getEntitlement(u.id);
  if (!hasFeature(e, 'majorMove')) return bad(res, 'Major-move checks are part of Own Your Time.', 402);
  const since = e.startedAt ?? new Date(Date.now() - 365 * 86_400_000).toISOString();
  const used = (await one<{ n: number }>('SELECT COUNT(*) AS n FROM major_moves WHERE owner_id = ? AND created_at >= ?', u.id, since))?.n ?? 0;
  if (used >= VIP_YEAR_MOVES) return bad(res, `You've used both checks for this membership year.`);
  const question = str(req.body?.question, 600);
  if (question.length < 15) return bad(res, 'Describe the move in a sentence or two.');
  const match = await one<any>("SELECT m.firm_id, f.email, f.name FROM matches m JOIN users f ON f.id = m.firm_id WHERE m.owner_id = ? AND m.status = 'active' ORDER BY m.created_at DESC LIMIT 1", u.id);
  await run('INSERT INTO major_moves (id, owner_id, firm_id, question, amount, created_at) VALUES (?,?,?,?,?,?)', id('mm'), u.id, match?.firm_id ?? null, question, num(req.body?.amount, 0, 1e8) || null, now());
  const to = match?.email ?? adminEmail();
  if (to) await sendEmail(to, `Major-move check — ${u.name}`, [`${u.name} wants a quick thumbs-up before a big decision:`, question, 'Please reply in KAST within 2 business days.'], { label: 'Answer in KAST', url: appUrl(match ? '/firm/leads' : '/admin') });
  res.json(await ownerWorkspace(u));
});

api3.post('/firm/major-moves/:id/answer', requireUser, async (req, res) => {
  const u = req.user!;
  const m = await one<any>('SELECT * FROM major_moves WHERE id = ?', str(req.params.id, 40));
  if (!m || (m.firm_id !== u.id && !isAdmin(u))) return bad(res, 'Not found.', 404);
  const answer = str(req.body?.answer, 1500);
  if (!answer) return bad(res, 'Write your answer.');
  await run('UPDATE major_moves SET answer = ?, answered_at = ? WHERE id = ?', answer, now(), m.id);
  const owner = await one<UserRow>('SELECT * FROM users WHERE id = ?', m.owner_id);
  if (owner) await sendEmail(owner.email, 'Your CPA answered your major-move check', [answer], { label: 'Open KAST', url: appUrl('/app/cpa') });
  res.json({ ok: true });
});

/* ================================================================== */
/* CPA: back-book scanner, upgrade campaign, activation                */
/* ================================================================== */

export function retainerFor(savings: number) {
  // Price advisory at roughly a quarter of the tax it finds, within a sane band.
  return Math.round(Math.min(6000, Math.max(1500, savings * 0.25)) / 250) * 250;
}

api3.get('/firm/scanner', requireUser, async (req, res) => {
  const u = req.user!;
  if (!hasFeature(await getEntitlement(u.id), 'scanner')) return bad(res, 'The back-book scanner is part of Signature Advisory.', 402);
  const rows = await all<any>("SELECT id, data, status FROM cpa_clients WHERE firm_id = ? AND sample = 0 AND status != 'archived'", u.id);
  const ranked = rows
    .map((c) => {
      const d = json<any>(c.data, {});
      const plan = { revenue: Number(d.revenue ?? 0), expenses: Number(d.expenses ?? 0), state: d.state ?? 'TX', industry: d.industry ?? 'consulting', filingStatus: d.filingStatus === 'mfj' ? 'mfj' : 'single', weeklyHours: Number(d.weeklyHours ?? 40), weeksWorked: 48, shares: d.shares ?? { delivery: 60, growth: 25, admin: 15 }, currentSalary: d.currentSalary ?? null, stateRate: 0, company: d.company ?? '', ownerName: d.ownerName ?? '' } as any;
      const r = calculatePaySplit(plan);
      return { id: c.id, company: d.company || 'Client', owner: d.ownerName || '', status: c.status, profit: r.profit, savings: r.annualSavings, salary: r.recommendedSalary, retainer: retainerFor(r.annualSavings), flag: r.status };
    })
    .sort((a, b) => b.savings - a.savings);
  res.json({ clients: ranked, totalSavings: ranked.reduce((s, c) => s + c.savings, 0), totalRetainers: ranked.reduce((s, c) => s + c.retainer, 0) });
});

api3.get('/firm/vault/upgrade-campaign', requireUser, async (req, res) => {
  const u = req.user!;
  if (!(await bonusOk(u, 'upgrade-campaign'))) return bad(res, 'Included with Advisory Partner.', 402);
  const f = await one<any>('SELECT intake FROM cpa_firms WHERE user_id = ?', u.id);
  res.json(upgradeCampaign(json<any>(f?.intake, {}).firmName ?? 'Your firm', u.name));
});

api3.get('/firm/activation', requireUser, async (req, res) => res.json(await firmActivationFor(req.user!)));

/* ================================================================== */
/* Admin: god-mode analytics                                           */
/* ================================================================== */

const roleOfItem = (kind: string, item: string) => (kind === 'addon' ? addonById(item)?.role : tierById(kind === 'rollover' ? 'vip' : item)?.role) ?? 'owner';

api3.get('/admin/analytics', requireAdmin, async (_req, res) => {
  const nowMs = Date.now();
  const payments = await all<any>('SELECT * FROM payments ORDER BY created_at ASC');
  const months: string[] = [];
  for (let k = 11; k >= 0; k--) {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() - k, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  const cash = months.map((m) => {
    const ps = payments.filter((p) => String(p.created_at).startsWith(m));
    const owner = ps.filter((p) => roleOfItem(p.kind, p.item) === 'owner').reduce((s, p) => s + p.amount, 0);
    const cpa = ps.filter((p) => roleOfItem(p.kind, p.item) === 'cpa').reduce((s, p) => s + p.amount, 0);
    const annual = ps.filter((p) => p.billing === 'annual').reduce((s, p) => s + p.amount, 0);
    return { month: m, owner: Math.round(owner), cpa: Math.round(cpa), annual: Math.round(annual), monthly: Math.round(owner + cpa - annual) };
  });
  const payouts = await all<any>("SELECT firm_share, kast_share FROM payouts");
  const totalCash = payments.reduce((s, p) => s + p.amount, 0);
  const owedToCpas = payouts.reduce((s, p) => s + p.firm_share, 0);

  const users = await all<UserRow & { tier: string | null; status: string | null; billing: string | null; started_at: string | null }>('SELECT u.*, e.tier, e.status, e.billing, e.started_at FROM users u LEFT JOIN entitlements e ON e.user_id = u.id');
  const paid = users.filter((x) => x.status === 'active' && x.tier);
  const owners = paid.filter((x) => tierById(x.tier)?.role === 'owner');
  const firms = paid.filter((x) => tierById(x.tier)?.role === 'cpa');

  const act = new Map<string, Awaited<ReturnType<typeof ownerActivationFor>>>();
  for (const x of owners) act.set(x.id, await ownerActivationFor(x));
  for (const x of firms) act.set(x.id, await firmActivationFor(x));
  const started = (x: (typeof users)[number]) => new Date(x.started_at ?? x.created_at).getTime();
  const fvWithin24 = (x: (typeof users)[number]) => {
    const a = act.get(x.id);
    return !!a?.firstValueAt && new Date(a.firstValueAt).getTime() - started(x) <= 24 * 3_600_000;
  };

  const leads = (await one<{ n: number }>('SELECT COUNT(*) AS n FROM leads'))?.n ?? 0;
  const ownerSignups = users.filter((x) => x.role !== 'cpa').length;
  const funnel = [
    { step: 'Free checkup leads', n: leads },
    { step: 'Owner sign-ups', n: ownerSignups },
    { step: 'Paid owners', n: owners.length },
    { step: 'Visit 1 · First Value (Audit Shield)', n: owners.filter((x) => act.get(x.id)?.visits[0].done).length },
    { step: 'Visit 2 · $997 legal packet', n: owners.filter((x) => act.get(x.id)?.visits[1].done).length },
    { step: 'Visit 3 · Fully activated', n: owners.filter((x) => act.get(x.id)?.fully).length },
  ];
  const firmFunnel = [
    { step: 'Firm sign-ups', n: users.filter((x) => x.role === 'cpa').length },
    { step: 'Paid firms', n: firms.length },
    { step: 'First client report', n: firms.filter((x) => act.get(x.id)?.visits[0].done).length },
    { step: 'Fully activated', n: firms.filter((x) => act.get(x.id)?.fully).length },
  ];

  const weeks = Array.from({ length: 8 }, (_, k) => {
    const end = nowMs - k * 7 * 86_400_000;
    const startW = end - 7 * 86_400_000;
    const cohort = paid.filter((x) => started(x) >= startW && started(x) < end);
    return { week: new Date(startW).toISOString().slice(0, 10), signups: cohort.length, firstValue24h: cohort.filter(fvWithin24).length, activated: cohort.filter((x) => act.get(x.id)?.fully).length };
  }).reverse();

  const upgrades = await all<any>("SELECT data FROM events WHERE type = 'upgraded'");
  const upgradeCounts: Record<string, number> = {};
  for (const u of upgrades) {
    const d = json<any>(u.data, {});
    const k = `${tierById(d.from)?.name ?? d.from} → ${tierById(d.to)?.name ?? d.to}`;
    upgradeCounts[k] = (upgradeCounts[k] ?? 0) + 1;
  }
  const rollovers = await all<any>('SELECT from_tier, reward_choice, reward_status FROM rollovers');
  const addonRevenue = ADDONS.map((a) => ({ id: a.id, title: a.title, role: a.role, n: payments.filter((p) => p.kind === 'addon' && p.item === a.id).length, revenue: Math.round(payments.filter((p) => p.kind === 'addon' && p.item === a.id).reduce((s, p) => s + p.amount, 0)) })).filter((a) => a.n > 0);

  // Stuck-user radar
  const lastRescue = new Map((await all<any>("SELECT user_id, MAX(created_at) AS t FROM events WHERE type LIKE 'rescue_%' GROUP BY user_id")).map((r) => [r.user_id, r.t]));
  const stuck: any[] = [];
  for (const x of paid) {
    const a = act.get(x.id)!;
    const hrs = (nowMs - started(x)) / 3_600_000;
    let step: string | null = null;
    let since = x.started_at ?? x.created_at;
    if (!a.visits[0].done && hrs > 24) step = `Never hit First Value (${a.visits[0].title})`;
    else if (a.current && a.current > 1) {
      const prev = a.visits[a.current - 2].doneAt;
      if (prev && nowMs - new Date(prev).getTime() > 48 * 3_600_000) {
        step = `Stalled before visit ${a.current}: ${a.visits[a.current - 1].title}`;
        since = prev;
      }
    }
    if (step) stuck.push({ id: x.id, name: x.name, email: x.email, phone: x.phone ?? null, whatsapp: whatsappLink(x.phone, `Hi ${x.name.split(' ')[0]}, it's KAST — saw you got stuck on "${a.visits[(a.current ?? 1) - 1].title}". Can I help you finish it in 2 minutes?`), tier: tierById(x.tier)?.name, step, since, lastRescue: lastRescue.get(x.id) ?? null });
  }
  for (const x of users.filter((y) => y.status === 'canceled')) stuck.push({ id: x.id, name: x.name, email: x.email, phone: x.phone ?? null, whatsapp: whatsappLink(x.phone), tier: tierById(x.tier)?.name, step: 'Canceled or payment failed', since: x.started_at ?? x.created_at, lastRescue: lastRescue.get(x.id) ?? null });

  // Best clients: biggest savings, fastest activation, most referrals
  const refCounts = new Map((await all<any>("SELECT referrer_id, COUNT(*) AS n FROM referrals WHERE status = 'paid' GROUP BY referrer_id")).map((r) => [r.referrer_id, r.n]));
  const best = await Promise.all(
    owners.map(async (x) => {
      const r = calculatePaySplit(await ownerPlan(x));
      const a = act.get(x.id)!;
      return { id: x.id, name: x.name, email: x.email, phone: x.phone ?? null, whatsapp: whatsappLink(x.phone), tier: tierById(x.tier)?.name, savings: r.annualSavings, hoursToFirstValue: a.firstValueAt ? Math.max(0, Math.round((new Date(a.firstValueAt).getTime() - started(x)) / 3_600_000)) : null, referrals: refCounts.get(x.id) ?? 0, fully: a.fully };
    })
  );
  best.sort((a, b) => b.referrals * 10_000 + b.savings - (a.referrals * 10_000 + a.savings));

  const calls = (await all<any>('SELECT p.*, u.name, u.email, u.phone FROM precall_forms p JOIN users u ON u.id = p.user_id ORDER BY p.created_at DESC LIMIT 50')).map((c) => ({ userId: c.user_id, name: c.name, email: c.email, phone: c.phone, whatsapp: whatsappLink(c.phone), answers: json(c.answers, {}), fileId: c.file_id, status: c.status, createdAt: c.created_at }));
  const help = await all<any>("SELECT h.*, u.name, u.phone FROM help_requests h LEFT JOIN users u ON u.id = h.user_id ORDER BY h.status = 'open' DESC, h.created_at DESC LIMIT 50");

  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  res.json({
    kpis: {
      totalCash: Math.round(totalCash),
      cash30: Math.round(payments.filter((p) => nowMs - new Date(p.created_at).getTime() < 30 * 86_400_000).reduce((s, p) => s + p.amount, 0)),
      kastNet: Math.round(totalCash - owedToCpas),
      paidOwners: owners.length,
      paidFirms: firms.length,
      firstValue24hPct: pct(paid.filter(fvWithin24).length, paid.length),
      fullyActivatedPct: pct(paid.filter((x) => act.get(x.id)?.fully).length, paid.length),
      annualPrepayPct: pct(paid.filter((x) => x.billing === 'annual').length, paid.length),
      stuck: stuck.length,
    },
    cash,
    funnel,
    firmFunnel,
    weeks,
    upgrades: Object.entries(upgradeCounts).map(([path, n]) => ({ path, n })),
    rollovers: { started: rollovers.length, chosenRollover: rollovers.filter((r) => r.reward_choice === 'rollover').length, chosenCredit: rollovers.filter((r) => r.reward_choice === 'store-credit').length },
    addonRevenue,
    stuck: stuck.sort((a, b) => String(a.since).localeCompare(String(b.since))),
    best: best.slice(0, 15),
    calls,
    help: help.map((h) => ({ id: h.id, name: h.name ?? null, email: h.email, phone: h.phone ?? null, whatsapp: whatsappLink(h.phone), page: h.page, step: h.step, message: h.message, status: h.status, createdAt: h.created_at })),
  });
});

api3.post('/admin/rescue/:userId', requireAdmin, async (req, res) => {
  const x = await one<UserRow>('SELECT * FROM users WHERE id = ?', str(req.params.userId, 40));
  if (!x) return bad(res, 'Not found.', 404);
  const a = x.role === 'cpa' ? await firmActivationFor(x) : await ownerActivationFor(x);
  const v = a.visits[(a.current ?? 1) - 1];
  const first = x.name.split(' ')[0];
  await sendEmail(x.email, `Quick question about your KAST setup?`, [`Hey ${first} — I noticed you haven't finished "${v.title}" yet. Usually that just means one quick question got in the way (like not having your exact numbers handy).`, `It takes about 2 minutes: ${v.action}`, 'Hit reply and tell me what\'s blocking you. I\'ll personally help you get it done.'], { label: 'Finish it now', url: appUrl(v.to) });
  const sms = req.body?.channel === 'sms' ? await sendSms(x.phone, `Hi ${first}, it's KAST. You're 2 minutes from "${v.title}". Finish here: ${appUrl(v.to)} — or reply HELP and we'll call you.`) : false;
  await logEvent(x.id, 'rescue_manual', { step: v.key, sms });
  res.json({ ok: true, sms });
});

api3.post('/admin/help/:id', requireAdmin, async (req, res) => {
  await run('UPDATE help_requests SET status = ? WHERE id = ?', req.body?.status === 'open' ? 'open' : 'closed', str(req.params.id, 40));
  res.json({ ok: true });
});

api3.post('/admin/calls/:userId', requireAdmin, async (req, res) => {
  await run('UPDATE precall_forms SET status = ? WHERE user_id = ?', ['submitted', 'booked', 'done'].includes(req.body?.status) ? req.body.status : 'submitted', str(req.params.userId, 40));
  res.json({ ok: true });
});

export { BONUSES, TIERS, GIFT_PASS, type Tier };
