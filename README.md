# KAST — Keep. Accelerate. Save Time.

S-Corp pay-split, compliance and CPA advisory platform. Rebuilt from the CompShield prototype.

## Run it

Requires Node 22. The database is libSQL (SQLite): locally it's a file in `data/`, so there's nothing to install. On Vercel it's a hosted Turso database (see below).

```bash
npm install
cp .env.example .env        # set ADMIN_EMAILS to your email at minimum
npm run dev                 # http://localhost:3000
npm test                    # tax engine, entitlements, triggers, matching, CSV, AI guardrails
npm run build && npm start  # production
```

Sign up with the email in `ADMIN_EMAILS` to get `/admin`. Until Whop is connected, use **Admin → Users & plans → Grant** to give any account a plan (comped accounts never count as paid referrals).

## How it's organised

```
shared/     Pure logic used by server and browser — no AI, no network
  constants.ts   2026 IRS limits, BLS wage benchmarks, state wage index (update yearly)
  engine.ts      Pay split, federal tax (brackets, FICA, SE tax, QBI), quarterly pacing,
                 drift, Six Cans, Solo 401(k), Augusta Rule, hiring your kids
  catalog.ts     Tiers, bonuses, add-ons, entitlements, upgrade triggers, 60-day challenge
  matching.ts    VIP owner ↔ CPA matching (hard filters + 40/30/20/10 score)
  csv.ts         Payroll/ledger CSV parser (Gusto, ADP, QuickBooks exports) + CPA client roster import
api/index.ts  Vercel serverless entry (exports the Express app)
server/     Express API
  app.ts         Express app factory (shared by local server and Vercel)
  index.ts       Local / self-hosted server (adds Vite dev server or static dist/, and the job timer)
  db.ts          libSQL client, schema, helpers; report PDFs and notices stored in the `files` table
  routes.ts      Auth, billing, onboarding, owner, firm, add-ons, admin
  routes2.ts     Data sync, notices, add-on service stages, CSV import, CAS packages, payouts
  whop.ts        Checkout configurations + Standard Webhooks verification
  pdf.ts         Audit Shield PDF (white-label, countersign block, SHA-256 fingerprint)
  agent.ts       Offer & Bonus Agent (deterministic pricing; gpt-oss-120b writes the words)
  ai.ts          Groq client, number guardrail, drift email copy, feedback themes (gpt-oss-20b)
  sync/plaid.ts  Phase 1 bank sync (read-only transactions)
  sync/apideck.ts Phase 2 QuickBooks Online / Xero / Gusto via one read-only API
  jobs.ts        IRS heartbeats, 48h match SLA, daily bank sync, feedback themes (timer locally, Cron on Vercel)
src/        React + Tailwind front end (landing, onboarding, owner app, firm app, admin)
tests/
```

## Deploying to Vercel

The repo is set up for Vercel already (`vercel.json`, `api/index.ts`). The Vite front end is served from Vercel's CDN and every `/api/*` request goes to one Node function running the Express app.

1. **Create the database.** Serverless functions have no lasting disk, so KAST needs a hosted libSQL database. Either add **Turso** from Vercel → Storage → Marketplace (it sets `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` for you), or with the Turso CLI:
   ```bash
   turso db create kast
   turso db show kast --url          # → TURSO_DATABASE_URL
   turso db tokens create kast       # → TURSO_AUTH_TOKEN
   ```
   Tables are created automatically on the first request.
2. **Import the repo** at vercel.com/new. Framework preset Vite, build `npm run build`, output `dist`: all read from `vercel.json`, so leave the defaults.
3. **Environment variables** (Settings → Environment Variables). Required: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `KAST_ENCRYPTION_KEY` (`openssl rand -base64 32`), `CRON_SECRET` (any long random string), `ADMIN_EMAILS`. Set `APP_URL` once you have a custom domain; until then the Vercel production domain is used. Everything else (Whop, Resend, Groq, Plaid, Apideck) is optional and switches its feature on, same as locally.
4. **Deploy.** Then point Whop's webhook at `https://<your-domain>/api/webhooks/whop`.

How the server-only pieces work on Vercel:

- **Background jobs:** Vercel Cron calls `/api/cron/jobs` once a day (the Hobby plan limit), authenticated with `CRON_SECRET`. KAST also runs the jobs after ordinary requests, at most once every 15 minutes, so match-SLA warnings stay on time without a paid plan. On Pro you can change the cron in `vercel.json` to hourly (`0 * * * *`).
- **Files:** Audit Shield PDFs and uploaded IRS notices are stored in the database. Uploads are capped at 3 MB because Vercel limits request bodies to 4.5 MB.
- **Fonts for PDFs** ship in `server/assets/fonts` (SIL Open Font License) and are bundled with the function.
- **Rate limits** are per function instance, so they're looser on Vercel than on a single server. Add Vercel's WAF rate limiting for login and signup if abuse appears.

Running elsewhere (a VPS, Railway, Render) works too: `npm run build && npm start`, with or without Turso.

## Going live checklist

1. Create the Whop products/plans and paste every plan ID into `.env` — Admin → Billing setup lists anything missing.
2. Point Whop's webhook at `<APP_URL>/api/webhooks/whop` (payment.succeeded, membership.activated, membership.deactivated, payment.refunded).
3. Paste your bonus links (Google Docs, Canva, Loom) in Admin → Bonus links.
4. Add `RESEND_API_KEY` for real email.
5. Add `GROQ_API_KEY` for AI-written offers, drift emails and feedback themes. Every number still comes from the engine; AI text that contains a number the engine didn't produce is discarded and the built-in copy is used.
6. Data sync: add `PLAID_CLIENT_ID`/`PLAID_SECRET` (bank, phase 1) and `APIDECK_API_KEY`/`APIDECK_APP_ID` (QuickBooks Online, Xero, Gusto — phase 2, read-only scopes). Set `KAST_ENCRYPTION_KEY` before anyone connects. CSV upload works with no keys.
7. Verify CPA licenses before clicking Verify in Admin → CPA firms.
8. Back up the database: Turso keeps point-in-time backups; for a local install, back up the `data/` folder.
9. Each January update `shared/constants.ts` (IRS limits); each May update the wage table.
