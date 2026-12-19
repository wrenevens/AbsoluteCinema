import { apiPage } from '../../services/apiClient';
import type { AgeRating, Movie } from '../../types';
import { readAllByName, readCoreData } from './core';

export interface MovieFilters {
  page?: number;
  limit?: number;
  search?: string;
  genreId?: string;
  ageRating?: AgeRating;
  sortBy?: 'title' | 'releaseDate' | 'createdAt' | 'score' | 'recommended';
  sortOrder?: 'asc' | 'desc';
  cinemaId?: string;
  city?: string;
  format?: string;
  from?: string;
  to?: string;
  timeFrom?: string;
  timeTo?: string;
}

interface Genre {
  id: string;
  name: string;
}

export const customerCatalogApi = {
  listMovies(filters: MovieFilters, signal: AbortSignal) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== '') params.set(key, String(value));
    }
    const query = params.size > 0 ? `?${params}` : '';
    return apiPage<Movie>(`/movies${query}`, { signal });
  },

  getMovie(id: string, signal: AbortSignal) {
    return readCoreData<Movie>(`/movies/${encodeURIComponent(id)}`, { signal });
  },

  suggestMovies(term: string, signal: AbortSignal) {
    const params = new URLSearchParams({ q: term });
    return readCoreData<Pick<Movie, 'id' | 'title' | 'posterUrl'>[]>(`/movies/suggest?${params}`, {
      signal,
    });
  },

  listGenres(signal: AbortSignal) {
    return readAllByName<Genre>('/genres', signal);
  },
};
