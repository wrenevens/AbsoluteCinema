import { useLocation, useParams } from 'react-router';
import { MovieNotFound } from '../../components/movie/MovieNotFound';
import { ShowtimeHeading } from '../../components/showtimes/ShowtimeHeading';
import { ShowtimeSelection } from '../../components/showtimes/ShowtimeSelection';
import { findMovie } from '../../data/movies';
import { getMovieShowtimes, type ShowtimeNavigation } from '../../data/showtimes';
import './showtime-page.css';

export default function ShowtimePage() {
  const { id } = useParams();
  const { key, search, state } = useLocation();
  const movie = findMovie(id);

  if (!movie) return <MovieNotFound />;

  const booking = state as ShowtimeNavigation | null;

  return (
    <main className="showtime-page" aria-labelledby="showtime-page-title">
      <ShowtimeHeading movie={movie} booking={booking} />
      <ShowtimeSelection
        key={key}
        movie={movie}
        showtimes={getMovieShowtimes(movie)}
        homeShowtimeIds={booking?.showtimeIds}
        initialShowtimeId={new URLSearchParams(search).get('showtime')}
        initialTimeFilter={booking?.timeFilter}
      />
    </main>
  );
}
