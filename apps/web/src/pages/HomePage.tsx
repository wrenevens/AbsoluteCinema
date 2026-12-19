import { useQuery } from '@tanstack/react-query';
import { CatalogStatus } from '../components/CatalogStatus';
import { FeaturedMovies } from '../components/FeaturedMovies';
import { MovieCatalog } from '../components/MovieCatalog';
import { movieGenres, movieList } from '../features/movies/queries';

export function HomePage() {
  const featured = useQuery(movieList({ page: 1, limit: 5, sortBy: 'recommended' }));
  const genres = useQuery(movieGenres);
  const genreNames = new Map(genres.data?.map(({ id, name }) => [id, name]));

  return (
    <div className="catalog-page catalog-page--home">
      {featured.data?.data.length ? (
        <FeaturedMovies movies={featured.data.data} genreNames={genreNames} />
      ) : (
        <section className="featured-movies" aria-labelledby="featured-title">
          <h1 className="cinema-title" id="featured-title">
            Phim gợi ý
          </h1>
          {featured.isPending && <CatalogStatus message="Đang tải phim gợi ý…" />}
          {featured.isError && (
            <CatalogStatus
              message="Không tải được phim gợi ý."
              retry={() => void featured.refetch()}
            />
          )}
          {featured.isSuccess && <CatalogStatus message="Chưa có phim gợi ý." />}
        </section>
      )}
      <MovieCatalog />
    </div>
  );
}
