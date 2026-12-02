import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { z } from 'zod';
import { ApiError } from '../../http/errors.js';
import { created, noContent, ok } from '../../http/responses.js';
import { authorize } from '../../middleware/auth.js';
import type { CinemaRepository } from './cinema.repository.js';
import {
  cinemaIdParamSchema,
  createCinemaBodySchema,
  listCinemasQuerySchema,
  updateCinemaBodySchema,
} from './cinema.schemas.js';

function zodDetails(error: z.ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown, status: 400 | 422): T {
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;
  const message = status === 400 ? 'Invalid request parameters.' : 'Invalid cinema data.';
  throw new ApiError(status, 'VALIDATION_ERROR', message, zodDetails(parsed.error));
}

export function createCinemasRouter(repo: CinemaRepository, authenticate: RequestHandler): Router {
  const router = Router();
  const canWrite = [authenticate, authorize('cinemas:write')];

  router.get('/cinemas', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = parseOrThrow(listCinemasQuerySchema, req.query, 400);
      const { items, totalItems } = await repo.list(query);
      const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.limit);
      ok(res, items, {
        pagination: {
          page: query.page,
          limit: query.limit,
          totalItems,
          totalPages,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/cinemas/:cinemaId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { cinemaId } = parseOrThrow(cinemaIdParamSchema, req.params, 400);
      const cinema = await repo.findById(cinemaId);
      if (!cinema) {
        throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Cinema not found.');
      }
      ok(res, cinema);
    } catch (err) {
      next(err);
    }
  });

  router.post('/cinemas', ...canWrite, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = parseOrThrow(createCinemaBodySchema, req.body, 422);
      const cinema = await repo.create(body);
      created(res, cinema, `/api/v1/cinemas/${cinema.id}`);
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/cinemas/:cinemaId',
    ...canWrite,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { cinemaId } = parseOrThrow(cinemaIdParamSchema, req.params, 400);
        const body = parseOrThrow(updateCinemaBodySchema, req.body, 422);
        const cinema = await repo.update(cinemaId, body);
        if (!cinema) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Cinema not found.');
        }
        ok(res, cinema);
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/cinemas/:cinemaId',
    ...canWrite,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { cinemaId } = parseOrThrow(cinemaIdParamSchema, req.params, 400);
        const deleted = await repo.delete(cinemaId);
        if (!deleted) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Cinema not found.');
        }
        noContent(res);
      } catch (err) {
        const dbErr = err as { code?: string };
        if (dbErr.code === '23503') {
          next(
            new ApiError(409, 'RESOURCE_IN_USE', 'Cinema has auditoriums and cannot be deleted.'),
          );
          return;
        }
        next(err);
      }
    },
  );

  return router;
}
