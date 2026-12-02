import type { Movie } from '../../data/movies';
import type { Seat } from '../../data/seats';
import { formatShowtimeDate, type Showtime } from '../../data/showtimes';

export function BookingSummary({
  movie,
  showtime,
  seats,
  comboCount,
}: {
  movie: Movie;
  showtime: Showtime;
  seats: readonly Seat[];
  comboCount: number;
}) {
  return (
    <section className="booking-summary" aria-labelledby="booking-summary-title">
      <h2 id="booking-summary-title">Tóm tắt vé</h2>
      <p className="booking-summary__movie">{movie.title}</p>
      <dl className="booking-summary__details">
        <dt>Ngày chiếu</dt>
        <dd>
          <time dateTime={showtime.date}>{formatShowtimeDate(showtime.date, true)}</time>
        </dd>
        <dt>Suất chiếu</dt>
        <dd>
          {showtime.time}–{showtime.endTime}
          {showtime.endTime < showtime.time && ' (+1 ngày)'} · {showtime.format}
        </dd>
        <dt>Rạp</dt>
        <dd>{showtime.cinema}</dd>
        <dt>Phòng chiếu</dt>
        <dd>{showtime.room}</dd>
      </dl>
      <div role="status" aria-atomic="true">
        <dl className="booking-summary__details booking-summary__selection">
          <dt>Ghế đã chọn</dt>
          <dd>{seats.length ? seats.map(({ id }) => id).join(', ') : 'Chưa chọn ghế'}</dd>
          <dt>Số lượng vé</dt>
          <dd>{seats.length}</dd>
          {comboCount > 0 && (
            <>
              <dt>Combo</dt>
              <dd>{comboCount}</dd>
            </>
          )}
        </dl>
      </div>
    </section>
  );
}
