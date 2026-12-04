import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CatalogStatus } from '../components/CatalogStatus';
import { SeatSelection } from '../components/SeatSelection';
import { ShowtimeSelection } from '../components/ShowtimeSelection';
import {
  movieShowtimesPath,
  previewCalendar,
  previewShowtime,
  readPreviewShowtime,
  sampleMovie,
} from '../features/booking/preview';
import { auditoriumDetail, bookingVenues, cinemaDetail } from '../features/booking/venues';
import { movieDetail, uuidPattern } from '../features/movies/queries';
import { ApiError } from '../services/apiClient';
import '../styles/showtime-page.css';
import '../styles/seat-selection.css';

export function MovieBookingPage({ step }: { step: 'showtimes' | 'seats' }) {
  const paths = useParams();
  const [params] = useSearchParams();
  const showtimeId = paths.showtimeId ?? params.get('showtime');
  const reference = step === 'seats' ? readPreviewShowtime(showtimeId) : undefined;
  const id = paths.movieId ?? reference?.movieId ?? (step === 'showtimes' ? sampleMovie.id : '');
  const matchingReference = reference?.movieId === id ? reference : undefined;
  const query = useQuery(movieDetail(id));
  const movie = id === sampleMovie.id ? sampleMovie : query.data;
  const venues = useQuery({ ...bookingVenues, enabled: step === 'showtimes' && Boolean(movie) });
  const room = useQuery(auditoriumDetail(matchingReference?.auditoriumId));
  const cinema = useQuery(cinemaDetail(room.data?.cinemaId));
  const heading = step === 'showtimes' ? 'Chọn suất chiếu' : 'Chọn ghế';
  const back = (
    <Link className="cinema-back" to="/">
      ‹ Trở về trang chủ
    </Link>
  );

  if (step === 'seats' && !matchingReference) {
    return (
      <section className="seat-booking">
        <header className="showtime-heading">
          {back}
          <h1>{heading}</h1>
        </header>
        <div className="booking-missing-showtime">
          <p>
            {showtimeId && uuidPattern.test(showtimeId)
              ? 'Core chưa cung cấp API tra cứu phòng từ mã suất chiếu.'
              : 'Hãy chọn suất chiếu mẫu để xem sơ đồ của một phòng.'}
          </p>
          <Link className="cinema-control" to={id ? movieShowtimesPath(id) : '/showtimes'}>
            Chọn suất chiếu
          </Link>
        </div>
      </section>
    );
  }

  if (!movie) {
    const missing =
      !uuidPattern.test(id) || (query.error instanceof ApiError && query.error.status === 404);
    return (
      <section className="catalog-page movie-message">
        {back}
        <h1 className="cinema-title">{missing ? 'Không tìm thấy phim' : heading}</h1>
        {!missing &&
          (query.isError ? (
            <CatalogStatus
              message="Không tải được thông tin phim."
              retry={() => void query.refetch()}
            />
          ) : (
            <CatalogStatus message="Đang tải thông tin phim…" />
          ))}
      </section>
    );
  }

  const roomError = room.isError ? room : cinema.isError ? cinema : null;
  const showtime =
    matchingReference && room.data && cinema.data
      ? previewShowtime(
          movie,
          cinema.data,
          room.data,
          matchingReference.date,
          matchingReference.time,
        )
      : undefined;

  return (
    <section
      className={step === 'showtimes' ? 'showtime-page' : 'seat-booking'}
      aria-labelledby="booking-title"
    >
      <header className="showtime-heading">
        {back}
        <div className="showtime-heading__titles">
          <h1 id="booking-title">{heading}</h1>
          <p>
            <strong>{movie.title}</strong>
            {movie.ageRating && ` · ${movie.ageRating}`} · {movie.durationMinutes} phút
          </p>
        </div>
        <p className="booking-preview-label">Lịch chiếu mẫu · Rạp và phòng từ Core</p>
      </header>
      {step === 'showtimes' && venues.isPending && (
        <CatalogStatus message="Đang tải rạp và phòng…" />
      )}
      {step === 'showtimes' && venues.isError && (
        <CatalogStatus message="Không tải được rạp và phòng." retry={() => void venues.refetch()} />
      )}
      {step === 'showtimes' &&
        venues.isSuccess &&
        (venues.data.some(({ auditoriums }) => auditoriums.length > 0) ? (
          <ShowtimeSelection calendar={previewCalendar(movie, venues.data)} />
        ) : (
          <CatalogStatus message="Chưa có phòng chiếu để xem sơ đồ." />
        ))}
      {step === 'seats' && roomError && (
        <div className="booking-missing-showtime">
          <CatalogStatus
            message="Không tải được rạp hoặc phòng của suất chiếu."
            retry={() => void roomError.refetch()}
          />
          <Link className="cinema-control" to={movieShowtimesPath(movie.id)}>
            Đổi suất chiếu
          </Link>
        </div>
      )}
      {step === 'seats' && !roomError && !showtime && (
        <CatalogStatus message="Đang tải rạp và phòng…" />
      )}
      {step === 'seats' && showtime && !roomError && (
        <SeatSelection key={showtime.id} movie={movie} showtime={showtime} />
      )}
    </section>
  );
}
