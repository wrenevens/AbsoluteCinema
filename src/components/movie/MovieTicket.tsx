import { Link } from 'react-router';
import { movieShowtimesPath, type Movie } from '../../data/movies';
import type { ShowtimeNavigation } from '../../data/showtimes';

export function MovieTicket({
  className,
  movie,
  booking,
}: {
  className: string;
  movie: Movie;
  booking?: ShowtimeNavigation | null;
}) {
  return (
    <Link className={`demo-primary ${className}`} to={movieShowtimesPath(movie)} state={booking}>
      Mua vé
    </Link>
  );
}
