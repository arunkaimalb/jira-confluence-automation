import { describe, expect, it, vi } from 'vitest';
import { createJiraClient, type JiraCreateIssueRequest } from '../../src/clients/jiraClient.js';
import { AppError } from '../../src/errors.js';

const BASE = 'https://example.atlassian.net';
const TOKEN = 'super-secret-token';

const request: JiraCreateIssueRequest = {
  projectKey: 'PROJ',
  issueType: 'Task',
  summary: 'Fix login',
  labels: ['a'],
};

function client(fetchImpl: typeof fetch, timeoutMs?: number) {
  return createJiraClient({
    baseUrl: BASE,
    email: 'me@example.com',
    apiToken: TOKEN,
    fetchImpl,
    ...(timeoutMs !== undefined && { timeoutMs }),
  });
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

function fetchReturning(response: Response | Error) {
  return vi.fn<typeof fetch>(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
}

async function failure(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    return error as AppError;
  }
  throw new Error('expected the call to fail');
}

describe('jiraClient.createIssue', () => {
  it('posts the issue with Basic auth and returns the key', async () => {
    const fetchImpl = fetchReturning(json({ id: '1', key: 'PROJ-7' }, 201));
    const result = await client(fetchImpl).createIssue({
      ...request,
      description: { type: 'doc' },
      priority: 'High',
      assigneeAccountId: 'abc123',
      parentKey: 'PROJ-1',
    });

    expect(result).toEqual({ key: 'PROJ-7' });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/rest/api/3/issue`);
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers['Authorization']).toBe(
      `Basic ${Buffer.from(`me@example.com:${TOKEN}`).toString('base64')}`,
    );
    expect(JSON.parse(init.body as string)).toEqual({
      fields: {
        project: { key: 'PROJ' },
        issuetype: { name: 'Task' },
        summary: 'Fix login',
        labels: ['a'],
        description: { type: 'doc' },
        priority: { name: 'High' },
        assignee: { accountId: 'abc123' },
        parent: { key: 'PROJ-1' },
      },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('sends numeric issue type and priority as ids and omits unset optional fields', async () => {
    const fetchImpl = fetchReturning(json({ key: 'PROJ-8' }));
    await client(fetchImpl).createIssue({ ...request, issueType: '10001', priority: '3' });
    const init = (fetchImpl.mock.calls[0] as [string, RequestInit])[1];
    const { fields } = JSON.parse(init.body as string) as { fields: Record<string, unknown> };
    expect(fields['issuetype']).toEqual({ id: '10001' });
    expect(fields['priority']).toEqual({ id: '3' });
    expect(fields).not.toHaveProperty('description');
    expect(fields).not.toHaveProperty('assignee');
    expect(fields).not.toHaveProperty('parent');
  });

  it('maps a Jira 400 to UPSTREAM_REJECTED with Jira messages', async () => {
    const error = await failure(
      client(
        fetchReturning(
          json({ errorMessages: ['bad'], errors: { summary: 'Summary is required' } }, 400),
        ),
      ).createIssue(request),
    );
    expect(error.code).toBe('UPSTREAM_REJECTED');
    expect(error.status).toBe(422);
    expect(error.details).toEqual({
      upstream: {
        status: 400,
        errorMessages: ['bad'],
        errors: { summary: 'Summary is required' },
      },
    });
  });

  it.each([403, 404])('maps a Jira %i to UPSTREAM_REJECTED', async (status) => {
    const error = await failure(
      client(fetchReturning(json({ errorMessages: ['nope'] }, status))).createIssue(request),
    );
    expect(error.code).toBe('UPSTREAM_REJECTED');
  });

  it('maps a Jira 401 to ATLASSIAN_REAUTH_REQUIRED', async () => {
    const error = await failure(client(fetchReturning(json({}, 401))).createIssue(request));
    expect(error.code).toBe('ATLASSIAN_REAUTH_REQUIRED');
    expect(error.status).toBe(424);
  });

  it('maps a Jira 429 to UPSTREAM_RATE_LIMITED with retryAfterSeconds', async () => {
    const error = await failure(
      client(fetchReturning(json({}, 429, { 'Retry-After': '30' }))).createIssue(request),
    );
    expect(error.code).toBe('UPSTREAM_RATE_LIMITED');
    expect(error.details['retryAfterSeconds']).toBe(30);
  });

  it.each([500, 502, 503])('maps a Jira %i to UPSTREAM_UNAVAILABLE', async (status) => {
    const error = await failure(client(fetchReturning(json({}, status))).createIssue(request));
    expect(error.code).toBe('UPSTREAM_UNAVAILABLE');
  });

  it('maps a network failure to UPSTREAM_UNAVAILABLE', async () => {
    const error = await failure(
      client(fetchReturning(new TypeError('fetch failed'))).createIssue(request),
    );
    expect(error.code).toBe('UPSTREAM_UNAVAILABLE');
  });

  it('maps a timeout to UPSTREAM_TIMEOUT', async () => {
    const timeout = new DOMException('The operation timed out', 'TimeoutError');
    const error = await failure(client(fetchReturning(timeout)).createIssue(request));
    expect(error.code).toBe('UPSTREAM_TIMEOUT');
  });

  it('maps an unparseable or unexpected success body to UPSTREAM_INVALID_RESPONSE', async () => {
    for (const response of [
      new Response('<html>oops</html>', { status: 200 }),
      json({ id: '1' }),
    ]) {
      const error = await failure(client(fetchReturning(response)).createIssue(request));
      expect(error.code).toBe('UPSTREAM_INVALID_RESPONSE');
    }
  });

  it('never leaks the API token in errors', async () => {
    const error = await failure(client(fetchReturning(json({}, 401))).createIssue(request));
    expect(JSON.stringify({ message: error.message, details: error.details })).not.toContain(TOKEN);
  });
});

describe('jiraClient.findIssueKeyByLabel', () => {
  const label = 'jca-3f2c1c9e-5b0e-4a76-9d7e-0c6f2f4a8b11';

  it('searches by label and returns the first key', async () => {
    const fetchImpl = fetchReturning(json({ issues: [{ key: 'PROJ-5' }] }));
    expect(await client(fetchImpl).findIssueKeyByLabel(label)).toBe('PROJ-5');
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/rest/api/3/search/jql`);
    expect(JSON.parse(init.body as string)).toMatchObject({ jql: `labels = "${label}"` });
  });

  it('returns undefined when nothing matches', async () => {
    expect(await client(fetchReturning(json({ issues: [] }))).findIssueKeyByLabel(label)).toBe(
      undefined,
    );
  });

  it('refuses a label that could alter the query', async () => {
    const fetchImpl = fetchReturning(json({ issues: [] }));
    const error = await failure(client(fetchImpl).findIssueKeyByLabel('x" OR project = "Y'));
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
