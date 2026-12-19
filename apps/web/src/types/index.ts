export const ageRatings = ['P', 'K', 'T13', 'T16', 'T18'] as const;
export type AgeRating = (typeof ageRatings)[number];

export interface Movie {
  id: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  releaseDate: string | null;
  score: number | null;
  ageRating: AgeRating | null;
  director: string | null;
  actors: string | null;
  language: string | null;
  posterUrl: string | null;
  trailerUrl: string | null;
  genreIds: string[];
  createdAt: string;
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
