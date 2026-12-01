import type { Knex } from 'knex';
import type {
  CinemaDto,
  CreateCinemaBody,
  ListCinemasQuery,
  UpdateCinemaBody,
} from './cinema.schemas.js';

type CinemaJoinedRow = {
  id: string;
  name: string;
  address: string;
  city: string;
  phone_number: string | null;
  created_at: Date | string;
};

function toDto(row: CinemaJoinedRow): CinemaDto {
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    city: row.city,
    phoneNumber: row.phone_number ?? null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function createCinemaRepository(db: Knex) {
  const baseQuery = (trx: Knex | Knex.Transaction = db) =>
    trx('core.cinemas as c')
      .join('core.cinema_details as cd', 'cd.cinema_id', 'c.id')
      .select(
        'c.id',
        'c.name',
        'cd.address',
        'cd.city',
        'cd.phone_number',
        'c.created_at',
      );

  return {
    async list(query: ListCinemasQuery): Promise<{ items: CinemaDto[]; totalItems: number }> {
      const filtered = db('core.cinemas as c').join(
        'core.cinema_details as cd',
        'cd.cinema_id',
        'c.id',
      );

      if (query.search) {
        filtered.where((qb) => {
          qb.whereILike('c.name', `%${query.search}%`).orWhereILike(
            'cd.city',
            `%${query.search}%`,
          );
        });
      }
      if (query.city) {
        filtered.whereILike('cd.city', query.city);
      }

      const countRow = await filtered
        .clone()
        .count<{ count: string | number }[]>({ count: '*' })
        .first();
      const totalItems = Number(countRow?.count ?? 0);

      const sortMap: Record<ListCinemasQuery['sortBy'], string> = {
        name: 'c.name',
        city: 'cd.city',
        createdAt: 'c.created_at',
      };
      const offset = (query.page - 1) * query.limit;

      const rows = (await filtered
        .clone()
        .select('c.id', 'c.name', 'cd.address', 'cd.city', 'cd.phone_number', 'c.created_at')
        .orderBy(sortMap[query.sortBy], query.sortOrder)
        .limit(query.limit)
        .offset(offset)) as CinemaJoinedRow[];

      return { items: rows.map(toDto), totalItems };
    },

    async findById(id: string): Promise<CinemaDto | null> {
      const row = (await baseQuery().where('c.id', id).first()) as CinemaJoinedRow | undefined;
      return row ? toDto(row) : null;
    },

    async create(input: CreateCinemaBody): Promise<CinemaDto> {
      return db.transaction(async (trx) => {
        const [cinema] = await trx('core.cinemas')
          .insert({ name: input.name })
          .returning(['id', 'name', 'created_at']);

        const [details] = await trx('core.cinema_details')
          .insert({
            cinema_id: cinema.id,
            address: input.address,
            city: input.city,
            phone_number: input.phoneNumber ?? null,
          })
          .returning(['address', 'city', 'phone_number']);

        return toDto({
          id: cinema.id,
          name: cinema.name,
          address: details.address,
          city: details.city,
          phone_number: details.phone_number,
          created_at: cinema.created_at,
        });
      });
    },

    async update(id: string, input: UpdateCinemaBody): Promise<CinemaDto | null> {
      return db.transaction(async (trx) => {
        const existing = await trx('core.cinemas').where({ id }).first();
        if (!existing) return null;

        if (input.name !== undefined) {
          await trx('core.cinemas').where({ id }).update({ name: input.name });
        }

        const detailUpdates: Record<string, unknown> = {};
        if (input.address !== undefined) detailUpdates.address = input.address;
        if (input.city !== undefined) detailUpdates.city = input.city;
        if (input.phoneNumber !== undefined) detailUpdates.phone_number = input.phoneNumber;

        if (Object.keys(detailUpdates).length > 0) {
          await trx('core.cinema_details').where({ cinema_id: id }).update(detailUpdates);
        }

        const updated = (await baseQuery(trx).where('c.id', id).first()) as CinemaJoinedRow;
        return toDto(updated);
      });
    },

    async delete(id: string): Promise<boolean> {
      const deleted = await db('core.cinemas').where({ id }).del();
      return deleted > 0;
    },
  };
}

export type CinemaRepository = ReturnType<typeof createCinemaRepository>;
