import { Link, useLocation, useParams } from 'react-router';
import { MovieNotFound } from '../../components/movie/MovieNotFound';
import { SeatBooking, type SeatBookingNavigation } from '../../components/seats/SeatBooking';
import { findMovie, movieShowtimesPath } from '../../data/movies';
import { getMovieShowtimes } from '../../data/showtimes';
import './seat-selection.css';

export default function SeatSelectionPage() {
  const { id } = useParams();
  const { search, state } = useLocation();
  const movie = findMovie(id);

  if (!movie) return <MovieNotFound />;

  const params = new URLSearchParams(search);
  const showtimeId = params.get('showtime');
  const showtime = getMovieShowtimes(movie).find(({ id }) => id === showtimeId);

  if (!showtime) {
    return (
      <main className="app-status">
        <h1 className="demo-section-title">Chọn ghế</h1>
        <p>Hãy chọn một suất chiếu của {movie.title} để xem sơ đồ ghế.</p>
        <Link className="app-status__link" to={movieShowtimesPath(movie)} replace>
          Về chọn suất chiếu
        </Link>
      </main>
    );
  }

  return (
    <main className="seat-booking" aria-labelledby="seat-page-title">
      <SeatBooking
        key={showtime.id}
        movie={movie}
        showtime={showtime}
        contactStep={params.get('step') === 'contact'}
        navigation={state as SeatBookingNavigation | null}
      />
    </main>
  );
}
