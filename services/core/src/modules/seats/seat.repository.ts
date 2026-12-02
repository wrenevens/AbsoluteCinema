import type { Knex } from 'knex';
import { db } from '../../db.js';
import { ApiError } from '../../http/errors.js';
import { dto, columns, missing } from '../../http/validation.js';
const fields = ['id', 'auditorium_id', 'row_no', 'col_no', 'type', 'created_at'];
export const seatDto = (row: Record<string, unknown>) => dto(row, fields);
export const activeSeats = (k: Knex = db) => k('core.seats').whereNull('archived_at');
export async function layout(id: string, k: Knex = db) { const a = await k('core.auditoriums').where({ id }).first(); if (!a)
    throw missing(); const rows = await activeSeats(k).where('auditorium_id', id).orderBy(['row_no', 'col_no']); return { width: a.width, height: a.height, seats: rows.map(seatDto) }; }
export async function lockRoom(k: Knex, id: string) { if (!await k('core.auditoriums').where({ id }).forUpdate().first())
    throw missing(); if (await k('core.showtimes').where('auditorium_id', id).whereIn('status', ['scheduled', 'on_sale', 'started']).first())
    throw new ApiError(409, 'RESOURCE_IN_USE', 'Room has active showtimes.'); }
export async function replace(id: string, seats: Record<string, unknown>[]) { return db.transaction(async (trx) => { await lockRoom(trx, id); await activeSeats(trx).where('auditorium_id', id).update({ archived_at: trx.fn.now() }); for (let i = 0; i < seats.length; i += 500)
    await trx('core.seats').insert(seats.slice(i, i + 500).map(s => ({ auditorium_id: id, ...columns(s) }))); return layout(id, trx); }); }
