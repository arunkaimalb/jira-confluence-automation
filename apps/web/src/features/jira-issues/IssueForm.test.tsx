import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IssueForm } from './IssueForm.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const errorBody = (code: string, message: string, details: Record<string, unknown> = {}) => ({
  error: { code, message, details, requestId: 'req-1' },
});

function stubFetch(...responses: Response[]) {
  const queue = [...responses];
  const fetchMock = vi.fn<typeof fetch>(() => {
    const next = queue.shift();
    return next ? Promise.resolve(next) : Promise.reject(new TypeError('Failed to fetch'));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <IssueForm />
    </QueryClientProvider>,
  );
}

function fill(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillRequired() {
  fill(/Project key/, 'PROJ');
  fill(/Summary/, 'Fix login');
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Create issue' }));

function requestOf(fetchMock: ReturnType<typeof stubFetch>, index = 0) {
  const [url, init] = fetchMock.mock.calls[index] as [string, RequestInit];
  return {
    url,
    init,
    headers: init.headers as Record<string, string>,
    body: JSON.parse(init.body as string) as Record<string, unknown>,
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('IssueForm', () => {
  it('shows validation errors and sends nothing when required fields are missing', () => {
    const fetchMock = stubFetch();
    renderForm();
    submit();
    expect(screen.getByText(/Project key must be 2 to 20/)).toBeTruthy();
    expect(screen.getByText('Summary is required')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('creates the issue and shows its key as a link to Jira', async () => {
    const fetchMock = stubFetch(
      json(
        {
          issueKey: 'PROJ-9',
          browseUrl: 'https://example.atlassian.net/browse/PROJ-9',
          deduplicated: false,
        },
        201,
      ),
    );
    renderForm();
    fillRequired();
    fill(/Labels/, 'backend, urgent');
    fill(/Description/, 'Steps:\n- open');
    submit();

    const link = await screen.findByRole('link', { name: 'PROJ-9' });
    expect(link.getAttribute('href')).toBe('https://example.atlassian.net/browse/PROJ-9');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(screen.getByText('Issue created')).toBeTruthy();

    const { url, init, headers, body } = requestOf(fetchMock);
    expect(url).toBe('/api/v1/jira-issues');
    expect(init.method).toBe('POST');
    expect(headers['X-Requested-With']).toBe('jca');
    expect(headers['Idempotency-Key']).toMatch(UUID);
    expect(body).toMatchObject({
      projectKey: 'PROJ',
      issueType: 'Task',
      summary: 'Fix login',
      labels: ['backend', 'urgent'],
    });
    expect(body).not.toHaveProperty('priority');
  });

  it('says so when the issue already existed, and can start a fresh issue with a new key', async () => {
    const fetchMock = stubFetch(
      json(
        {
          issueKey: 'PROJ-3',
          browseUrl: 'https://example.atlassian.net/browse/PROJ-3',
          deduplicated: true,
        },
        200,
      ),
      json(
        {
          issueKey: 'PROJ-4',
          browseUrl: 'https://example.atlassian.net/browse/PROJ-4',
          deduplicated: false,
        },
        201,
      ),
    );
    renderForm();
    fillRequired();
    submit();
    await screen.findByText('This issue was already created');

    fireEvent.click(screen.getByRole('button', { name: 'Create another issue' }));
    fillRequired();
    submit();
    await screen.findByRole('link', { name: 'PROJ-4' });
    expect(requestOf(fetchMock, 1).headers['Idempotency-Key']).not.toBe(
      requestOf(fetchMock, 0).headers['Idempotency-Key'],
    );
  });

  it('shows the messages Jira returned when it rejects the request', async () => {
    stubFetch(
      json(
        errorBody('UPSTREAM_REJECTED', 'Jira rejected the request', {
          upstream: { status: 400, errors: { issuetype: 'Specify a valid issue type' } },
        }),
        422,
      ),
    );
    renderForm();
    fillRequired();
    submit();
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Jira rejected the request')).toBeTruthy();
    expect(within(alert).getByText('issuetype: Specify a valid issue type')).toBeTruthy();
  });

  it('shows server-side field errors next to the field', async () => {
    stubFetch(
      json(
        errorBody('VALIDATION_ERROR', 'Request validation failed', {
          fields: [{ path: 'summary', message: 'Summary is at most 255 characters' }],
        }),
        400,
      ),
    );
    renderForm();
    fillRequired();
    submit();
    expect(await screen.findByText('Summary is at most 255 characters')).toBeTruthy();
    expect(screen.getByLabelText(/Summary/).getAttribute('aria-invalid')).toBe('true');
  });

  it('shows the server message when Jira is not configured', async () => {
    stubFetch(
      json(errorBody('UPSTREAM_UNAVAILABLE', 'Jira is not configured on this server'), 503),
    );
    renderForm();
    fillRequired();
    submit();
    expect(await screen.findByText('Jira is not configured on this server')).toBeTruthy();
  });

  it('keeps the form values and reuses the Idempotency-Key when a retry follows a failure', async () => {
    const fetchMock = stubFetch(
      json(errorBody('UPSTREAM_UNAVAILABLE', 'Jira is unavailable'), 502),
      json(
        {
          issueKey: 'PROJ-9',
          browseUrl: 'https://example.atlassian.net/browse/PROJ-9',
          deduplicated: false,
        },
        201,
      ),
    );
    renderForm();
    fillRequired();
    submit();
    await screen.findByText('Jira is unavailable');
    expect(screen.getByLabelText<HTMLInputElement>(/Summary/).value).toBe('Fix login');

    submit();
    await screen.findByRole('link', { name: 'PROJ-9' });
    expect(requestOf(fetchMock, 1).headers['Idempotency-Key']).toBe(
      requestOf(fetchMock, 0).headers['Idempotency-Key'],
    );
  });

  it('disables the button while the request is in flight', async () => {
    let release: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolve) => (release = resolve))),
    );
    renderForm();
    fillRequired();
    submit();
    const button = await screen.findByRole('button', { name: 'Creating…' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    release(
      json(
        {
          issueKey: 'PROJ-9',
          browseUrl: 'https://example.atlassian.net/browse/PROJ-9',
          deduplicated: false,
        },
        201,
      ),
    );
    await waitFor(() => expect(screen.getByRole('link', { name: 'PROJ-9' })).toBeTruthy());
  });
});
