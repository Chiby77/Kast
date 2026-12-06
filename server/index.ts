import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createApp } from './app.js';
import { startJobs } from './jobs.js';
import { ensureSchema } from './db.js';

/** Local / self-hosted server. On Vercel, api/index.ts is used instead. */
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

async function main() {
  await ensureSchema();
  const app = createApp();

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const dist = path.resolve('dist');
    if (!fs.existsSync(dist)) throw new Error('Run `npm run build` before `npm start`.');
    app.use(express.static(dist, { index: false, maxAge: '7d', setHeaders: (res, p) => p.endsWith('.html') && res.setHeader('Cache-Control', 'no-cache') }));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  if (process.env.KAST_DISABLE_JOBS !== 'true') startJobs();
  app.listen(PORT, () => console.log(`KAST running on http://localhost:${PORT} (${isProd ? 'production' : 'development'})`));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
