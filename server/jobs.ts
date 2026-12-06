/**
 * Background jobs. Locally they run every 15 minutes inside the server process;
 * on Vercel they run from Vercel Cron and after ordinary requests (see claimJobSlot).
 *  1. IRS heartbeat — 14 days before each estimated-tax due date
 *  2. VIP match SLA — warn the firm at 36 hours, expire and re-open at 48
 *  3. Bank auto-sync — daily, for owners who switched on auto-apply → drift alerts
 *  4. Feedback clustering — on the 1st and 15th of each month
 * Each job records what it sent in `events` so nothing is sent twice.
 */
import { ESTIMATED_TAX_DUE_DATES } from '../shared/constants.js';
import { hasFeature } from '../shared/catalog.js';
import { all, getEntitlement, json, logEvent, now, one, run, saveProfile, type UserRow } from './db.js';
import { appUrl, sendEmail } from './email.js';
import { ownerWorkspace } from './services.js';
import { plaidConfigured, summarizeBank, syncPlaid } from './sync/plaid.js';
import { runFeedbackClustering } from './routes2.js';
import { notifyDrift } from './notify.js';
import { fmt } from '../shared/engine.js';

const DAY = 86_400_000;
const sentOnce = async (userId: string, type: string) => !!await one('SELECT 1 FROM events WHERE user_id = ? AND type = ?', userId, type);

export async function irsHeartbeats(today = new Date()) {
  const due = ESTIMATED_TAX_DUE_DATES.find((d) => {
    const days = (new Date(d + 'T12:00:00').getTime() - today.getTime()) / DAY;
    return days > 0 && days <= 14;
  });
  if (!due) return 0;
  const owners = await all<UserRow>("SELECT u.* FROM users u JOIN entitlements e ON e.user_id = u.id WHERE e.status = 'active' AND e.role = 'owner'");
  let sent = 0;
  for (const u of owners) {
    if (!hasFeature(await getEntitlement(u.id), 'quarterly') || await sentOnce(u.id, `heartbeat:${due}`)) continue;
    const ws = await ownerWorkspace(u);
    const q = ws.quarterly;
    await sendEmail(
      u.email,
      `Two weeks to the ${new Date(due + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} estimated tax date`,
      [
        `Hi ${u.name.split(' ')[0]}, a quick check-in before the next IRS due date.`,
        `Set aside about ${fmt(q.perQuarterSetAside)} federal for this payment, and run ${fmt(q.salaryPerQuarter)} of W-2 salary this quarter to stay on plan.`,
        'Takes ten seconds to confirm in KAST — update what you have paid so far and the numbers adjust.',
      ],
      { label: 'Confirm my numbers', url: appUrl('/app/quarterly') }
    );
    await logEvent(u.id, `heartbeat:${due}`);
    sent++;
  }
  return sent;
}

export async function matchSla(nowMs = Date.now()) {
  const pending = await all<any>("SELECT m.*, f.email AS firm_email, o.email AS owner_email, o.name AS owner_name FROM matches m JOIN users f ON f.id = m.firm_id JOIN users o ON o.id = m.owner_id WHERE m.status = 'pending'");
  for (const m of pending) {
    const hours = (nowMs - new Date(m.created_at).getTime()) / 3_600_000;
    if (hours >= 48) {
      await run("UPDATE matches SET status = 'expired', responded_at = ? WHERE id = ?", now(), m.id);
      await logEvent(m.firm_id, 'sla_missed', { match: m.id });
      await sendEmail(m.owner_email, 'Let\'s find you another CPA', [`Hi ${m.owner_name.split(' ')[0]}, the firm you picked didn't respond within 48 hours, so we've released your request.`, 'Your next best matches are ready — it takes one click to choose.'], { label: 'See my matches', url: appUrl('/app/cpa') });
    } else if (hours >= 36 && !await sentOnce(m.firm_id, `sla36:${m.id}`)) {
      await logEvent(m.firm_id, `sla36:${m.id}`);
      await sendEmail(m.firm_email, '12 hours left to respond to your KAST VIP match', ['A VIP S-Corp owner chose your firm 36 hours ago. If there\'s no response within 12 hours, the lead moves to the next verified firm.'], { label: 'Respond now', url: appUrl('/firm/leads') });
    }
  }
}

export async function bankAutoSync(nowMs = Date.now()) {
  if (!plaidConfigured()) return;
  const conns = await all<any>("SELECT * FROM connections WHERE provider = 'plaid' AND auto_apply = 1 AND status = 'active'");
  for (const c of conns) {
    if (c.last_sync_at && nowMs - new Date(c.last_sync_at).getTime() < DAY) continue;
    const u = await one<UserRow>('SELECT * FROM users WHERE id = ?', c.user_id);
    if (!u || !hasFeature(await getEntitlement(u.id), 'ledger')) continue;
    try {
      await syncPlaid(c.id);
      const sum = await summarizeBank(u.id, u.name);
      const mapping = json<{ useBankPayroll?: boolean }>(c.last_summary, {});
      const prev = (await ownerWorkspace(u)).ledger ?? {};
      await saveProfile(u.id, { workspace: { ledger: { ytdSalary: mapping.useBankPayroll ? sum.payrollDebitsYtd : Number(prev.ytdSalary ?? 0), ytdDistributions: sum.ownerTransfersYtd, quarters: sum.quarters, source: 'plaid-auto', importedAt: now() } } });
      await notifyDrift(u, await ownerWorkspace(u));
    } catch (e) {
      await run('UPDATE connections SET last_error = ? WHERE id = ?', (e as Error).message, c.id);
    }
  }
}

export async function feedbackCycle(today = new Date()) {
  const d = today.getDate();
  if (d !== 1 && d !== 15) return;
  const cycleStart = new Date(today.getFullYear(), today.getMonth(), d).toISOString();
  if (await one("SELECT 1 FROM ai_runs WHERE kind = 'feedback' AND created_at >= ?", cycleStart)) return;
  await runFeedbackClustering();
}

/** Runs every job once. Safe to call often: each job skips work it has already done. */
export async function runAllJobs() {
  const out: Record<string, unknown> = {};
  for (const [name, job] of [
    ['irsHeartbeats', irsHeartbeats],
    ['matchSla', matchSla],
    ['bankAutoSync', bankAutoSync],
    ['feedbackCycle', feedbackCycle],
  ] as const) {
    try {
      out[name] = (await job()) ?? 'ok';
    } catch (e: any) {
      console.error(`[jobs] ${name}`, e);
      out[name] = `error: ${e?.message ?? e}`;
    }
  }
  await run("INSERT INTO app_state (key, value) VALUES ('jobs_last_run', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", now());
  return out;
}

/**
 * Serverless: there is no long-running process, so jobs run (a) from Vercel Cron and
 * (b) opportunistically after a normal request, at most once every 15 minutes.
 * The UPDATE ... WHERE claims the slot atomically so two instances don't both run.
 */
const JOB_EVERY_MS = 15 * 60_000;
export async function claimJobSlot(): Promise<boolean> {
  const t = Date.now();
  await run("INSERT OR IGNORE INTO app_state (key, value) VALUES ('jobs_claim', '0')");
  const r = await run("UPDATE app_state SET value = ? WHERE key = 'jobs_claim' AND CAST(value AS INTEGER) < ?", String(t), t - JOB_EVERY_MS);
  return r.changes > 0;
}

let running = false;
export function startJobs() {
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runAllJobs();
    } catch (e) {
      console.error('[jobs]', e);
    } finally {
      running = false;
    }
  };
  setTimeout(tick, 10_000);
  return setInterval(tick, JOB_EVERY_MS);
}
