import type { Knex } from 'knex';
import type { GenreDto, ListGenresQuery } from './genre.schemas.js';

type GenreRow = {
  id: string;
  name: string;
  created_at: Date | string;
};

function toDto(row: GenreRow): GenreDto {
  return {
    id: row.id,
    name: row.name,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function createGenreRepository(db: Knex) {
  const table = () => db<GenreRow>('core.genres');

  return {
    async list(query: ListGenresQuery): Promise<{ items: GenreDto[]; totalItems: number }> {
      const base = table();
      if (query.search) {
        base.whereILike('name', `%${query.search}%`);
      }

      const countRow = await base
        .clone()
        .count<{ count: string | number }[]>({ count: '*' })
        .first();
      const totalItems = Number(countRow?.count ?? 0);

      const sortColumn = query.sortBy === 'createdAt' ? 'created_at' : 'name';
      const offset = (query.page - 1) * query.limit;
      const rows = await base
        .clone()
        .select('id', 'name', 'created_at')
        .orderBy(sortColumn, query.sortOrder)
        .limit(query.limit)
        .offset(offset);

      return { items: rows.map(toDto), totalItems };
    },

    async findById(id: string): Promise<GenreDto | null> {
      const row = await table().select('id', 'name', 'created_at').where({ id }).first();
      return row ? toDto(row) : null;
    },

    async create(input: { name: string }): Promise<GenreDto> {
      const [row] = await table()
        .insert({ name: input.name })
        .returning(['id', 'name', 'created_at']);
      return toDto(row);
    },

    async update(id: string, input: { name: string }): Promise<GenreDto | null> {
      const [row] = await table()
        .where({ id })
        .update({ name: input.name })
        .returning(['id', 'name', 'created_at']);
      return row ? toDto(row) : null;
    },

    async delete(id: string): Promise<boolean> {
      const deleted = await table().where({ id }).del();
      return deleted > 0;
    },
  };
}

export type GenreRepository = ReturnType<typeof createGenreRepository>;
