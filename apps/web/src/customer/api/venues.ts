import { readAllByName, readCoreData } from './core';

export interface Cinema {
  id: string;
  name: string;
  city: string;
}

export interface Auditorium {
  id: string;
  cinemaId: string;
  name: string;
}

export type SeatType = 'regular' | 'vip' | 'couple';

export interface SeatLayout {
  auditoriumId: string;
  width: number;
  height: number;
  seats: { id: string; rowNo: number; colNo: number; type: SeatType }[];
}

export const customerVenuesApi = {
  listCinemas(signal: AbortSignal) {
    return readAllByName<Cinema>('/cinemas', signal);
  },

  getCinema(id: string, signal: AbortSignal) {
    return readCoreData<Cinema>(`/cinemas/${encodeURIComponent(id)}`, { signal });
  },

  listAuditoriums(cinemaId: string, signal: AbortSignal) {
    return readAllByName<Auditorium>(
      `/cinemas/${encodeURIComponent(cinemaId)}/auditoriums`,
      signal,
    );
  },

  getAuditorium(id: string, signal: AbortSignal) {
    return readCoreData<Auditorium>(`/auditoriums/${encodeURIComponent(id)}`, { signal });
  },

  async getSeatLayout(id: string, signal: AbortSignal) {
    const layout = await readCoreData<SeatLayout>(
      `/auditoriums/${encodeURIComponent(id)}/seats/layout`,
      { signal },
    );
    if (layout.auditoriumId !== id)
      throw new Error('Seat layout belongs to a different auditorium.');
    return layout;
  },
};
