import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorResponseSchema, issueCreateResultSchema } from '@jca/shared';
import { createApp } from '../../src/app.js';
import type { JiraClient } from '../../src/clients/jiraClient.js';
import { loadConfig } from '../../src/config/index.js';
import { createPool } from '../../src/db/index.js';
import { AppError } from '../../src/errors.js';
import { createLogger } from '../../src/logger.js';

const KEY = '3f2c1c9e-5b0e-4a76-9d7e-0c6f2f4a8b11';
const logger = createLogger('silent');
const config = loadConfig({ DATABASE_URL: 'postgres://localhost:1/none', LOG_LEVEL: 'silent' });
// These routes never query the database, and pools connect lazily.
const pool = createPool(config.DATABASE_URL, logger);

const client = {
  createIssue: vi.fn<JiraClient['createIssue']>(),
  findIssueKeyByLabel: vi.fn<JiraClient['findIssueKeyByLabel']>(),
};
const jira = { client, baseUrl: 'https://example.atlassian.net' };

const body = { projectKey: 'PROJ', issueType: 'Task', summary: 'Fix login' };

function post(
  app: ReturnType<typeof createApp>,
  payload: unknown = body,
  key: string | null = KEY,
) {
  const req = request(app).post('/api/v1/jira-issues').set('X-Requested-With', 'jca');
  if (key !== null) req.set('Idempotency-Key', key);
  return req.send(payload as object);
}

const app = () => createApp({ config, pool, logger, jira });

beforeEach(() => {
  client.createIssue.mockReset().mockResolvedValue({ key: 'PROJ-9' });
  client.findIssueKeyByLabel.mockReset().mockResolvedValue(undefined);
});

afterAll(async () => {
  await pool.end();
});

describe('POST /api/v1/jira-issues', () => {
  it('creates an issue and returns 201 with the key and browse URL', async () => {
    const res = await post(app());
    expect(res.status).toBe(201);
    expect(issueCreateResultSchema.parse(res.body)).toEqual({
      issueKey: 'PROJ-9',
      browseUrl: 'https://example.atlassian.net/browse/PROJ-9',
      deduplicated: false,
    });
    expect(client.createIssue).toHaveBeenCalledTimes(1);
  });

  it('converts a plain-text description to ADF', async () => {
    await post(app(), { ...body, description: 'Hello\n\n- one\n- two' });
    const description = client.createIssue.mock.calls[0]?.[0].description as { content: unknown[] };
    expect(description.content).toHaveLength(2);
  });

  it('returns 200 and the earlier issue for a repeated Idempotency-Key', async () => {
    client.findIssueKeyByLabel.mockResolvedValue('PROJ-3');
    const res = await post(app());
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ issueKey: 'PROJ-3', deduplicated: true });
    expect(client.createIssue).not.toHaveBeenCalled();
  });

  it('rejects a missing or malformed Idempotency-Key', async () => {
    for (const key of [null, 'not-a-uuid']) {
      const res = await post(app(), body, key);
      expect(res.status).toBe(400);
      const { error } = errorResponseSchema.parse(res.body);
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.details['fields']).toEqual([
        { path: 'Idempotency-Key', message: expect.any(String) as string },
      ]);
    }
    expect(client.createIssue).not.toHaveBeenCalled();
  });

  it('lists every invalid field in details.fields', async () => {
    const res = await post(app(), { projectKey: 'P', issueType: '', summary: '' });
    expect(res.status).toBe(400);
    const fields = (res.body as { error: { details: { fields: { path: string }[] } } }).error
      .details.fields;
    expect(fields.map((f) => f.path).sort()).toEqual(['issueType', 'projectKey', 'summary']);
  });

  it('rejects unknown fields and reserved labels', async () => {
    expect((await post(app(), { ...body, status: 'Done' })).status).toBe(400);
    expect((await post(app(), { ...body, labels: ['jca-abc'] })).status).toBe(400);
  });

  it('rejects a body that is not JSON', async () => {
    const res = await request(app())
      .post('/api/v1/jira-issues')
      .set('X-Requested-With', 'jca')
      .set('Idempotency-Key', KEY)
      .set('Content-Type', 'text/plain')
      .send('summary=hi');
    expect(res.status).toBe(400);
    expect(errorResponseSchema.parse(res.body).error.code).toBe('VALIDATION_ERROR');
  });

  it('requires the X-Requested-With header', async () => {
    const res = await request(app())
      .post('/api/v1/jira-issues')
      .set('Idempotency-Key', KEY)
      .send(body);
    expect(res.status).toBe(403);
    expect(errorResponseSchema.parse(res.body).error.code).toBe('FORBIDDEN');
    expect(client.createIssue).not.toHaveBeenCalled();
  });

  it('passes Jira rejections through as UPSTREAM_REJECTED 422 with Jira messages', async () => {
    client.createIssue.mockRejectedValue(
      new AppError('UPSTREAM_REJECTED', 'Jira rejected the request', {
        upstream: { status: 400, errors: { summary: 'Summary is required' } },
      }),
    );
    const res = await post(app());
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({
      error: {
        code: 'UPSTREAM_REJECTED',
        details: { upstream: { errors: { summary: 'Summary is required' } } },
      },
    });
  });

  it('maps rejected credentials to ATLASSIAN_REAUTH_REQUIRED 424', async () => {
    client.findIssueKeyByLabel.mockRejectedValue(
      new AppError('ATLASSIAN_REAUTH_REQUIRED', 'Jira rejected the configured credentials'),
    );
    const res = await post(app());
    expect(res.status).toBe(424);
    expect(client.createIssue).not.toHaveBeenCalled();
  });

  it('answers 503 when Jira is not configured', async () => {
    const res = await post(createApp({ config, pool, logger }));
    expect(res.status).toBe(503);
    expect(errorResponseSchema.parse(res.body).error.code).toBe('UPSTREAM_UNAVAILABLE');
  });

  it('never reports success for a failed creation', async () => {
    client.createIssue.mockRejectedValue(new Error('boom'));
    const res = await post(app());
    expect(res.status).toBe(500);
    expect(res.body).not.toHaveProperty('issueKey');
  });
});
