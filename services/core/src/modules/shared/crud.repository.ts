import type { Knex } from 'knex';
import { ApiError } from '../../http/errors.js';
import { columns, dto, missing, snake } from '../../http/validation.js';
export interface Resource {
    table: string;
    fields: string[];
    base: string[];
    details?: string;
    detailKey?: string;
    detailFields?: string[];
    search?: string[];
    filters?: string[];
    movie?: boolean;
    archive?: boolean;
    sort: string[];
    parent?: string;
}
export type Input = Record<string, unknown>;
export type Query = {
    page: number;
    limit: number;
    sortBy: string;
    sortOrder: 'asc' | 'desc';
    search?: string;
} & Input;
export function createRepository(db: Knex, spec: Resource) {
    const base = (k: Knex) => k('core.' + spec.table + ' as b').modify(q => { if (spec.details)
        q.join('core.' + spec.details + ' as d', 'd.' + spec.detailKey, 'b.id'); if (spec.archive)
        q.whereNull('b.archived_at'); });
    const column = (key: string) => ((spec.detailFields ?? []).includes(snake(key)) ? 'd.' : 'b.') + snake(key);
    const select = (q: Knex.QueryBuilder) => q.select([...spec.fields.map(f => column(f) + ' as ' + f)]);
    async function map(k: Knex, rows: Input[]): Promise<Input[]> {
        const links = spec.movie && rows.length ? await k('core.movie_genres').whereIn('movie_id', rows.map(r => String(r.id))).select('movie_id', 'genre_id') : [];
        return rows.map(row => ({ ...dto(row, spec.fields), ...(spec.movie ? { releaseDate: row.release_date instanceof Date ? row.release_date.toISOString().slice(0, 10) : row.release_date, genreIds: links.filter(l => l.movie_id === row.id).map(l => l.genre_id) } : {}) }));
    }
    async function find(id: string, k: Knex = db) { const row = await select(base(k).where('b.id', id)).first(); return row ? (await map(k, [row]))[0] : null; }
    async function genres(k: Knex, id: string, input: Input) { if (!spec.movie || input.genreIds === undefined)
        return; const ids = input.genreIds as string[]; const found = await k('core.genres').whereIn('id', ids).select('id'); if (found.length !== ids.length)
        throw new ApiError(422, 'GENRE_NOT_FOUND', 'Genre not found.'); await k('core.movie_genres').where('movie_id', id).del(); await k('core.movie_genres').insert(ids.map(genre_id => ({ movie_id: id, genre_id }))); }
    const pick = (input: Input, fields: string[]) => Object.fromEntries(Object.entries(columns(input)).filter(([k]) => fields.includes(k)));
    return { find,
        async list(query: Query, scope: Input = {}) {
            const q = base(db);
            for (const [k, v] of Object.entries(scope))
                q.where(column(k), v as string);
            for (const k of spec.filters ?? [])
                if (query[k] !== undefined) {
                    if (k === 'genreId')
                        q.whereExists(db('core.movie_genres as g').select(db.raw('1')).whereRaw('g.movie_id = b.id').where('g.genre_id', String(query[k])));
                    else
                        q.where(column(k), query[k] as string);
                }
            if (query.search && spec.search?.length)
                q.where(w => { for (const k of spec.search ?? [])
                    w.orWhereILike(column(k), '%' + query.search + '%'); });
            const count = await q.clone().count({ count: '*' }).first();
            const rows = await select(q).orderBy(column(query.sortBy), query.sortOrder).orderBy('b.id').limit(query.limit).offset((query.page - 1) * query.limit);
            return { items: await map(db, rows), totalItems: Number(count?.count ?? 0) };
        },
        async create(input: Input) { return db.transaction(async (trx) => { const [row] = await trx('core.' + spec.table).insert(pick(input, spec.base)).returning('id'); const id = String(row.id); if (spec.details)
            await trx('core.' + spec.details).insert({ [spec.detailKey!]: id, ...pick(input, spec.detailFields ?? []) }); await genres(trx, id, input); return (await find(id, trx))!; }); },
        async update(id: string, input: Input) { return db.transaction(async (trx) => { const lock = await trx('core.' + spec.table).where({ id }).modify(q => { if (spec.archive)
            q.whereNull('archived_at'); }).forUpdate().first(); if (!lock)
            throw missing(); if (spec.table === 'auditoriums' && ('width' in input || 'height' in input) && await trx('core.showtimes').where('auditorium_id', id).whereIn('status', ['scheduled', 'on_sale', 'started']).first())
            throw new ApiError(409, 'RESOURCE_IN_USE', 'Room has active showtimes.'); const a = pick(input, spec.base); if (Object.keys(a).length)
            await trx('core.' + spec.table).where({ id }).update(a); const b = pick(input, spec.detailFields ?? []); if (spec.details && Object.keys(b).length)
            await trx('core.' + spec.details).where(spec.detailKey!, id).update(b); await genres(trx, id, input); return (await find(id, trx))!; }); },
        async remove(id: string) { try {
            await db.transaction(async (trx) => { const q = trx('core.' + spec.table).where({ id }); if (spec.table === 'auditoriums') {
                if (!await q.clone().forUpdate().first())
                    throw missing();
                if (await trx('core.seats').where('auditorium_id', id).whereNull('archived_at').first())
                    throw new ApiError(409, 'RESOURCE_IN_USE', 'Active seats still exist.');
                await trx('core.seats').where('auditorium_id', id).whereNotNull('archived_at').del();
            } const n = spec.archive ? await q.whereNull('archived_at').update({ archived_at: trx.fn.now() }) : await q.del(); if (!n)
                throw missing(); });
        }
        catch (e) {
            if ((e as {
                code?: string;
            }).code === '23503')
                throw new ApiError(409, 'RESOURCE_IN_USE', 'Resource is in use.');
            throw e;
        } }
    };
}
