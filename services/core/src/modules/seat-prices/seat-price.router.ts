import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { z } from 'zod';
import { ApiError } from '../../http/errors.js';
import { ok } from '../../http/responses.js';
import { authorize } from '../../middleware/auth.js';
import type { SeatPriceRepository } from './seat-price.repository.js';
import { seatPriceParamSchema, updateSeatPriceBodySchema } from './seat-price.schemas.js';

function zodDetails(error: z.ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown, status: 400 | 422): T {
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;
  const message = status === 400 ? 'Invalid request parameters.' : 'Invalid seat price data.';
  throw new ApiError(status, 'VALIDATION_ERROR', message, zodDetails(parsed.error));
}

export function createSeatPricesRouter(
  repo: SeatPriceRepository,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  const canWrite = [authenticate, authorize('seat-prices:write')];

  router.get('/seat-prices', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const prices = await repo.list();
      ok(res, prices);
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/seat-prices/:format/:seatType',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { format, seatType } = parseOrThrow(seatPriceParamSchema, req.params, 400);
        const item = await repo.findByFormatAndType(format, seatType);
        if (!item) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Seat price not found.');
        }
        ok(res, item);
      } catch (err) {
        next(err);
      }
    },
  );

  router.put(
    '/seat-prices/:format/:seatType',
    ...canWrite,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { format, seatType } = parseOrThrow(seatPriceParamSchema, req.params, 400);
        const { price } = parseOrThrow(updateSeatPriceBodySchema, req.body, 422);
        const updated = await repo.upsert(format, seatType, price);
        ok(res, updated);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
