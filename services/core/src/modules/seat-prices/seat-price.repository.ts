import type { Knex } from 'knex';
import type { SeatPriceDto } from './seat-price.schemas.js';

type SeatPriceRow = {
  seat_type: 'regular' | 'vip' | 'couple';
  price: number;
};

function toDto(row: SeatPriceRow): SeatPriceDto {
  return {
    seatType: row.seat_type,
    price: row.price,
  };
}

export function createSeatPriceRepository(db: Knex) {
  const table = () => db<SeatPriceRow>('core.seat_prices');

  return {
    async list(): Promise<SeatPriceDto[]> {
      const rows = await table().select('seat_type', 'price').orderBy('seat_type', 'asc');
      return rows.map(toDto);
    },

    async findByType(seatType: SeatPriceDto['seatType']): Promise<SeatPriceDto | null> {
      const row = await table().select('seat_type', 'price').where({ seat_type: seatType }).first();
      return row ? toDto(row) : null;
    },

    async upsert(seatType: SeatPriceDto['seatType'], price: number): Promise<SeatPriceDto> {
      const [row] = await table()
        .insert({ seat_type: seatType, price })
        .onConflict('seat_type')
        .merge({ price })
        .returning(['seat_type', 'price']);
      return toDto(row);
    },
  };
}

export type SeatPriceRepository = ReturnType<typeof createSeatPriceRepository>;
