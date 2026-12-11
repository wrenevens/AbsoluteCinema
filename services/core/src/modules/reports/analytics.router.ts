import { Router, type RequestHandler } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { ApiError } from '../../http/errors.js';
import { ok } from '../../http/responses.js';
import { parseOrThrow } from '../../http/validation.js';
import { authorize } from '../../middleware/auth.js';
import { cinemaTimeZone, readAnalytics } from './analytics.repository.js';

const dayMs = 86_400_000;
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: cinemaTimeZone });
const optionalAll = <T extends z.ZodType>(schema: T) =>
  z
    .union([schema, z.literal('all')])
    .optional()
    .transform((value) => (value === 'all' ? undefined : value));
export const analyticsQuery = z.strictObject({
  range: z.enum(['today', '7d', '30d', 'month', 'year', 'custom']).default('30d'),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  branchId: optionalAll(z.uuid()),
  movieId: optionalAll(z.uuid()),
  format: optionalAll(z.enum(['2D', '3D', 'IMAX'])),
  status: optionalAll(
    z.enum(['draft', 'scheduled', 'on_sale', 'started', 'completed', 'cancelled']),
  ),
  granularity: z.enum(['auto', 'day', 'week', 'month']).default('auto'),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(100),
});

function reportBounds(query: z.infer<typeof analyticsQuery>) {
  const today = dateFormat.format(new Date());
  if (
    (query.from === undefined) !== (query.to === undefined) ||
    (query.range === 'custom' && !query.from)
  ) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Provide both from and to dates.');
  }
  const startingDates = {
    today,
    '7d': new Date(Date.parse(today) - 6 * dayMs).toISOString().slice(0, 10),
    '30d': new Date(Date.parse(today) - 29 * dayMs).toISOString().slice(0, 10),
    month: today.slice(0, 7) + '-01',
    year: today.slice(0, 4) + '-01-01',
    custom: today,
  };
  const from = query.from ?? startingDates[query.range];
  const to = query.to ?? today;
  const days = (Date.parse(to) - Date.parse(from)) / dayMs + 1;
  if (from.startsWith('0000') || days < 1 || days > 366) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Report range must be between 1 and 366 days.');
  }
  const granularity =
    query.granularity === 'auto'
      ? days <= 31
        ? 'day'
        : days <= 120
          ? 'week'
          : 'month'
      : query.granularity;
  return { from, to, granularity } as const;
}

export function createAnalyticsRouter(db: Knex, authenticate: RequestHandler) {
  const router = Router();
  router.get('/reports/analytics', authenticate, authorize('reports:read'), async (req, res) => {
    const query = parseOrThrow(analyticsQuery, req.query, 400);
    const user = req.user!;
    let cinemaId = query.branchId;
    if (user.role !== 'admin') {
      if (!user.cinemaId) throw new ApiError(403, 'FORBIDDEN', 'No cinema scope assigned.');
      if (cinemaId && cinemaId !== user.cinemaId) {
        throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Cinema not found.');
      }
      cinemaId = user.cinemaId;
    }
    const analytics = await readAnalytics(db, { ...query, ...reportBounds(query), cinemaId });
    const { page, limit } = query;
    const totalItems = analytics.totals.showtimes;
    res.set('Cache-Control', 'no-store');
    ok(res, analytics, {
      pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
    });
  });
  return router;
}
