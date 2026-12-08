/**
 * Data sync layer, CPA-delivered services, CAS packages, payouts and AI admin.
 */
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { ADDONS, hasFeature, seatLimit } from '../shared/catalog.js';
import { INDUSTRIES, US_STATES } from '../shared/constants.js';
import { DEFAULT_PLAN, sanitizePlan } from '../shared/defaults.js';
import { parseRosterCsv } from '../shared/csv.js';
import { DATA_DIR, getFile, putFile, logEvent, all, getEntitlement, id, json, now, one, run, saveProfile, type UserRow } from './db.js';
import { isAdmin, rateLimit, requireAdmin, requireUser } from './auth.js';
import { appUrl, sendEmail } from './email.js';
import { firmSeatsUsed, ownerPlan, ownerWorkspace } from './services.js';
import { createLinkToken, exchangePublicToken, plaidConfigured, removePlaid, summarizeBank, syncPlaid } from './sync/plaid.js';
import { apideckConfigured, createVaultSession, pullBooks } from './sync/apideck.js';
import { aiEnabled, clusterFeedback, MODELS } from './ai.js';
import { notifyDrift } from './notify.js';
import { asyncRouter } from './router.js';

export const api2 = asyncRouter();
const bad = (res: Response, msg: string, code = 400) => res.status(code).json({ error: msg });
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/* ================================================================== */
/* Data sync (owners)                                                  */
/* ================================================================== */

async function ownerWithLedger(req: Request, res: Response) {
  const u = req.user!;
  const e = await getEntitlement(u.id);
  if (u.role === 'cpa') return bad(res, 'This is for S-Corp owners.', 403), null;
  if (!hasFeature(e, 'ledger')) return bad(res, 'Bank and books sync are part of Steady Cashflow.', 402), null;
  return u;
}

async function connectionsFor(userId: string) {
  return (await all<any>('SELECT id, provider, label, auto_apply, status, last_sync_at, last_error, created_at FROM connections WHERE user_id = ? ORDER BY created_at', userId)).map((c) => ({
    id: c.id,
    provider: c.provider,
    label: c.label,
    autoApply: c.auto_apply === 1,
    status: c.status,
    lastSyncAt: c.last_sync_at,
    lastError: c.last_error,
  }));
}

api2.get('/sync/status', requireUser, async (req, res) => {
  res.json({ plaid: plaidConfigured(), plaidEnv: process.env.PLAID_ENV === 'production' ? 'production' : 'sandbox', apideck: apideckConfigured(), connections: await connectionsFor(req.user!.id) });
});

api2.post('/sync/plaid/link-token', requireUser, rateLimit(10, 60_000), async (req, res) => {
  const u = await ownerWithLedger(req, res);
  if (!u) return;
  if (!plaidConfigured()) return bad(res, 'Bank sync isn\'t switched on yet. Upload a CSV export instead.', 503);
  try {
    res.json({ linkToken: await createLinkToken(u.id) });
  } catch (e) {
    bad(res, `Couldn't start bank connection: ${(e as Error).message}`, 502);
  }
});

api2.post('/sync/plaid/exchange', requireUser, async (req, res) => {
  const u = await ownerWithLedger(req, res);
  if (!u) return;
  const token = str(req.body?.publicToken, 300);
  if (!token) return bad(res, 'Missing token.');
  try {
    const cid = await exchangePublicToken(u.id, token, str(req.body?.institution, 80) || null);
    try {
      await syncPlaid(cid);
    } catch (e: any) {
      await run('UPDATE connections SET last_error = ? WHERE id = ?', String(e?.message ?? e), cid);
    }
    res.json({ connectionId: cid, summary: await summarizeBank(u.id, u.name), status: await connectionsFor(u.id) });
  } catch (e) {
    bad(res, `Bank connection failed: ${(e as Error).message}`, 502);
  }
});

