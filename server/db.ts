import { createClient, type Client, type InValue, type Transaction } from '@libsql/client';
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EMPTY_ENTITLEMENT, type Entitlement } from '../shared/catalog.js';

/**
 * Storage: libSQL (SQLite dialect).
 *  - Local / self-hosted: a file under KAST_DATA_DIR (default ./data/kast.db).
 *  - Vercel / serverless: a hosted Turso database via TURSO_DATABASE_URL + TURSO_AUTH_TOKEN,
 *    because serverless functions have no lasting disk.
 * Report PDFs and uploaded notices live in the `files` table, not on disk, for the same reason.
 */
export const DATA_DIR = path.resolve(process.env.KAST_DATA_DIR || 'data');
export const IS_SERVERLESS = !!process.env.VERCEL;

function makeClient(): Client {
  const url = process.env.TURSO_DATABASE_URL || process.env.LIBSQL_URL;
  if (url) return createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || process.env.LIBSQL_AUTH_TOKEN });
  if (IS_SERVERLESS) {
    throw new Error('TURSO_DATABASE_URL is not set. On Vercel, KAST needs a hosted libSQL/Turso database (see README → Deploying to Vercel).');
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  return createClient({ url: `file:${path.join(DATA_DIR, 'kast.db')}` });
}

