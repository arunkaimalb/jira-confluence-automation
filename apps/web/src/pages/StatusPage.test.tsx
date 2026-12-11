import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatusPage } from './StatusPage.js';

function mockFetch(handlers: Record<string, () => Response | Promise<Response>>) {
  vi.stubGlobal(
    'fetch',
    vi.fn((path: string) => {
      const handler = handlers[path];
      if (!handler) throw new Error(`unexpected request ${path}`);
      return Promise.resolve(handler());
    }),
  );
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <StatusPage />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('StatusPage', () => {
  it('shows both checks as operational when the API answers 200', async () => {
    mockFetch({
      '/healthz': () => new Response('{"status":"ok"}', { status: 200 }),
      '/readyz': () => new Response('{"status":"ok"}', { status: 200 }),
    });
    renderPage();
    await waitFor(() => expect(screen.getAllByText('Operational')).toHaveLength(2));
  });

  it('shows the database as unavailable when /readyz returns 503', async () => {
    mockFetch({
      '/healthz': () => new Response('{"status":"ok"}', { status: 200 }),
      '/readyz': () => new Response('{"status":"unavailable"}', { status: 503 }),
    });
    renderPage();
    await waitFor(() => expect(screen.getByText('Unavailable')).toBeTruthy());
    expect(screen.getByText('Operational')).toBeTruthy();
    expect(screen.getByText(/HTTP 503/)).toBeTruthy();
  });

  it('shows the database as unknown, not unavailable, when the API itself is down', async () => {
    mockFetch({
      '/healthz': () => new Response('', { status: 502 }),
      '/readyz': () => new Response('', { status: 502 }),
    });
    renderPage();
    await waitFor(() => expect(screen.getByText('Unknown')).toBeTruthy());
    expect(screen.getAllByText('Unavailable')).toHaveLength(1);
    expect(screen.getByText('Not checked: the API is not answering.')).toBeTruthy();
  });

  it('shows the API as unreachable and the database as unknown when nothing can be contacted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    renderPage();
    await waitFor(() => expect(screen.getByText('Unreachable')).toBeTruthy());
    expect(screen.getByText('Unknown')).toBeTruthy();
  });
});