/** Pull fresh numbers from every connection and return suggestions (nothing is saved until the owner confirms). */
api2.post('/sync/run', requireUser, rateLimit(12, 60_000), async (req, res) => {
  const u = await ownerWithLedger(req, res);
  if (!u) return;
  const conns = await all<any>('SELECT * FROM connections WHERE user_id = ?', u.id);
  const errors: string[] = [];
  for (const c of conns.filter((x) => x.provider === 'plaid')) {
    try {
      await syncPlaid(c.id);
    } catch (e) {
      errors.push(`${c.label}: ${(e as Error).message}`);
      await run('UPDATE connections SET last_error = ? WHERE id = ?', (e as Error).message, c.id);
    }
  }
  let books = null;
  if (apideckConfigured() && conns.some((c) => c.provider === 'apideck')) {
    try {
      books = await pullBooks(u.id);
    } catch (e) {
      errors.push(`Books & payroll: ${(e as Error).message}`);
    }
  }
  res.json({ bank: conns.some((c) => c.provider === 'plaid') ? await summarizeBank(u.id, u.name) : null, books, errors, status: await connectionsFor(u.id) });
});

/** Owner confirms the numbers: saves the ledger (and optionally the plan's revenue/expenses) and turns on auto-apply. */
api2.post('/sync/apply', requireUser, async (req, res) => {
  const u = await ownerWithLedger(req, res);
  if (!u) return;
  const n = (v: unknown) => Math.max(0, Math.min(1e9, Number(v) || 0));
  const quarters = (Array.isArray(req.body?.quarters) ? req.body.quarters : []).slice(0, 4).map((q: any) => ({ label: str(q?.label, 4), revenue: n(q?.revenue) }));
  const ledger = { ytdSalary: n(req.body?.ytdSalary), ytdDistributions: n(req.body?.ytdDistributions), quarters, source: str(req.body?.source, 40) || 'sync', importedAt: now() };
  await saveProfile(u.id, { workspace: { ledger } });
  if (req.body?.updatePlan && Number(req.body?.annualRevenue) > 0) {
    const plan = await ownerPlan(u);
    await saveProfile(u.id, { workspace: { plan: sanitizePlan({ ...plan, revenue: n(req.body.annualRevenue), expenses: n(req.body.annualExpenses) }, plan) } });
  }
  const mapping = { useBankPayroll: !!req.body?.useBankPayroll };
  await run('UPDATE connections SET auto_apply = ?, last_summary = COALESCE(last_summary, ?) WHERE user_id = ?', req.body?.autoApply ? 1 : 0, JSON.stringify(mapping), u.id);
  if (req.body?.autoApply) await run("UPDATE connections SET last_summary = ? WHERE user_id = ? AND provider = 'plaid'", JSON.stringify(mapping), u.id);
  const ws = await ownerWorkspace(u);
  void await notifyDrift(u, ws);
  res.json(ws);
});

api2.post('/sync/:id/disconnect', requireUser, async (req, res) => {
  const c = await one<any>('SELECT * FROM connections WHERE id = ? AND user_id = ?', req.params.id, req.user!.id);
  if (!c) return bad(res, 'Connection not found.', 404);
  if (c.provider === 'plaid') await removePlaid(c.id);
  else await run('DELETE FROM connections WHERE id = ?', c.id);
  res.json({ status: await connectionsFor(req.user!.id) });
});

api2.post('/sync/apideck/session', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await getEntitlement(u.id);
  const ok = u.role === 'cpa' ? hasFeature(e, 'clients') : hasFeature(e, 'ledger');
  if (!ok) return bad(res, 'Books and payroll sync need an active plan (Steady Cashflow or higher for owners).', 402);
  if (!apideckConfigured()) return bad(res, 'QuickBooks, Xero and Gusto sync is coming soon. Upload a CSV export for now.', 503);
  try {
    res.json({ url: await createVaultSession(u.id, u.name, u.email, appUrl(u.role === 'cpa' ? '/firm/clients' : '/app/quarterly?connected=1')) });
  } catch (e) {
    bad(res, `Couldn't open the connection page: ${(e as Error).message}`, 502);
  }
});

/* ================================================================== */
/* Solo 401(k) adoption resolution                                     */
/* ================================================================== */

