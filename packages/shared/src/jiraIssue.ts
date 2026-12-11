import { z } from 'zod';

// Labels starting with this prefix are added by the app to detect duplicate creations (spec §4.4),
// so users may not supply them.
export const JCA_LABEL_PREFIX = 'jca-';

const labelSchema = z
  .string()
  .min(1)
  .max(255)
  .regex(/^\S+$/, 'Labels must not contain spaces')
  .refine((label) => !label.toLowerCase().startsWith(JCA_LABEL_PREFIX), {
    message: `The "${JCA_LABEL_PREFIX}" label prefix is reserved`,
  });

// Request body for creating a Jira issue (specification FR-2.1).
export const issueCreateSchema = z.strictObject({
  projectKey: z
    .string()
    .trim()
    .regex(
      /^[A-Za-z][A-Za-z0-9_]{1,19}$/,
      'Project key must be 2 to 20 letters, digits or underscores',
    ),
  issueType: z.string().trim().min(1, 'Issue type is required').max(60),
  summary: z
    .string()
    .trim()
    .min(1, 'Summary is required')
    .max(255, 'Summary is at most 255 characters'),
  description: z.string().max(32_000, 'Description is at most 32,000 characters').optional(),
  labels: z.array(labelSchema).max(20, 'At most 20 labels').default([]),
  priority: z.string().trim().min(1).max(60).optional(),
  assigneeAccountId: z.string().trim().min(1).max(128).optional(),
  parentKey: z
    .string()
    .trim()
    .regex(/^[A-Za-z][A-Za-z0-9_]+-\d+$/, 'Parent must be an issue key such as PROJ-12')
    .optional(),
});
export type IssueCreateInput = z.input<typeof issueCreateSchema>;
export type IssueCreate = z.output<typeof issueCreateSchema>;

export const idempotencyKeySchema = z.uuid('Idempotency-Key must be a UUID');

export const issueCreateResultSchema = z.object({
  issueKey: z.string().min(1),
  browseUrl: z.url(),
  // True when an issue created by an earlier request with the same Idempotency-Key was returned.
  deduplicated: z.boolean(),
});
export type IssueCreateResult = z.infer<typeof issueCreateResultSchema>;
