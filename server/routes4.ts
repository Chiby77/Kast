/**
 * Accountability trial, the 48-hour CPA launch queue, and unit economics
 * (CAC, gross profit, LTGP, payback period) for the admin.
 */
import type { Response } from 'express';
import { addonById, priceFor, tierById } from '../shared/catalog.js';
import { parseRosterCsv } from '../shared/csv.js';
import { all, getEntitlement, getFile, json, logEvent, now, one, putFile, run, type UserRow } from './db.js';
import { requireAdmin, requireUser, rateLimit } from './auth.js';
import { appUrl, sendEmail } from './email.js';
import { TRIAL, trialFor, updateTrialData } from './growth.js';
import { importRoster } from './routes2.js';
import { ownerPlan } from './services.js';
import { asyncRouter } from './router.js';

export const api4 = asyncRouter();

const bad = (res: Response, msg: string, code = 400) => res.status(code).json({ error: msg });
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const urlOk = (u: string) => /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(u);
const adminEmail = () => (process.env.ADMIN_EMAILS || '').split(',')[0]?.trim() || null;

/* ================================================================== */
/* 90-day accountability trial                                         */
/* ================================================================== */

api4.get('/trial', requireUser, async (req, res) => {
  res.json({ trial: await trialFor(req.user!) });
});

api4.post('/trial/review', requireUser, async (req, res) => {
  const text = str(req.body?.text, 2000);
  const url = str(req.body?.url, 500);
  if (text.length < 40) return bad(res, 'Write at least two honest sentences.');
  if (url && !urlOk(url)) return bad(res, 'That link doesn\'t look right.');
  if (!(await updateTrialData(req.user!.id, { reviewAt: now(), reviewText: text, reviewUrl: url || null }))) return bad(res, 'No trial on this account.');
  await logEvent(req.user!.id, 'review_submitted', { text: text.slice(0, 500), url });
  res.json({ trial: await trialFor(req.user!) });
});

api4.post('/trial/social', requireUser, async (req, res) => {
  const url = str(req.body?.url, 500);
  if (!urlOk(url)) return bad(res, 'Paste the link to your post.');
  if (!(await updateTrialData(req.user!.id, { socialAt: now(), socialUrl: url }))) return bad(res, 'No trial on this account.');
  await logEvent(req.user!.id, 'social_posted', { url });
  res.json({ trial: await trialFor(req.user!) });
});

/** Daily: mark the fee due on day 90 (or when a trial user cancels early) and tell them once. */
export async function trialFeeJob() {
  const rows = await all<any>("SELECT t.*, u.email, u.name FROM trials t JOIN users u ON u.id = t.user_id WHERE t.fee_status IS NULL");
  let n = 0;
  for (const r of rows) {
    const u = (await one<UserRow>('SELECT * FROM users WHERE id = ?', r.user_id))!;
    const t = await trialFor(u);
    if (!t) continue;
    const e = await getEntitlement(u.id);
    const quit = e.status === 'canceled';
    if (t.status === 'met') {
      await run("UPDATE trials SET fee_status = 'waived' WHERE user_id = ?", u.id);
      continue;
    }
    if (t.status === 'fee-due' || (quit && t.status !== 'active')) {
      await run("UPDATE trials SET fee_status = 'due', fee_notified_at = ? WHERE user_id = ?", now(), u.id);
      await logEvent(u.id, 'trial_fee_due', { fee: TRIAL.fee });
      void (await sendEmail(u.email, 'Your 90-day trial has ended', [`Hi ${u.name.split(' ')[0]}, your trial terms weren't all completed, so the one-time $${TRIAL.fee} accountability fee you agreed to at sign-up is now due.`, 'If money is tight right now, reply to this email and we\'ll work out timing with you.'], { label: 'Pay the fee', url: appUrl('/app/trial') }));
      n++;
    }
  }
  return n;
}

/* ================================================================== */
/* VIP CPA marketplace preview (anonymized, real firms only)           */
/* ================================================================== */

