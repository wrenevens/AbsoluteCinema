import { useState } from 'react';
import { movieSeatsPath, type Movie } from '../../data/movies';
import { cinemas, showtimeDates, type Showtime } from '../../data/showtimes';
import { CinemaShowtimeCard } from './CinemaShowtimeCard';
import { DateSelector } from './DateSelector';
import { ShowtimeReadiness } from './ShowtimeReadiness';
import { TimeFilter } from './TimeFilter';

export function ShowtimeSelection({
  movie,
  showtimes,
  homeShowtimeIds,
  initialShowtimeId,
  initialTimeFilter,
}: {
  movie: Movie;
  showtimes: readonly Showtime[];
  homeShowtimeIds?: readonly string[];
  initialShowtimeId: string | null;
  initialTimeFilter?: string | null;
}) {
  const [useHomeFilter, setUseHomeFilter] = useState(Boolean(homeShowtimeIds?.length));
  const homeFilter = useHomeFilter ? new Set(homeShowtimeIds) : null;
  const matchingShowtimes = homeFilter
    ? showtimes.filter((showtime) => homeFilter.has(showtime.id))
    : showtimes;
  const restored = matchingShowtimes.find((showtime) => showtime.id === initialShowtimeId);
  const [date, setDate] = useState(
    restored?.date ?? matchingShowtimes[0]?.date ?? showtimeDates[0],
  );
  const [time, setTime] = useState(
    restored?.time === initialTimeFilter ? (initialTimeFilter ?? null) : null,
  );
  const [selectedId, setSelectedId] = useState(restored?.id ?? null);

  const dayShowtimes = matchingShowtimes.filter((showtime) => showtime.date === date);
  const times = [...new Set(dayShowtimes.map((showtime) => showtime.time))];
  const visibleShowtimes = time
    ? dayShowtimes.filter((showtime) => showtime.time === time)
    : dayShowtimes;
  const selected = visibleShowtimes.find((showtime) => showtime.id === selectedId);

  function selectDate(nextDate: string) {
    if (date === nextDate) return;
    setDate(nextDate);
    setTime(null);
    setSelectedId(null);
  }

  function selectTime(nextTime: string | null) {
    setTime(nextTime);
    if (nextTime && nextTime !== selected?.time) setSelectedId(null);
  }

  return (
    <div className="showtime-selection">
      <div className="showtime-selection__filters">
        <DateSelector dates={showtimeDates} selectedDate={date} onSelect={selectDate} />
        <TimeFilter times={times} selectedTime={time} onSelect={selectTime} />
        {useHomeFilter && (
          <p className="showtime-selection__home-filter">
            Đang áp dụng bộ lọc trang chủ.
            <button type="button" onClick={() => setUseHomeFilter(false)}>
              Xem tất cả suất chiếu
            </button>
          </p>
        )}
      </div>

      <section className="showtime-cinemas" aria-labelledby="showtime-cinemas-title">
        <h2 id="showtime-cinemas-title">Danh sách các rạp</h2>
        {visibleShowtimes.length === 0 && (
          <p role="status">Không có suất chiếu phù hợp trong ngày này.</p>
        )}
        {cinemas.map((cinema) => {
          const cinemaShowtimes = visibleShowtimes.filter((showtime) => showtime.cinema === cinema);
          return (
            cinemaShowtimes.length > 0 && (
              <CinemaShowtimeCard
                key={cinema}
                cinema={cinema}
                showtimes={cinemaShowtimes}
                selectedId={selectedId}
                onSelect={(showtime) => setSelectedId(showtime.id)}
              />
            )
          );
        })}
      </section>

      <ShowtimeReadiness
        showtime={selected}
        next={selected ? movieSeatsPath(movie, selected.id) : undefined}
        navigation={{ showtimeIds: useHomeFilter ? homeShowtimeIds : undefined, timeFilter: time }}
      />
    </div>
  );
}
