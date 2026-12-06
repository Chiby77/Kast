import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { all, id, now, one, run, type UserRow } from './db.js';

const COOKIE = 'kast_sid';
const SESSION_DAYS = 30;
const isProd = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltB64, hashB64] = stored.split('$');
  if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = crypto.scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(actual, expected);
}

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export async function createSession(res: Response, userId: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = Date.now() + SESSION_DAYS * 86_400_000;
  await run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)', sha(token), userId, expires);
  await run('DELETE FROM sessions WHERE expires_at < ?', Date.now());
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: isProd, maxAge: SESSION_DAYS * 86_400_000, path: '/' });
}

export async function destroySession(req: Request, res: Response) {
  const token = readCookie(req, COOKIE);
  if (token) await run('DELETE FROM sessions WHERE token_hash = ?', sha(token));
  res.clearCookie(COOKIE, { path: '/' });
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export async function currentUser(req: Request): Promise<UserRow | null> {
  const token = readCookie(req, COOKIE);
  if (!token) return null;
  const s = await one<{ user_id: string; expires_at: number }>('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?', sha(token));
  if (!s || s.expires_at < Date.now()) return null;
  return await one<UserRow>('SELECT * FROM users WHERE id = ?', s.user_id) ?? null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: UserRow;
    }
  }
}

export async function requireUser(req: Request, res: Response, next: NextFunction) {
  const u = await currentUser(req);
  if (!u) return res.status(401).json({ error: 'Please sign in.' });
  req.user = u;
  next();
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const u = await currentUser(req);
  if (!u || !isAdmin(u)) return res.status(403).json({ error: 'Admins only.' });
  req.user = u;
  next();
}

export function isAdmin(u: UserRow) {
  const list = (process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return u.is_admin === 1 || list.includes(u.email.toLowerCase());
}

/** Mutating requests must be JSON (or the webhook). Blocks classic form-post CSRF. */
export function csrfGuard(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.path.startsWith('/api/webhooks/')) return next();
  if (req.get('x-kast') !== '1') return res.status(400).json({ error: 'Missing request header.' });
  next();
}

/* Simple fixed-window rate limiter keyed by IP + route. */
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimit(max: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}:${req.path}`;
    const t = Date.now();
    const h = hits.get(key);
    if (!h || h.reset < t) hits.set(key, { n: 1, reset: t + windowMs });
    else if (++h.n > max) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
    next();
  };
}

async function newReferralCode(name: string) {
  const base = (name.split(' ')[0] || 'kast').toLowerCase().replace(/[^a-z]/g, '').slice(0, 8) || 'kast';
  for (;;) {
    const code = `${base}-${crypto.randomBytes(3).toString('hex')}`;
    if (!await one('SELECT 1 FROM users WHERE referral_code = ?', code)) return code;
  }
}

export async function createUser(p: { email: string; name: string; password: string; role: 'owner' | 'cpa' | null; ip?: string; referralCode?: string | null }) {
  const email = p.email.trim().toLowerCase();
  const userId = id('usr');
  let referredBy: string | null = null;
  if (p.referralCode) {
    const ref = await one<UserRow>('SELECT * FROM users WHERE referral_code = ?', p.referralCode.trim());
    // Block obvious self-referrals: same email domain mailbox or same signup IP.
    if (ref && ref.email !== email && !(p.ip && ref.signup_ip && ref.signup_ip === p.ip)) referredBy = ref.id;
  }
  const isFirstUser = ((await all('SELECT id FROM users LIMIT 1')).length === 0) as boolean;
  await run(
    'INSERT INTO users (id, email, name, password_hash, role, is_admin, referral_code, referred_by, signup_ip, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    userId,
    email,
    p.name.trim(),
    hashPassword(p.password),
    p.role,
    isFirstUser && process.env.KAST_FIRST_USER_ADMIN === 'true' ? 1 : 0,
    await newReferralCode(p.name),
    referredBy,
    p.ip ?? null,
    now()
  );
  if (referredBy) await run('INSERT INTO referrals (id, referrer_id, referred_user_id, status, created_at) VALUES (?,?,?,?,?)', id('ref'), referredBy, userId, 'signed_up', now());
  return (await one<UserRow>('SELECT * FROM users WHERE id = ?', userId))!;
}
