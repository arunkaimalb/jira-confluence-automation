import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../../src/config/index.js';

const valid = { DATABASE_URL: 'postgres://user:s3cr3t@localhost:5432/db' };

describe('loadConfig', () => {
  it('applies defaults and parses the origin list', () => {
    const config = loadConfig({ ...valid, CORS_ALLOWED_ORIGINS: 'http://a.test, http://b.test' });
    expect(config.PORT).toBe(3000);
    expect(config.NODE_ENV).toBe('development');
    expect(config.CORS_ALLOWED_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
  });

  it('fails when DATABASE_URL is missing and names the variable', () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
    expect(() => loadConfig({})).toThrow(/DATABASE_URL: is required/);
  });

  it('fails on an invalid PORT', () => {
    expect(() => loadConfig({ ...valid, PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadConfig({ ...valid, PORT: '70000' })).toThrow(/PORT/);
  });

  it('does not echo a bad secret value in the error message', () => {
    const secret = 'mysql://user:hunter2@localhost/db';
    let message = '';
    try {
      loadConfig({ DATABASE_URL: secret });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/DATABASE_URL/);
    expect(message).not.toContain('hunter2');
  });

  describe('Jira settings', () => {
    const jira = {
      JIRA_BASE_URL: 'https://example.atlassian.net/',
      JIRA_EMAIL: 'me@example.com',
      JIRA_API_TOKEN: 'tok-123',
    };

    it('leaves Jira unconfigured when none of the variables are set (or all are blank)', () => {
      expect(loadConfig(valid).JIRA_BASE_URL).toBeUndefined();
      const blank = loadConfig({
        ...valid,
        JIRA_BASE_URL: '',
        JIRA_EMAIL: ' ',
        JIRA_API_TOKEN: '',
      });
      expect(blank.JIRA_API_TOKEN).toBeUndefined();
    });

    it('accepts a full set and strips the trailing slash from the base URL', () => {
      const config = loadConfig({ ...valid, ...jira });
      expect(config.JIRA_BASE_URL).toBe('https://example.atlassian.net');
      expect(config.JIRA_EMAIL).toBe('me@example.com');
    });

    it('requires the three variables together', () => {
      expect(() => loadConfig({ ...valid, JIRA_BASE_URL: jira.JIRA_BASE_URL })).toThrow(
        /must be set together/,
      );
    });

    it('rejects a non-https base URL without echoing the token', () => {
      let message = '';
      try {
        loadConfig({ ...valid, ...jira, JIRA_BASE_URL: 'http://example.atlassian.net' });
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message).toMatch(/JIRA_BASE_URL: must be an https/);
      expect(message).not.toContain('tok-123');
    });
  });
});
