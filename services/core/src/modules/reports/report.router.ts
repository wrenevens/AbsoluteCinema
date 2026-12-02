import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { authenticate, authorize, actor } from '../../middleware/auth.js';
import { parse, uuid, missing } from '../../http/validation.js';
import { ok } from '../../http/responses.js';
import { operation } from '../shared/crud.router.js';
const query = z.object({ cinemaId: uuid.optional(), movieId: uuid.optional(), from: z.iso.datetime({ offset: true }).optional(), to: z.iso.datetime({ offset: true }).optional() }).strict();
export function createReportsRouter() { const r = Router(); r.get('/reports/summary', authenticate, authorize('reports:read'), async (req, res) => { const a = actor(res), q = parse(query, req.query, 400); if (a.role !== 'admin' && q.cinemaId && q.cinemaId !== a.cinemaId)
    throw missing(); const b = db('core.bookings as b').join('core.showtimes as s', 's.id', 'b.showtime_id').whereIn('b.status', ['paid', 'checked_in']); const cinema = a.role === 'admin' ? q.cinemaId : a.cinemaId; if (cinema)
    b.where('b.cinema_id', cinema); if (q.movieId)
    b.where('s.movie_id', q.movieId); if (q.from)
    b.where('b.paid_at', '>=', q.from); if (q.to)
    b.where('b.paid_at', '<', q.to); const totals = await b.clone().sum({ revenue: 'b.total_amount' }).count({ bookings: 'b.id' }).first(); const tickets = await b.clone().join('core.booking_seats as bs', 'bs.booking_id', 'b.id').count({ tickets: 'bs.seat_id' }).first(); ok(res, { revenue: Number(totals?.revenue ?? 0), bookings: Number(totals?.bookings ?? 0), tickets: Number(tickets?.tickets ?? 0) }); }); operation('/reports/summary', 'get', undefined, query, 200, true); return r; }
