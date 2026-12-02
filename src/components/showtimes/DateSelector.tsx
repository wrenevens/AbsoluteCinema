import { formatShowtimeDate } from '../../data/showtimes';

const weekdays = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

export function DateSelector({
  dates,
  selectedDate,
  onSelect,
}: {
  dates: readonly string[];
  selectedDate: string;
  onSelect: (date: string) => void;
}) {
  return (
    <div className="showtime-options" role="group" aria-label="Ngày chiếu">
      {dates.map((date) => (
        <button
          key={date}
          className="showtime-option showtime-option--date"
          type="button"
          aria-pressed={date === selectedDate}
          onClick={() => onSelect(date)}
        >
          <span>{weekdays[new Date(date).getUTCDay()]}</span>
          <time dateTime={date}>{formatShowtimeDate(date)}</time>
        </button>
      ))}
    </div>
  );
}
