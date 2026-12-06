import { all, logEvent, json, now } from './db.js';
import { sendEmail, appUrl } from './email.js';
import { driftEmailCopy } from './ai.js';
import type { UserRow } from './db.js';

/** Emails drift alerts (copy by the fast Groq model, numbers locked), at most once per alert per 7 days. */
export async function notifyDrift(u: UserRow, ws: { drift: { alerts: Array<{ kind: string; message: string }>; revenueChangePct: number; distributionOverrunPct: number } | null; result: { recommendedSalary: number; annualSavings: number; profit: number }; dream: { goal: string }; ledger: any }) {
  const alerts = ws.drift?.alerts ?? [];
  if (!alerts.length) return;
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const recent = (await all<{ data: string }>("SELECT data FROM events WHERE user_id = ? AND type = 'drift_alert' AND created_at >= ?", u.id, weekAgo)).map((r) => json<any>(r.data, {}).message);
  for (const a of alerts) {
    if (recent.includes(a.message)) continue;
    await logEvent(u.id, 'drift_alert', a);
    const numbers = [ws.result.recommendedSalary, ws.result.annualSavings, ws.result.profit, ws.ledger?.ytdSalary ?? 0, ws.ledger?.ytdDistributions ?? 0];
    const copy = await driftEmailCopy({ firstName: u.name.split(' ')[0], dream: ws.dream.goal, message: a.message, numbers });
    await sendEmail(u.email, copy.subject, copy.paragraphs, { label: 'Re-check my split', url: appUrl('/app/plan') });
  }
  void now;
}
