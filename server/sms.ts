/** Optional SMS via Twilio. Without credentials, messages are logged to the email outbox for review. */
import { id, now, run } from './db.js';

export const smsConfigured = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);

export async function sendSms(to: string | null | undefined, body: string): Promise<boolean> {
  if (!to) return false;
  if (!smsConfigured()) {
    await run('INSERT INTO email_outbox (id, to_email, subject, body, status, created_at) VALUES (?,?,?,?,?,?)', id('sms'), to, 'SMS (not sent — Twilio not configured)', body, 'logged', now()).catch(() => {});
    return false;
  }
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ To: to, From: process.env.TWILIO_FROM!, Body: body.slice(0, 600) }),
  }).catch(() => null);
  return !!res?.ok;
}

/** wa.me link for a phone number in any common format. */
export const whatsappLink = (phone: string | null | undefined, text = '') => (phone ? `https://wa.me/${phone.replace(/[^\d]/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}` : null);
