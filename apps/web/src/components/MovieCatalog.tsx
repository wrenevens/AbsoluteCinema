import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { CatalogStatus } from './CatalogStatus';
import { MovieCard } from './MovieCard';
import { MovieFilters, type MovieFilterValues } from './MovieFilters';
import { movieShowtimesPath } from '../features/booking/preview';
import { hasMatchingPreview, readShowtimeFilters } from '../features/booking/showtimeFilters';
import { bookingVenues } from '../features/booking/venues';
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
  const venues = useQuery({
    ...bookingVenues,
    enabled: filterResults,
  });
  const matchSchedule = venues.isSuccess && hasMatchingPreview(venues.data, showtimeFilters);
  const showMovies = !filterSchedule || matchSchedule;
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
      {filterSchedule && (
        <p className="catalog-filters__preview-note">Kết quả lọc suất chiếu dùng lịch chiếu mẫu.</p>
      )}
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
      {filterResults && venues.isPending && <CatalogStatus message="Đang tải lịch chiếu mẫu…" />}
      {filterResults && venues.isError && (
        <CatalogStatus
          message="Không tải được rạp và phòng để xem lịch chiếu mẫu."
          retry={() => void venues.refetch()}
        />
      )}
      {filterResults && venues.isSuccess && !matchSchedule && (
        <CatalogStatus message="Không có suất chiếu mẫu phù hợp với bộ lọc." />
      )}
      {showMovies && Boolean(movies.data?.data.length) && (
        <div className="catalog-grid">
          {movies.data?.data.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              genreNames={genreNames}
              showtimesHref={
                filterSchedule
                  ? `${movieShowtimesPath(movie.id, { preview: true })}&${scheduleSearch}`
                  : undefined
              }
            />
          ))}
        </div>
      )}
      {showMovies && pagination && (pagination.totalPages > 1 || pagination.page > 1) && (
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
