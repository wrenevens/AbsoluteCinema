import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { authenticate, authorize, scopeToCinema } from '../../middleware/auth.js';
import { created, noContent, ok } from '../../http/responses.js';
import { parse, uuid, missing, pageSchema } from '../../http/validation.js';
import { ApiError } from '../../http/errors.js';
import { createRepository, type Resource, type Query, type Input } from './crud.repository.js';
export interface Definition extends Resource {
    path: string;
    idParam: string;
    schema: z.ZodObject;
    query: z.ZodObject;
    permission: string;
    parentPath?: string;
    parentParam?: string;
}
export const specs: Record<string, unknown> = {};
export function registerSpec(path: string, method: string, operation: unknown) { const key = path.replace(/:([A-Za-z]+)/g, '{$1}'); const entry = (specs[key] ??= {}) as Record<string, unknown>; entry[method] = operation; }
export function operation(path: string, method: string, body?: z.ZodType, query?: z.ZodObject, status = 200, secured = false) { const parameters = [...path.matchAll(/:([A-Za-z]+)/g)].map(x => ({ name: x[1], in: 'path', required: true, schema: { type: 'string' } })); if (query)
    for (const [name, schema] of Object.entries(query.shape))
        parameters.push({ name, in: 'query', required: false, schema: z.toJSONSchema(schema as z.ZodType, { io: 'input', unrepresentable: 'any' }) as {
                type: string;
            } }); registerSpec(path, method, { summary: method.toUpperCase() + ' ' + path, parameters, ...(secured ? { security: [{ bearerAuth: [] }] } : {}), ...(body ? { requestBody: { required: true, content: { 'application/json': { schema: z.toJSONSchema(body, { io: 'input', unrepresentable: 'any' }) } } } } : {}), responses: { [status]: { description: 'Success', ...(status === 204 ? {} : { content: { 'application/json': { schema: { type: 'object', required: ['success', 'data', 'meta'], properties: { success: { const: true }, data: {}, meta: {} } } } } }) }, 400: { description: 'Invalid request' }, 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' }, 404: { description: 'Not found' }, 409: { description: 'Conflict' }, 422: { description: 'Validation error' } } }); }
export function createCrudRouter(def: Definition) {
    const r = Router();
    const repo = createRepository(db, def);
    const collection = def.parentPath ?? def.path;
    const item = def.path + '/:' + def.idParam;
    const q = pageSchema.extend({ sortBy: z.enum(def.sort as [
            string,
            ...string[]
        ]).default(def.sort[0]), ...def.query.shape }).strict();
    const patch = def.schema.partial().strict();
    const parent = async (req: Request) => { if (!def.parentParam)
        return {}; const id = parse(uuid, req.params[def.parentParam], 400); const table = def.parent === 'cinema_id' ? 'cinemas' : 'auditoriums'; if (!await db('core.' + table).where({ id }).first())
        throw missing(); return { [def.parentParam]: id }; };
    const guard: RequestHandler[] = [authenticate, authorize(def.permission)];
    if (def.parent)
        guard.push(scopeToCinema());
    const id = (req: Request) => parse(uuid, req.params[def.idParam], 400);
    r.get(collection, async (req, res) => { const query = parse(q, req.query, 400) as Query; const { items, totalItems } = await repo.list(query, await parent(req)); ok(res, items, { pagination: { page: query.page, limit: query.limit, totalItems, totalPages: Math.ceil(totalItems / query.limit) } }); });
    operation(collection, 'get', undefined, q);
    r.get(item, async (req, res) => { const row = await repo.find(id(req)); if (!row)
        throw missing(); ok(res, row); });
    operation(item, 'get');
    const validate = (body: unknown, partial = false) => { if (def.movie && (!partial || Object.hasOwn((body ?? {}) as object, 'genreIds')) && (!Array.isArray((body as Input)?.genreIds) || !(body as Input).genreIds || ((body as Input).genreIds as unknown[]).length === 0))
        throw new ApiError(422, 'MOVIE_GENRE_REQUIRED', 'At least one genre is required.'); return parse(partial ? patch : def.schema, body, partial ? 400 : 422) as Input; };
    r.post(collection, ...guard, async (req, res) => { const row = await repo.create({ ...validate(req.body), ...await parent(req) }); created(res, row, '/api/v1' + def.path + '/' + row.id); });
    operation(collection, 'post', def.schema, undefined, 201, true);
    r.patch(item, ...guard, async (req, res) => { ok(res, await repo.update(id(req), validate(req.body, true))); });
    operation(item, 'patch', patch, undefined, 200, true);
    r.delete(item, ...guard, async (req, res) => { await repo.remove(id(req)); noContent(res); });
    operation(item, 'delete', undefined, undefined, 204, true);
    return r;
}
