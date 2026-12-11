import { Router } from 'express';
import { idempotencyKeySchema, issueCreateSchema } from '@jca/shared';
import { validate } from '../middleware/validate.js';
import type { JiraIssueService } from '../services/jiraIssueService.js';

export function createJiraIssuesRouter(service: JiraIssueService): Router {
  const router = Router();

  // Interim synchronous version of FR-2: the issue is created before the response is sent
  // (201), or an earlier creation with the same Idempotency-Key is returned (200).
  router.post('/jira-issues', async (req, res) => {
    const idempotencyKey = validate(
      idempotencyKeySchema,
      req.header('idempotency-key'),
      'Idempotency-Key',
    );
    const input = validate(issueCreateSchema, req.body);

    const result = await service.create(input, idempotencyKey);
    res.status(result.deduplicated ? 200 : 201).json(result);
  });

  return router;
}
