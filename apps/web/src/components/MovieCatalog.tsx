import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useLayoutEffect, useRef, type MouseEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CatalogStatus } from './CatalogStatus';
import { MovieCard } from './MovieCard';
import { MovieFilters, type MovieFilterValues } from './MovieFilters';
import { movieShowtimesPath } from '../features/booking/preview';
import { readShowtimeFilters, showtimeFilterQuery } from '../features/booking/showtimeFilters';
import { movieGenres, movieList, uuidPattern } from '../features/movies/queries';
import { ageRatings } from '../types';

const PAGE_SIZE = 12;

export function MovieCatalog() {
  const [params, setParams] = useSearchParams();
  const paginationRef = useRef<HTMLElement>(null);
  const paginationPosition = useRef<{ page: number; top: number; scrollY: number } | null>(null);
  const rawPage = Number(params.get('page'));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const search = params.get('search')?.trim() || undefined;
  const requestedGenre = params.get('genreId') ?? '';
  const genreId = uuidPattern.test(requestedGenre) ? requestedGenre : '';
  const ageRating = ageRatings.find((rating) => rating === params.get('ageRating'));
  const sortBy = (['recommended', 'score', 'releaseDate'] as const).find(
    (sort) => sort === params.get('sortBy'),
  );
  const showtimeFilters = readShowtimeFilters(params);
  const movies = useQuery({
    ...movieList({
      page,
      limit: PAGE_SIZE,
      search,
      genreId: genreId || undefined,
      ageRating,
      sortBy,
      ...showtimeFilterQuery(showtimeFilters),
    }),
    placeholderData: keepPreviousData,
  });
  const genres = useQuery(movieGenres);
  const genreNames = new Map(genres.data?.map(({ id, name }) => [id, name]));
  const scheduleSearch = new URLSearchParams(
    Object.entries(showtimeFilters).filter(([, value]) => value),
  );
  const filterSchedule = scheduleSearch.size > 0;
  const visibleMovies = movies.data?.data ?? [];
  const pagination = movies.data?.meta.pagination;
  const previousPage = Math.max(1, Math.min(page - 1, pagination?.totalPages ?? 1));
  const title = search ? `Kết quả tìm kiếm cho “${search}”` : 'Danh mục phim';

  useLayoutEffect(() => {
    const position = paginationPosition.current;
    const controls = paginationRef.current;
    if (!position || movies.isPlaceholderData || movies.isPending) return;
    paginationPosition.current = null;
    if (position.page !== page || !controls || Math.abs(window.scrollY - position.scrollY) > 1)
      return;

    // Keep the pagination in the same part of the viewport if the new page has a different height.
    window.scrollBy(0, controls.getBoundingClientRect().top - position.top);
  }, [page, movies.isPlaceholderData, movies.isPending]);

  function applyFilters(filters: MovieFilterValues) {
    const next = new URLSearchParams(params);
    Object.entries(filters).forEach(([field, value]) => {
      if (value) next.set(field, value);
      else next.delete(field);
    });
    next.delete('page');
    setParams(next, { preventScrollReset: true });
  }

  function pageHref(number: number) {
    const next = new URLSearchParams(params);
    if (number === 1) next.delete('page');
    else next.set('page', String(number));
    return { search: next.toString() };
  }

  function rememberPaginationPosition(event: MouseEvent<HTMLAnchorElement>, nextPage: number) {
    const controls = paginationRef.current;
    if (
      !controls ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey
    )
      return;
    paginationPosition.current = {
      page: nextPage,
      top: controls.getBoundingClientRect().top,
      scrollY: window.scrollY,
    };
  }

  return (
    <section className="catalog-list" aria-labelledby="movie-catalog">
      <div className="catalog-list__toolbar">
        <h2 className="cinema-title" id="movie-catalog">
          {title}
        </h2>
        <MovieFilters
          genres={genreNames}
          values={{ ...showtimeFilters, genreId, ageRating: ageRating ?? '', sortBy: sortBy ?? '' }}
          onApply={applyFilters}
        />
      </div>
      {genres.isError && (
        <CatalogStatus message="Không tải được thể loại." retry={() => void genres.refetch()} />
      )}
      {movies.isPending && <CatalogStatus message="Đang tải danh sách phim…" />}
      {movies.isError && (
        <CatalogStatus
          message="Không tải được danh sách phim."
          retry={() => void movies.refetch()}
        />
      )}
      {movies.data?.data.length === 0 && (
        <CatalogStatus
          message={
            filterSchedule
              ? 'Không tìm thấy phim có suất chiếu phù hợp.'
              : search || genreId || ageRating
                ? 'Không tìm thấy phim phù hợp.'
                : 'Chưa có phim trong danh mục.'
          }
        />
      )}
      {visibleMovies.length > 0 && (
        <div className="catalog-grid" aria-busy={movies.isPlaceholderData}>
          {visibleMovies.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              genreNames={genreNames}
              showtimesHref={
                filterSchedule ? `${movieShowtimesPath(movie.id)}?${scheduleSearch}` : undefined
              }
            />
          ))}
        </div>
      )}
      {pagination && (pagination.totalPages > 1 || pagination.page > 1) && (
        <nav
          ref={paginationRef}
          className="catalog-pagination"
          aria-label="Phân trang danh mục phim"
        >
          {page > 1 && (
            <Link
              className="cinema-control"
              to={pageHref(previousPage)}
              preventScrollReset
              onClick={(event) => rememberPaginationPosition(event, previousPage)}
            >
              Trang trước
            </Link>
          )}
          {page <= pagination.totalPages && (
            <span>
              Trang {page} / {pagination.totalPages}
            </span>
          )}
          {page < pagination.totalPages && (
            <Link
              className="cinema-control"
              to={pageHref(page + 1)}
              preventScrollReset
              onClick={(event) => rememberPaginationPosition(event, page + 1)}
            >
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
