import { queryOptions } from '@tanstack/react-query';
import { ApiError, apiClient, type ApiResponse, type Pagination } from '../../services/apiClient';
import type { AgeRating, Movie } from '../../types';

interface Genre {
  id: string;
  name: string;
}

export interface MovieFilters {
  page?: number;
  limit?: number;
  search?: string;
  genreId?: string;
  ageRating?: AgeRating;
}

type Page<T> = ApiResponse<T[], { pagination: Pagination }>;

export const uuidPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function moviePath(id: string) {
  return `/movies/${encodeURIComponent(id)}`;
}

export function movieList(filters: MovieFilters) {
  return queryOptions({
    queryKey: ['movies', 'list', filters],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(filters)) {
        if (value !== undefined && value !== '') params.set(key, String(value));
      }
      return apiClient<Page<Movie>>(`/movies?${params}`, { signal });
    },
  });
}

export function movieDetail(id: string) {
  return queryOptions({
    queryKey: ['movies', 'detail', id],
    queryFn: async ({ signal }) => {
      const response = await apiClient<ApiResponse<Movie>>(moviePath(id), { signal });
      return response.data;
    },
    enabled: uuidPattern.test(id),
    retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 1,
  });
}

export function movieSuggestions(term: string) {
  return queryOptions({
    queryKey: ['movies', 'suggest', term],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ q: term });
      const response = await apiClient<ApiResponse<Pick<Movie, 'id' | 'title'>[]>>(
        `/movies/suggest?${params}`,
        { signal },
      );
      return response.data;
    },
  });
}

export const movieGenres = queryOptions({
  queryKey: ['genres', 'all'],
  queryFn: async ({ signal }) => {
    const genres: Genre[] = [];
    let page = 1;
    let totalPages: number;
    do {
      const response = await apiClient<Page<Genre>>(
        `/genres?limit=100&sortBy=name&sortOrder=asc&page=${page}`,
        { signal },
      );
      genres.push(...response.data);
      totalPages = response.meta.pagination.totalPages;
      page += 1;
    } while (page <= totalPages);
    return genres;
  },
});
