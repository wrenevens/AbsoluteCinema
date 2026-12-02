import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { authenticate, actor, authorize } from '../../middleware/auth.js';
import { parse, uuid, pageSchema, dto, columns, missing, str } from '../../http/validation.js';
import { ok } from '../../http/responses.js';
import { operation } from '../shared/crud.router.js';
const fields = ['id', 'email', 'role', 'cinema_id', 'full_name', 'phone_number', 'date_of_birth', 'created_at', 'locked_at', 'email_verified_at'];
const profile = z.object({ fullName: str(100).nullable().optional(), phoneNumber: z.string().max(20).nullable().optional(), dateOfBirth: z.iso.date().nullable().optional() }).strict();
const manage = z.object({ role: z.enum(['customer', 'staff', 'manager', 'admin']), cinemaId: uuid.nullable(), locked: z.boolean() }).strict().refine(b => ['staff', 'manager'].includes(b.role) === (b.cinemaId !== null));
const base = () => db('core.users as u').join('auth.accounts as a', 'a.user_id', 'u.id').join('auth.user_roles as r', 'r.user_id', 'u.id').leftJoin('core.user_profiles as p', 'p.user_id', 'u.id').select('u.id', 'u.created_at', 'a.email', 'a.locked_at', 'a.email_verified_at', 'r.role', 'r.cinema_id', 'p.full_name', 'p.phone_number', 'p.date_of_birth');
const read = async (id: string) => { const row = await base().where('u.id', id).first(); if (!row)
    throw missing(); return { ...dto(row, fields), dateOfBirth: row.date_of_birth instanceof Date ? row.date_of_birth.toISOString().slice(0, 10) : row.date_of_birth }; };
export function createUsersRouter() {
    const r = Router();
    r.get('/users/me', authenticate, async (_req, res) => ok(res, await read(actor(res).id)));
    operation('/users/me', 'get', undefined, undefined, 200, true);
    r.patch('/users/me', authenticate, async (req, res) => { const id = actor(res).id, b = parse(profile, req.body, 400); if (Object.keys(b).length)
        await db('core.user_profiles').insert({ user_id: id, ...columns(b) }).onConflict('user_id').merge(); ok(res, await read(id)); });
    operation('/users/me', 'patch', profile, undefined, 200, true);
    r.get('/users', authenticate, authorize('users:write'), async (req, res) => { const q = parse(pageSchema, req.query, 400), count = await db('core.users').count({ count: '*' }).first(), totalItems = Number(count?.count ?? 0); const rows = await base().orderBy('u.created_at', q.sortOrder).limit(q.limit).offset((q.page - 1) * q.limit); ok(res, rows.map(x => dto(x, fields)), { pagination: { page: q.page, limit: q.limit, totalItems, totalPages: Math.ceil(totalItems / q.limit) } }); });
    operation('/users', 'get', undefined, pageSchema, 200, true);
    r.get('/users/:userId', authenticate, authorize('users:write'), async (req, res) => ok(res, await read(parse(uuid, req.params.userId, 400))));
    operation('/users/:userId', 'get', undefined, undefined, 200, true);
    r.patch('/users/:userId', authenticate, authorize('users:write'), async (req, res) => { const id = parse(uuid, req.params.userId, 400), b = parse(manage, req.body); if (id === actor(res).id)
        throw new (await import('../../http/errors.js')).ApiError(409, 'RESOURCE_IN_USE', 'Cannot change own admin role.'); await db.transaction(async (trx) => { if (!await trx('auth.accounts').where('user_id', id).forUpdate().first())
        throw missing(); await trx('auth.user_roles').where('user_id', id).update({ role: b.role, cinema_id: b.cinemaId }); await trx('auth.accounts').where('user_id', id).update({ locked_at: b.locked ? trx.fn.now() : null }); await trx('auth.refresh_tokens').where('user_id', id).update({ revoked_at: trx.fn.now() }); }); ok(res, await read(id)); });
    operation('/users/:userId', 'patch', manage, undefined, 200, true);
    return r;
}
