import { Link, useSearchParams } from 'react-router-dom';
import {
  formatBookingDate,
  movieSeatsPath,
  type PreviewCalendar,
} from '../features/booking/preview';

const weekdays = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

export function ShowtimeSelection({ calendar }: { calendar: PreviewCalendar }) {
  const [params, setParams] = useSearchParams();
  const requestedId = params.get('showtime');
  const restoredDay = calendar.find((day) =>
    day.cinemas.some(({ showtimes }) => showtimes.some(({ id }) => id === requestedId)),
  );
  const day =
    calendar.find(({ date }) => date === params.get('date')) ?? restoredDay ?? calendar[0];
  const slots = day.cinemas.flatMap(({ showtimes }) => showtimes);
  const times = [...new Set(slots.map(({ time }) => time))].sort();
  const timeFilter = times.find((time) => time === params.get('time'));
  const selected = slots.find(
    ({ id, time }) => id === requestedId && (!timeFilter || time === timeFilter),
  );

  function choose(date: string, time?: string, showtime?: string) {
    const filter = new URLSearchParams({ date });
    if (time) filter.set('time', time);
    if (showtime) filter.set('showtime', showtime);
    setParams(filter, { replace: true, preventScrollReset: true });
  }

  return (
    <div className="showtime-selection">
      <div className="showtime-selection__filters">
        <div className="showtime-options" role="group" aria-label="Ngày chiếu">
          {calendar.map(({ date }) => (
            <button
              key={date}
              className="showtime-option showtime-option--date"
              type="button"
              aria-pressed={date === day.date}
              onClick={() => {
                if (date !== day.date) choose(date);
              }}
            >
              <span>{weekdays[new Date(date).getUTCDay()]}</span>
              <time dateTime={date}>{formatBookingDate(date)}</time>
            </button>
          ))}
        </div>
        <div className="showtime-options" role="group" aria-label="Lọc theo giờ bắt đầu">
          {[undefined, ...times].map((time) => (
            <button
              key={time ?? 'all'}
              className="showtime-option showtime-option--time"
              type="button"
              aria-pressed={time === timeFilter}
              onClick={() =>
                choose(day.date, time, !time || time === selected?.time ? selected?.id : undefined)
              }
            >
              {time ?? 'Tất cả'}
            </button>
          ))}
        </div>
      </div>

      <section className="showtime-cinemas" aria-labelledby="showtime-cinemas-title">
        <h2 id="showtime-cinemas-title">Danh sách các rạp</h2>
        {day.cinemas.map(({ cinema, showtimes }) => {
          const visible = showtimes.filter(({ time }) => !timeFilter || time === timeFilter);
          if (!visible.length) return null;
          return (
            <article key={cinema.id} className="cinema-showtimes">
              <header className="cinema-showtimes__heading">
                <h3>{cinema.name}</h3>
                <p>{cinema.city}</p>
              </header>
              <div className="cinema-showtimes__grid">
                {visible.map(({ id, time, endTime, endsNextDay, auditorium, format }) => (
                  <button
                    key={id}
                    className="showtime-option showtime-option--slot"
                    type="button"
                    aria-pressed={id === selected?.id}
                    aria-label={`${time} đến ${endTime}${endsNextDay ? ' ngày hôm sau' : ''}, ${cinema.name}, ${auditorium.name}, ${format}`}
                    onClick={() => choose(day.date, timeFilter, id)}
                  >
                    <span>
                      {time}–{endTime}
                    </span>
                    <span className="showtime-option__seats">
                      {auditorium.name} · {format}
                    </span>
                  </button>
                ))}
              </div>
            </article>
          );
        })}
      </section>

      {selected && (
        <div className="showtime-ready">
          <div className="showtime-ready__details" role="status">
            <strong>Suất chiếu đã chọn</strong>
            <span>
              {selected.time} · {formatBookingDate(selected.date)} · {selected.cinema.name} ·{' '}
              {selected.auditorium.name} · {selected.format}
            </span>
          </div>
          <Link
            className="cinema-control cinema-control--primary showtime-ready__next"
            to={movieSeatsPath(selected.id)}
          >
            Xem sơ đồ ghế
          </Link>
        </div>
      )}
    </div>
  );
}