api2.get('/owner/addon/solo401k/resolution', requireUser, async (req, res) => {
  const u = req.user!;
  if (!(await getEntitlement(u.id)).addons.includes('solo401k')) return bad(res, 'Part of the Solo 401(k) add-on.', 402);
  const p = await ownerPlan(u);
  const year = new Date().getFullYear();
  res.json({
    text: `RESOLUTION OF THE BOARD OF DIRECTORS OF ${p.company.toUpperCase()}
ADOPTION OF A ONE-PARTICIPANT 401(k) PLAN

Date: ____________________

WHEREAS, ${p.company} (the "Company"), an S corporation organized in ${p.state}, wishes to provide retirement benefits for its eligible employees;

RESOLVED, that the Company adopts a one-participant 401(k) profit-sharing plan (the "Plan") effective January 1, ${year}, using the prototype or volume-submitter plan document provided by the Company's chosen custodian;

RESOLVED FURTHER, that ${p.ownerName || 'the President'} is authorized to sign the adoption agreement, open the Plan's trust account with the custodian, and take any other action needed to establish the Plan;

RESOLVED FURTHER, that the Company may make employer profit-sharing contributions of up to 25% of each participant's W-2 compensation, as determined by the board each year, and will process employee salary deferrals elected by participants through payroll;

RESOLVED FURTHER, that the Plan will be established by December 31, ${year} so employee deferrals can be made for tax year ${year}, and that Form 5500-EZ will be filed once Plan assets exceed $250,000.

____________________________
Director / President

____________________________
Secretary

KAST calculates contribution limits and prepares this resolution. The plan document, account and investment choices come from your custodian. KAST does not give investment advice.`,
  });
});

/* ================================================================== */
/* IRS notices (audit defense)                                         */
/* ================================================================== */

const MIME: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic' };

api2.post('/owner/notices', express.json({ limit: '5mb' }), requireUser, rateLimit(10, 60_000), async (req, res) => {
  const u = req.user!;
  const ent = await getEntitlement(u.id);
  // VIP members get the IRS Envelope Panic Button (24-hour triage); audit defense adds full representation.
  if (!ent.addons.includes('audit-defense') && !(ent.status === 'active' && ent.tier === 'vip')) return bad(res, 'The IRS Envelope Panic Button is part of Own Your Time.', 402);
  const m = /^data:([a-z/+.-]+);base64,(.+)$/i.exec(String(req.body?.dataUrl ?? ''));
  if (!m || !MIME[m[1]]) return bad(res, 'Upload a PDF, JPG or PNG.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 3_000_000) return bad(res, 'That file is over 3 MB. Take a photo at a lower resolution, or upload the PDF page by page.');
  const nid = id('ntc');
  await putFile(`notice:${nid}`, 'notice', m[1], buf);
  await run('INSERT INTO notices (id, user_id, filename, mime, note, created_at) VALUES (?,?,?,?,?,?)', nid, u.id, str(req.body?.filename, 120) || `notice.${MIME[m[1]]}`, m[1], str(req.body?.note, 1000), now());
  const match = await one<any>("SELECT m.firm_id, f.email FROM matches m JOIN users f ON f.id = m.firm_id WHERE m.owner_id = ? AND m.status = 'active' ORDER BY m.created_at DESC LIMIT 1", u.id);
  const to = match?.email ?? (process.env.ADMIN_EMAILS || '').split(',')[0];
  if (to) void await sendEmail(to, `IRS notice uploaded — ${u.name}`, [`${u.name} pressed the IRS Envelope Panic Button and uploaded a notice${ent.addons.includes('audit-defense') ? ' (covered by audit defense)' : ''}.`, 'Please review it and send the client a calm action plan within 24 business hours.', str(req.body?.note, 500)].filter(Boolean), { label: 'Open the notice', url: appUrl(match ? '/firm/leads' : '/admin') });
  res.json(await ownerWorkspace(u));
});

api2.get('/notices/:id', requireUser, async (req, res) => {
  const u = req.user!;
  const n = await one<any>('SELECT * FROM notices WHERE id = ?', req.params.id);
  if (!n) return bad(res, 'Not found.', 404);
  const firmOk = await one("SELECT 1 FROM matches WHERE owner_id = ? AND firm_id = ? AND status = 'active'", n.user_id, u.id);
  if (n.user_id !== u.id && !firmOk && !isAdmin(u)) return bad(res, 'Not found.', 404);
  const legacy = path.join(DATA_DIR, 'notices', `${n.id}.${MIME[n.mime]}`);
  const data = (await getFile(`notice:${n.id}`))?.data ?? (fs.existsSync(legacy) ? fs.readFileSync(legacy) : null);
  if (!data) return bad(res, 'File missing.', 404);
  if (firmOk && n.status === 'new') await run("UPDATE notices SET status = 'with_cpa' WHERE id = ?", n.id);
  res.setHeader('Content-Type', n.mime);
  res.setHeader('Content-Disposition', `inline; filename="${n.filename.replace(/"/g, '')}"`);
  res.send(data);
});

/* ================================================================== */
/* CPA: services for matched clients, roster import, packages          */
/* ================================================================== */

api2.post('/firm/matches/:id/service', requireUser, async (req, res) => {
  const m = await one<any>("SELECT * FROM matches WHERE id = ? AND firm_id = ? AND status = 'active'", req.params.id, req.user!.id);
  if (!m) return bad(res, 'Match not found.', 404);
  const addon = ADDONS.find((a) => a.id === req.body?.addon && a.marketplace);
  if (!addon) return bad(res, 'Unknown service.');
  if (!(await getEntitlement(m.owner_id)).addons.includes(addon.id)) return bad(res, 'The client hasn\'t added this service.');
  const stage = Math.max(0, Math.min(3, Math.round(Number(req.body?.stage) || 0)));
  const lastClose = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.lastClose ?? '')) ? req.body.lastClose : null;
  await run(
    `INSERT INTO services (user_id, addon_id, stage, last_close, note, updated_at) VALUES (?,?,?,?,?,?)
     ON CONFLICT(user_id, addon_id) DO UPDATE SET stage = excluded.stage, last_close = COALESCE(excluded.last_close, services.last_close), note = excluded.note, updated_at = excluded.updated_at`,
    m.owner_id,
    addon.id,
    stage,
    lastClose,
    str(req.body?.note, 500),
    now()
  );
  if (typeof req.body?.noticeId === 'string') await run("UPDATE notices SET status = 'resolved' WHERE id = ? AND user_id = ?", req.body.noticeId, m.owner_id);
  res.json({ ok: true });
});

