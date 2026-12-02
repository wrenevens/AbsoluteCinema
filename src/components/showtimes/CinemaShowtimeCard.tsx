import { useId } from 'react';
import type { Cinema, Showtime } from '../../data/showtimes';
import { TimeSlotButton } from './TimeSlotButton';

export function CinemaShowtimeCard({
  cinema,
  showtimes,
  selectedId,
  onSelect,
}: {
  cinema: Cinema;
  showtimes: readonly Showtime[];
  selectedId: string | null;
  onSelect: (showtime: Showtime) => void;
}) {
  const titleId = useId();

  return (
    <article className="cinema-showtimes" aria-labelledby={titleId}>
      <header className="cinema-showtimes__heading">
        <h3 id={titleId}>{cinema}</h3>
        <p>Tp.HCM</p>
      </header>
      <div className="cinema-showtimes__grid">
        {showtimes.map((showtime) => (
          <TimeSlotButton
            key={showtime.id}
            showtime={showtime}
            selected={showtime.id === selectedId}
            onSelect={onSelect}
          />
        ))}
      </div>
    </article>
  );
}
