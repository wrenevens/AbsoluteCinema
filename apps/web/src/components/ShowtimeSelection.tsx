import { Link, useSearchParams } from 'react-router-dom';
import {
  formatBookingDate,
  movieSeatsPath,
  previewShowtimeId,
  readPreviewShowtime,
  type BookingCalendar,
  type BookingShowtime,
} from '../features/booking/preview';
import {
  cinemaCities,
  limitShowtimeCalendar,
  readShowtimeFilters,
  showtimeFormats,
} from '../features/booking/showtimeFilters';
import { CatalogStatus } from './CatalogStatus';
import { ShowtimeSeatCount } from './ShowtimeSeatCount';
import { ShowtimeVenueFilters, type ShowtimeVenueFilter } from './ShowtimeVenueFilters';

const weekdays = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

function ShowtimeOption({
  slot,
  selected,
  preview,
  showMovies,
  onSelect,
}: {
  slot: BookingShowtime;
  selected: boolean;
  preview: boolean;
  showMovies: boolean;
  onSelect: () => void;
}) {
  const { id, time, endTime, endsNextDay, cinema, format, movieTitle } = slot;
  const countId = `showtime-seats-${id}`;

  return (
    <button
      className="showtime-option showtime-option--slot"
      type="button"
      aria-pressed={selected}
      aria-label={`${showMovies && movieTitle ? `${movieTitle}, ` : ''}${time} đến ${endTime}${endsNextDay ? ' ngày hôm sau' : ''}, ${cinema.name}, ${format}`}
      aria-describedby={countId}
      onClick={onSelect}
    >
      <span>
        {time}–{endTime}
      </span>
      <ShowtimeSeatCount id={countId} slot={slot} preview={preview} />
      {showMovies && movieTitle && <span>{movieTitle}</span>}
    </button>
  );
}

export function ShowtimeSelection({
  calendar,
  preview = false,
  showMovies = false,
}: {
  calendar: BookingCalendar;
  preview?: boolean;
  showMovies?: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const filters = readShowtimeFilters(params);
  const days = limitShowtimeCalendar(calendar, filters);
  const emptyMessage = preview
    ? 'Không có suất chiếu mẫu phù hợp với bộ lọc.'
    : 'Không có suất chiếu phù hợp.';
  const hasRange = Boolean(filters.dates || filters.times);
  const clearRange = hasRange && (
    <button
      className="cinema-control"
      type="button"
      onClick={() => {
        const next = new URLSearchParams(params);
        ['dates', 'times', 'date', 'time', 'showtime'].forEach((field) => next.delete(field));
        setParams(next, { replace: true, preventScrollReset: true });
      }}
    >
      Bỏ lọc khoảng ngày/giờ
    </button>
  );
  if (!days.length) {
    return (
      <div className="showtime-selection__filters">
        <CatalogStatus message={emptyMessage} />
        <div>{clearRange}</div>
      </div>
    );
  }

  const showtimeId = params.get('showtime');
  const reference = preview ? readPreviewShowtime(showtimeId) : undefined;
  const requestedId = reference ? previewShowtimeId(reference) : showtimeId;
  const restoredDay = days.find((day) =>
    day.cinemas.some(({ showtimes }) => showtimes.some(({ id }) => id === requestedId)),
  );
  const day = days.find(({ date }) => date === params.get('date')) ?? restoredDay ?? days[0];
  const cities = cinemaCities(day.cinemas.map(({ cinema }) => cinema));
  const city = cities.includes(filters.city) ? filters.city : '';
  const venuesInCity = day.cinemas.filter(({ cinema }) => !city || cinema.city.trim() === city);
  const selectedCinema = venuesInCity.find(({ cinema }) => cinema.id === filters.cinema)?.cinema;
  const { format } = filters;
  const cinemas = venuesInCity
    .filter(({ cinema }) => !selectedCinema || cinema.id === selectedCinema.id)
    .map((venue) => ({
      ...venue,
      showtimes: venue.showtimes.filter((slot) => !format || slot.format === format),
    }));
  const slots = cinemas.flatMap(({ showtimes }) => showtimes);
  const times = [...new Set(slots.map(({ time }) => time))].sort();
  const timeFilter = times.find((time) => time === params.get('time'));
  const selected = slots.find(
    ({ id, time }) => id === requestedId && (!timeFilter || time === timeFilter),
  );

  function choose(date: string, time?: string, showtime?: string) {
    const filter = new URLSearchParams(params);
    filter.set('date', date);
    if (time) filter.set('time', time);
    else filter.delete('time');
    if (showtime) filter.set('showtime', showtime);
    else filter.delete('showtime');
    setParams(filter, { replace: true, preventScrollReset: true });
  }

  function filterVenues(field: ShowtimeVenueFilter, value: string) {
    const filter = new URLSearchParams(params);
    filter.set('date', day.date);
    filter.delete('time');
    filter.delete('showtime');
    if (field === 'city' && value && selectedCinema?.city.trim() !== value) {
      filter.delete('cinema');
    }
    if (value) filter.set(field, value);
    else filter.delete(field);
    setParams(filter, { replace: true, preventScrollReset: true });
  }

  return (
    <div className="showtime-selection">
      <div className="showtime-selection__filters">
        {hasRange && (
          <div className="showtime-range-filter">
            <span>{[filters.dates, filters.times].filter(Boolean).join(' · ')}</span>
            {clearRange}
          </div>
        )}
        <div className="showtime-options" role="group" aria-label="Ngày chiếu">
          {days.map(({ date }) => (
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
        <ShowtimeVenueFilters
          cities={cities}
          city={city}
          cinemas={venuesInCity.map(({ cinema }) => cinema)}
          cinema={selectedCinema?.id ?? ''}
          format={format}
          onFilter={filterVenues}
        />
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
        {slots.length === 0 && <CatalogStatus message={emptyMessage} />}
        {cinemas.map(({ cinema, showtimes }) => {
          const visible = showtimes.filter(({ time }) => !timeFilter || time === timeFilter);
          if (!visible.length) return null;
          return (
            <article key={cinema.id} className="cinema-showtimes">
              <header className="cinema-showtimes__heading">
                <h3>{cinema.name}</h3>
                <p>{cinema.city}</p>
              </header>
              <div className="cinema-showtimes__formats">
                {showtimeFormats.map((format) => {
                  const formatSlots = visible.filter((slot) => slot.format === format);
                  if (!formatSlots.length) return null;

                  return (
                    <div key={format} className="cinema-showtimes__format">
                      <h4>{format}</h4>
                      <div className="cinema-showtimes__grid">
                        {formatSlots.map((slot) => (
                          <ShowtimeOption
                            key={slot.id}
                            slot={slot}
                            selected={slot.id === selected?.id}
                            preview={preview}
                            showMovies={showMovies}
                            onSelect={() => choose(day.date, timeFilter, slot.id)}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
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
              {selected.format}
            </span>
          </div>
          {selected.canSelect === false ? (
            <p>Suất này hiện chưa mở bán.</p>
          ) : (
            <Link
              className="cinema-control cinema-control--primary showtime-ready__next"
              to={movieSeatsPath(selected.id)}
            >
              {preview ? 'Xem sơ đồ ghế mẫu' : 'Chọn ghế'}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
