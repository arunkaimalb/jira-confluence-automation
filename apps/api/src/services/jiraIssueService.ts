import { JCA_LABEL_PREFIX, type IssueCreate, type IssueCreateResult } from '@jca/shared';
import type { JiraClient } from '../clients/jiraClient.js';
import { AppError } from '../errors.js';
import { plainTextToAdf } from './adf.js';

export interface JiraIssueService {
  create(input: IssueCreate, idempotencyKey: string): Promise<IssueCreateResult>;
}

export interface JiraConnection {
  client: JiraClient;
  baseUrl: string;
}

// Creating the same issue twice must not happen when a request is retried (specification §4.4).
// Each request's Idempotency-Key becomes a label on the issue; before creating, Jira is searched for
// that label. Jira's search index can lag by a few seconds, so a retry sent immediately after a
// success may still create a duplicate.
export function createJiraIssueService(jira: JiraConnection | undefined): JiraIssueService {
  return {
    async create(input, idempotencyKey) {
      if (!jira) {
        throw new AppError(
          'UPSTREAM_UNAVAILABLE',
          'Jira is not configured on this server',
          {},
          503,
        );
      }
      const browseUrl = (key: string) => `${jira.baseUrl}/browse/${key}`;
      const label = `${JCA_LABEL_PREFIX}${idempotencyKey.toLowerCase()}`;

      const existingKey = await jira.client.findIssueKeyByLabel(label);
      if (existingKey) {
        return { issueKey: existingKey, browseUrl: browseUrl(existingKey), deduplicated: true };
      }

      const created = await jira.client.createIssue({
        projectKey: input.projectKey.toUpperCase(),
        issueType: input.issueType,
        summary: input.summary,
        description: plainTextToAdf(input.description),
        labels: [...input.labels, label],
        priority: input.priority,
        assigneeAccountId: input.assigneeAccountId,
        parentKey: input.parentKey?.toUpperCase(),
      });
      return { issueKey: created.key, browseUrl: browseUrl(created.key), deduplicated: false };
    },
  };
}
