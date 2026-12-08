import express from 'express';
import { waitUntil } from '@vercel/functions';
import { api, whopWebhook } from './routes.js';
import { api2 } from './routes2.js';
import { api3 } from './routes3.js';
import { api4 } from './routes4.js';
import { csrfGuard } from './auth.js';
import { ensureSchema, IS_SERVERLESS } from './db.js';
import { claimJobSlot, runAllJobs } from './jobs.js';

/** The API as an Express app. Used by the local server (server/index.ts) and by the Vercel function (api/index.ts). */
export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  // Make sure tables exist before the first query of a cold start.
  app.use('/api', (_req, res, next) => {
    ensureSchema().then(
      () => next(),
      (e) => {
        console.error('[db]', e?.message ?? e);
        res.status(503).json({ error: 'KAST is being set up. The database is not connected yet.', setup: /TURSO_DATABASE_URL/.test(String(e?.message)) ? 'TURSO_DATABASE_URL missing' : undefined });
      },
    );
  });

  // Scheduled jobs (Vercel Cron calls this with "Authorization: Bearer $CRON_SECRET").
  app.get('/api/cron/jobs', (req, res, next) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.get('authorization') !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized.' });
    runAllJobs().then((r) => res.json({ ok: true, ran: r }), next);
  });

  // Webhook needs the raw body for signature verification.
  app.post('/api/webhooks/whop', express.raw({ type: '*/*', limit: '1mb' }), (req, res, next) => {
    Promise.resolve(whopWebhook(req, res)).catch(next);
  });
  app.use(express.json({ limit: '5mb' }));
  app.use(csrfGuard);

  // On serverless, piggy-back the 15-minute jobs on real traffic so SLA warnings stay timely
  // even on plans where Vercel Cron only runs once a day.
  if (IS_SERVERLESS && process.env.KAST_DISABLE_JOBS !== 'true') {
    app.use('/api', (_req, res, next) => {
      const work = new Promise<void>((resolve) => res.on('close', () => resolve()))
        .then(() => claimJobSlot())
        .then((ok) => (ok ? runAllJobs() : null))
        .catch((e) => console.error('[jobs]', e));
      waitUntil(work);
      next();
    });
  }

  app.use('/api', api);
  app.use('/api', api2);
  app.use('/api', api3);
  app.use('/api', api4);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    if (res.headersSent) return;
    const parse = err?.type === 'entity.parse.failed';
    const tooBig = err?.type === 'entity.too.large';
    res.status(parse ? 400 : tooBig ? 413 : 500).json({ error: parse ? 'Malformed request.' : tooBig ? 'That upload is too large.' : 'Something went wrong on our side.' });
  });
  return app;
}
