import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../http/errors.js';

/**
 * Common authorization middleware interfaces.
 *
 * These are intentionally fail-closed stubs. Implement them when auth is
 * frozen (docs/api/conventions.md sections 7-8, docs/api/core-api.md).
 * Route modules should be written against these signatures, not against
 * ad-hoc checks, so implementation can land without changing callers.
 */

function notImplemented(name: string): ApiError {
  return new ApiError(501, 'NOT_IMPLEMENTED', `${name}() is not implemented yet.`);
}

/** Verify the JWT access token and populate req.user. */
export function authenticate(_req: Request, _res: Response, next: NextFunction): void {
  next(notImplemented('authenticate'));
}

/** Require one of the given permissions: authorize('movies:write'). */
export function authorize(..._permissions: string[]) {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    next(notImplemented('authorize'));
  };
}

/** Limit a request to the cinema in req.user's scope: scopeToCinema('cinemaId'). */
export function scopeToCinema(_paramName = 'cinemaId') {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    next(notImplemented('scopeToCinema'));
  };
}

/** Reject access to another user's resource with 404 (IDOR protection). */
export function verifyResourceOwnership(_resolveOwner: (req: Request) => string | null) {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    next(notImplemented('verifyResourceOwnership'));
  };
}
