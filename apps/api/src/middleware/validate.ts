import type { z } from 'zod';
import { AppError } from '../errors.js';

// Parses untrusted input at the API boundary. Failures become VALIDATION_ERROR with one
// `{path, message}` entry per problem (specification §4.6).
export function validate<T>(schema: z.ZodType<T>, data: unknown, pathPrefix?: string): T {
  const result = schema.safeParse(data);
  if (result.success) return result.data;

  const fields = result.error.issues.map((issue) => ({
    path: [pathPrefix, ...issue.path].filter((part) => part !== undefined).join('.'),
    message: issue.message,
  }));
  throw new AppError('VALIDATION_ERROR', 'Request validation failed', { fields });
}