api4.get('/owner/cpa-preview', requireUser, async (req, res) => {
  const state = (await ownerPlan(req.user!)).state;
  const firms = await all<any>("SELECT user_id, intake, verified, pledge_signed_at FROM cpa_firms WHERE paused = 0 AND pledge_signed_at IS NOT NULL");
  const inState = firms.filter((f) => (json<any>(f.intake, {}).licensedStates ?? []).includes(state));
  const out = [];
  for (const f of inState.slice(0, 3)) {
    const i = json<any>(f.intake, {});
    const served = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM cpa_clients WHERE firm_id = ? AND sample = 0", f.user_id))?.n ?? 0;
    const rating = await one<{ avg: number | null; n: number }>('SELECT AVG(stars) AS avg, COUNT(*) AS n FROM ratings WHERE firm_id = ?', f.user_id);
    out.push({ credential: i.credential ?? 'CPA', state, verified: f.verified === 1, sCorpsServed: served, rating: rating?.n ? Math.round((rating.avg ?? 0) * 10) / 10 : null, niches: (i.niches ?? []).slice(0, 2) });
  }
  res.json({ state, total: inState.length, firms: out });
});

/* ================================================================== */
/* 48-hour white-label launch: firm uploads, admin queue                */
/* ================================================================== */

const LOGO_RE = /^data:image\/(png|jpeg);base64,/;

async function launchJson(userId: string) {
  const l = await one<any>('SELECT * FROM cpa_launches WHERE user_id = ?', userId);
  return l ? { status: l.status, color: l.color, hasLogo: !!l.logo_file_id, csvRows: l.csv_rows, notes: l.notes, submittedAt: l.submitted_at, doneAt: l.done_at } : null;
}

api4.get('/firm/launch', requireUser, async (req, res) => {
  res.json({ launch: await launchJson(req.user!.id) });
});

api4.post('/firm/launch', requireUser, rateLimit(10, 60_000), async (req, res) => {
  const u = req.user!;
  const e = await getEntitlement(u.id);
  if (u.role !== 'cpa' || !e.addons.includes('white-label-launch')) return bad(res, 'The 48-hour launch is part of the white-label launch add-on.', 402);
  const logo = typeof req.body?.logoDataUrl === 'string' ? req.body.logoDataUrl : '';
  const csv = typeof req.body?.csv === 'string' ? req.body.csv : '';
  const color = /^#[0-9a-f]{6}$/i.test(req.body?.color) ? req.body.color : null;
  if (logo && (!LOGO_RE.test(logo) || logo.length > 1_400_000)) return bad(res, 'Logo must be a PNG or JPG under 1 MB.');
  if (csv.length > 2_000_000) return bad(res, 'That spreadsheet is too large. Split it in two.');
  let rows = 0;
  if (csv) {
    try {
      rows = parseRosterCsv(csv).rows.length;
    } catch (err) {
      return bad(res, (err as Error).message);
    }
  }
  const cur = await one<any>('SELECT * FROM cpa_launches WHERE user_id = ?', u.id);
  const logoId = logo ? `launch~logo~${u.id}` : cur?.logo_file_id ?? null;
  const csvId = csv ? `launch~csv~${u.id}` : cur?.csv_file_id ?? null;
  if (logo) {
    const [, mime, b64] = logo.match(/^data:(image\/(?:png|jpeg));base64,(.+)$/) ?? [];
    await putFile(logoId!, 'launch-logo', mime, Buffer.from(b64, 'base64'));
  }
  if (csv) await putFile(csvId!, 'launch-csv', 'text/csv', Buffer.from(csv, 'utf8'));
  const ready = !!logoId && !!csvId;
  await run(
    `INSERT INTO cpa_launches (user_id, logo_file_id, color, csv_file_id, csv_rows, notes, status, submitted_at, created_at) VALUES (?,?,?,?,?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET logo_file_id=excluded.logo_file_id, color=COALESCE(excluded.color, cpa_launches.color), csv_file_id=excluded.csv_file_id, csv_rows=COALESCE(excluded.csv_rows, cpa_launches.csv_rows), notes=excluded.notes, status=CASE WHEN cpa_launches.status = 'done' THEN 'done' ELSE excluded.status END, submitted_at=COALESCE(cpa_launches.submitted_at, excluded.submitted_at)`,
    u.id, logoId, color, csvId, csv ? rows : null, str(req.body?.notes, 500), ready ? 'waiting' : 'awaiting-files', ready ? now() : null, now()
  );
  if (ready && !cur?.submitted_at && adminEmail()) void (await sendEmail(adminEmail()!, `Launch files in — ${u.name}`, [`${u.name} uploaded their logo and a ${rows}-client list. The 48-hour clock is running.`], { label: 'Open setup queue', url: appUrl('/admin/launches') }));
  res.json({ launch: await launchJson(u.id) });
});

