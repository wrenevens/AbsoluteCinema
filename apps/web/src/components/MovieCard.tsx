import { Link } from 'react-router-dom';
import { moviePath } from '../features/movies/queries';
import type { Movie } from '../types';
import { MoviePoster } from './MoviePoster';

export function MovieCard({
  movie,
  genreNames,
  className = '',
  lazy = true,
}: {
  movie: Movie;
  genreNames: ReadonlyMap<string, string>;
  className?: string;
  lazy?: boolean;
}) {
  const genres = movie.genreIds.flatMap((id) => genreNames.get(id) ?? []).join(', ');
  return (
    <article className={`catalog-card ${className}`}>
      <Link to={moviePath(movie.id)} aria-label={movie.title}>
        <span className="catalog-card__poster">
          <MoviePoster url={movie.posterUrl} alt="" lazy={lazy} />
          {movie.ageRating && <span className="catalog-card__badge">{movie.ageRating}</span>}
        </span>
        <div className="catalog-card__caption">
          <h3>{movie.title}</h3>
          {genres && <p>{genres}</p>}
          <p>{movie.durationMinutes} phút</p>
        </div>
      </Link>
    </article>
  );
}
