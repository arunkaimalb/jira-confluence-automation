import { describe, expect, it } from 'vitest';
import { idempotencyKeySchema, issueCreateSchema } from '../src/index.js';

const valid = { projectKey: 'PROJ', issueType: 'Task', summary: 'Fix login' };

describe('issueCreateSchema', () => {
  it('accepts the minimum input and defaults labels to an empty list', () => {
    const parsed = issueCreateSchema.parse(valid);
    expect(parsed.labels).toEqual([]);
    expect(parsed.description).toBeUndefined();
  });

  it('trims text fields', () => {
    const parsed = issueCreateSchema.parse({ ...valid, summary: '  Fix login  ' });
    expect(parsed.summary).toBe('Fix login');
  });

  it.each([
    ['missing summary', { ...valid, summary: '   ' }],
    ['summary over 255 characters', { ...valid, summary: 'x'.repeat(256) }],
    ['description over 32,000 characters', { ...valid, description: 'x'.repeat(32_001) }],
    ['project key with a hyphen', { ...valid, projectKey: 'PR-OJ' }],
    ['one-character project key', { ...valid, projectKey: 'P' }],
    ['label with a space', { ...valid, labels: ['two words'] }],
    ['label using the reserved prefix', { ...valid, labels: ['JCA-abc'] }],
    ['more than 20 labels', { ...valid, labels: Array.from({ length: 21 }, (_, i) => `l${i}`) }],
    ['parent that is not an issue key', { ...valid, parentKey: 'PROJ' }],
    ['unknown field', { ...valid, status: 'Done' }],
  ])('rejects %s', (_name, input) => {
    expect(issueCreateSchema.safeParse(input).success).toBe(false);
  });

  it('accepts the boundary values', () => {
    const result = issueCreateSchema.safeParse({
      ...valid,
      summary: 'x'.repeat(255),
      description: 'x'.repeat(32_000),
      labels: ['a'.repeat(255)],
      parentKey: 'PROJ-12',
    });
    expect(result.success).toBe(true);
  });
});

describe('idempotencyKeySchema', () => {
  it('accepts a UUID and rejects other values', () => {
    expect(idempotencyKeySchema.safeParse('3f2c1c9e-5b0e-4a76-9d7e-0c6f2f4a8b11').success).toBe(
      true,
    );
    expect(idempotencyKeySchema.safeParse('not-a-uuid').success).toBe(false);
  });
});
