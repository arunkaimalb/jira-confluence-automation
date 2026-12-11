import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './client.js';

function errorBody(code: string, message = 'msg') {
  return JSON.stringify({ error: { code, message, details: { a: 1 }, requestId: 'req-9' } });
}

function stubFetch(response: Response | Error) {
  const fetchMock = vi.fn(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('api client', () => {
  it('returns parsed JSON and sends the CSRF header', async () => {
    const fetchMock = stubFetch(new Response('{"ok":true}', { status: 200 }));
    const result = await createApiClient().get<{ ok: boolean }>('/x');
    expect(result).toEqual({ ok: true });
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>)['X-Requested-With']).toBe('jca');
  });

  it('posts JSON with the CSRF header and any extra headers', async () => {
    const fetchMock = stubFetch(new Response('{"ok":true}', { status: 201 }));
    await createApiClient().post('/x', { a: 1 }, { 'Idempotency-Key': 'k1' });
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"a":1}');
    expect(init.headers).toMatchObject({
      'Content-Type': 'application/json',
      'X-Requested-With': 'jca',
      'Idempotency-Key': 'k1',
    });
  });

  it('exposes the code, details and request id from an error body', async () => {
    stubFetch(new Response(errorBody('VALIDATION_ERROR'), { status: 400 }));
    const error = await createApiClient()
      .get('/x')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
      details: { a: 1 },
      requestId: 'req-9',
    });
  });

  it('calls onUnauthenticated only for UNAUTHENTICATED', async () => {
    const onUnauthenticated = vi.fn();
    const client = createApiClient({ onUnauthenticated });

    for (const code of ['ATLASSIAN_REAUTH_REQUIRED', 'VALIDATION_ERROR', 'FORBIDDEN']) {
      stubFetch(new Response(errorBody(code), { status: 400 }));
      await client.get('/x').catch(() => undefined);
    }
    expect(onUnauthenticated).not.toHaveBeenCalled();

    stubFetch(new Response(errorBody('UNAUTHENTICATED'), { status: 401 }));
    await client.get('/x').catch(() => undefined);
    expect(onUnauthenticated).toHaveBeenCalledTimes(1);
  });

  it('reports NETWORK_ERROR when the server cannot be reached', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    await expect(createApiClient().get('/x')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('reports UNKNOWN_ERROR for a failure that is not in the shared error shape', async () => {
    stubFetch(new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(createApiClient().get('/x')).rejects.toMatchObject({
      code: 'UNKNOWN_ERROR',
      status: 502,
    });
  });
});
