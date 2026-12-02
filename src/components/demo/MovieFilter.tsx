import { useId, useState } from 'react';
import { cinemas, formats, type MovieFormat } from '../../data/showtimes';
import './movie-filter.css';

interface FilterRange {
  start: string;
  end: string;
}

export interface MovieFilters {
  dates: FilterRange | null;
  times: FilterRange | null;
  cinema: string;
  selectedFormats: readonly MovieFormat[];
}

const dateExample = '17/11/2026-19/11/2026';
const timeExample = '12:00-15:00';

function parseDate(value: string) {
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (!parts) return null;

  const [, day, month, year] = parts;
  const isoDate = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== isoDate
    ? null
    : isoDate;
}

function parseTime(value: string) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;
}

function parseRange(value: string, parse: (part: string) => string | null) {
  const parts = value.trim().split(/\s*[-–]\s*/);
  if (parts.length !== 2) return null;

  const [start, end] = parts.map(parse);
  return start && end && start <= end ? { start, end } : null;
}

export function MovieFilter({
  filters,
  onChange,
}: {
  filters: MovieFilters;
  onChange: (changes: Partial<MovieFilters>) => void;
}) {
  const filterId = useId();
  const dateErrorId = useId();
  const timeErrorId = useId();
  const [dateRange, setDateRange] = useState('');
  const [timeRange, setTimeRange] = useState('');
  const { dates, times, cinema, selectedFormats } = filters;
  const invalidDates = Boolean(dateRange.trim() && !dates);
  const invalidTimes = Boolean(timeRange.trim() && !times);

  return (
    <>
      <button className="movie-filter__button" type="button" popoverTarget={filterId}>
        <img src="/images/demo/filter.svg" width="20" height="20" alt="" />
        Lọc
      </button>
      <div
        id={filterId}
        className="movie-filter"
        popover="auto"
        role="group"
        aria-label="Lọc suất chiếu"
      >
        <div className="movie-filter__row movie-filter__row--ranges">
          <input
            type="text"
            aria-label="Khoảng ngày chiếu"
            aria-invalid={invalidDates || undefined}
            aria-describedby={invalidDates ? dateErrorId : undefined}
            placeholder={dateExample}
            value={dateRange}
            onChange={(event) => {
              setDateRange(event.target.value);
              onChange({ dates: parseRange(event.target.value, parseDate) });
            }}
          />
          <input
            type="text"
            aria-label="Khoảng giờ chiếu"
            aria-invalid={invalidTimes || undefined}
            aria-describedby={invalidTimes ? timeErrorId : undefined}
            placeholder={timeExample}
            value={timeRange}
            onChange={(event) => {
              setTimeRange(event.target.value);
              onChange({ times: parseRange(event.target.value, parseTime) });
            }}
          />
        </div>
        {invalidDates && <p id={dateErrorId}>Nhập ngày theo mẫu {dateExample}.</p>}
        {invalidTimes && <p id={timeErrorId}>Nhập giờ theo mẫu {timeExample}.</p>}
        <div className="movie-filter__row movie-filter__row--options">
          <select
            aria-label="Rạp"
            value={cinema}
            onChange={(event) => onChange({ cinema: event.target.value })}
          >
            <option value="">Rạp</option>
            {cinemas.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
          <div className="movie-filter__format">
            <select
              aria-label="Định dạng"
              value=""
              onChange={(event) => {
                const option = formats.find((format) => format === event.target.value);
                if (option) onChange({ selectedFormats: [...selectedFormats, option] });
              }}
            >
              <option value="" disabled>
                Định dạng
              </option>
              {formats.map((option) => (
                <option key={option} disabled={selectedFormats.includes(option)}>
                  {option}
                </option>
              ))}
            </select>
            <img src="/images/demo/chevron-down.svg" width="32" height="32" alt="" />
          </div>
        </div>
        {selectedFormats.length > 0 && (
          <div className="movie-filter__tags">
            {selectedFormats.map((format) => (
              <button
                key={format}
                type="button"
                aria-label={`Bỏ định dạng ${format}`}
                onClick={() =>
                  onChange({ selectedFormats: selectedFormats.filter((tag) => tag !== format) })
                }
              >
                <span aria-hidden="true">×</span> {format}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
