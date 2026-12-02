import { Router, type RequestHandler } from 'express';
import { ApiError } from '../../http/errors.js';
import { ok } from '../../http/responses.js';
import { parseOrThrow } from '../../http/validation.js';
import { authorize } from '../../middleware/auth.js';
import type { UserRepository } from './user.repository.js';
import { listUsersQuerySchema, setRoleBodySchema, userIdParamSchema } from './user.schemas.js';

function userNotFound(): ApiError {
  return new ApiError(404, 'RESOURCE_NOT_FOUND', 'User not found.');
}

/** Admin-only account administration: roles, cinema scope and locking. */
export function createUsersRouter(repo: UserRepository, authenticate: RequestHandler): Router {
  const router = Router();
  const adminOnly = [authenticate, authorize('users:manage')];

  function rejectSelf(actorId: string, targetId: string): void {
    // Prevents an administrator from locking themselves out of the system.
    if (actorId === targetId) {
      throw new ApiError(403, 'FORBIDDEN', 'You cannot change your own role or lock status.');
    }
  }

  router.get('/users', ...adminOnly, async (req, res, next) => {
    try {
      const query = parseOrThrow(listUsersQuerySchema, req.query, 400);
      const { items, totalItems } = await repo.list(query);
      res.setHeader('Cache-Control', 'no-store');
      ok(res, items, {
        pagination: {
          page: query.page,
          limit: query.limit,
          totalItems,
          totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / query.limit),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/users/:userId', ...adminOnly, async (req, res, next) => {
    try {
      const { userId } = parseOrThrow(userIdParamSchema, req.params, 400);
      const user = await repo.findById(userId);
      if (!user) throw userNotFound();
      res.setHeader('Cache-Control', 'no-store');
      ok(res, user);
    } catch (err) {
      next(err);
    }
  });

  router.put('/users/:userId/role', ...adminOnly, async (req, res, next) => {
    try {
      const { userId } = parseOrThrow(userIdParamSchema, req.params, 400);
      const body = parseOrThrow(setRoleBodySchema, req.body, 422, 'Invalid role data.');
      rejectSelf(req.user!.id, userId);
      const user = await repo.setRole(userId, body.role, body.cinemaId ?? null);
      if (!user) throw userNotFound();
      ok(res, user);
    } catch (err) {
      if ((err as { code?: string }).code === '23503') {
        next(
          new ApiError(422, 'VALIDATION_ERROR', 'Cinema does not exist.', [
            { field: 'cinemaId', message: 'Cinema does not exist.' },
          ]),
        );
        return;
      }
      next(err);
    }
  });

  router.post('/users/:userId/lock', ...adminOnly, async (req, res, next) => {
    try {
      const { userId } = parseOrThrow(userIdParamSchema, req.params, 400);
      rejectSelf(req.user!.id, userId);
      const user = await repo.lock(userId);
      if (!user) throw userNotFound();
      ok(res, user);
    } catch (err) {
      next(err);
    }
  });

  router.post('/users/:userId/unlock', ...adminOnly, async (req, res, next) => {
    try {
      const { userId } = parseOrThrow(userIdParamSchema, req.params, 400);
      rejectSelf(req.user!.id, userId);
      const user = await repo.unlock(userId);
      if (!user) throw userNotFound();
      ok(res, user);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