api4.get('/admin/launches', requireAdmin, async (_req, res) => {
  const rows = await all<any>("SELECT l.*, u.name, u.email, u.phone, f.intake AS firm_intake FROM cpa_launches l JOIN users u ON u.id = l.user_id LEFT JOIN cpa_firms f ON f.user_id = l.user_id ORDER BY CASE l.status WHEN 'waiting' THEN 0 WHEN 'awaiting-files' THEN 1 ELSE 2 END, l.submitted_at ASC");
  res.json(
    rows.map((l) => ({
      userId: l.user_id,
      name: l.name,
      email: l.email,
      phone: l.phone,
      firm: json<any>(l.firm_intake, {}).firmName ?? null,
      status: l.status,
      color: l.color,
      hasLogo: !!l.logo_file_id,
      hasCsv: !!l.csv_file_id,
      csvRows: l.csv_rows,
      notes: l.notes,
      submittedAt: l.submitted_at,
      dueAt: l.submitted_at ? new Date(new Date(l.submitted_at).getTime() + 48 * 3_600_000).toISOString() : null,
      doneAt: l.done_at,
    }))
  );
});

api4.get('/admin/launches/:userId/:file', requireAdmin, async (req, res) => {
  const l = await one<any>('SELECT * FROM cpa_launches WHERE user_id = ?', req.params.userId);
  const fid = req.params.file === 'logo' ? l?.logo_file_id : req.params.file === 'csv' ? l?.csv_file_id : null;
  const f = fid ? await getFile(fid) : null;
  if (!f) return bad(res, 'Not found.', 404);
  res.setHeader('Content-Type', f.mime);
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.file === 'csv' ? 'clients.csv' : f.mime === 'image/png' ? 'logo.png' : 'logo.jpg'}"`);
  res.send(f.data);
});

/** One click: put the logo and colour on the firm's brand and import the client list. */
api4.post('/admin/launches/:userId/apply', requireAdmin, async (req, res) => {
  const uid = req.params.userId;
  const l = await one<any>('SELECT * FROM cpa_launches WHERE user_id = ?', uid);
  if (!l) return bad(res, 'Not found.', 404);
  const firm = await one<any>('SELECT brand FROM cpa_firms WHERE user_id = ?', uid);
  if (!firm) return bad(res, 'This firm hasn\'t finished onboarding yet.');
  const brand = json<any>(firm.brand, {});
  if (l.logo_file_id) {
    const f = await getFile(l.logo_file_id);
    if (f && f.data.length < 520_000) brand.logoDataUrl = `data:${f.mime};base64,${f.data.toString('base64')}`;
  }
  if (l.color) brand.color = l.color;
  await run('UPDATE cpa_firms SET brand = ? WHERE user_id = ?', JSON.stringify(brand), uid);
  let imported = { added: 0, skipped: 0, warnings: [] as string[] };
  if (l.csv_file_id && req.body?.importCsv !== false) {
    const f = await getFile(l.csv_file_id);
    if (f) imported = await importRoster(uid, f.data.toString('utf8'));
  }
  await logEvent(uid, 'brand_saved', { by: 'admin' });
  await run("UPDATE cpa_launches SET notes = ? WHERE user_id = ?", `Applied ${now().slice(0, 16)}: ${imported.added} clients imported${imported.skipped ? `, ${imported.skipped} skipped` : ''}.`, uid);
  res.json({ ok: true, ...imported, logoApplied: !!brand.logoDataUrl });
});

