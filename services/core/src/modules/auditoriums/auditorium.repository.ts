import type { Knex } from 'knex';
import type {
  AuditoriumDto,
  CreateAuditoriumBody,
  ListAuditoriumsQuery,
  UpdateAuditoriumBody,
} from './auditorium.schemas.js';

type AuditoriumRow = {
  id: string;
  cinema_id: string;
  name: string;
  width: number;
  height: number;
  created_at: Date | string;
};

function toDto(row: AuditoriumRow): AuditoriumDto {
  return {
    id: row.id,
    cinemaId: row.cinema_id,
    name: row.name,
    width: row.width,
    height: row.height,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function createAuditoriumRepository(db: Knex) {
  const table = () => db<AuditoriumRow>('core.auditoriums');

  return {
    /** Owning cinema of an auditorium; used for manager cinema scope. */
    async getCinemaId(auditoriumId: string): Promise<string | null> {
      const row = await table().select('cinema_id').where({ id: auditoriumId }).first();
      return row?.cinema_id ?? null;
    },

    async cinemaExists(cinemaId: string): Promise<boolean> {
      const row = await db('core.cinemas').select('id').where({ id: cinemaId }).first();
      return Boolean(row);
    },

    async listByCinema(
      cinemaId: string,
      query: ListAuditoriumsQuery,
    ): Promise<{ items: AuditoriumDto[]; totalItems: number }> {
      const base = table().where({ cinema_id: cinemaId });

      const countRow = await base
        .clone()
        .count<{ count: string | number }[]>({ count: '*' })
        .first();
      const totalItems = Number(countRow?.count ?? 0);

      const sortColumn = query.sortBy === 'createdAt' ? 'created_at' : 'name';
      const offset = (query.page - 1) * query.limit;

      const rows = await base
        .clone()
        .select('id', 'cinema_id', 'name', 'width', 'height', 'created_at')
        .orderBy(sortColumn, query.sortOrder)
        .limit(query.limit)
        .offset(offset);

      return { items: rows.map(toDto), totalItems };
    },

    async findById(id: string): Promise<AuditoriumDto | null> {
      const row = await table()
        .select('id', 'cinema_id', 'name', 'width', 'height', 'created_at')
        .where({ id })
        .first();
      return row ? toDto(row) : null;
    },

    async create(cinemaId: string, input: CreateAuditoriumBody): Promise<AuditoriumDto> {
      return db.transaction(async (trx) => {
        const [row] = await trx<AuditoriumRow>('core.auditoriums')
          .insert({
            cinema_id: cinemaId,
            name: input.name,
            width: input.width,
            height: input.height,
          })
          .returning(['id', 'cinema_id', 'name', 'width', 'height', 'created_at']);
        if (input.seats) {
          const seats = input.seats.map((seat) => ({
            auditorium_id: row.id,
            row_no: seat.rowNo,
            col_no: seat.colNo,
            type: seat.type,
          }));
          await db.batchInsert('core.seats', seats).transacting(trx);
        }
        return toDto(row);
      });
    },

    async update(id: string, input: UpdateAuditoriumBody): Promise<AuditoriumDto | null> {
      const updates: Partial<Pick<AuditoriumRow, 'name' | 'width' | 'height'>> = {};
      if (input.name !== undefined) updates.name = input.name;
      if (input.width !== undefined) updates.width = input.width;
      if (input.height !== undefined) updates.height = input.height;

      if (Object.keys(updates).length === 0) {
        return this.findById(id);
      }

      const [row] = await table()
        .where({ id })
        .update(updates)
        .returning(['id', 'cinema_id', 'name', 'width', 'height', 'created_at']);
      return row ? toDto(row) : null;
    },

    async delete(id: string): Promise<boolean> {
      const deleted = await table().where({ id }).del();
      return deleted > 0;
    },
  };
}

export type AuditoriumRepository = ReturnType<typeof createAuditoriumRepository>;
