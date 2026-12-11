import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { ErrorResponse } from '@jca/shared';
import type { Logger } from '../logger.js';
import { AppError } from '../errors.js';

const VALID_REQUEST_ID = /^[A-Za-z0-9._-]{1,128}$/;

export function requestId(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const id = incoming && VALID_REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.locals['requestId'] = id;
  res.setHeader('X-Request-Id', id);
  next();
}

export function getRequestId(res: Response): string {
  return String(res.locals['requestId'] ?? 'unknown');
}

// Logs method, path (no query string, which could hold tokens), status and duration. Headers and bodies are never logged.
export function requestLogger(logger: Logger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      logger.info(
        {
          requestId: getRequestId(res),
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Math.round(durationMs),
        },
        'request completed',
      );
    });
    next();
  };
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError('NOT_FOUND', `Route not found: ${req.method} ${req.path}`));
}

function toAppError(error: unknown): AppError | undefined {
  if (error instanceof AppError) return error;
  const type = (error as { type?: string } | null)?.type;
  if (type === 'entity.parse.failed') {
    return new AppError('VALIDATION_ERROR', 'Request body is not valid JSON');
  }
  if (type === 'entity.too.large') {
    return new AppError('VALIDATION_ERROR', 'Request body is too large', {}, 413);
  }
  return undefined;
}

export function errorHandler(logger: Logger) {
  return (error: unknown, _req: Request, res: Response, next: NextFunction): void => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const requestIdValue = getRequestId(res);
    const knownError = toAppError(error);
    if (!knownError) {
      logger.error(
        {
          requestId: requestIdValue,
          err: error instanceof Error ? error.message : 'unknown error',
        },
        'unhandled error',
      );
    }
    const appError = knownError ?? new AppError('INTERNAL_ERROR', 'An unexpected error occurred');
    const body: ErrorResponse = {
      error: {
        code: appError.code,
        message: appError.message,
        details: appError.details,
        requestId: requestIdValue,
      },
    };
    res.status(appError.status).json(body);
  };
}