api4.post('/admin/launches/:userId/done', requireAdmin, async (req, res) => {
  const u = await one<UserRow>('SELECT * FROM users WHERE id = ?', req.params.userId);
  if (!u) return bad(res, 'Not found.', 404);
  await run("UPDATE cpa_launches SET status = 'done', done_at = ? WHERE user_id = ?", now(), u.id);
  void (await sendEmail(u.email, 'Your branded KAST portal is live', [`Hi ${u.name.split(' ')[0]}, your logo, colours and client list are in. Every Audit Shield you send now carries your firm's brand.`], { label: 'Open my portal', url: appUrl('/firm') }));
  res.json({ ok: true });
});

/* ================================================================== */
/* Unit economics                                                      */
/* ================================================================== */

const monthKey = (d: Date) => d.toISOString().slice(0, 7);

api4.put('/admin/costs/:month', requireAdmin, async (req, res) => {
  const m = String(req.params.month);
  if (!/^\d{4}-\d{2}$/.test(m)) return bad(res, 'Month must look like 2026-12.');
  const n = (k: string) => Math.max(0, Math.min(10_000_000, Number(req.body?.[k]) || 0));
  await run(
    `INSERT INTO costs (month, ads, outreach, commissions, overhead, server, updated_at) VALUES (?,?,?,?,?,?,?)
     ON CONFLICT(month) DO UPDATE SET ads=excluded.ads, outreach=excluded.outreach, commissions=excluded.commissions, overhead=excluded.overhead, server=excluded.server, updated_at=excluded.updated_at`,
    m, n('ads'), n('outreach'), n('commissions'), n('overhead'), n('server'), now()
  );
  res.json({ ok: true });
});

/** Monthly-equivalent price of what a customer is on now (plan + recurring add-ons). */
function monthlyValue(e: { tier: string | null; billing: string | null; addons: string[] }) {
  const t = tierById(e.tier);
  let v = t ? (e.billing === 'annual' ? priceFor(t, 'annual') / 14 : priceFor(t, 'monthly')) : 0;
  for (const id of e.addons) {
    const a = addonById(id);
    if (!a) continue;
    if (a.cadence === 'month') v += a.price;
    else if (a.cadence === 'year') v += a.price / 12;
  }
  return v;
}

