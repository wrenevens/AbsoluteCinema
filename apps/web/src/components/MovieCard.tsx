import { Star } from 'lucide-react';
import { Link } from 'react-router';
import { moviePath } from '../features/movies/queries';
import type { Movie } from '../types';
import { MoviePoster } from './MoviePoster';

export function MovieCard({
  movie,
  genreNames,
  className = '',
  lazy = true,
  inactive = false,
  showtimesHref,
}: {
  movie: Movie;
  genreNames: ReadonlyMap<string, string>;
  className?: string;
  lazy?: boolean;
  inactive?: boolean;
  showtimesHref?: string;
}) {
  const genres = movie.genreIds.flatMap((id) => genreNames.get(id) ?? []).join(', ');
  return (
    <article className={`catalog-card ${className}`} data-movie-id={movie.id} inert={inactive}>
      <Link to={moviePath(movie.id)}>
        <span className="catalog-card__poster">
          <MoviePoster url={movie.posterUrl} alt="" lazy={lazy} />
          {movie.ageRating && <span className="catalog-card__badge">{movie.ageRating}</span>}
          {movie.score != null && (
            <span className="catalog-card__score" aria-label={`Điểm đánh giá ${movie.score}/10`}>
              <Star size={13} fill="currentColor" aria-hidden="true" />
              {movie.score.toFixed(1)}/10
            </span>
          )}
        </span>
        <div className="catalog-card__caption">
          <h3>{movie.title}</h3>
          {genres && <p>{genres}</p>}
          <p>{movie.durationMinutes} phút</p>
        </div>
      </Link>
      {showtimesHref && (
        <Link
          className="catalog-card__showtimes"
          to={showtimesHref}
          aria-label={`Xem lịch chiếu của ${movie.title}`}
        >
          Xem lịch chiếu
        </Link>
      )}
    </article>
  );
}
