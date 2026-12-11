import { createApp } from './app.js';
import { createJiraClient } from './clients/jiraClient.js';
import { ConfigError, loadConfig, type Config } from './config/index.js';
import { createPool } from './db/index.js';
import { createLogger } from './logger.js';

let config: Config;
try {
  config = loadConfig();
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}

const logger = createLogger(config.LOG_LEVEL);
const pool = createPool(config.DATABASE_URL, logger);
const { JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN } = config;
const jira =
  JIRA_BASE_URL && JIRA_EMAIL && JIRA_API_TOKEN
    ? {
        baseUrl: JIRA_BASE_URL,
        client: createJiraClient({
          baseUrl: JIRA_BASE_URL,
          email: JIRA_EMAIL,
          apiToken: JIRA_API_TOKEN,
        }),
      }
    : undefined;
logger.info({ jiraConfigured: jira !== undefined }, 'jira integration');
const app = createApp({ config, pool, logger, jira });

const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT }, 'api listening');
});

function shutdown(signal: string): void {
  logger.info({ signal }, 'shutting down');
  server.close(() => {
    void pool.end().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
