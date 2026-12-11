import { Router } from 'express';
import type { Pool } from '../db/index.js';
import { isDatabaseReachable } from '../services/healthService.js';

export function createHealthRouter(pool: Pool): Router {
  const router = Router();

  // Liveness: the process is up. Does not touch the database.
  router.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Readiness: the process can serve traffic, which requires a reachable database.
  router.get('/readyz', async (_req, res) => {
    const isDatabaseUp = await isDatabaseReachable(pool);
    res.status(isDatabaseUp ? 200 : 503).json({
      status: isDatabaseUp ? 'ok' : 'unavailable',
      checks: { database: isDatabaseUp ? 'up' : 'down' },
    });
  });

  return router;
}
