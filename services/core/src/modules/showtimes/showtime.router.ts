import { Router } from 'express';
import { ApiError } from '../../http/errors.js';
import { ok } from '../../http/responses.js';
import { parseOrThrow } from '../../http/validation.js';
import type { ShowtimeRepository } from './showtime.repository.js';
import { showtimeIdSchema, showtimeQuerySchema } from './showtime.schemas.js';

export function createShowtimesRouter(repo: ShowtimeRepository) {
  const router = Router();

  router.get('/showtimes', async (req, res) => {
    const query = parseOrThrow(showtimeQuerySchema, req.query, 400);
    const { items, totalItems } = await repo.list(query);
    ok(res, items, {
      pagination: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.ceil(totalItems / query.limit),
      },
    });
  });

  router.get('/showtimes/:showtimeId', async (req, res) => {
    const { showtimeId } = parseOrThrow(showtimeIdSchema, req.params, 400);
    const showtime = await repo.findById(showtimeId);
    if (!showtime) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Showtime not found.');
    ok(res, showtime);
  });

  router.get('/showtimes/:showtimeId/seats', async (req, res) => {
    const { showtimeId } = parseOrThrow(showtimeIdSchema, req.params, 400);
    const layout = await repo.seats(showtimeId);
    if (!layout) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Showtime not found.');
    res.set('Cache-Control', 'no-store');
    ok(res, layout);
  });
  return router;
}
