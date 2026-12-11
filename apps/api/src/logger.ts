import { Writable } from 'node:stream';
import { pino, type Logger } from 'pino';

export type { Logger };

export function createLogger(level: string, stream?: Writable): Logger {
  return pino(
    {
      level,
      base: { service: 'api' },
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          '*.token',
          '*.password',
          '*.accessToken',
          '*.refreshToken',
        ],
        censor: '[Redacted]',
      },
    },
    stream,
  );
}
