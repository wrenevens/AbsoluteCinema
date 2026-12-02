import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { authenticate, authorize, scopeToCinema, actor } from '../../middleware/auth.js';
import { parse, uuid, format, pageSchema, columns, dto, missing } from '../../http/validation.js';
import { ApiError } from '../../http/errors.js';
import { ok, created, noContent } from '../../http/responses.js';
import { operation } from '../shared/crud.router.js';
const body = z.object({ cinemaId: uuid, auditoriumId: uuid.nullable().optional(), movieId: uuid, startTime: z.iso.datetime({ offset: true }), endTime: z.iso.datetime({ offset: true }), format, status: z.enum(['draft', 'scheduled', 'on_sale', 'started', 'completed', 'cancelled']).default('draft') }).strict();
const patch = body.omit({ cinemaId: true }).partial();
const query = pageSchema.extend({ cinemaId: uuid.optional(), movieId: uuid.optional(), format: format.optional(), date: z.iso.date().optional(), status: z.enum(['draft', 'scheduled', 'on_sale', 'started', 'completed', 'cancelled']).optional() }).strict();
const fields = ['id', 'cinema_id', 'auditorium_id', 'movie_id', 'start_time', 'end_time', 'format', 'status', 'created_at'];
function validate(s: Record<string, unknown>) { if (new Date(String(s.end_time)) <= new Date(String(s.start_time)))
    throw new ApiError(422, 'VALIDATION_ERROR', 'End time must be after start time.'); if (!s.auditorium_id && !['draft', 'scheduled', 'cancelled'].includes(String(s.status)))
    throw new ApiError(422, 'VALIDATION_ERROR', 'Auditorium required.'); }
export function createShowtimesRouter() {
    const r = Router(), path = '/showtimes', item = path + '/:showtimeId', guard = [authenticate, authorize('showtimes:write')];
    r.get(path, async (req, res) => { const q = parse(query, req.query, 400), base = db('core.showtimes').whereIn('status', ['scheduled', 'on_sale', 'started', 'completed']); for (const key of ['cinemaId', 'movieId', 'format', 'status'] as const)
        if (q[key])
            base.where(columns({ [key]: q[key] })); if (q.date)
        base.whereRaw("(start_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = ?", [q.date]); const count = await base.clone().count({ count: '*' }).first(); const rows = await base.orderBy('start_time', q.sortOrder).orderBy('id').limit(q.limit).offset((q.page - 1) * q.limit); const totalItems = Number(count?.count ?? 0); ok(res, rows.map(s => dto(s, fields)), { pagination: { page: q.page, limit: q.limit, totalItems, totalPages: Math.ceil(totalItems / q.limit) } }); });
    operation(path, 'get', undefined, query);
    r.get('/admin/showtimes', ...guard, async (req, res) => { const q = parse(query, req.query, 400), a = actor(res), base = db('core.showtimes'); if (a.role !== 'admin')
        base.where('cinema_id', a.cinemaId); for (const key of ['cinemaId', 'movieId', 'format', 'status'] as const)
        if (q[key])
            base.where(columns({ [key]: q[key] })); if (q.date)
        base.whereRaw("(start_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = ?", [q.date]); const count = await base.clone().count({ count: '*' }).first(); const rows = await base.orderBy('start_time', q.sortOrder).limit(q.limit).offset((q.page - 1) * q.limit); const totalItems = Number(count?.count ?? 0); ok(res, rows.map(s => dto(s, fields)), { pagination: { page: q.page, limit: q.limit, totalItems, totalPages: Math.ceil(totalItems / q.limit) } }); });
    operation('/admin/showtimes', 'get', undefined, query, 200, true);
    r.get(item, async (req, res) => { const row = await db('core.showtimes').where('id', parse(uuid, req.params.showtimeId, 400)).whereIn('status', ['scheduled', 'on_sale', 'started', 'completed']).first(); if (!row)
        throw missing(); ok(res, dto(row, fields)); });
    operation(item, 'get');
    r.post(path, ...guard, async (req, res) => { const b = parse(body, req.body), a = actor(res); if (a.role !== 'admin' && b.cinemaId !== a.cinemaId)
        throw missing(); const data = { ...columns(b), created_by: a.id }; validate(data); const row = await db.transaction(async (trx) => { if (b.auditoriumId)
        await trx('core.auditoriums').where('id', b.auditoriumId).forUpdate().first(); const [s] = await trx('core.showtimes').insert(data).returning('*'); return s; }); created(res, dto(row, fields), '/api/v1/showtimes/' + row.id); });
    operation(path, 'post', body, undefined, 201, true);
    r.patch(item, ...guard, scopeToCinema(), async (req, res) => { const id = parse(uuid, req.params.showtimeId, 400), b = parse(patch, req.body, 400); const row = await db.transaction(async (trx) => { const old = await trx('core.showtimes').where({ id }).forUpdate().first(); if (!old)
        throw missing(); const data = { ...old, ...columns(b) }; validate(data); if (await trx('core.bookings').where('showtime_id', id).first())
        throw new ApiError(409, 'RESOURCE_IN_USE', 'Showtime has bookings.'); if (data.auditorium_id)
        await trx('core.auditoriums').where('id', data.auditorium_id).forUpdate().first(); if (!Object.keys(b).length)
        return old; const [s] = await trx('core.showtimes').where({ id }).update(columns(b)).returning('*'); return s; }); ok(res, dto(row, fields)); });
    operation(item, 'patch', patch, undefined, 200, true);
    r.delete(item, ...guard, scopeToCinema(), async (req, res) => { try {
        if (!await db('core.showtimes').where('id', parse(uuid, req.params.showtimeId, 400)).del())
            throw missing();
    }
    catch (e) {
        if ((e as {
            code?: string;
        }).code === '23503')
            throw new ApiError(409, 'RESOURCE_IN_USE', 'Showtime is in use.');
        throw e;
    } noContent(res); });
    operation(item, 'delete', undefined, undefined, 204, true);
    r.get(item + '/seats', async (req, res) => { const id = parse(uuid, req.params.showtimeId, 400); const s = await db('core.showtimes').where({ id }).whereIn('status', ['scheduled', 'on_sale', 'started', 'completed']).first(); if (!s)
        throw missing(); if (!s.auditorium_id) {
        ok(res, []);
        return;
    } const rows = await db('core.seats as s').leftJoin('core.seat_prices as p', function () { this.on('p.seat_type', '=', 's.type').andOnVal('p.format', '=', s.format); }).where('s.auditorium_id', s.auditorium_id).whereNull('s.archived_at').select('s.id', 's.row_no', 's.col_no', 's.type', 'p.price'); const holds = await db('core.seat_holds').where('showtime_id', id).where('expires_at', '>', db.fn.now()).pluck('seat_id'); const booked = await db('core.booking_seats as bs').join('core.bookings as b', 'b.id', 'bs.booking_id').where('bs.showtime_id', id).where(w => w.whereIn('b.status', ['paid', 'checked_in']).orWhere(v => v.where('b.status', 'pending').where('b.hold_expires_at', '>', db.fn.now()))).pluck('bs.seat_id'); ok(res, rows.map(row => ({ ...dto(row, ['id', 'row_no', 'col_no', 'type', 'price']), status: booked.includes(row.id) ? 'booked' : holds.includes(row.id) ? 'held' : 'available' }))); });
    operation(item + '/seats', 'get');
    return r;
}
