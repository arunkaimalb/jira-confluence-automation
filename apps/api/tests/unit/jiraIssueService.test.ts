import { describe, expect, it, vi } from 'vitest';
import { issueCreateSchema } from '@jca/shared';
import type { JiraClient } from '../../src/clients/jiraClient.js';
import { AppError } from '../../src/errors.js';
import { createJiraIssueService } from '../../src/services/jiraIssueService.js';

const KEY = '3F2C1C9E-5B0E-4A76-9D7E-0C6F2F4A8B11';
const LABEL = 'jca-3f2c1c9e-5b0e-4a76-9d7e-0c6f2f4a8b11';

function setup(existingKey?: string) {
  const client = {
    createIssue: vi.fn<JiraClient['createIssue']>(() => Promise.resolve({ key: 'PROJ-9' })),
    findIssueKeyByLabel: vi.fn<JiraClient['findIssueKeyByLabel']>(() =>
      Promise.resolve(existingKey),
    ),
  };
  const service = createJiraIssueService({ client, baseUrl: 'https://example.atlassian.net' });
  return { client, service };
}

const input = issueCreateSchema.parse({
  projectKey: 'proj',
  issueType: 'Task',
  summary: 'Fix login',
  description: 'Line one\n\nLine two',
  labels: ['backend'],
  parentKey: 'proj-1',
});

describe('jiraIssueService.create', () => {
  it('creates the issue with the idempotency label and returns key and browse URL', async () => {
    const { client, service } = setup();
    const result = await service.create(input, KEY);

    expect(result).toEqual({
      issueKey: 'PROJ-9',
      browseUrl: 'https://example.atlassian.net/browse/PROJ-9',
      deduplicated: false,
    });
    expect(client.findIssueKeyByLabel).toHaveBeenCalledWith(LABEL);
    const request = client.createIssue.mock.calls[0]?.[0];
    expect(request).toMatchObject({
      projectKey: 'PROJ',
      parentKey: 'PROJ-1',
      labels: ['backend', LABEL],
      description: { version: 1, type: 'doc' },
    });
  });

  it('returns the earlier issue and creates nothing when the label already exists', async () => {
    const { client, service } = setup('PROJ-3');
    const result = await service.create(input, KEY);

    expect(result).toEqual({
      issueKey: 'PROJ-3',
      browseUrl: 'https://example.atlassian.net/browse/PROJ-3',
      deduplicated: true,
    });
    expect(client.createIssue).not.toHaveBeenCalled();
  });

  it('omits the description when none was given', async () => {
    const { client, service } = setup();
    await service.create({ ...input, description: undefined }, KEY);
    expect(client.createIssue.mock.calls[0]?.[0].description).toBeUndefined();
  });

  it('does not create an issue when the duplicate lookup fails', async () => {
    const { client, service } = setup();
    client.findIssueKeyByLabel.mockRejectedValueOnce(new AppError('UPSTREAM_UNAVAILABLE', 'down'));
    await expect(service.create(input, KEY)).rejects.toMatchObject({
      code: 'UPSTREAM_UNAVAILABLE',
    });
    expect(client.createIssue).not.toHaveBeenCalled();
  });

  it('answers 503 when Jira is not configured', async () => {
    const service = createJiraIssueService(undefined);
    await expect(service.create(input, KEY)).rejects.toMatchObject({
      code: 'UPSTREAM_UNAVAILABLE',
      status: 503,
    });
  });
});
