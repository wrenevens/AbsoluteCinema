import { useQuery } from '@tanstack/react-query';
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
  const movies = useQuery(
    movieList({
      page,
      limit: PAGE_SIZE,
      search,
      genreId: genreId || undefined,
      ageRating,
      sortBy,
      ...showtimeFilterQuery(showtimeFilters),
    }),
  );
  const genres = useQuery(movieGenres);
  const genreNames = new Map(genres.data?.map(({ id, name }) => [id, name]));
  const scheduleSearch = new URLSearchParams(
    Object.entries(showtimeFilters).filter(([, value]) => value),
  );
  const filterSchedule = scheduleSearch.size > 0;
  const visibleMovies = movies.data?.data ?? [];
  const pagination = movies.data?.meta.pagination;
  const title = search ? `Kết quả tìm kiếm cho “${search}”` : 'Danh mục phim';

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
    return { search: next.toString(), hash: '#movie-catalog' };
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
        <div className="catalog-grid">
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
        <nav className="catalog-pagination" aria-label="Phân trang danh mục phim">
          {pagination.page > 1 && (
            <Link
              className="cinema-control"
              to={pageHref(Math.max(1, Math.min(page - 1, pagination.totalPages)))}
            >
              Trang trước
            </Link>
          )}
          {page <= pagination.totalPages && (
            <span>
              Trang {pagination.page} / {pagination.totalPages}
            </span>
          )}
          {pagination.page < pagination.totalPages && (
            <Link className="cinema-control" to={pageHref(page + 1)}>
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
