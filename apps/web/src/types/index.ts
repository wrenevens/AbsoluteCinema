export interface Movie {
  id: string;
  title: string;
  synopsis?: string;
  posterUrl?: string;
  durationMinutes?: number;
}
export interface Seat {
  id: string;
  rowLabel: string;
  seatNumber: number;
  type: 'standard' | 'vip' | 'couple';
  status: 'available' | 'held' | 'sold' | 'blocked';
}
export interface Showtime {
  id: string;
  movieId: string;
  cinemaId: string;
  startsAt: string;
  format: '2D' | '3D' | 'IMAX';
  status: 'on_sale' | 'started' | 'completed';
}
