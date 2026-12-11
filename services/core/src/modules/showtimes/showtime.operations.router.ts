import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { ApiError } from '../../http/errors.js';
import { created, ok } from '../../http/responses.js';
import { parseOrThrow } from '../../http/validation.js';
import { authorize, scopeToCinema } from '../../middleware/auth.js';
import type { ShowtimeOperations } from './showtime.operations.js';
import { showtimeScheduleSchema, showtimeTransitionSchema } from './showtime.schemas.js';

export const scopedCinemaParams = z.object({ cinemaId: z.uuid() });
export const scopedShowtimeParams = scopedCinemaParams.extend({ showtimeId: z.uuid() });
export const showtimeOperationsQuery = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export function createShowtimeOperationsRouter(
  ops: ShowtimeOperations,
  authenticate: RequestHandler,
) {
  const router = Router();
  const manage = [authenticate, authorize('showtimes:manage'), scopeToCinema()];
  const collection = '/cinemas/:cinemaId/showtimes';
  const resource = collection + '/:showtimeId';

  router.get(
    collection,
    authenticate,
    authorize('showtimes:manage', 'tickets:roster'),
    scopeToCinema(),
    async (req, res) => {
      const { cinemaId } = parseOrThrow(scopedCinemaParams, req.params, 400);
      const { page, limit } = parseOrThrow(showtimeOperationsQuery, req.query, 400);
      const { items, totalItems } = await ops.list(
        cinemaId,
        page,
        limit,
        req.user!.role === 'staff',
      );
      ok(res, items, {
        pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
      });
    },
  );
  router.post(collection, ...manage, async (req, res) => {
    const { cinemaId } = parseOrThrow(scopedCinemaParams, req.params, 400);
    const input = parseOrThrow(showtimeScheduleSchema, req.body, 422);
    created(res, await ops.create(cinemaId, req.user!.id, input));
  });
  router.put(resource, ...manage, async (req, res) => {
    const { cinemaId, showtimeId } = parseOrThrow(scopedShowtimeParams, req.params, 400);
    const input = parseOrThrow(showtimeScheduleSchema, req.body, 422);
    ok(res, await ops.reschedule(cinemaId, showtimeId, input));
  });
  router.patch(resource + '/status', ...manage, async (req, res) => {
    const { cinemaId, showtimeId } = parseOrThrow(scopedShowtimeParams, req.params, 400);
    const { status } = parseOrThrow(showtimeTransitionSchema, req.body, 422);
    ok(res, await ops.transition(cinemaId, showtimeId, status));
  });
  router.use(((error, _req, _res, next) => {
    if (error?.constraint === 'ex_showtimes_no_overlap') {
      next(
        new ApiError(
          409,
          'SHOWTIME_OVERLAP',
          'The auditorium already has a showtime in this interval.',
        ),
      );
      return;
    }
    next(error);
  }) satisfies import('express').ErrorRequestHandler);
  return router;
}
