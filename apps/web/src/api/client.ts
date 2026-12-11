import { errorResponseSchema, type ErrorCode } from '@jca/shared';

export type ClientErrorCode = ErrorCode | 'NETWORK_ERROR' | 'UNKNOWN_ERROR';

export class ApiError extends Error {
  constructor(
    readonly code: ClientErrorCode,
    message: string,
    readonly status: number,
    readonly details: Record<string, unknown> = {},
    readonly requestId?: string,
  ) {
    super(message);
  }
}

export interface ApiClientOptions {
  onUnauthenticated?: () => void;
}

// Callers decide what to do from `error.code`. Only UNAUTHENTICATED ends the session; for example
// ATLASSIAN_REAUTH_REQUIRED must show a reconnect prompt and keep the user signed in (spec FR-1.5, §4.6).
export function createApiClient({ onUnauthenticated }: ApiClientOptions = {}) {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    let response: Response;
    try {
      response = await fetch(path, {
        ...init,
        headers: { Accept: 'application/json', 'X-Requested-With': 'jca', ...init.headers },
      });
    } catch {
      throw new ApiError('NETWORK_ERROR', 'Could not reach the server', 0);
    }

    if (response.ok) {
      return (response.status === 204 ? undefined : await response.json()) as T;
    }

    const parsed = errorResponseSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) {
      throw new ApiError(
        'UNKNOWN_ERROR',
        `Request failed with status ${response.status}`,
        response.status,
      );
    }
    const { code, message, details, requestId } = parsed.data.error;
    if (code === 'UNAUTHENTICATED') onUnauthenticated?.();
    throw new ApiError(code, message, response.status, details, requestId);
  }

  return {
    request,
    get: <T>(path: string) => request<T>(path),
    post: <T>(path: string, body: unknown, headers: Record<string, string> = {}) =>
      request<T>(path, {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', ...headers },
      }),
  };
}
