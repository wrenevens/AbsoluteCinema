import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { parse, format, seatType, money, missing } from '../../http/validation.js';
import { ok } from '../../http/responses.js';
import { operation } from '../shared/crud.router.js';
const priceBody = z.object({ price: money }).strict();
const dto = (r: {
    format: string;
    seat_type: string;
    price: number;
}) => ({ format: r.format, seatType: r.seat_type, price: r.price });
export function createSeatPricesRouter() { const r = Router(), path = '/seat-prices', item = path + '/:format/:seatType'; r.get(path, async (_req, res) => ok(res, (await db('core.seat_prices').orderBy(['format', 'seat_type'])).map(dto))); operation(path, 'get'); r.get(item, async (req, res) => { const row = await db('core.seat_prices').where({ format: parse(format, req.params.format, 400), seat_type: parse(seatType, req.params.seatType, 400) }).first(); if (!row)
    throw missing(); ok(res, dto(row)); }); operation(item, 'get'); r.put(item, authenticate, authorize('pricing:write'), async (req, res) => { const [row] = await db('core.seat_prices').insert({ format: parse(format, req.params.format, 400), seat_type: parse(seatType, req.params.seatType, 400), price: parse(priceBody, req.body).price }).onConflict(['format', 'seat_type']).merge().returning('*'); ok(res, dto(row)); }); operation(item, 'put', priceBody, undefined, 200, true); return r; }
