import { Link } from 'react-router-dom';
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
import {
  useShowtimeSelection,
  type ShowtimeVenueFilter,
} from '../features/booking/showtimeSelection';
import { CatalogStatus } from './CatalogStatus';
import { todayInCinema } from './YearCalendar';
import { ShowtimeSeatCount } from './ShowtimeSeatCount';
import { ShowtimeVenueFilters } from './ShowtimeVenueFilters';

const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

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
      {slot.canSelect === false ? (
        <span className="showtime-option__seats" id={countId}>
          Đã qua giờ chiếu
        </span>
      ) : (
        <ShowtimeSeatCount id={countId} slot={slot} preview={preview} />
      )}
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
  const { params, dispatch } = useShowtimeSelection();
  const filters = readShowtimeFilters(params);
  const today = todayInCinema();
  const venues = [
    ...new Map(
      calendar.flatMap(({ cinemas }) => cinemas.map(({ cinema }) => [cinema.id, cinema])),
    ).values(),
  ];
  const cities = cinemaCities(venues);
  const city = cities.includes(filters.city) ? filters.city : '';
  const cinemasInCity = venues.filter((cinema) => !city || cinema.city.trim() === city);
  const selectedCinema = cinemasInCity.find(({ id }) => id === filters.cinema);
  const { format } = filters;
  const includesCinema = (cinema: BookingShowtime['cinema']) =>
    (!city || cinema.city.trim() === city) && (!selectedCinema || cinema.id === selectedCinema.id);
  const days = limitShowtimeCalendar(calendar, filters)
    .filter(
      ({ date, cinemas }) => date >= today && cinemas.some(({ showtimes }) => showtimes.length > 0),
    )
    .sort((left, right) => left.date.localeCompare(right.date));
  const emptyMessage = preview
    ? 'Không có suất chiếu mẫu phù hợp với bộ lọc.'
    : 'Không có suất chiếu phù hợp.';
  const hasRange = Boolean(filters.dates || filters.times);
  const clearRange = hasRange && (
    <button
      className="cinema-control"
      type="button"
      onClick={() => dispatch({ type: 'range/cleared' })}
    >
      Bỏ lọc khoảng ngày/giờ
    </button>
  );
  const showtimeId = params.get('showtime');
  const reference = preview ? readPreviewShowtime(showtimeId) : undefined;
  const requestedId = reference ? previewShowtimeId(reference) : showtimeId;
  const restoredDay = days.find((day) =>
    day.cinemas.some(({ showtimes }) => showtimes.some(({ id }) => id === requestedId)),
  );
  const requestedDate = params.get('date');
  const matchingDay = days.find(({ cinemas }) =>
    cinemas.some(
      ({ cinema, showtimes }) =>
        includesCinema(cinema) && showtimes.some((slot) => !format || slot.format === format),
    ),
  );
  const day =
    days.find(({ date }) => date === requestedDate) ?? restoredDay ?? matchingDay ?? days[0];
  if (!day) {
    return (
      <div className="showtime-selection__filters">
        <CatalogStatus message={emptyMessage} />
        <div>{clearRange}</div>
      </div>
    );
  }
  const { date: selectedDate } = day;
  const cinemas = day.cinemas
    .filter(({ cinema }) => includesCinema(cinema))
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
    dispatch({ type: 'showtime/chosen', date, time, showtime });
  }

  function filterVenues(field: ShowtimeVenueFilter, value: string) {
    dispatch({
      type: 'venue/filtered',
      date: selectedDate,
      field,
      value,
      cinemaCity: selectedCinema?.city.trim(),
    });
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
        <div className="showtime-dates" role="group" aria-label="Ngày có suất chiếu">
          {days.map(({ date }) => (
            <button
              key={date}
              className="showtime-date"
              type="button"
              aria-label={formatBookingDate(date, true)}
              aria-pressed={date === selectedDate}
              onClick={() => {
                if (date !== selectedDate) choose(date);
              }}
            >
              <span aria-hidden="true">{weekdays[new Date(date).getUTCDay()]}</span>
              <time dateTime={date}>{formatBookingDate(date, true)}</time>
            </button>
          ))}
        </div>
        <ShowtimeVenueFilters
          cities={cities}
          city={city}
          cinemas={cinemasInCity}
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
              {selected.time} · {formatBookingDate(selected.date, true)} · {selected.cinema.name} ·{' '}
              {selected.format}
            </span>
          </div>
          {selected.canSelect === false ? (
            <p>Suất này đã qua giờ chiếu.</p>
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