api2.post('/firm/clients/import', requireUser, async (req, res) => {
  const u = req.user!;
  const e = await getEntitlement(u.id);
  if (u.role !== 'cpa' || !hasFeature(e, 'clients')) return bad(res, 'Choose a firm plan to import clients.', 402);
  try {
    res.json(await importRoster(u.id, String(req.body?.csv ?? '')));
  } catch (err) {
    bad(res, (err as Error).message);
  }
});

/** Imports a client CSV into a firm's roster, up to its seat limit. Also used by the admin setup queue. */
export async function importRoster(firmUserId: string, csv: string) {
  const e = await getEntitlement(firmUserId);
  const parsed = parseRosterCsv(csv);
  const limit = seatLimit(e);
  const used = await firmSeatsUsed(firmUserId);
  const room = limit === null ? Infinity : Math.max(0, limit - used);
  const states = new Set(US_STATES.map(([c]) => c));
  const toAdd = parsed.rows.slice(0, room === Infinity ? undefined : room);
  for (const r of toAdd) {
    const data = {
      ...sanitizePlan(
        { ...DEFAULT_PLAN, company: r.company, ownerName: r.ownerName, state: states.has(r.state) ? r.state : 'TX', industry: INDUSTRIES.some((i) => i.id === r.industry) ? r.industry : 'consulting', revenue: r.revenue, expenses: r.expenses, currentSalary: r.currentSalary, weeklyHours: r.weeklyHours },
        { ...DEFAULT_PLAN, company: r.company }
      ),
      email: r.email,
      notes: 'Imported from CSV',
    };
    await run('INSERT INTO cpa_clients (id, firm_id, data, status, sample, created_at, updated_at) VALUES (?,?,?,?,?,?,?)', id('cli'), firmUserId, JSON.stringify(data), 'active', 0, now(), now());
  }
  const skipped = parsed.rows.length - toAdd.length;
  if (toAdd.length) await logEvent(firmUserId, 'clients_imported', { n: toAdd.length });
  return { added: toAdd.length, skipped, warnings: [...parsed.errors.slice(0, 10), ...(skipped ? [`${skipped} rows skipped — all ${limit} seats are in use. Upgrade to add the rest.`] : [])] };
}

