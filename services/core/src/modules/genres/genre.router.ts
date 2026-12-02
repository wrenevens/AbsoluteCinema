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
import type { GenreRepository } from './genre.repository.js';
import {
  createGenreBodySchema,
  genreIdParamSchema,
  listGenresQuerySchema,
  updateGenreBodySchema,
} from './genre.schemas.js';

function zodDetails(error: z.ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown, status: 400 | 422): T {
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;
  const code = 'VALIDATION_ERROR';
  const message = status === 400 ? 'Invalid request parameters.' : 'Invalid genre data.';
  throw new ApiError(status, code, message, zodDetails(parsed.error));
}

export function createGenresRouter(repo: GenreRepository, authenticate: RequestHandler): Router {
  const router = Router();
  const canWrite = [authenticate, authorize('genres:write')];

  router.get('/genres', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = parseOrThrow(listGenresQuerySchema, req.query, 400);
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

  router.get('/genres/:genreId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { genreId } = parseOrThrow(genreIdParamSchema, req.params, 400);
      const genre = await repo.findById(genreId);
      if (!genre) {
        throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Genre not found.');
      }
      ok(res, genre);
    } catch (err) {
      next(err);
    }
  });

  router.post('/genres', ...canWrite, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = parseOrThrow(createGenreBodySchema, req.body, 422);
      const genre = await repo.create(body);
      created(res, genre, `/api/v1/genres/${genre.id}`);
    } catch (err) {
      const dbErr = err as { code?: string };
      if (dbErr.code === '23505') {
        next(new ApiError(409, 'DUPLICATE_RESOURCE', 'Genre name already exists.'));
        return;
      }
      next(err);
    }
  });

  router.patch(
    '/genres/:genreId',
    ...canWrite,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { genreId } = parseOrThrow(genreIdParamSchema, req.params, 400);
        const body = parseOrThrow(updateGenreBodySchema, req.body, 422);
        const genre = await repo.update(genreId, body);
        if (!genre) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Genre not found.');
        }
        ok(res, genre);
      } catch (err) {
        const dbErr = err as { code?: string };
        if (dbErr.code === '23505') {
          next(new ApiError(409, 'DUPLICATE_RESOURCE', 'Genre name already exists.'));
          return;
        }
        next(err);
      }
    },
  );

  router.delete(
    '/genres/:genreId',
    ...canWrite,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { genreId } = parseOrThrow(genreIdParamSchema, req.params, 400);
        const deleted = await repo.delete(genreId);
        if (!deleted) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Genre not found.');
        }
        noContent(res);
      } catch (err) {
        const dbErr = err as { code?: string };
        if (dbErr.code === '23503') {
          next(new ApiError(409, 'RESOURCE_IN_USE', 'Genre is linked to one or more movies.'));
          return;
        }
        next(err);
      }
    },
  );

  return router;
}
