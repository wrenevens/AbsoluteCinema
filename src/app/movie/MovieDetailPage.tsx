import { useLocation, useParams } from 'react-router';
import { MovieDetails } from '../../components/movie/MovieDetails';
import { MovieNotFound } from '../../components/movie/MovieNotFound';
import { MovieTicket } from '../../components/movie/MovieTicket';
import { findMovie } from '../../data/movies';
import type { ShowtimeNavigation } from '../../data/showtimes';
import './movie-detail.css';

export default function MovieDetailPage() {
  const { id } = useParams();
  const { state } = useLocation();
  const movie = findMovie(id);

  if (!movie) return <MovieNotFound />;

  return (
    <main className="movie-detail" aria-labelledby="movie-detail-title">
      <img className="movie-detail__poster" src={movie.poster} alt={`Poster phim ${movie.title}`} />
      <MovieDetails movie={movie}>
        <MovieTicket
          className="movie-detail__buy"
          movie={movie}
          booking={state as ShowtimeNavigation | null}
        />
      </MovieDetails>
    </main>
  );
}