api4.get('/admin/economics', requireAdmin, async (req, res) => {
  const month = /^\d{4}-\d{2}$/.test(String(req.query.month)) ? String(req.query.month) : monthKey(new Date());
  const whopPct = Math.max(0, Math.min(0.2, Number(process.env.WHOP_FEE_PCT ?? 0.03)));
  const start = `${month}-01T00:00:00.000Z`;
  const endD = new Date(start);
  endD.setUTCMonth(endD.getUTCMonth() + 1);
  const end = endD.toISOString();

  const cost = (await one<any>('SELECT * FROM costs WHERE month = ?', month)) ?? { ads: 0, outreach: 0, commissions: 0, overhead: 0, server: 0 };
  const acquisition = cost.ads + cost.outreach + cost.commissions;

  // New paying customers = first real payment inside the month.
  const firsts = await all<{ user_id: string; first: string }>('SELECT user_id, MIN(created_at) AS first FROM payments WHERE amount > 0 GROUP BY user_id');
  const newCustomers = firsts.filter((f) => f.first >= start && f.first < end);
  const cac = newCustomers.length ? acquisition / newCustomers.length : null;

  const payments = await all<{ user_id: string; amount: number; created_at: string }>('SELECT user_id, amount, created_at FROM payments WHERE amount > 0');
  const payouts = await all<{ owner_id: string; firm_share: number; created_at: string }>('SELECT owner_id, firm_share, created_at FROM payouts');
  const cogsOf = (rev: number, cpa: number, serverShare: number) => rev * whopPct + cpa + serverShare;

  // Month totals.
  const revM = payments.filter((p) => p.created_at >= start && p.created_at < end).reduce((s, p) => s + p.amount, 0);
  const cpaM = payouts.filter((p) => p.created_at >= start && p.created_at < end).reduce((s, p) => s + p.firm_share, 0);
  const gpM = revM - cogsOf(revM, cpaM, cost.server);
  const marginM = revM ? gpM / revM : null;

  // 30-day gross profit per new customer (client-financed acquisition check).
  const gp30List = newCustomers.map((c) => {
    const until = new Date(new Date(c.first).getTime() + 30 * 86_400_000).toISOString();
    const rev = payments.filter((p) => p.user_id === c.user_id && p.created_at >= c.first && p.created_at < until).reduce((s, p) => s + p.amount, 0);
    const cpa = payouts.filter((p) => p.owner_id === c.user_id && p.created_at >= c.first && p.created_at < until).reduce((s, p) => s + p.firm_share, 0);
    return rev - cogsOf(rev, cpa, 0);
  });
  const gp30 = gp30List.length ? gp30List.reduce((s, x) => s + x, 0) / gp30List.length : null;

  // Churn: monthly, from cancellations in the last 30 days vs customers at risk.
  const ents = await all<any>("SELECT user_id, tier, billing, status, addons, updated_at FROM entitlements WHERE tier IS NOT NULL");
  const since30 = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const active = ents.filter((e) => e.status === 'active');
  const canceled30 = ents.filter((e) => e.status === 'canceled' && e.updated_at >= since30).length;
  const churnObserved = active.length + canceled30 ? canceled30 / (active.length + canceled30) : 0;
  const churnFloor = 0.03; // until there's enough history, assume 3%/month rather than infinity
  const churn = Math.max(churnObserved, churnFloor);
  const arpu = active.length ? active.reduce((s, e) => s + monthlyValue({ tier: e.tier, billing: e.billing, addons: json<string[]>(e.addons, []) }), 0) / active.length : 0;
  const lifetimeRevenue = arpu / churn;
  // Lifetime gross margin from all history (falls back to this month's margin).
  const revAll = payments.reduce((s, p) => s + p.amount, 0);
  const cpaAll = payouts.reduce((s, p) => s + p.firm_share, 0);
  const serverAll = (await one<{ s: number }>('SELECT COALESCE(SUM(server),0) AS s FROM costs'))?.s ?? 0;
  const marginAll = revAll ? (revAll - cogsOf(revAll, cpaAll, serverAll)) / revAll : marginM ?? 0.9;
  const ltgp = marginAll * lifetimeRevenue;

  const ppd = cac !== null && gp30 && gp30 > 0 ? (cac / gp30) * 30 : null;
  const netProfit = gpM - acquisition - cost.overhead;
  const ratio = cac && cac > 0 ? ltgp / cac : null;
  const health =
    cac === null ? 'no-data' : gp30 !== null && gp30 >= 2 * cac ? 'healthy' : gp30 !== null && gp30 >= cac ? 'watch' : 'action';

  // Last 6 months trend.
  const trend = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(start);
    d.setUTCMonth(d.getUTCMonth() - i);
    const k = monthKey(d);
    const s0 = `${k}-01T00:00:00.000Z`;
    const e0 = new Date(s0);
    e0.setUTCMonth(e0.getUTCMonth() + 1);
    const c = (await one<any>('SELECT * FROM costs WHERE month = ?', k)) ?? { ads: 0, outreach: 0, commissions: 0, overhead: 0, server: 0 };
    const rev = payments.filter((p) => p.created_at >= s0 && p.created_at < e0.toISOString()).reduce((s, p) => s + p.amount, 0);
    const cpa = payouts.filter((p) => p.created_at >= s0 && p.created_at < e0.toISOString()).reduce((s, p) => s + p.firm_share, 0);
    const n = firsts.filter((f) => f.first >= s0 && f.first < e0.toISOString()).length;
    const acq = c.ads + c.outreach + c.commissions;
    trend.push({ month: k, revenue: rev, gp: rev - cogsOf(rev, cpa, c.server), acquisition: acq, newCustomers: n, cac: n ? acq / n : null });
  }

  res.json({
    month,
    costs: cost,
    whopPct,
    newCustomers: newCustomers.length,
    acquisition,
    cac,
    revenue: revM,
    grossProfit: gpM,
    grossMargin: marginM,
    gp30,
    arpu,
    churn,
    churnObserved,
    churnAssumed: churnObserved < churnFloor,
    lifetimeRevenue,
    lifetimeMargin: marginAll,
    ltgp,
    ltgpToCac: ratio,
    ppd,
    netProfit,
    health,
    activeCustomers: active.length,
    prepaidShare: active.length ? active.filter((e) => e.billing === 'annual').length / active.length : 0,
    trend,
  });
});

