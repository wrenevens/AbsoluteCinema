import type { Showtime } from '../../types';
import { readCoreData } from './core';
import type { SeatType } from './venues';

export interface SeatPrice {
  format: Showtime['format'];
  seatType: SeatType;
  price: number;
}

export function listSeatPrices(signal: AbortSignal) {
  return readCoreData<SeatPrice[]>('/seat-prices', { signal });
}
