import { id, now, run } from './db.js';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * Sends through Resend when RESEND_API_KEY is set; otherwise the message is
 * logged to the outbox (visible in Admin → Email) so nothing is silently lost.
 */
export async function sendEmail(to: string, subject: string, paragraphs: string[], cta?: { label: string; url: string }) {
  const html = `<div style="font-family:Georgia,serif;color:#122620;max-width:560px;margin:auto;padding:24px">
    <p style="font:600 13px/1 Helvetica,Arial,sans-serif;letter-spacing:.18em;color:#2E6F56">KAST</p>
    ${paragraphs.map((p) => `<p style="font-size:16px;line-height:1.6">${esc(p)}</p>`).join('')}
    ${cta ? `<p><a href="${esc(cta.url)}" style="display:inline-block;background:#122620;color:#F8F6F0;padding:12px 20px;border-radius:999px;text-decoration:none;font-family:Helvetica,Arial,sans-serif">${esc(cta.label)}</a></p>` : ''}
    <p style="font-size:12px;color:#6b726e">Keep. Accelerate. Save Time.</p></div>`;
  const rowId = id('mail');
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    await run('INSERT INTO email_outbox (id, to_email, subject, body, status, created_at) VALUES (?,?,?,?,?,?)', rowId, to, subject, html, 'logged', now());
    return;
  }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || 'KAST <hello@kast.app>', to, subject, html, reply_to: process.env.EMAIL_REPLY_TO || undefined }),
    });
    await run('INSERT INTO email_outbox (id, to_email, subject, body, status, error, created_at) VALUES (?,?,?,?,?,?,?)', rowId, to, subject, html, r.ok ? 'sent' : 'failed', r.ok ? null : await r.text(), now());
  } catch (e) {
    await run('INSERT INTO email_outbox (id, to_email, subject, body, status, error, created_at) VALUES (?,?,?,?,?,?,?)', rowId, to, subject, html, 'failed', String(e), now());
  }
}

/** Public base URL. On Vercel, falls back to the production domain Vercel provides. */
const baseUrl = () =>
  process.env.APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');
export const appUrl = (p = '') => baseUrl().replace(/\/$/, '') + p;
