import { Router, type RequestHandler } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { ApiError } from '../../http/errors.js';
import { createRateLimiter } from '../../http/rate-limit.js';
import { ok } from '../../http/responses.js';
import { parseOrThrow } from '../../http/validation.js';
import { authorize, scopeToCinema } from '../../middleware/auth.js';

export const checkInParams = z.object({ cinemaId: z.uuid(), showtimeId: z.uuid() });
export const checkInBody = z.strictObject({ qrToken: z.string().regex(/^[a-f0-9]{64}$/) });

type TicketRow = {
  id: string;
  showtime_id: string;
  cinema_id: string;
  qr_token: string;
  checked_in_by: string | null;
  status: 'pending' | 'paid' | 'checked_in' | 'cancelled' | 'expired';
  checked_in_at: Date | null;
};

export function createCheckInRouter(db: Knex, authenticate: RequestHandler) {
  const router = Router();
  const rateLimit = createRateLimiter({ windowMs: 60_000, limit: 120 });
  router.post(
    '/cinemas/:cinemaId/showtimes/:showtimeId/check-in',
    authenticate,
    authorize('tickets:check-in'),
    scopeToCinema(),
    rateLimit,
    async (req, res) => {
      const { cinemaId, showtimeId } = parseOrThrow(checkInParams, req.params, 400);
      const { qrToken } = parseOrThrow(checkInBody, req.body, 422);
      const ticket = await db.transaction(async (trx) => {
        const showtime = await trx('core.showtimes')
          .where({ id: showtimeId, cinema_id: cinemaId })
          .forShare()
          .first<{ status: string }>('status');
        if (!showtime) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Showtime not found.');

        const booking = trx<TicketRow>('core.bookings').where({
          showtime_id: showtimeId,
          cinema_id: cinemaId,
          qr_token: qrToken,
        });
        const current = await booking.clone().forUpdate().first('id', 'status', 'checked_in_at');
        if (!current) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Ticket not found.');
        if (current.status === 'checked_in') return { ...current, alreadyCheckedIn: true };
        if (current.status !== 'paid' || !['on_sale', 'started'].includes(showtime.status)) {
          throw new ApiError(409, 'TICKET_NOT_ELIGIBLE', 'This ticket cannot be checked in.');
        }

        const [updated] = await booking
          .update({
            status: 'checked_in',
            checked_in_at: trx.fn.now(),
            checked_in_by: req.user!.id,
          })
          .returning(['id', 'status', 'checked_in_at']);
        return { ...updated, alreadyCheckedIn: false };
      });
      res.set('Cache-Control', 'no-store');
      ok(res, {
        bookingId: ticket.id,
        status: ticket.status,
        checkedInAt: ticket.checked_in_at!.toISOString(),
        alreadyCheckedIn: ticket.alreadyCheckedIn,
      });
    },
  );
  return router;
}