let _client: Client | null = null;
/** Created on first use, so a missing database setting shows up as a clear API error, not a crashed function. */
export function getClient(): Client {
  return (_client ??= makeClient());
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT,
  is_admin INTEGER NOT NULL DEFAULT 0,
  referral_code TEXT NOT NULL UNIQUE,
  referred_by TEXT,
  signup_ip TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS entitlements (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  role TEXT, tier TEXT, billing TEXT,
  status TEXT NOT NULL DEFAULT 'none',
  addons TEXT NOT NULL DEFAULT '[]',
  granted_bonuses TEXT NOT NULL DEFAULT '[]',
  source TEXT, whop_membership_id TEXT,
  started_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  intake TEXT, onboarded_at TEXT,
  workspace TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT,
  created_at TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  summary TEXT NOT NULL,
  countersigned_by TEXT, countersigned_at TEXT
);
CREATE TABLE IF NOT EXISTS cpa_firms (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  intake TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  paused INTEGER NOT NULL DEFAULT 0,
  pledge_signed_at TEXT,
  brand TEXT NOT NULL DEFAULT '{}',
  priority_credits INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS cpa_clients (
  id TEXT PRIMARY KEY,
  firm_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  firm_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  score INTEGER, reasons TEXT,
  reviews TEXT NOT NULL DEFAULT '[]',
  kickoff_at TEXT,
  created_at TEXT NOT NULL, responded_at TEXT
);
CREATE TABLE IF NOT EXISTS ratings (
  id TEXT PRIMARY KEY, match_id TEXT, owner_id TEXT, firm_id TEXT,
  stars INTEGER NOT NULL, note TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS referrals (
  id TEXT PRIMARY KEY,
  referrer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referred_user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL, paid_at TEXT
);
CREATE TABLE IF NOT EXISTS challenge (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  reward_choice TEXT, reward_status TEXT
);
CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY, user_id TEXT, kind TEXT NOT NULL, rating INTEGER,
  text TEXT, context TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT, role TEXT,
  source TEXT, stage TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS email_outbox (
  id TEXT PRIMARY KEY, to_email TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL, error TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY, type TEXT, received_at TEXT NOT NULL, payload TEXT
);
CREATE TABLE IF NOT EXISTS addon_requests (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addon_id TEXT NOT NULL, status TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bonus_links (
  bonus_id TEXT PRIMARY KEY, url TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL,
  data TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS offers (
  id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, client_id TEXT,
  input TEXT NOT NULL, output TEXT NOT NULL, engine TEXT NOT NULL,
  outcome TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  label TEXT,
  secret TEXT NOT NULL,
  auto_apply INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  last_sync_at TEXT, last_error TEXT, last_summary TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bank_txns (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  connection_id TEXT NOT NULL,
  date TEXT NOT NULL, amount REAL NOT NULL, name TEXT,
  category TEXT, detailed TEXT
);
CREATE TABLE IF NOT EXISTS services (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addon_id TEXT NOT NULL,
  stage INTEGER NOT NULL DEFAULT 0,
  last_close TEXT, note TEXT, updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, addon_id)
);
CREATE TABLE IF NOT EXISTS notices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename TEXT NOT NULL, mime TEXT NOT NULL, note TEXT,
  status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payouts (
  id TEXT PRIMARY KEY,
  firm_id TEXT, owner_id TEXT, addon_id TEXT,
  gross REAL NOT NULL, firm_share REAL NOT NULL, kast_share REAL NOT NULL,
  whop_payment_id TEXT, status TEXT NOT NULL DEFAULT 'owed',
  created_at TEXT NOT NULL, paid_at TEXT
);
CREATE TABLE IF NOT EXISTS ai_runs (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, output TEXT NOT NULL, engine TEXT, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_txns_user ON bank_txns(user_id, date);
CREATE INDEX IF NOT EXISTS idx_reports_user ON reports(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id, type, created_at);
CREATE INDEX IF NOT EXISTS idx_clients_firm ON cpa_clients(firm_id);
CREATE INDEX IF NOT EXISTS idx_matches_owner ON matches(owner_id);
CREATE INDEX IF NOT EXISTS idx_matches_firm ON matches(firm_id);
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, item TEXT NOT NULL,
  billing TEXT, amount REAL NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS gift_passes (
  code TEXT PRIMARY KEY, owner_id TEXT NOT NULL, first_opened_at TEXT,
  redeemed_by TEXT, redeemed_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ref_clicks (
  code TEXT NOT NULL, visitor TEXT NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY (code, visitor)
);
CREATE TABLE IF NOT EXISTS rollovers (
  user_id TEXT NOT NULL, from_tier TEXT NOT NULL, started_at TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}', reward_choice TEXT, reward_status TEXT,
  PRIMARY KEY (user_id, from_tier)
);
CREATE TABLE IF NOT EXISTS credits (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, amount REAL NOT NULL,
  reason TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS help_requests (
  id TEXT PRIMARY KEY, user_id TEXT, email TEXT, page TEXT, step TEXT,
  message TEXT, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS precall_forms (
  user_id TEXT PRIMARY KEY, answers TEXT NOT NULL, file_id TEXT,
  status TEXT NOT NULL DEFAULT 'submitted', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS major_moves (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, firm_id TEXT, question TEXT NOT NULL,
  amount REAL, answer TEXT, answered_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS trials (
  user_id TEXT PRIMARY KEY, started_at TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}',
  fee_status TEXT, fee_notified_at TEXT, fee_paid_at TEXT
);
CREATE TABLE IF NOT EXISTS cpa_launches (
  user_id TEXT PRIMARY KEY, logo_file_id TEXT, color TEXT, csv_file_id TEXT, csv_rows INTEGER,
  notes TEXT, status TEXT NOT NULL DEFAULT 'waiting', submitted_at TEXT, done_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS costs (
  month TEXT PRIMARY KEY, ads REAL NOT NULL DEFAULT 0, outreach REAL NOT NULL DEFAULT 0,
  commissions REAL NOT NULL DEFAULT 0, overhead REAL NOT NULL DEFAULT 0, server REAL NOT NULL DEFAULT 0,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS app_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  mime TEXT NOT NULL,
  data BLOB NOT NULL,
  created_at TEXT NOT NULL
);
`;

const MIGRATIONS = ['ALTER TABLE users ADD COLUMN phone TEXT'];

let ready: Promise<void> | null = null;
/** Creates tables on first use (idempotent). Every query waits for it. */
export function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const client = getClient();
      if (!process.env.TURSO_DATABASE_URL && !process.env.LIBSQL_URL) await client.execute('PRAGMA journal_mode = WAL');
      await client.execute('PRAGMA foreign_keys = ON');
      await client.executeMultiple(SCHEMA);
      // Additive migrations for tables that existed before these columns.
      for (const sql of MIGRATIONS) {
        try {
          await client.execute(sql);
        } catch (e: any) {
          if (!/duplicate column|already exists/i.test(String(e?.message))) throw e;
        }
      }
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

const txStore = new AsyncLocalStorage<Transaction>();

function clean(params: any[]): InValue[] {
  return params.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v)) as InValue[];
}

async function exec(sql: string, params: any[]) {
  await ensureSchema();
  const t = txStore.getStore();
  return (t ?? getClient()).execute({ sql, args: clean(params) });
}

function toObjects(rs: { columns: string[]; rows: ArrayLike<any>[] }) {
  return rs.rows.map((row) => {
    const o: Record<string, any> = {};
    rs.columns.forEach((c, i) => (o[c] = row[i]));
    return o;
  });
}

export const now = () => new Date().toISOString();
export const id = (prefix: string) => `${prefix}_${crypto.randomBytes(9).toString('base64url')}`;

export function json<T>(s: unknown, fallback: T): T {
  if (typeof s !== 'string' || !s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

export async function one<T = any>(sql: string, ...params: any[]): Promise<T | undefined> {
  return toObjects(await exec(sql, params))[0] as T | undefined;
}
export async function all<T = any>(sql: string, ...params: any[]): Promise<T[]> {
  return toObjects(await exec(sql, params)) as T[];
}
export async function run(sql: string, ...params: any[]) {
  const r = await exec(sql, params);
  return { changes: r.rowsAffected, lastInsertRowid: r.lastInsertRowid };
}

/** Runs fn inside one write transaction; every one/all/run inside it joins the transaction. */
export async function tx<T>(fn: () => Promise<T>): Promise<T> {
  if (txStore.getStore()) return fn();
  await ensureSchema();
  const t = await getClient().transaction('write');
  try {
    const r = await txStore.run(t, fn);
    await t.commit();
    return r;
  } catch (e) {
    await t.rollback().catch(() => {});
    throw e;
  } finally {
    t.close();
  }
}

/** Binary files (report PDFs, uploaded notices). */
export async function putFile(fileId: string, kind: string, mime: string, data: Buffer) {
  await run('INSERT OR REPLACE INTO files (id, kind, mime, data, created_at) VALUES (?,?,?,?,?)', fileId, kind, mime, new Uint8Array(data), now());
}
export async function getFile(fileId: string): Promise<{ mime: string; data: Buffer } | null> {
  const r = await one<{ mime: string; data: ArrayBuffer | Uint8Array }>('SELECT mime, data FROM files WHERE id = ?', fileId);
  if (!r) return null;
  return { mime: r.mime, data: Buffer.from(r.data instanceof ArrayBuffer ? new Uint8Array(r.data) : r.data) };
}

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: 'owner' | 'cpa' | null;
  is_admin: number;
  referral_code: string;
  referred_by: string | null;
  signup_ip: string | null;
  phone?: string | null;
  created_at: string;
}

export async function getEntitlement(userId: string): Promise<Entitlement & { startedAt: string | null }> {
  const r = await one<any>('SELECT * FROM entitlements WHERE user_id = ?', userId);
  if (!r) return { ...EMPTY_ENTITLEMENT, startedAt: null };
  return {
    role: r.role,
    tier: r.tier,
    billing: r.billing,
    status: r.status,
    addons: json(r.addons, []),
    grantedBonuses: json(r.granted_bonuses, []),
    startedAt: r.started_at,
  };
}

export async function saveEntitlement(userId: string, e: Partial<Entitlement> & { source?: string; whopMembershipId?: string | null }) {
  const cur = await getEntitlement(userId);
  const next = { ...cur, ...e };
  const startedAt = cur.tier !== next.tier || !cur.startedAt ? now() : cur.startedAt;
  await run(
    `INSERT INTO entitlements (user_id, role, tier, billing, status, addons, granted_bonuses, source, whop_membership_id, started_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET role=excluded.role, tier=excluded.tier, billing=excluded.billing, status=excluded.status,
       addons=excluded.addons, granted_bonuses=excluded.granted_bonuses, source=COALESCE(excluded.source, entitlements.source),
       whop_membership_id=COALESCE(excluded.whop_membership_id, entitlements.whop_membership_id),
       started_at=excluded.started_at, updated_at=excluded.updated_at`,
    userId,
    next.role,
    next.tier,
    next.billing,
    next.status,
    JSON.stringify(next.addons ?? []),
    JSON.stringify(next.grantedBonuses ?? []),
    e.source ?? null,
    e.whopMembershipId ?? null,
    startedAt,
    now()
  );
  if (next.role) await run('UPDATE users SET role = ? WHERE id = ?', next.role, userId);
}

export async function getProfile(userId: string) {
  const r = await one<any>('SELECT * FROM profiles WHERE user_id = ?', userId);
  return { intake: json<any>(r?.intake, null), onboardedAt: r?.onboarded_at ?? null, workspace: json<Record<string, any>>(r?.workspace, {}) };
}

export async function saveProfile(userId: string, patch: { intake?: any; onboardedAt?: string; workspace?: Record<string, any> }) {
  const cur = await getProfile(userId);
  await run(
    `INSERT INTO profiles (user_id, intake, onboarded_at, workspace, updated_at) VALUES (?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET intake=excluded.intake, onboarded_at=excluded.onboarded_at, workspace=excluded.workspace, updated_at=excluded.updated_at`,
    userId,
    JSON.stringify(patch.intake ?? cur.intake),
    patch.onboardedAt ?? cur.onboardedAt,
    JSON.stringify(patch.workspace ? { ...cur.workspace, ...patch.workspace } : cur.workspace),
    now()
  );
}

export async function logEvent(userId: string, type: string, data?: unknown) {
  await run('INSERT INTO events (id, user_id, type, data, created_at) VALUES (?,?,?,?,?)', id('ev'), userId, type, data ? JSON.stringify(data) : null, now());
}

export async function countEvents(userId: string, type: string, sinceIso: string) {
  return (await one<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE user_id = ? AND type = ? AND created_at >= ?', userId, type, sinceIso))?.n ?? 0;
}

export async function upsertLead(email: string, patch: { name?: string; role?: string; source?: string; stage?: string; data?: Record<string, unknown> }) {
  const e = email.trim().toLowerCase();
  const cur = await one<any>('SELECT * FROM leads WHERE email = ?', e);
  if (!cur) {
    await run(
      'INSERT INTO leads (id, email, name, role, source, stage, data, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      id('lead'),
      e,
      patch.name ?? null,
      patch.role ?? null,
      patch.source ?? null,
      patch.stage ?? 'new',
      JSON.stringify(patch.data ?? {}),
      now(),
      now()
    );
    return;
  }
  await run(
    'UPDATE leads SET name = COALESCE(?, name), role = COALESCE(?, role), stage = COALESCE(?, stage), data = ?, updated_at = ? WHERE email = ?',
    patch.name ?? null,
    patch.role ?? null,
    patch.stage ?? null,
    JSON.stringify({ ...json(cur.data, {}), ...(patch.data ?? {}) }),
    now(),
    e
  );
}
