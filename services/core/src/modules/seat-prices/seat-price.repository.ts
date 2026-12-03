import type { Knex } from 'knex';
import type { SeatPriceDto } from './seat-price.schemas.js';

type SeatPriceRow = {
  format: '2D' | '3D' | 'IMAX';
  seat_type: 'regular' | 'vip' | 'couple';
  price: number;
};

function toDto(row: SeatPriceRow): SeatPriceDto {
  return {
    format: row.format,
    seatType: row.seat_type,
    price: row.price,
  };
}

export function createSeatPriceRepository(db: Knex) {
  const table = () => db<SeatPriceRow>('core.seat_prices');

  return {
    async list(): Promise<SeatPriceDto[]> {
      const rows = await table()
        .select('format', 'seat_type', 'price')
        .orderBy([
          { column: 'format', order: 'asc' },
          { column: 'seat_type', order: 'asc' },
        ]);
      return rows.map(toDto);
    },

    async findByFormatAndType(
      format: SeatPriceDto['format'],
      seatType: SeatPriceDto['seatType'],
    ): Promise<SeatPriceDto | null> {
      const row = await table()
        .select('format', 'seat_type', 'price')
        .where({ format, seat_type: seatType })
        .first();
      return row ? toDto(row) : null;
    },

    async upsert(
      format: SeatPriceDto['format'],
      seatType: SeatPriceDto['seatType'],
      price: number,
    ): Promise<SeatPriceDto> {
      const [row] = await table()
        .insert({ format, seat_type: seatType, price })
        .onConflict(['format', 'seat_type'])
        .merge({ price })
        .returning(['format', 'seat_type', 'price']);
      return toDto(row);
    },
  };
}

export type SeatPriceRepository = ReturnType<typeof createSeatPriceRepository>;
