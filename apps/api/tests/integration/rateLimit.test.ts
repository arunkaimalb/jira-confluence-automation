import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { errorResponseSchema } from '@jca/shared';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/index.js';
import { createPool } from '../../src/db/index.js';
import { createLogger } from '../../src/logger.js';

const logger = createLogger('silent');
const config = loadConfig({
  DATABASE_URL: 'postgres://localhost:1/none',
  LOG_LEVEL: 'silent',
});
// Pools connect lazily and these routes never query, so no database is needed here.
const pool = createPool(config.DATABASE_URL, logger);

afterAll(async () => {
  await pool.end();
});

describe('rate limiting', () => {
  it('returns 429 RATE_LIMITED in the shared error shape once the limit is exceeded', async () => {
    const app = createApp({ config, pool, logger, rateLimit: { limit: 3 } });
    for (let i = 0; i < 3; i += 1) {
      expect((await request(app).get('/nope')).status).toBe(404);
    }
    const res = await request(app).get('/nope');
    expect(res.status).toBe(429);
    expect(errorResponseSchema.parse(res.body).error.code).toBe('RATE_LIMITED');
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('never throttles the health probes', async () => {
    const app = createApp({ config, pool, logger, rateLimit: { limit: 2 } });
    for (let i = 0; i < 10; i += 1) {
      expect((await request(app).get('/healthz')).status).toBe(200);
    }
  });
});
