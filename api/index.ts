/**
 * Vercel serverless entry. vercel.json rewrites every /api/* request here;
 * the static front end (Vite build in dist/) is served by Vercel's CDN.
 */
import { createApp } from '../server/app.js';

export default createApp();
