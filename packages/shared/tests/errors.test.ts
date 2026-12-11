import { describe, expect, it } from 'vitest';
import { errorResponseSchema } from '../src/index.js';

describe('errorResponseSchema', () => {
  it('accepts a well-formed error body and defaults details to an empty object', () => {
    const parsed = errorResponseSchema.parse({
      error: { code: 'NOT_FOUND', message: 'Not found', requestId: 'abc' },
    });
    expect(parsed.error.details).toEqual({});
  });

  it('rejects a body without a code', () => {
    const result = errorResponseSchema.safeParse({ error: { message: 'x', requestId: 'abc' } });
    expect(result.success).toBe(false);
  });

  it('rejects an unknown code', () => {
    const result = errorResponseSchema.safeParse({
      error: { code: 'SOMETHING_ELSE', message: 'x', requestId: 'abc' },
    });
    expect(result.success).toBe(false);
  });
});
