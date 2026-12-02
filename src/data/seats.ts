export const seatTypes = {
  regular: { label: 'Ghế thường', price: 85_000 },
  vip: { label: 'Ghế VIP', price: 120_000 },
  couple: { label: 'Ghế đôi', price: 200_000 },
} as const;

export type SeatType = keyof typeof seatTypes;

export interface Seat {
  id: string;
  type: SeatType;
  row: number;
  column: number;
  booked: boolean;
}

const bookedSeats = new Set(['A3', 'B3', 'B4', 'C10', 'D6', 'E7', 'F3', 'F4', 'F8', 'F9']);

export const demoSeats: readonly Seat[] = [
  ...[1, 4, 7, 10, 12].map<Seat>((column, index) => {
    const id = `A${index + 1}`;
    return { id, type: 'couple', row: 1, column, booked: bookedSeats.has(id) };
  }),
  ...Array.from('BCDEFG', (letter, index) =>
    Array.from({ length: 12 }, (_, position): Seat => {
      const row = index + 2;
      const seatNumber = position + 1;
      const id = `${letter}${seatNumber}`;
      const vip = row >= 3 && row <= 6 && seatNumber >= 4 && seatNumber <= 9;

      return {
        id,
        row,
        column: seatNumber <= 2 ? seatNumber : seatNumber + 1,
        type: vip ? 'vip' : 'regular',
        booked: bookedSeats.has(id),
      };
    }),
  ).flat(),
];

const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export function formatBookingPrice(amount: number) {
  return vnd.format(amount);
}
