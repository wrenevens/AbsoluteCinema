import { queryOptions } from '@tanstack/react-query';
import { customerCatalogApi, type MovieFilters } from '../../customer/api/catalog';
import { ApiError } from '../../services/apiClient';

export const uuidPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function moviePath(id: string) {
  return `/movies/${encodeURIComponent(id)}`;
}

export function movieList(filters: MovieFilters) {
  return queryOptions({
    queryKey: ['movies', 'list', filters],
    queryFn: ({ signal }) => customerCatalogApi.listMovies(filters, signal),
  });
}

export function movieDetail(id: string) {
  return queryOptions({
    queryKey: ['movies', 'detail', id],
    queryFn: ({ signal }) => customerCatalogApi.getMovie(id, signal),
    enabled: uuidPattern.test(id),
    retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 1,
  });
}

export function movieSuggestions(term: string) {
  return queryOptions({
    queryKey: ['movies', 'suggest', term],
    queryFn: ({ signal }) => customerCatalogApi.suggestMovies(term, signal),
  });
}

export const movieGenres = queryOptions({
  queryKey: ['genres', 'all'],
  queryFn: ({ signal }) => customerCatalogApi.listGenres(signal),
});
