import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../../src/logger.js';

describe('logger redaction', () => {
  it('redacts authorization, cookie and token fields', () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(String(chunk));
        callback();
      },
    });
    const logger = createLogger('info', stream);

    logger.info(
      {
        req: { headers: { authorization: 'Bearer abc', cookie: 'sid=123' } },
        user: { token: 'tok-1', password: 'pw-1' },
      },
      'test',
    );

    const output = lines.join('');
    expect(output).toContain('[Redacted]');
    for (const secret of ['Bearer abc', 'sid=123', 'tok-1', 'pw-1']) {
      expect(output).not.toContain(secret);
    }
  });
});
