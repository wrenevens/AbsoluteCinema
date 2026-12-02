import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { authenticate, actor, newToken, tokenHash } from '../../middleware/auth.js';
import { parse, uuid } from '../../http/validation.js';
import { ApiError } from '../../http/errors.js';
import { ok, noContent } from '../../http/responses.js';
import { operation } from '../shared/crud.router.js';
const holdBody = z.object({ seatIds: z.array(uuid).min(1).max(10).refine(a => new Set(a).size === a.length), holdToken: z.string().regex(/^[a-f0-9]{64}$/).optional() }).strict();
const releaseBody = z.object({ holdToken: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
export function createHoldsRouter() {
    const r = Router(), path = '/showtimes/:showtimeId/holds';
    r.post(path, (req, res, next) => { if (req.header('Authorization'))
        return authenticate(req, res, next); next(); }, async (req, res) => { const id = parse(uuid, req.params.showtimeId, 400), b = parse(holdBody, req.body), token = b.holdToken ?? newToken(), hash = tokenHash(token), a = actor(res); const expiresAt = await db.transaction(async (trx) => { const s = await trx('core.showtimes').where({ id }).forUpdate().first(); if (!s || s.status !== 'on_sale' || !s.auditorium_id || new Date(s.start_time) <= new Date())
        throw new ApiError(409, 'RESOURCE_IN_USE', 'Showtime is not on sale.'); await trx('core.seat_holds').where('showtime_id', id).where('expires_at', '<=', trx.fn.now()).del(); const seatRows = await trx('core.seats').where('auditorium_id', s.auditorium_id).whereNull('archived_at').whereIn('id', b.seatIds).select('id'); if (seatRows.length !== b.seatIds.length)
        throw new ApiError(422, 'VALIDATION_ERROR', 'Seat not in auditorium.'); const previous = await trx('core.seat_holds').where({ showtime_id: id, session_token_hash: hash }).first(); if (previous && previous.user_id !== (a?.id ?? null))
        throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Hold not found.'); if (await trx('core.seat_holds').where('showtime_id', id).whereIn('seat_id', b.seatIds).whereNot('session_token_hash', hash).first())
        throw new ApiError(409, 'RESOURCE_IN_USE', 'Seat already held.'); if (await trx('core.booking_seats as bs').join('core.bookings as b', 'b.id', 'bs.booking_id').where('bs.showtime_id', id).whereIn('bs.seat_id', b.seatIds).where(w => w.whereIn('b.status', ['paid', 'checked_in']).orWhere(q => q.where('b.status', 'pending').where('b.hold_expires_at', '>', trx.fn.now()))).first())
        throw new ApiError(409, 'RESOURCE_IN_USE', 'Seat unavailable.'); const expiry = previous ? new Date(previous.expires_at) : new Date(Date.now() + 5 * 60000); await trx('core.seat_holds').where({ showtime_id: id, session_token_hash: hash }).del(); await trx('core.seat_holds').insert(b.seatIds.map(seat_id => ({ showtime_id: id, seat_id, user_id: a?.id ?? null, session_token_hash: hash, expires_at: expiry }))); return expiry.toISOString(); }); res.setHeader('Cache-Control', 'no-store'); ok(res, { holdToken: token, seatIds: b.seatIds, expiresAt }); });
    operation(path, 'post', holdBody);
    r.delete(path, async (req, res) => { const id = parse(uuid, req.params.showtimeId, 400), b = parse(releaseBody, req.body); await db.transaction(async (trx) => { await trx('core.showtimes').where({ id }).forUpdate().first(); await trx('core.seat_holds').where({ showtime_id: id, session_token_hash: tokenHash(b.holdToken) }).del(); }); noContent(res); });
    operation(path, 'delete', releaseBody, undefined, 204);
    return r;
}
