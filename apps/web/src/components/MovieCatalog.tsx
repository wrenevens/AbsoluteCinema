import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { CatalogStatus } from './CatalogStatus';
import { MovieCard } from './MovieCard';
import { MovieFilters, type MovieFilterValues } from './MovieFilters';
import { movieShowtimesPath } from '../features/booking/preview';
import { matchesShowtimeFilters, readShowtimeFilters } from '../features/booking/showtimeFilters';
import { showtimesList, toBookingShowtime } from '../features/booking/showtimes';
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
  const movies = useQuery(
    movieList({
      page,
      limit: PAGE_SIZE,
      search,
      genreId: genreId || undefined,
      ageRating,
    }),
  );
  const genres = useQuery(movieGenres);
  const genreNames = new Map(genres.data?.map(({ id, name }) => [id, name]));
  const showtimeFilters = readShowtimeFilters(params);
  const scheduleSearch = new URLSearchParams(
    Object.entries(showtimeFilters).filter(([, value]) => value),
  );
  const filterSchedule = scheduleSearch.size > 0;
  const filterResults = filterSchedule && Boolean(movies.data?.data.length);
  const showtimes = useQuery({
    ...showtimesList(),
    enabled: filterResults,
  });
  const matchingMovies = new Set(
    showtimes.data
      ?.filter((slot) => matchesShowtimeFilters(toBookingShowtime(slot), showtimeFilters))
      .map((slot) => slot.movieId),
  );
  const visibleMovies =
    movies.data?.data.filter(({ id }) => !filterSchedule || matchingMovies.has(id)) ?? [];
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
          values={{ ...showtimeFilters, genreId, ageRating: ageRating ?? '' }}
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
            search || genreId || ageRating
              ? 'Không tìm thấy phim phù hợp.'
              : 'Chưa có phim trong danh mục.'
          }
        />
      )}
      {filterResults && showtimes.isPending && <CatalogStatus message="Đang tải lịch chiếu…" />}
      {filterResults && showtimes.isError && (
        <CatalogStatus
          message="Không tải được lịch chiếu."
          retry={() => void showtimes.refetch()}
        />
      )}
      {filterResults && showtimes.isSuccess && visibleMovies.length === 0 && (
        <CatalogStatus message="Không có suất chiếu phù hợp trên trang này." />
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
