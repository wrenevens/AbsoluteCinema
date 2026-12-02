import { Link } from 'react-router';
import { formatShowtimeDate, type Showtime, type ShowtimeNavigation } from '../../data/showtimes';

export function ShowtimeReadiness({
  showtime,
  next,
  navigation,
}: {
  showtime?: Showtime;
  next?: string;
  navigation: ShowtimeNavigation;
}) {
  return (
    <div className="showtime-ready">
      <div role="status" aria-atomic="true" className="showtime-ready__details">
        {showtime && (
          <>
            <strong>Sẵn sàng chọn ghế</strong>
            <span>
              {showtime.time} · {formatShowtimeDate(showtime.date)} · {showtime.cinema} ·{' '}
              {showtime.room} · {showtime.format}
            </span>
          </>
        )}
      </div>
      {next && (
        <Link
          className="demo-primary showtime-ready__next"
          to={next}
          state={{ showtimes: navigation }}
        >
          Tiếp tục chọn ghế
        </Link>
      )}
    </div>
  );
}
