import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { errorResponseSchema } from '@jca/shared';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/index.js';
import { createPool, type Pool } from '../../src/db/index.js';
import { createLogger } from '../../src/logger.js';

const databaseUrl = process.env['TEST_DATABASE_URL'] ?? 'postgres://localhost:5432/jca_test';
const config = loadConfig({
  DATABASE_URL: databaseUrl,
  CORS_ALLOWED_ORIGINS: 'http://allowed.test',
  LOG_LEVEL: 'silent',
});
const logger = createLogger('silent');

let livePool: Pool;
let deadPool: Pool;

beforeAll(() => {
  livePool = createPool(databaseUrl, logger);
  // Nothing listens on port 1, so every query fails like an unreachable database.
  deadPool = createPool('postgres://localhost:1/none', logger);
});

afterAll(async () => {
  await Promise.all([livePool.end(), deadPool.end()]);
});

describe('GET /healthz', () => {
  it('returns 200 and does not need the database', async () => {
    const app = createApp({ config, pool: deadPool, logger });
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('GET /readyz', () => {
  it('returns 200 when the database is reachable', async () => {
    const app = createApp({ config, pool: livePool, logger });
    const res = await request(app).get('/readyz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', checks: { database: 'up' } });
  });

  it('returns 503 when the database is unreachable', async () => {
    const app = createApp({ config, pool: deadPool, logger });
    const res = await request(app).get('/readyz');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'unavailable', checks: { database: 'down' } });
  });
});

describe('request id', () => {
  const app = () => createApp({ config, pool: livePool, logger });

  it('generates an id when none is sent', async () => {
    const res = await request(app()).get('/healthz');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('keeps a valid incoming id', async () => {
    const res = await request(app()).get('/healthz').set('X-Request-Id', 'abc-123');
    expect(res.headers['x-request-id']).toBe('abc-123');
  });

  it('replaces an invalid incoming id', async () => {
    const res = await request(app()).get('/healthz').set('X-Request-Id', 'bad id with spaces');
    expect(res.headers['x-request-id']).not.toBe('bad id with spaces');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('error responses', () => {
  const app = () => createApp({ config, pool: livePool, logger });

  it('returns the shared error shape with the request id for unknown routes', async () => {
    const res = await request(app()).get('/nope').set('X-Request-Id', 'req-1');
    expect(res.status).toBe(404);
    const body = errorResponseSchema.parse(res.body);
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.requestId).toBe('req-1');
  });

  it('returns VALIDATION_ERROR for malformed JSON', async () => {
    const res = await request(app())
      .post('/healthz')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect(errorResponseSchema.parse(res.body).error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 413 for bodies over 1 MB', async () => {
    const res = await request(app())
      .post('/healthz')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ data: 'x'.repeat(1_100_000) }));
    expect(res.status).toBe(413);
    expect(errorResponseSchema.parse(res.body).error.code).toBe('VALIDATION_ERROR');
  });
});

describe('CORS and security headers', () => {
  const app = () => createApp({ config, pool: livePool, logger });

  it('allows a configured origin', async () => {
    const res = await request(app()).get('/healthz').set('Origin', 'http://allowed.test');
    expect(res.headers['access-control-allow-origin']).toBe('http://allowed.test');
  });

  it('does not grant CORS access to other origins', async () => {
    const res = await request(app()).get('/healthz').set('Origin', 'http://evil.test');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('sets helmet headers and hides the framework', async () => {
    const res = await request(app()).get('/healthz');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
