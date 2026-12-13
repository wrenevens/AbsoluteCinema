import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { CatalogStatus } from '../components/CatalogStatus';
import { LiveSeatSelection } from '../components/LiveSeatSelection';
import { SeatSelection } from '../components/SeatSelection';
import { ShowtimeSelection } from '../components/ShowtimeSelection';
import { BookingDraftProvider } from '../features/booking/bookingDraftContext';
import {
  bookingContactId,
  movieSeatsPath,
  movieShowtimesPath,
  previewCalendar,
  previewShowtime,
  previewShowtimeId,
  readPreviewShowtime,
  sampleMovie,
} from '../features/booking/preview';
import { auditoriumDetail, bookingVenues, cinemaDetail } from '../features/booking/venues';
import { liveCalendar, showtimesList, showtimeSeats } from '../features/booking/showtimes';
import { movieDetail, uuidPattern } from '../features/movies/queries';
import { ApiError } from '../services/apiClient';
import { ErrorPage } from './ErrorPage';
import '../styles/showtime-page.css';
import '../styles/seat-selection.css';

export function MovieBookingPage({ step }: { step: 'showtimes' | 'seats' }) {
  const { movieId, showtimeId } = useParams();
  const [params] = useSearchParams();
  const { search, hash } = useLocation();
  const slot = showtimeId ?? params.get('showtime');
  if (step === 'showtimes' && (params.get('preview') === '1' || movieId === sampleMovie.id)) {
    return <PreviewMovieBookingPage step={step} />;
  }
  if (step === 'showtimes') return <LiveShowtimeList movieId={movieId} />;
  const reference = readPreviewShowtime(slot);
  if (reference) {
    const canonicalId = previewShowtimeId(reference);
    const contactHash = hash === '#booking-contact' ? `#${bookingContactId}` : hash;
    if (showtimeId && (showtimeId !== canonicalId || contactHash !== hash)) {
      return (
        <Navigate
          to={{ pathname: movieSeatsPath(canonicalId), search, hash: contactHash }}
          replace
        />
      );
    }
    return <PreviewMovieBookingPage step={step} />;
  }
  return <LiveShowtimeSeats key={slot} showtimeId={slot} />;
}

function LiveShowtimeList({ movieId }: { movieId?: string }) {
  const movie = useQuery(movieDetail(movieId ?? ''));
  const validMovie = !movieId || uuidPattern.test(movieId);
  const slots = useQuery({ ...showtimesList(movieId), enabled: validMovie });
  const missing = !validMovie || (movie.error instanceof ApiError && movie.error.status === 404);
  return (
    <section className="showtime-page" aria-labelledby="booking-title">
      <header className="showtime-heading">
        <Link className="cinema-back" to={movieId && validMovie ? `/movies/${movieId}` : '/'}>
          ‹ {movieId && validMovie ? 'Chi tiết phim' : 'Trang chủ'}
        </Link>
        <div className="showtime-heading__titles">
          <h1 id="booking-title">{missing ? 'Không tìm thấy phim' : 'Chọn suất chiếu'}</h1>
          {movie.data && <p>{movie.data.title}</p>}
        </div>
      </header>
      {!missing && slots.isPending && <CatalogStatus message="Đang tải lịch chiếu…" />}
      {!missing && slots.isError && (
        <CatalogStatus message="Không tải được lịch chiếu." retry={() => void slots.refetch()} />
      )}
      {!missing && slots.data && (
        <ShowtimeSelection calendar={liveCalendar(slots.data)} showMovies={!movieId} />
      )}
    </section>
  );
}

function LiveShowtimeSeats({ showtimeId }: { showtimeId: string | null }) {
  const valid = Boolean(showtimeId && uuidPattern.test(showtimeId));
  const layout = useQuery(showtimeSeats(valid ? showtimeId! : undefined));
  const notFound = !valid || (layout.error instanceof ApiError && layout.error.status === 404);
  if (notFound) {
    return (
      <ErrorPage
        status={404}
        title="Không tìm thấy suất chiếu"
        description="Suất chiếu này có thể đã thay đổi hoặc đường dẫn không chính xác."
        action={{ to: '/showtimes', label: 'Xem lịch chiếu' }}
      />
    );
  }
  return (
    <section className="seat-booking" aria-labelledby="booking-title">
      <header className="showtime-heading">
        <Link
          className="cinema-back"
          to={layout.data ? movieShowtimesPath(layout.data.movieId) : '/showtimes'}
        >
          ‹ Lịch chiếu
        </Link>
        <div className="showtime-heading__titles">
          <h1 id="booking-title">Chọn ghế</h1>
          {layout.data && <p>{layout.data.movieTitle}</p>}
        </div>
      </header>
      {layout.isPending && <CatalogStatus message="Đang tải sơ đồ ghế…" />}
      {layout.isError && (
        <CatalogStatus
          message="Không tải được trạng thái ghế."
          retry={() => void layout.refetch()}
        />
      )}
      {layout.data && !layout.isError && (
        <BookingDraftProvider key={layout.data.id}>
          <LiveSeatSelection layout={layout.data} receivedAt={layout.dataUpdatedAt} />
        </BookingDraftProvider>
      )}
    </section>
  );
}

function PreviewMovieBookingPage({ step }: { step: 'showtimes' | 'seats' }) {
  const paths = useParams();
  const [params] = useSearchParams();
  const showtimeId = paths.showtimeId ?? params.get('showtime');
  const reference = step === 'seats' ? readPreviewShowtime(showtimeId) : undefined;
  const id = paths.movieId ?? reference?.movieId ?? (step === 'showtimes' ? sampleMovie.id : '');
  const matchingReference = reference?.movieId === id ? reference : undefined;
  const query = useQuery(movieDetail(id));
  const movie = id === sampleMovie.id ? sampleMovie : query.data;
  const venues = useQuery({
    ...bookingVenues,
    enabled: step === 'showtimes' && Boolean(movie),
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
        <CatalogStatus message="Không tìm thấy suất chiếu mẫu." />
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
          <ShowtimeSelection calendar={previewCalendar(movie, venues.data)} preview />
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
        <BookingDraftProvider key={showtime.id}>
          <SeatSelection movie={movie} showtime={showtime} />
        </BookingDraftProvider>
      )}
    </section>
  );
}