api2.put('/firm/packages', requireUser, async (req, res) => {
  const u = req.user!;
  if (u.role !== 'cpa' || !hasFeature(await getEntitlement(u.id), 'whiteLabel')) return bad(res, 'Choose a firm plan to build packages.', 402);
  const raw = Array.isArray(req.body?.packages) ? req.body.packages.slice(0, 3) : [];
  const packages = raw.map((p: any) => ({
    name: str(p?.name, 60),
    price: Math.max(0, Math.min(250_000, Math.round(Number(p?.price) || 0))),
    cadence: p?.cadence === 'month' ? 'month' : 'year',
    promise: str(p?.promise, 160),
    deliverables: (Array.isArray(p?.deliverables) ? p.deliverables : []).map((d: unknown) => str(d, 140)).filter(Boolean).slice(0, 8),
    paymentLink: /^https:\/\//.test(String(p?.paymentLink ?? '')) ? str(p.paymentLink, 400) : '',
  }));
  const f = await one<any>('SELECT brand FROM cpa_firms WHERE user_id = ?', u.id);
  if (!f) return bad(res, 'Finish your firm profile first.');
  await run('UPDATE cpa_firms SET brand = ? WHERE user_id = ?', JSON.stringify({ ...json(f.brand, {}), packages }), u.id);
  res.json({ ok: true, packages });
});

/* ================================================================== */
/* Admin: payouts, feedback clusters, integrations                     */
/* ================================================================== */

api2.get('/admin/payouts', requireAdmin, async (_req, res) => {
  res.json(await all('SELECT p.*, f.email AS firm_email, f.name AS firm_name, o.email AS owner_email FROM payouts p LEFT JOIN users f ON f.id = p.firm_id LEFT JOIN users o ON o.id = p.owner_id ORDER BY p.created_at DESC LIMIT 500'));
});

api2.post('/admin/payouts/:id', requireAdmin, async (req, res) => {
  const status = req.body?.status === 'paid' ? 'paid' : 'owed';
  await run('UPDATE payouts SET status = ?, paid_at = ? WHERE id = ?', status, status === 'paid' ? now() : null, req.params.id);
  res.json({ ok: true });
});

export async function runFeedbackClustering() {
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const items = await all<{ id: string; text: string; role: string | null }>('SELECT f.id, f.text, u.role FROM feedback f LEFT JOIN users u ON u.id = f.user_id WHERE f.created_at >= ? AND f.text IS NOT NULL AND f.text != \'\'', since);
  const out = await clusterFeedback(items);
  await run('INSERT INTO ai_runs (id, kind, output, engine, created_at) VALUES (?,?,?,?,?)', id('ai'), 'feedback', JSON.stringify(out.clusters), out.ai ? MODELS.fast() : 'keywords', now());
  return out;
}

api2.get('/admin/feedback/clusters', requireAdmin, async (_req, res) => {
  const r = await one<any>("SELECT * FROM ai_runs WHERE kind = 'feedback' ORDER BY created_at DESC LIMIT 1");
  res.json(r ? { clusters: json(r.output, []), engine: r.engine, createdAt: r.created_at } : { clusters: [], engine: null, createdAt: null });
});

api2.post('/admin/feedback/cluster', requireAdmin, rateLimit(6, 60_000), async (_req, res) => {
  const out = await runFeedbackClustering();
  res.json({ clusters: out.clusters, engine: out.ai ? MODELS.fast() : 'keywords', createdAt: now() });
});

api2.get('/admin/integrations', requireAdmin, async (_req, res) => {
  res.json({
    groq: { on: aiEnabled(), flagship: MODELS.flagship(), fast: MODELS.fast() },
    plaid: { on: plaidConfigured(), env: process.env.PLAID_ENV === 'production' ? 'production' : 'sandbox', connections: (await one<{ n: number }>("SELECT COUNT(*) AS n FROM connections WHERE provider = 'plaid'"))?.n ?? 0 },
    apideck: { on: apideckConfigured(), connections: (await one<{ n: number }>("SELECT COUNT(*) AS n FROM connections WHERE provider = 'apideck'"))?.n ?? 0 },
    resend: !!process.env.RESEND_API_KEY,
    encryptionKeyFromEnv: !!process.env.KAST_ENCRYPTION_KEY,
  });
});

export type { UserRow };
