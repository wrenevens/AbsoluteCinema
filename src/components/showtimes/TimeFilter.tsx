export function TimeFilter({
  times,
  selectedTime,
  onSelect,
}: {
  times: readonly string[];
  selectedTime: string | null;
  onSelect: (time: string | null) => void;
}) {
  return (
    <div className="showtime-options" role="group" aria-label="Lọc theo giờ bắt đầu">
      {[null, ...times].map((time) => (
        <button
          key={time ?? 'all'}
          className="showtime-option showtime-option--time"
          type="button"
          aria-pressed={time === selectedTime}
          onClick={() => onSelect(time)}
        >
          {time ?? 'Tất cả'}
        </button>
      ))}
    </div>
  );
}
