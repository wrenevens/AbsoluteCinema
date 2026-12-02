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
import type { SeatRepository } from './seat.repository.js';
import {
  auditoriumIdParamSchema,
  createSeatBodySchema,
  listSeatsQuerySchema,
  replaceSeatLayoutBodySchema,
  seatIdParamSchema,
  updateSeatBodySchema,
} from './seat.schemas.js';

function zodDetails(error: z.ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown, status: 400 | 422): T {
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;
  const message = status === 400 ? 'Invalid request parameters.' : 'Invalid seat data.';
  throw new ApiError(status, 'VALIDATION_ERROR', message, zodDetails(parsed.error));
}

function mapSeatDbError(err: unknown): ApiError | null {
  const dbErr = err as { code?: string; constraint?: string };
  if (
    dbErr.code === '23P01' ||
    dbErr.constraint === 'ex_seats_no_overlap' ||
    dbErr.code === '23505'
  ) {
    return new ApiError(
      409,
      'SEAT_OVERLAP',
      'The seat overlaps an existing seat (including a couple seat cell).',
    );
  }
  if (dbErr.code === '23514') {
    return new ApiError(
      422,
      'SEAT_OUT_OF_BOUNDS',
      'Seat coordinates exceed the auditorium grid boundaries.',
    );
  }
  return null;
}

export function createSeatsRouter(repo: SeatRepository, authenticate: RequestHandler): Router {
  const router = Router();
  // Managers may only edit layouts of auditoriums in their own cinema.
  const canWriteAuditoriumSeats = [
    authenticate,
    authorize('venues:write'),
    scopeToCinema('auditoriumId', (id) => repo.getCinemaIdByAuditorium(id)),
  ];
  const canWriteSeat = [
    authenticate,
    authorize('venues:write'),
    scopeToCinema('seatId', (id) => repo.getCinemaIdBySeat(id)),
  ];

  router.get(
    '/auditoriums/:auditoriumId/seats',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { auditoriumId } = parseOrThrow(auditoriumIdParamSchema, req.params, 400);
        const query = parseOrThrow(listSeatsQuerySchema, req.query, 400);
        if (!(await repo.getAuditoriumGrid(auditoriumId))) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Auditorium not found.');
        }
        const { items, totalItems } = await repo.listByAuditorium(auditoriumId, query);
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
    '/auditoriums/:auditoriumId/seats/layout',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { auditoriumId } = parseOrThrow(auditoriumIdParamSchema, req.params, 400);
        const layout = await repo.getLayout(auditoriumId);
        if (!layout) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Auditorium not found.');
        }
        ok(res, layout);
      } catch (err) {
        next(err);
      }
    },
  );

  router.put(
    '/auditoriums/:auditoriumId/seats/layout',
    ...canWriteAuditoriumSeats,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { auditoriumId } = parseOrThrow(auditoriumIdParamSchema, req.params, 400);
        const body = parseOrThrow(replaceSeatLayoutBodySchema, req.body, 422);

        const seen = new Set<string>();
        for (const s of body.seats) {
          const key = `${s.rowNo}:${s.colNo}`;
          if (seen.has(key)) {
            throw new ApiError(422, 'VALIDATION_ERROR', 'Duplicate seat coordinates in layout.', [
              { field: 'seats', message: `Duplicate seat at row ${s.rowNo}, col ${s.colNo}.` },
            ]);
          }
          seen.add(key);
        }

        const layout = await repo.replaceLayout(auditoriumId, body);
        if (!layout) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Auditorium not found.');
        }
        ok(res, layout);
      } catch (err) {
        const mapped = mapSeatDbError(err);
        if (mapped) {
          next(mapped);
          return;
        }
        next(err);
      }
    },
  );

  router.post(
    '/auditoriums/:auditoriumId/seats',
    ...canWriteAuditoriumSeats,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { auditoriumId } = parseOrThrow(auditoriumIdParamSchema, req.params, 400);
        const body = parseOrThrow(createSeatBodySchema, req.body, 422);
        if (!(await repo.getAuditoriumGrid(auditoriumId))) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Auditorium not found.');
        }
        const seat = await repo.create(auditoriumId, body);
        created(res, seat, `/api/v1/seats/${seat.id}`);
      } catch (err) {
        const mapped = mapSeatDbError(err);
        if (mapped) {
          next(mapped);
          return;
        }
        next(err);
      }
    },
  );

  router.patch(
    '/seats/:seatId',
    ...canWriteSeat,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { seatId } = parseOrThrow(seatIdParamSchema, req.params, 400);
        const body = parseOrThrow(updateSeatBodySchema, req.body, 422);
        const seat = await repo.update(seatId, body);
        if (!seat) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Seat not found.');
        }
        ok(res, seat);
      } catch (err) {
        const mapped = mapSeatDbError(err);
        if (mapped) {
          next(mapped);
          return;
        }
        next(err);
      }
    },
  );

  router.delete(
    '/seats/:seatId',
    ...canWriteSeat,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { seatId } = parseOrThrow(seatIdParamSchema, req.params, 400);
        const deleted = await repo.delete(seatId);
        if (!deleted) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Seat not found.');
        }
        noContent(res);
      } catch (err) {
        const dbErr = err as { code?: string };
        if (dbErr.code === '23503') {
          next(new ApiError(409, 'RESOURCE_IN_USE', 'Seat is referenced by bookings or holds.'));
          return;
        }
        next(err);
      }
    },
  );

  return router;
}
