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
import { authorize, scopeToCinema } from '../../middleware/auth.js';
import type { AuditoriumRepository } from './auditorium.repository.js';
import {
  auditoriumIdParamSchema,
  cinemaIdParamSchema,
  createAuditoriumBodySchema,
  listAuditoriumsQuerySchema,
  updateAuditoriumBodySchema,
} from './auditorium.schemas.js';

function zodDetails(error: z.ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown, status: 400 | 422): T {
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;
  const message = status === 400 ? 'Invalid request parameters.' : 'Invalid auditorium data.';
  throw new ApiError(status, 'VALIDATION_ERROR', message, zodDetails(parsed.error));
}

export function createAuditoriumsRouter(
  repo: AuditoriumRepository,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  // Managers may only write auditoriums of their own cinema (core-api.md section 5).
  const canWriteInCinema = [authenticate, authorize('venues:write'), scopeToCinema('cinemaId')];
  const canWriteAuditorium = [
    authenticate,
    authorize('venues:write'),
    scopeToCinema('auditoriumId', (id) => repo.getCinemaId(id)),
  ];

  router.get(
    '/cinemas/:cinemaId/auditoriums',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { cinemaId } = parseOrThrow(cinemaIdParamSchema, req.params, 400);
        const query = parseOrThrow(listAuditoriumsQuerySchema, req.query, 400);
        if (!(await repo.cinemaExists(cinemaId))) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Cinema not found.');
        }
        const { items, totalItems } = await repo.listByCinema(cinemaId, query);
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
    },
  );

  router.get(
    '/auditoriums/:auditoriumId',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { auditoriumId } = parseOrThrow(auditoriumIdParamSchema, req.params, 400);
        const auditorium = await repo.findById(auditoriumId);
        if (!auditorium) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Auditorium not found.');
        }
        ok(res, auditorium);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/cinemas/:cinemaId/auditoriums',
    ...canWriteInCinema,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { cinemaId } = parseOrThrow(cinemaIdParamSchema, req.params, 400);
        const body = parseOrThrow(createAuditoriumBodySchema, req.body, 422);
        if (!(await repo.cinemaExists(cinemaId))) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Cinema not found.');
        }
        const auditorium = await repo.create(cinemaId, body);
        created(res, auditorium, `/api/v1/auditoriums/${auditorium.id}`);
      } catch (err) {
        const dbErr = err as { code?: string };
        if (dbErr.code === '23505') {
          next(
            new ApiError(409, 'DUPLICATE_RESOURCE', 'Auditorium name already exists in cinema.'),
          );
          return;
        }
        next(err);
      }
    },
  );

  router.patch(
    '/auditoriums/:auditoriumId',
    ...canWriteAuditorium,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { auditoriumId } = parseOrThrow(auditoriumIdParamSchema, req.params, 400);
        const body = parseOrThrow(updateAuditoriumBodySchema, req.body, 422);
        const auditorium = await repo.update(auditoriumId, body);
        if (!auditorium) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Auditorium not found.');
        }
        ok(res, auditorium);
      } catch (err) {
        const dbErr = err as { code?: string };
        if (dbErr.code === '23505') {
          next(
            new ApiError(409, 'DUPLICATE_RESOURCE', 'Auditorium name already exists in cinema.'),
          );
          return;
        }
        if (dbErr.code === '23514') {
          next(
            new ApiError(
              409,
              'LAYOUT_CONFLICT',
              'Resize would leave existing seats outside the auditorium grid.',
            ),
          );
          return;
        }
        next(err);
      }
    },
  );

  router.delete(
    '/auditoriums/:auditoriumId',
    ...canWriteAuditorium,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { auditoriumId } = parseOrThrow(auditoriumIdParamSchema, req.params, 400);
        const deleted = await repo.delete(auditoriumId);
        if (!deleted) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Auditorium not found.');
        }
        noContent(res);
      } catch (err) {
        const dbErr = err as { code?: string };
        if (dbErr.code === '23503') {
          next(
            new ApiError(
              409,
              'RESOURCE_IN_USE',
              'Auditorium contains seats or showtimes and cannot be deleted.',
            ),
          );
          return;
        }
        next(err);
      }
    },
  );

  return router;
}
