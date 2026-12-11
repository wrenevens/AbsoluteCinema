import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import '../styles/year-calendar.css';

const dateKey = new Intl.DateTimeFormat('sv-SE', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});
const dateLabel = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full', timeZone: 'UTC' });
const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export function todayInCinema() {
  return dateKey.format(new Date());
}

export function isCalendarDate(value: string | null): value is string {
  if (!value || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) || value.startsWith('0000'))
    return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function CalendarMonth({
  year,
  monthNumber,
  selected,
  today,
  onSelect,
}: {
  year: number;
  monthNumber: number;
  selected: string;
  today: string;
  onSelect: (day: string) => void;
}) {
  const month = String(year).padStart(4, '0') + '-' + String(monthNumber).padStart(2, '0');
  const first = new Date(month + '-01');
  const offset = (first.getUTCDay() + 6) % 7;
  const following = new Date(first);
  following.setUTCMonth(following.getUTCMonth() + 1);
  const length = Math.round((following.getTime() - first.getTime()) / 86_400_000);

  return (
    <section className="year-calendar__month" aria-label={`Tháng ${monthNumber}`}>
      <h3>Tháng {monthNumber}</h3>
      <div className="year-calendar__days">
        {weekdays.map((day) => (
          <span key={day} className="year-calendar__weekday">
            {day}
          </span>
        ))}
        {Array.from({ length: 42 }, (_, index) => {
          const day = index - offset + 1;
          if (day < 1 || day > length) return <span key={index} aria-hidden="true" />;
          const date = month + '-' + String(day).padStart(2, '0');
          return (
            <button
              key={index}
              type="button"
              className="year-calendar__day"
              data-past={date < today}
              aria-label={dateLabel.format(new Date(date))}
              aria-pressed={date === selected}
              aria-current={date === today ? 'date' : undefined}
              onClick={() => onSelect(date)}
            >
              <time dateTime={date}>{day}</time>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function YearCalendar({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (day: string) => void;
}) {
  const selectedYear = Number(selected.slice(0, 4));
  const [view, setView] = useState({ anchor: selectedYear, year: selectedYear });
  const year = view.anchor === selectedYear ? view.year : selectedYear;
  const today = todayInCinema();

  return (
    <div className="year-calendar" role="group" aria-label="Chọn ngày chiếu">
      <div className="year-calendar__header">
        <button
          type="button"
          aria-label="Năm trước"
          disabled={year === 1}
          onClick={() => setView({ anchor: selectedYear, year: year - 1 })}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <strong aria-live="polite">Năm {year}</strong>
        <button
          type="button"
          aria-label="Năm sau"
          disabled={year === 9999}
          onClick={() => setView({ anchor: selectedYear, year: year + 1 })}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="year-calendar__months">
        {Array.from({ length: 12 }, (_, index) => (
          <CalendarMonth
            key={index}
            monthNumber={index + 1}
            year={year}
            selected={selected}
            today={today}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}
