import { useState } from 'react';
import { MovieCard } from './MovieCard';
import { MovieFilter, type MovieFilters } from './MovieFilter';
import { formats, nowShowing } from '../../data/showtimes';

export function NowShowing() {
  const [filters, setFilters] = useState<MovieFilters>({
    dates: null,
    times: null,
    cinema: '',
    selectedFormats: formats,
  });
  const { dates, times, cinema, selectedFormats } = filters;
  const hasFilters = Boolean(
    dates ||
    times ||
    cinema ||
    (selectedFormats.length > 0 && selectedFormats.length < formats.length),
  );
  const visibleMovies = nowShowing
    .map(({ movie, showtimes }) => ({
      movie,
      showtimes: showtimes.filter(
        (showtime) =>
          (!dates || (showtime.date >= dates.start && showtime.date <= dates.end)) &&
          (!times || (showtime.time >= times.start && showtime.time <= times.end)) &&
          (!cinema || showtime.cinema === cinema) &&
          (!selectedFormats.length || selectedFormats.includes(showtime.format)),
      ),
    }))
    .filter(({ showtimes }) => showtimes.length > 0);

  return (
    <section className="now-showing" aria-labelledby="now-showing-title">
      <div className="now-showing__toolbar flex items-center justify-between gap-3">
        <h2 id="now-showing-title" className="demo-section-title">
          Phim đang chiếu
        </h2>
        <MovieFilter
          filters={filters}
          onChange={(changes) => setFilters((current) => ({ ...current, ...changes }))}
        />
      </div>

      {visibleMovies.length ? (
        <div className="now-showing__movies">
          {visibleMovies.map(({ movie, showtimes }) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              lazy
              booking={hasFilters ? { showtimeIds: showtimes.map(({ id }) => id) } : undefined}
            />
          ))}
        </div>
      ) : (
        <p className="now-showing__empty" role="status">
          Không có suất chiếu phù hợp với bộ lọc.
        </p>
      )}
    </section>
  );
}
