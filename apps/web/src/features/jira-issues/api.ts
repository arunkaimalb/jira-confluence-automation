import { issueCreateResultSchema, type IssueCreateResult } from '@jca/shared';
import { apiClient } from '../../api/apiClient.js';

export async function createIssue(
  input: unknown,
  idempotencyKey: string,
): Promise<IssueCreateResult> {
  const response = await apiClient.post<unknown>('/api/v1/jira-issues', input, {
    'Idempotency-Key': idempotencyKey,
  });
  return issueCreateResultSchema.parse(response);
}
