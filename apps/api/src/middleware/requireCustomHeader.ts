import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// State-changing requests must carry a header that browsers only send from our own pages. A
// cross-site form or fetch cannot set it without a CORS preflight, which the origin allowlist
// rejects (specification §7.2).
export function requireCustomHeader(req: Request, _res: Response, next: NextFunction): void {
  if (!SAFE_METHODS.has(req.method) && req.header('x-requested-with') !== 'jca') {
    next(new AppError('FORBIDDEN', 'Missing or invalid X-Requested-With header'));
    return;
  }
  next();
}
