import express from 'express';

/**
 * Express 4 does not catch rejected promises from async handlers.
 * This router wraps every handler/middleware so a thrown error (or a failed
 * database call) reaches the error middleware instead of hanging the request.
 */
export function asyncRouter() {
  const router = express.Router();
  const wrap = (fn: any) =>
    typeof fn === 'function' && fn.length < 4
      ? function (this: unknown, req: express.Request, res: express.Response, next: express.NextFunction) {
          try {
            const r = fn.call(this, req, res, next);
            if (r && typeof r.then === 'function') r.catch(next);
          } catch (e) {
            next(e);
          }
        }
      : fn;
  for (const m of ['get', 'post', 'put', 'patch', 'delete', 'use', 'all'] as const) {
    const orig = (router as any)[m].bind(router);
    (router as any)[m] = (...args: any[]) => orig(...args.map((a) => (Array.isArray(a) ? a.map(wrap) : wrap(a))));
  }
  return router;
}
