import { z } from 'zod';
import { AppError } from '../errors.js';

export interface JiraCreateIssueRequest {
  projectKey: string;
  issueType: string;
  summary: string;
  description?: object | undefined;
  labels: string[];
  priority?: string | undefined;
  assigneeAccountId?: string | undefined;
  parentKey?: string | undefined;
}

export interface JiraClient {
  createIssue(request: JiraCreateIssueRequest): Promise<{ key: string }>;
  findIssueKeyByLabel(label: string): Promise<string | undefined>;
}

export interface JiraClientOptions {
  baseUrl: string;
  email: string;
  apiToken: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const createResponseSchema = z.object({ key: z.string().min(1) });
const searchResponseSchema = z.object({ issues: z.array(z.object({ key: z.string().min(1) })) });
const jiraErrorSchema = z.object({
  errorMessages: z.array(z.string()).optional(),
  errors: z.record(z.string(), z.string()).optional(),
});

const idOrName = (value: string) => (/^\d+$/.test(value) ? { id: value } : { name: value });
const clip = (value: string) => value.slice(0, 500);

function jiraMessages(body: unknown) {
  const parsed = jiraErrorSchema.safeParse(body);
  if (!parsed.success) return {};
  const { errorMessages, errors } = parsed.data;
  return {
    ...(errorMessages && { errorMessages: errorMessages.slice(0, 20).map(clip) }),
    ...(errors && {
      errors: Object.fromEntries(
        Object.entries(errors)
          .slice(0, 20)
          .map(([field, message]) => [field, clip(message)]),
      ),
    }),
  };
}

// Maps a Jira HTTP failure to the error codes in specification §4.6.
function upstreamError(status: number, body: unknown, retryAfter: string | null): AppError {
  if (status === 401) {
    return new AppError('ATLASSIAN_REAUTH_REQUIRED', 'Jira rejected the configured credentials', {
      upstream: { status },
    });
  }
  if (status === 429) {
    const seconds = Number(retryAfter);
    return new AppError('UPSTREAM_RATE_LIMITED', 'Jira rate limit reached; try again shortly', {
      ...(retryAfter !== null && Number.isFinite(seconds) && { retryAfterSeconds: seconds }),
      upstream: { status },
    });
  }
  if (status >= 500) {
    return new AppError('UPSTREAM_UNAVAILABLE', 'Jira is unavailable', { upstream: { status } });
  }
  return new AppError('UPSTREAM_REJECTED', 'Jira rejected the request', {
    upstream: { status, ...jiraMessages(body) },
  });
}

export function createJiraClient(options: JiraClientOptions): JiraClient {
  const { baseUrl, email, apiToken, fetchImpl = fetch, timeoutMs = 30_000 } = options;
  const authorization = `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`;

  async function post<T>(path: string, payload: unknown, schema: z.ZodType<T>): Promise<T> {
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method: 'POST',
        headers: {
          Authorization: authorization,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const isTimeout =
        error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name);
      throw isTimeout
        ? new AppError('UPSTREAM_TIMEOUT', 'Jira did not respond in time')
        : new AppError('UPSTREAM_UNAVAILABLE', 'Could not reach Jira');
    }

    const raw = await response.text().catch(() => '');
    let body: unknown;
    try {
      body = raw ? JSON.parse(raw) : undefined;
    } catch {
      body = undefined;
    }

    if (!response.ok) {
      throw upstreamError(response.status, body, response.headers.get('retry-after'));
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('UPSTREAM_INVALID_RESPONSE', 'Jira returned an unexpected response');
    }
    return parsed.data;
  }

  return {
    async createIssue(request) {
      const fields = {
        project: { key: request.projectKey },
        issuetype: idOrName(request.issueType),
        summary: request.summary,
        labels: request.labels,
        ...(request.description && { description: request.description }),
        ...(request.priority && { priority: idOrName(request.priority) }),
        ...(request.assigneeAccountId && { assignee: { accountId: request.assigneeAccountId } }),
        ...(request.parentKey && { parent: { key: request.parentKey } }),
      };
      return post('/rest/api/3/issue', { fields }, createResponseSchema);
    },

    async findIssueKeyByLabel(label) {
      // The label is built from a validated UUID; refuse anything else so it can never alter the query.
      if (!/^[A-Za-z0-9-]+$/.test(label)) {
        throw new AppError('VALIDATION_ERROR', 'Invalid label for duplicate lookup');
      }
      const result = await post(
        '/rest/api/3/search/jql',
        { jql: `labels = "${label}"`, fields: ['summary'], maxResults: 1 },
        searchResponseSchema,
      );
      return result.issues[0]?.key;
    },
  };
}
