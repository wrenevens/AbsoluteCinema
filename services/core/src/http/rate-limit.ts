import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { ApiError } from './errors.js';

export type RateLimitRule = {
  /** Window length in milliseconds. */
  windowMs: number;
  /** Maximum requests per key within the window. */
  limit: number;
  /** Count only failed (status >= 400) requests, e.g. login attempts. */
  skipSuccessfulRequests?: boolean;
};

/** express-rate-limit with the shared 429 RATE_LIMIT_EXCEEDED error envelope. */
export function createRateLimiter(rule: RateLimitRule): RequestHandler {
  return rateLimit({
    windowMs: rule.windowMs,
    limit: rule.limit,
    skipSuccessfulRequests: rule.skipSuccessfulRequests ?? false,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new ApiError(429, 'RATE_LIMIT_EXCEEDED', 'Too many requests. Please try again later.'));
    },
  });
}
