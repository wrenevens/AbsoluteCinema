import { Link } from 'react-router';
import { movieDetailPath, type Movie } from '../../data/movies';
import type { ShowtimeNavigation } from '../../data/showtimes';

export function ShowtimeHeading({
  movie,
  booking,
}: {
  movie: Movie;
  booking: ShowtimeNavigation | null;
}) {
  return (
    <header className="showtime-heading">
      <Link className="showtime-heading__back" to={movieDetailPath(movie)} state={booking} replace>
        <span aria-hidden="true">←</span> Về chi tiết phim
      </Link>
      <div className="showtime-heading__titles">
        <h1 id="showtime-page-title">Chọn suất chiếu</h1>
        <p>
          <strong>{movie.title}</strong>
          <span>
            {' '}
            · {movie.age} · {movie.durationMinutes} phút
          </span>
        </p>
      </div>
    </header>
  );
}
