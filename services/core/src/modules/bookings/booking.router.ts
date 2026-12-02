import { Router } from 'express';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { db } from '../../db.js';
import { authenticate, actor, tokenHash } from '../../middleware/auth.js';
import { parse, uuid, str, pageSchema, dto, missing } from '../../http/validation.js';
import { ApiError } from '../../http/errors.js';
import { created, ok } from '../../http/responses.js';
import { operation } from '../shared/crud.router.js';
const body = z.object({ showtimeId: uuid, seatIds: z.array(uuid).min(1).max(10).refine(a => new Set(a).size === a.length), contactName: str(100), contactEmail: z.email().max(254), holdToken: z.string().regex(/^[a-f0-9]{64}$/).optional(), combos: z.array(z.object({ comboId: uuid, quantity: z.number().int().min(1).max(20) }).strict()).max(20).default([]) }).strict();
const lookup = z.object({ code: z.string().trim().toUpperCase().regex(/^[0-9A-HJKMNP-TV-Z]{10}$/), email: z.email().max(254) }).strict();
const fields = ['id', 'code', 'showtime_id', 'cinema_id', 'total_amount', 'status', 'hold_expires_at', 'created_at'];
const code = () => Array.from(randomBytes(10), b => '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[b % 32]).join('');
export function createBookingsRouter() {
    const r = Router(), path = '/bookings';
    r.post(path, async (req, res, next) => { if (req.header('Authorization'))
        return authenticate(req, res, next); next(); }, async (req, res) => { const b = parse(body, req.body), a = actor(res); const row = await db.transaction(async (trx) => { const s = await trx('core.showtimes').where('id', b.showtimeId).forUpdate().first(); if (!s || s.status !== 'on_sale' || !s.auditorium_id || new Date(s.start_time) <= new Date())
        throw new ApiError(409, 'RESOURCE_IN_USE', 'Showtime is not on sale.'); const old = await trx('core.bookings').where('showtime_id', s.id).where('status', 'pending').where('hold_expires_at', '<=', trx.fn.now()).pluck('id'); if (old.length) {
        await trx('core.booking_seats').whereIn('booking_id', old).del();
        await trx('core.bookings').whereIn('id', old).update({ status: 'expired' });
    } const seats = await trx('core.seats as s').join('core.seat_prices as p', 'p.seat_type', 's.type').where('p.format', s.format).where('s.auditorium_id', s.auditorium_id).whereNull('s.archived_at').whereIn('s.id', b.seatIds).select('s.id', 'p.price'); if (seats.length !== b.seatIds.length)
        throw new ApiError(422, 'VALIDATION_ERROR', 'Invalid seat or missing price.'); if (await trx('core.booking_seats').where('showtime_id', s.id).whereIn('seat_id', b.seatIds).first() || await trx('core.seat_holds').where('showtime_id', s.id).whereIn('seat_id', b.seatIds).where('expires_at', '>', trx.fn.now()).modify(q => { if (b.holdToken)
        q.where(w => w.whereNot('session_token_hash', tokenHash(b.holdToken)).orWhereRaw('user_id IS DISTINCT FROM ?', [a?.id ?? null])); }).first())
        throw new ApiError(409, 'RESOURCE_IN_USE', 'Seat unavailable.'); const ids = b.combos.map(c => c.comboId); if (new Set(ids).size !== ids.length)
        throw new ApiError(422, 'VALIDATION_ERROR', 'Duplicate combo.'); const combos = await trx('core.combos').whereIn('id', ids).whereNull('archived_at').select('id', 'price'); if (combos.length !== ids.length)
        throw new ApiError(422, 'VALIDATION_ERROR', 'Invalid combo.'); const comboRows = b.combos.map(c => ({ combo_id: c.comboId, quantity: c.quantity, unit_price: Number(combos.find(x => x.id === c.comboId)!.price) })); const total = seats.reduce((sum, x) => sum + Number(x.price), 0) + comboRows.reduce((sum, x) => sum + x.quantity * x.unit_price, 0); if (total > 2147483647)
        throw new ApiError(422, 'VALIDATION_ERROR', 'Total exceeds supported amount.'); const [booking] = await trx('core.bookings').insert({ code: code(), qr_token: randomBytes(32).toString('hex'), showtime_id: s.id, cinema_id: s.cinema_id, user_id: a?.id ?? null, contact_name: b.contactName, contact_email: b.contactEmail.toLowerCase(), total_amount: total, hold_expires_at: trx.raw("now()+interval '10 minutes'") }).returning('*'); await trx('core.booking_seats').insert(seats.map(x => ({ showtime_id: s.id, seat_id: x.id, booking_id: booking.id, price: x.price }))); if (comboRows.length)
        await trx('core.booking_combos').insert(comboRows.map(x => ({ ...x, booking_id: booking.id }))); if (b.holdToken)
        await trx('core.seat_holds').where('showtime_id', s.id).whereIn('seat_id', b.seatIds).where('session_token_hash', tokenHash(b.holdToken)).del(); return booking; }); res.setHeader('Cache-Control', 'no-store'); created(res, dto(row, fields)); });
    operation(path, 'post', body, undefined, 201);
    r.post(path + '/lookup', async (req, res) => { const b = parse(lookup, req.body); const row = await db('core.bookings').where({ code: b.code, contact_email: b.email.toLowerCase() }).first(); if (!row)
        throw missing(); res.setHeader('Cache-Control', 'no-store'); ok(res, dto(row, fields)); });
    operation(path + '/lookup', 'post', lookup);
    r.post(path + '/guest-cancel', async (req, res) => { const b = parse(lookup, req.body); const row = await db.transaction(async (trx) => { const q = trx('core.bookings').where({ code: b.code, contact_email: b.email.toLowerCase() }).whereNull('user_id'); const old = await q.first(); if (!old)
        throw missing(); await trx('core.showtimes').where('id', old.showtime_id).forUpdate().first(); const booking = await q.forUpdate().first(); if (!booking || booking.status !== 'pending')
        throw new ApiError(409, 'RESOURCE_IN_USE', 'Only pending bookings can be cancelled.'); await trx('core.booking_seats').where('booking_id', booking.id).del(); const [updated] = await trx('core.bookings').where('id', booking.id).update({ status: 'cancelled', cancelled_at: trx.fn.now(), cancel_reason: 'customer' }).returning('*'); return updated; }); res.setHeader('Cache-Control', 'no-store'); ok(res, dto(row, fields)); });
    operation(path + '/guest-cancel', 'post', lookup);
    r.get(path, authenticate, async (req, res) => { const a = actor(res), q = parse(pageSchema, req.query, 400), base = db('core.bookings'); if (a.role === 'customer')
        base.where('user_id', a.id);
    else if (a.role !== 'admin')
        base.where('cinema_id', a.cinemaId); const count = await base.clone().count({ count: '*' }).first(); const rows = await base.orderBy('created_at', q.sortOrder).limit(q.limit).offset((q.page - 1) * q.limit); const totalItems = Number(count?.count ?? 0); ok(res, rows.map(x => dto(x, fields)), { pagination: { page: q.page, limit: q.limit, totalItems, totalPages: Math.ceil(totalItems / q.limit) } }); });
    operation(path, 'get', undefined, pageSchema, 200, true);
    r.get(path + '/:bookingId', authenticate, async (req, res) => { const a = actor(res), q = db('core.bookings').where('id', parse(uuid, req.params.bookingId, 400)); if (a.role === 'customer')
        q.where('user_id', a.id);
    else if (a.role !== 'admin')
        q.where('cinema_id', a.cinemaId); const row = await q.first(); if (!row)
        throw missing(); ok(res, { ...dto(row, fields), seats: (await db('core.booking_seats').where('booking_id', row.id)).map(x => dto(x, ['seat_id', 'price'])), combos: (await db('core.booking_combos').where('booking_id', row.id)).map(x => dto(x, ['combo_id', 'quantity', 'unit_price'])) }); });
    operation(path + '/:bookingId', 'get', undefined, undefined, 200, true);
    r.post(path + '/:bookingId/cancel', authenticate, async (req, res) => { const a = actor(res), id = parse(uuid, req.params.bookingId, 400); const row = await db.transaction(async (trx) => { const q = trx('core.bookings').where({ id }); if (a.role === 'customer')
        q.where('user_id', a.id);
    else if (a.role !== 'admin')
        q.where('cinema_id', a.cinemaId); const old = await q.first(); if (!old)
        throw missing(); await trx('core.showtimes').where('id', old.showtime_id).forUpdate().first(); const b = await q.forUpdate().first(); if (b.status !== 'pending')
        throw new ApiError(409, 'RESOURCE_IN_USE', 'Only pending bookings can be cancelled in this draft.'); await trx('core.booking_seats').where('booking_id', id).del(); const [updated] = await trx('core.bookings').where({ id }).update({ status: 'cancelled', cancelled_at: trx.fn.now(), cancelled_by: a.id, cancel_reason: a.role === 'customer' ? 'customer' : 'staff' }).returning('*'); return updated; }); ok(res, dto(row, fields)); });
    operation(path + '/:bookingId/cancel', 'post', undefined, undefined, 200, true);
    r.post(path + '/check-in', authenticate, async (req, res) => { const a = actor(res); if (!['admin', 'manager', 'staff'].includes(a.role))
        throw new ApiError(403, 'FORBIDDEN', 'Permission denied.'); const schema = z.object({ qrToken: z.string().regex(/^[a-f0-9]{64}$/) }).strict(); const b = parse(schema, req.body); const row = await db.transaction(async (trx) => { const q = trx('core.bookings').where('qr_token', b.qrToken); if (a.role !== 'admin')
        q.where('cinema_id', a.cinemaId); const old = await q.forUpdate().first(); if (!old)
        throw missing(); if (old.status !== 'paid')
        throw new ApiError(409, 'RESOURCE_IN_USE', 'Booking is not eligible for check-in.'); const [updated] = await trx('core.bookings').where('id', old.id).update({ status: 'checked_in', checked_in_at: trx.fn.now(), checked_in_by: a.id }).returning('*'); return updated; }); ok(res, dto(row, fields)); });
    operation(path + '/check-in', 'post', z.object({ qrToken: z.string() }), undefined, 200, true);
    return r;
}
