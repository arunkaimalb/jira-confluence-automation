import { z } from 'zod';

// Error codes from specification §4.6. The frontend acts on `code`, not on the HTTP status.
export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'ATLASSIAN_SITE_ACCESS_DENIED',
  'ATLASSIAN_REAUTH_REQUIRED',
  'UPSTREAM_REJECTED',
  'UPSTREAM_RATE_LIMITED',
  'UPSTREAM_UNAVAILABLE',
  'UPSTREAM_TIMEOUT',
  'UPSTREAM_INVALID_RESPONSE',
  'REPORT_TOO_LONG',
  'EXPORT_TOO_LARGE',
  'RUN_TIMED_OUT',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const errorResponseSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string().min(1),
    details: z.record(z.string(), z.unknown()).default({}),
    requestId: z.string().min(1),
  }),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
