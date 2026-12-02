import { Link } from 'react-router';
import { movieDetailPath, movieGenreLabel, type Movie } from '../../data/movies';
import type { ShowtimeNavigation } from '../../data/showtimes';

interface MovieCardProps {
  movie: Movie;
  className?: string;
  lazy?: boolean;
  booking?: ShowtimeNavigation;
}

export function MovieCard({ movie, className = '', lazy, booking }: MovieCardProps) {
  return (
    <article className={`movie-card min-w-0 text-center ${className}`}>
      <Link
        className="block rounded-[var(--poster-radius)]"
        to={movieDetailPath(movie)}
        state={booking}
        aria-label={movie.title}
      >
        <span className="movie-card__poster relative block w-full">
          <img
            className="block size-full object-cover"
            src={movie.poster}
            alt=""
            loading={lazy ? 'lazy' : 'eager'}
            decoding="async"
            draggable={false}
          />
          <span className="movie-card__badge absolute grid place-items-center">{movie.age}</span>
        </span>
        <div className="movie-card__details">
          <h3 className="movie-card__title">{movie.title}</h3>
          <p className="movie-card__genre">{movieGenreLabel(movie)}</p>
          <p className="movie-card__rating" aria-label={`${movie.rating} trên 10 sao`}>
            ({movie.rating}/10⭐)
          </p>
        </div>
      </Link>
    </article>
  );
}
