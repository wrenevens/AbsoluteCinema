import type { Showtime } from '../../data/showtimes';

export function TimeSlotButton({
  showtime,
  selected,
  onSelect,
}: {
  showtime: Showtime;
  selected: boolean;
  onSelect: (showtime: Showtime) => void;
}) {
  const { time, endTime, cinema, seatsAvailable, capacity, format } = showtime;
  const endDay = endTime < time ? ' ngày hôm sau' : '';

  return (
    <button
      className="showtime-option showtime-option--slot"
      type="button"
      aria-pressed={selected}
      aria-label={`${time} đến ${endTime}${endDay}, ${cinema}, ${format}, còn ${seatsAvailable} trên ${capacity} ghế`}
      onClick={() => onSelect(showtime)}
    >
      <span>
        {time}–{endTime}
      </span>
      <span className="showtime-option__seats">
        {seatsAvailable}/{capacity} · {format}
      </span>
    </button>
  );
}
