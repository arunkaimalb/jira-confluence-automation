import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Config } from './config/index.js';
import type { Pool } from './db/index.js';
import type { Logger } from './logger.js';
import { errorHandler, notFoundHandler, requestId, requestLogger } from './middleware/http.js';
import { createRateLimiter, type RateLimitOptions } from './middleware/rateLimit.js';
import { requireCustomHeader } from './middleware/requireCustomHeader.js';
import { createHealthRouter } from './routes/health.js';
import { createJiraIssuesRouter } from './routes/jiraIssues.js';
import { createJiraIssueService, type JiraConnection } from './services/jiraIssueService.js';

export interface AppDependencies {
  config: Config;
  pool: Pool;
  logger: Logger;
  rateLimit?: RateLimitOptions;
  // Undefined when Jira is not configured; the endpoint then answers 503.
  jira?: JiraConnection | undefined;
}

export function createApp({ config, pool, logger, rateLimit, jira }: AppDependencies): Express {
  const app = express();

  app.use(requestId);
  app.use(requestLogger(logger));
  app.use(helmet());
  app.use(
    cors({
      credentials: true,
      origin: (origin, callback) => {
        // Requests without an Origin header (curl, server to server) are not browser cross-origin requests.
        callback(null, !origin || config.CORS_ALLOWED_ORIGINS.includes(origin));
      },
    }),
  );
  app.use(createRateLimiter(rateLimit ?? { limit: config.RATE_LIMIT_PER_MINUTE }));
  app.use(express.json({ limit: '1mb' }));

  app.use(createHealthRouter(pool));
  app.use('/api/v1', requireCustomHeader, createJiraIssuesRouter(createJiraIssueService(jira)));

  app.use(notFoundHandler);
  app.use(errorHandler(logger));

  return app;
}
