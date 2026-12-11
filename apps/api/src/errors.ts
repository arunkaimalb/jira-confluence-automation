import type { ErrorCode } from '@jca/shared';

// HTTP status for each error code, from specification §4.6.
export const STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  ATLASSIAN_SITE_ACCESS_DENIED: 403,
  ATLASSIAN_REAUTH_REQUIRED: 424,
  UPSTREAM_REJECTED: 422,
  UPSTREAM_RATE_LIMITED: 503,
  UPSTREAM_UNAVAILABLE: 502,
  UPSTREAM_TIMEOUT: 504,
  UPSTREAM_INVALID_RESPONSE: 502,
  REPORT_TOO_LONG: 422,
  EXPORT_TOO_LARGE: 422,
  RUN_TIMED_OUT: 500,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details: Record<string, unknown> = {},
    status: number = STATUS_BY_CODE[code],
  ) {
    super(message);
    this.status = status;
  }
}
