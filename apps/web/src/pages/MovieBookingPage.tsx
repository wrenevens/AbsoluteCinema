import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BookingUnavailable } from '../components/BookingUnavailable';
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
  const preview =
    Boolean(reference) ||
    (step === 'showtimes' &&
      (!paths.movieId || paths.movieId === sampleMovie.id || params.get('preview') === '1'));
  const id = paths.movieId ?? reference?.movieId ?? (step === 'showtimes' ? sampleMovie.id : '');
  const matchingReference = reference?.movieId === id ? reference : undefined;
  const query = useQuery(movieDetail(id));
  const movie = id === sampleMovie.id ? sampleMovie : query.data;
  const venues = useQuery({
    ...bookingVenues,
    enabled: preview && step === 'showtimes' && Boolean(movie),
  });
  const room = useQuery(auditoriumDetail(matchingReference?.auditoriumId));
  const cinema = useQuery(cinemaDetail(room.data?.cinemaId));
  const heading = step === 'showtimes' ? 'Chọn suất chiếu' : 'Chọn ghế';
  const backToMovie = step === 'showtimes' && uuidPattern.test(id);
  const back = (
    <Link className="cinema-back" to={backToMovie ? `/movies/${encodeURIComponent(id)}` : '/'}>
      ‹ {backToMovie ? 'Chi tiết phim' : 'Trở về trang chủ'}
    </Link>
  );

  if (step === 'seats' && !matchingReference) {
    return (
      <section className="seat-booking">
        <header className="showtime-heading">
          {back}
          <h1>{heading}</h1>
        </header>
        <BookingUnavailable message="Chưa thể tải suất chiếu thật, kiểm tra tình trạng hoặc giữ ghế. Bạn có thể xem thử sơ đồ phòng trong lịch chiếu mẫu.">
          <Link
            className="cinema-control"
            to={id ? movieShowtimesPath(id, { preview: true }) : '/showtimes'}
          >
            Xem lịch chiếu mẫu
          </Link>
        </BookingUnavailable>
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
        {preview && <p className="booking-preview-label">Lịch chiếu mẫu · Rạp và phòng từ Core</p>}
      </header>
      {!preview && (
        <BookingUnavailable message="Lịch chiếu thật chưa khả dụng. Bạn có thể xem lịch mẫu và thử chọn ghế để tham khảo giá.">
          <Link className="cinema-control" to={movieShowtimesPath(movie.id, { preview: true })}>
            Xem lịch chiếu mẫu
          </Link>
        </BookingUnavailable>
      )}
      {preview && step === 'showtimes' && venues.isPending && (
        <CatalogStatus message="Đang tải rạp và phòng…" />
      )}
      {preview && step === 'showtimes' && venues.isError && (
        <CatalogStatus message="Không tải được rạp và phòng." retry={() => void venues.refetch()} />
      )}
      {preview &&
        step === 'showtimes' &&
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
          <Link className="cinema-control" to={movieShowtimesPath(movie.id, { preview: true })}>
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
