import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import '../styles/year-calendar.css';

const dateKey = new Intl.DateTimeFormat('sv-SE', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});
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
  activeDate,
  onFocusDate,
  onSelect,
}: {
  year: number;
  monthNumber: number;
  selected: string;
  today: string;
  activeDate: string;
  onFocusDate: (day: string) => void;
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
              aria-label={`${day}, tháng ${monthNumber}, năm ${year}`}
              data-calendar-date={date}
              tabIndex={date === activeDate ? 0 : -1}
              aria-pressed={date === selected}
              aria-current={date === today ? 'date' : undefined}
              onFocus={() => onFocusDate(date)}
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
  const months = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string>(null);
  const [focusedDate, setFocusedDate] = useState({ anchor: selected, date: selected });
  const yearPrefix = String(year).padStart(4, '0');
  const activeDate =
    focusedDate.anchor === selected && focusedDate.date.startsWith(yearPrefix)
      ? focusedDate.date
      : year === selectedYear
        ? selected
        : yearPrefix + '-01-01';

  useLayoutEffect(() => {
    if (pendingFocus.current !== activeDate) return;
    months.current?.querySelector<HTMLElement>(`[data-calendar-date="${activeDate}"]`)?.focus();
    pendingFocus.current = null;
  }, [activeDate]);

  function handleDayKey(event: KeyboardEvent<HTMLDivElement>) {
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const step = steps[event.key];
    const day = (event.target as HTMLElement).closest<HTMLElement>('button[data-calendar-date]')
      ?.dataset.calendarDate;
    if (!step || !day) return;

    event.preventDefault();
    const next = new Date(day);
    next.setUTCDate(next.getUTCDate() + step);
    const nextYear = next.getUTCFullYear();
    if (nextYear < 1 || nextYear > 9999) return;

    const date = next.toISOString().slice(0, 10);
    pendingFocus.current = date;
    setFocusedDate({ anchor: selected, date });
    if (nextYear !== year) setView({ anchor: selectedYear, year: nextYear });
  }

  return (
    <div className="year-calendar" role="group" aria-label="Chọn ngày chiếu">
      <div className="year-calendar__header">
        <button
          type="button"
          aria-label="Năm trước"
          disabled={year === 1}
          onClick={() => setView({ anchor: selectedYear, year: year - 1 })}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <strong aria-live="polite">Năm {year}</strong>
        <button
          type="button"
          aria-label="Năm sau"
          disabled={year === 9999}
          onClick={() => setView({ anchor: selectedYear, year: year + 1 })}
        >
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="year-calendar__months" ref={months} onKeyDown={handleDayKey}>
        {Array.from({ length: 12 }, (_, index) => (
          <CalendarMonth
            key={index}
            monthNumber={index + 1}
            year={year}
            selected={selected}
            today={today}
            activeDate={activeDate}
            onFocusDate={(date) => setFocusedDate({ anchor: selected, date })}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}
