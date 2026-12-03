import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { CatalogStatus } from './CatalogStatus';
import { MovieCard } from './MovieCard';
import { MovieFilters } from './MovieFilters';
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
  const pagination = movies.data?.meta.pagination;
  const title = search ? `Kết quả tìm kiếm cho “${search}”` : 'Danh mục phim';

  function changeFilter(field: 'genreId' | 'ageRating', value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(field, value);
    else next.delete(field);
    next.delete('page');
    setParams(next);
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
          genreId={genreId}
          ageRating={ageRating ?? ''}
          onChange={changeFilter}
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
      {movies.data &&
        (movies.data.data.length ? (
          <div className="catalog-grid">
            {movies.data.data.map((movie) => (
              <MovieCard key={movie.id} movie={movie} genreNames={genreNames} />
            ))}
          </div>
        ) : (
          <CatalogStatus
            message={
              search || genreId || ageRating
                ? 'Không tìm thấy phim phù hợp.'
                : 'Chưa có phim trong danh mục.'
            }
          />
        ))}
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
