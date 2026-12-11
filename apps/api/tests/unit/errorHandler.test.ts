import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ERROR_CODES, errorResponseSchema } from '@jca/shared';
import { AppError, STATUS_BY_CODE } from '../../src/errors.js';
import { createLogger } from '../../src/logger.js';
import { errorHandler, notFoundHandler, requestId } from '../../src/middleware/http.js';

function buildApp(route: express.RequestHandler) {
  const app = express();
  app.use(requestId);
  app.get('/test', route);
  app.use(notFoundHandler);
  app.use(errorHandler(createLogger('silent')));
  return app;
}

describe('errorHandler', () => {
  it('maps an unexpected exception to INTERNAL_ERROR 500 without leaking the message', async () => {
    const app = buildApp(() => {
      throw new Error('secret-internal-detail');
    });
    const res = await request(app).get('/test');
    expect(res.status).toBe(500);
    expect(errorResponseSchema.parse(res.body).error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('secret-internal-detail');
  });

  it('turns a thrown AppError into its code, status and details', async () => {
    const app = buildApp(() => {
      throw new AppError('CONFLICT', 'Already exists', { field: 'title' });
    });
    const res = await request(app).get('/test');
    expect(res.status).toBe(409);
    const { error } = errorResponseSchema.parse(res.body);
    expect(error.code).toBe('CONFLICT');
    expect(error.details).toEqual({ field: 'title' });
  });

  it('handles errors thrown from async handlers', async () => {
    const app = buildApp(async () => {
      await Promise.resolve();
      throw new AppError('FORBIDDEN', 'No access');
    });
    const res = await request(app).get('/test');
    expect(res.status).toBe(403);
  });
});

describe('STATUS_BY_CODE', () => {
  it('has a status for every shared error code', () => {
    expect(Object.keys(STATUS_BY_CODE).sort()).toEqual([...ERROR_CODES].sort());
  });
});
