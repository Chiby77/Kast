/**
 * AES-256-GCM encryption for third-party tokens (Plaid access tokens, sync data).
 * Set KAST_ENCRYPTION_KEY to 32 random bytes as base64 (openssl rand -base64 32).
 * Without it, a key file is generated in the data folder — fine for development only.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, IS_SERVERLESS } from './db.js';

function loadKey(): Buffer {
  const env = process.env.KAST_ENCRYPTION_KEY;
  if (env) {
    const k = Buffer.from(env, /^[0-9a-f]{64}$/i.test(env) ? 'hex' : 'base64');
    if (k.length !== 32) throw new Error('KAST_ENCRYPTION_KEY must be 32 bytes (base64 or hex).');
    return k;
  }
  if (IS_SERVERLESS) throw new Error('KAST_ENCRYPTION_KEY is not set. Add it in Vercel → Settings → Environment Variables (openssl rand -base64 32).');
  const file = path.join(DATA_DIR, '.encryption-key');
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(file)) {
    if (process.env.NODE_ENV === 'production') console.warn('[kast] KAST_ENCRYPTION_KEY not set — generating a local key file. Set the env var in production.');
    fs.writeFileSync(file, crypto.randomBytes(32).toString('base64'), { mode: 0o600 });
  }
  return Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'base64');
}

let KEY_CACHE: Buffer | null = null;
const key = () => (KEY_CACHE ??= loadKey());

export function encrypt(value: unknown): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join('.');
}

export function decrypt<T>(blob: string): T {
  const [v, iv, tag, data] = blob.split('.');
  if (v !== 'v1') throw new Error('Unknown ciphertext version');
  const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8')) as T;
}
