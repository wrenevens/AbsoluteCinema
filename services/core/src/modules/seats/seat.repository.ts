import type { Knex } from 'knex';
import type {
  CreateSeatBody,
  ListSeatsQuery,
  ReplaceSeatLayoutBody,
  SeatDto,
  SeatLayoutDto,
  SeatType,
  UpdateSeatBody,
} from './seat.schemas.js';

type SeatRow = {
  id: string;
  auditorium_id: string;
  row_no: number;
  col_no: number;
  type: SeatType;
  created_at: Date | string;
};

type AuditoriumGridRow = {
  id: string;
  width: number;
  height: number;
};

function toDto(row: SeatRow): SeatDto {
  return {
    id: row.id,
    auditoriumId: row.auditorium_id,
    rowNo: row.row_no,
    colNo: row.col_no,
    type: row.type,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function createSeatRepository(db: Knex) {
  const table = () => db<SeatRow>('core.seats');

  return {
    /** Owning cinema of an auditorium; used for manager cinema scope. */
    async getCinemaIdByAuditorium(auditoriumId: string): Promise<string | null> {
      const row = await db('core.auditoriums')
        .select<{ cinema_id: string }>('cinema_id')
        .where({ id: auditoriumId })
        .first();
      return row?.cinema_id ?? null;
    },

    /** Owning cinema of a seat (seat -> auditorium -> cinema). */
    async getCinemaIdBySeat(seatId: string): Promise<string | null> {
      const row = await db('core.seats as s')
        .join('core.auditoriums as a', 'a.id', 's.auditorium_id')
        .select<{ cinema_id: string }>('a.cinema_id')
        .where('s.id', seatId)
        .first();
      return row?.cinema_id ?? null;
    },

    async getAuditoriumGrid(auditoriumId: string): Promise<AuditoriumGridRow | null> {
      const row = await db<AuditoriumGridRow>('core.auditoriums')
        .select('id', 'width', 'height')
        .where({ id: auditoriumId })
        .first();
      return row ?? null;
    },

    async listByAuditorium(
      auditoriumId: string,
      query: ListSeatsQuery,
    ): Promise<{ items: SeatDto[]; totalItems: number }> {
      const base = table().where({ auditorium_id: auditoriumId });

      if (query.rowNo !== undefined) base.where({ row_no: query.rowNo });
      if (query.colNo !== undefined) base.where({ col_no: query.colNo });
      if (query.type !== undefined) base.where({ type: query.type });

      const countRow = await base
        .clone()
        .count<{ count: string | number }[]>({ count: '*' })
        .first();
      const totalItems = Number(countRow?.count ?? 0);

      const sortMap: Record<ListSeatsQuery['sortBy'], string> = {
        rowNo: 'row_no',
        colNo: 'col_no',
        createdAt: 'created_at',
      };
      const offset = (query.page - 1) * query.limit;

      const rows = await base
        .clone()
        .select('id', 'auditorium_id', 'row_no', 'col_no', 'type', 'created_at')
        .orderBy(sortMap[query.sortBy], query.sortOrder)
        .orderBy('col_no', 'asc')
        .limit(query.limit)
        .offset(offset);

      return { items: rows.map(toDto), totalItems };
    },

    async getLayout(auditoriumId: string): Promise<SeatLayoutDto | null> {
      const grid = await this.getAuditoriumGrid(auditoriumId);
      if (!grid) return null;

      const rows = await table()
        .select('id', 'auditorium_id', 'row_no', 'col_no', 'type', 'created_at')
        .where({ auditorium_id: auditoriumId })
        .orderBy('row_no', 'asc')
        .orderBy('col_no', 'asc');

      return {
        auditoriumId: grid.id,
        width: grid.width,
        height: grid.height,
        seats: rows.map(toDto),
      };
    },

    async replaceLayout(
      auditoriumId: string,
      input: ReplaceSeatLayoutBody,
    ): Promise<SeatLayoutDto | null> {
      return db.transaction(async (trx) => {
        const grid = await trx<AuditoriumGridRow>('core.auditoriums')
          .select('id', 'width', 'height')
          .where({ id: auditoriumId })
          .forUpdate()
          .first();

        if (!grid) return null;

        await trx('core.seats').where({ auditorium_id: auditoriumId }).del();

        const toInsert = input.seats.map((s) => ({
          auditorium_id: auditoriumId,
          row_no: s.rowNo,
          col_no: s.colNo,
          type: s.type,
        }));

        const inserted = (await trx('core.seats')
          .insert(toInsert)
          .returning([
            'id',
            'auditorium_id',
            'row_no',
            'col_no',
            'type',
            'created_at',
          ])) as SeatRow[];

        inserted.sort((a, b) => a.row_no - b.row_no || a.col_no - b.col_no);

        return {
          auditoriumId: grid.id,
          width: grid.width,
          height: grid.height,
          seats: inserted.map(toDto),
        };
      });
    },

    async create(auditoriumId: string, input: CreateSeatBody): Promise<SeatDto> {
      const [row] = await table()
        .insert({
          auditorium_id: auditoriumId,
          row_no: input.rowNo,
          col_no: input.colNo,
          type: input.type,
        })
        .returning(['id', 'auditorium_id', 'row_no', 'col_no', 'type', 'created_at']);
      return toDto(row);
    },

    async update(id: string, input: UpdateSeatBody): Promise<SeatDto | null> {
      const updates: Partial<Pick<SeatRow, 'row_no' | 'col_no' | 'type'>> = {};
      if (input.rowNo !== undefined) updates.row_no = input.rowNo;
      if (input.colNo !== undefined) updates.col_no = input.colNo;
      if (input.type !== undefined) updates.type = input.type;

      if (Object.keys(updates).length === 0) {
        const row = await table()
          .select('id', 'auditorium_id', 'row_no', 'col_no', 'type', 'created_at')
          .where({ id })
          .first();
        return row ? toDto(row) : null;
      }

      const [row] = await table()
        .where({ id })
        .update(updates)
        .returning(['id', 'auditorium_id', 'row_no', 'col_no', 'type', 'created_at']);
      return row ? toDto(row) : null;
    },

    async delete(id: string): Promise<boolean> {
      const deleted = await table().where({ id }).del();
      return deleted > 0;
    },
  };
}

export type SeatRepository = ReturnType<typeof createSeatRepository>;
