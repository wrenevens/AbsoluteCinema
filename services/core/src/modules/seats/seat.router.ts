import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { authenticate, authorize, scopeToCinema } from '../../middleware/auth.js';
import { parse, uuid, seatType, pageSchema, missing, columns, snake } from '../../http/validation.js';
import { ok, created, noContent } from '../../http/responses.js';
import { seatBody, layoutBody } from './seat.schemas.js';
import { layout, replace, activeSeats, seatDto, lockRoom } from './seat.repository.js';
import { operation } from '../shared/crud.router.js';
export function createSeatsRouter() {
    const r = Router(), path = '/auditoriums/:auditoriumId/seats', item = '/seats/:seatId', guard = [authenticate, authorize('venues:write'), scopeToCinema()];
    const q = pageSchema.extend({ rowNo: z.coerce.number().int().min(1).optional(), colNo: z.coerce.number().int().min(1).optional(), type: seatType.optional(), sortBy: z.enum(['rowNo', 'colNo', 'createdAt']).default('rowNo') }).strict();
    r.get(path, async (req, res) => { const id = parse(uuid, req.params.auditoriumId, 400), query = parse(q, req.query, 400); if (!await db('core.auditoriums').where({ id }).first())
        throw missing(); const base = activeSeats().where('auditorium_id', id); for (const key of ['rowNo', 'colNo', 'type'] as const)
        if (query[key] !== undefined)
            base.where(snake(key), query[key]!); const count = await base.clone().count({ count: '*' }).first(); const rows = await base.orderBy(snake(query.sortBy), query.sortOrder).orderBy('id').limit(query.limit).offset((query.page - 1) * query.limit); const totalItems = Number(count?.count ?? 0); ok(res, rows.map(seatDto), { pagination: { page: query.page, limit: query.limit, totalItems, totalPages: Math.ceil(totalItems / query.limit) } }); });
    operation(path, 'get', undefined, q);
    r.get(path + '/layout', async (req, res) => ok(res, await layout(parse(uuid, req.params.auditoriumId, 400))));
    operation(path + '/layout', 'get');
    r.put(path + '/layout', ...guard, async (req, res) => ok(res, await replace(parse(uuid, req.params.auditoriumId, 400), parse(layoutBody, req.body).seats)));
    operation(path + '/layout', 'put', layoutBody, undefined, 200, true);
    r.post(path, ...guard, async (req, res) => { const id = parse(uuid, req.params.auditoriumId, 400), b = parse(seatBody, req.body); const row = await db.transaction(async (trx) => { await lockRoom(trx, id); const [s] = await trx('core.seats').insert({ auditorium_id: id, ...columns(b) }).returning('*'); return s; }); created(res, seatDto(row), '/api/v1/seats/' + row.id); });
    operation(path, 'post', seatBody, undefined, 201, true);
    r.patch(item, ...guard, async (req, res) => { const id = parse(uuid, req.params.seatId, 400), b = parse(seatBody.partial(), req.body, 400); const row = await db.transaction(async (trx) => { const s = await activeSeats(trx).where({ id }).first(); if (!s)
        throw missing(); await lockRoom(trx, s.auditorium_id); if (!Object.keys(b).length)
        return s; const [updated] = await activeSeats(trx).where({ id }).update(columns(b)).returning('*'); if (!updated)
        throw missing(); return updated; }); ok(res, seatDto(row)); });
    operation(item, 'patch', seatBody.partial(), undefined, 200, true);
    r.delete(item, ...guard, async (req, res) => { const id = parse(uuid, req.params.seatId, 400); await db.transaction(async (trx) => { const s = await activeSeats(trx).where({ id }).first(); if (!s)
        throw missing(); await lockRoom(trx, s.auditorium_id); if (!await activeSeats(trx).where({ id }).update({ archived_at: trx.fn.now() }))
        throw missing(); }); noContent(res); });
    operation(item, 'delete', undefined, undefined, 204, true);
    return r;
}
