import { z } from 'zod';

// Optional variables arrive as empty strings when a .env line is left blank; treat those as unset.
const optionalText = z
  .string()
  .optional()
  .transform((value) => (value?.trim() ? value.trim() : undefined));

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(100),
    DATABASE_URL: z.string().refine((value) => /^postgres(ql)?:\/\//.test(value), {
      message: 'must be a postgres:// or postgresql:// connection string',
    }),
    CORS_ALLOWED_ORIGINS: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    // Interim credential for the Jira integration (an API token, not per-user OAuth). Optional, but
    // the three variables must be set together.
    JIRA_BASE_URL: optionalText.transform((value) => value?.replace(/\/+$/, '')),
    JIRA_EMAIL: optionalText,
    JIRA_API_TOKEN: optionalText,
  })
  .superRefine((env, context) => {
    const jiraSettings = [env.JIRA_BASE_URL, env.JIRA_EMAIL, env.JIRA_API_TOKEN];
    const configuredCount = jiraSettings.filter((value) => value !== undefined).length;
    if (configuredCount > 0 && configuredCount < jiraSettings.length) {
      context.addIssue({
        code: 'custom',
        path: ['JIRA_BASE_URL'],
        message: 'JIRA_BASE_URL, JIRA_EMAIL and JIRA_API_TOKEN must be set together',
      });
    }
    if (env.JIRA_BASE_URL !== undefined && !/^https:\/\/[^/\s]+$/.test(env.JIRA_BASE_URL)) {
      context.addIssue({
        code: 'custom',
        path: ['JIRA_BASE_URL'],
        message: 'must be an https:// site URL such as https://your-site.atlassian.net',
      });
    }
  });

export type Config = z.infer<typeof envSchema>;

export class ConfigError extends Error {}

// Error messages name the variable and the rule only, never the supplied value (it may be a secret).
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => {
      const name = issue.path.join('.') || 'environment';
      const isMissing = issue.code === 'invalid_type' && env[name] === undefined;
      return `${name}: ${isMissing ? 'is required' : issue.message}`;
    });
    throw new ConfigError(`Invalid configuration:\n  ${problems.join('\n  ')}`);
  }
  return result.data;
}
