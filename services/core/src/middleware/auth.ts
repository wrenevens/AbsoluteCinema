import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { ApiError } from '../http/errors.js';
import type { AuthUser } from '../modules/auth/auth.types.js';
import { hasPermission, type Permission } from '../modules/auth/permissions.js';

/**
 * Authorization middleware (docs/api/conventions.md sections 7-8).
 *
 * Order on a protected route: authenticate -> authorize(permission) ->
 * scopeToCinema(...) / verifyResourceOwnership(...) -> handler.
 * Every guard fails closed: a missing req.user is always a 401.
 */

export type AccessTokenVerifier = (token: string) => Promise<AuthUser>;

const uuidSchema = z.uuid();

function requireUser(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required.');
  }
  return req.user;
}

function notFound(): ApiError {
  return new ApiError(404, 'RESOURCE_NOT_FOUND', 'Resource not found.');
}

/** Build authenticate(): verify the Bearer access token and populate req.user. */
export function createAuthenticate(verifyAccessToken: AccessTokenVerifier): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const header = req.header('Authorization') ?? '';
      const match = /^Bearer\s+(\S+)$/i.exec(header);
      if (!match) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Missing or malformed Authorization header.');
      }
      req.user = await verifyAccessToken(match[1]);
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Require one of the given permissions: authorize('cinemas:write'). */
export function authorize(...permissions: Permission[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const user = requireUser(req);
      if (!permissions.some((permission) => hasPermission(user.role, permission))) {
        throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to perform this action.');
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export type CinemaIdResolver = (id: string) => Promise<string | null>;

/**
 * Limit a request to the cinema in req.user's scope.
 *
 * - scopeToCinema('cinemaId'): the cinema id is the path parameter itself.
 * - scopeToCinema('auditoriumId', resolve): the path parameter identifies a child
 *   resource; resolve() looks up its owning cinema in the database. Client input
 *   is never trusted as the scope.
 *
 * Admins are unrestricted. Staff/managers outside their cinema get 404 so that
 * out-of-scope resources are concealed (conventions section 8.4).
 */
export function scopeToCinema(paramName = 'cinemaId', resolve?: CinemaIdResolver): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = requireUser(req);
      if (user.role === 'admin') {
        next();
        return;
      }
      if (!user.cinemaId) {
        throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to perform this action.');
      }

      const raw = req.params[paramName];
      const parsed = uuidSchema.safeParse(raw);
      if (!parsed.success) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid request parameters.', [
          { field: paramName, message: 'Invalid UUID.' },
        ]);
      }

      const cinemaId = resolve ? await resolve(parsed.data) : parsed.data;
      if (!cinemaId || cinemaId !== user.cinemaId) {
        throw notFound();
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Reject access to another user's resource with 404 (IDOR protection). Admins bypass. */
export function verifyResourceOwnership(
  resolveOwner: (req: Request) => Promise<string | null> | string | null,
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = requireUser(req);
      if (user.role === 'admin') {
        next();
        return;
      }
      const ownerId = await resolveOwner(req);
      if (!ownerId || ownerId !== user.id) {
        throw notFound();
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
