import { rateLimit } from 'express-rate-limit';
import { AppError } from '../errors.js';

export interface RateLimitOptions {
  limit: number;
  windowMs?: number;
}

// Keyed by client IP until sessions exist. Health probes are exempt so orchestrators are never throttled.
export function createRateLimiter({ limit, windowMs = 60_000 }: RateLimitOptions) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => req.path === '/healthz' || req.path === '/readyz',
    handler: (_req, _res, next) => {
      next(new AppError('RATE_LIMITED', 'Too many requests, try again later'));
    },
  });
}
