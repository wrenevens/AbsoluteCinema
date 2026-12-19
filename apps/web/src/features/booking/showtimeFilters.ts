import { uuidPattern } from '../movies/queries';
import type { BookingCalendar } from './preview';
import type { Cinema } from './venues';

export const showtimeFormats = ['2D', '3D', 'IMAX'] as const;

export const emptyShowtimeFilters = { city: '', cinema: '', format: '', dates: '', times: '' };
export type ShowtimeFilters = typeof emptyShowtimeFilters;

function parseDate(value: string) {
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (!parts) return null;
  const [, day, month, year] = parts;
  if (year === '0000') return null;
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

function parseTime(value: string) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;
}

export function parseShowtimeRange(value: string, kind: 'dates' | 'times') {
  const parts = value.trim().split(/\s*[-–]\s*/);
  if (parts.length !== 2) return null;
  const [start, end] = parts.map(kind === 'dates' ? parseDate : parseTime);
  return start && end && start <= end ? { start, end } : null;
}

function inRange(value: string, range: ReturnType<typeof parseShowtimeRange>) {
  return !range || (value >= range.start && value <= range.end);
}

export function readShowtimeFilters(params: URLSearchParams): ShowtimeFilters {
  const cinema = params.get('cinema') ?? '';
  const city = params.get('city')?.trim() ?? '';
  const format = params.get('format');
  const dates = params.get('dates')?.trim() ?? '';
  const times = params.get('times')?.trim() ?? '';
  return {
    city: city.length <= 100 && !city.includes('\0') ? city : '',
    cinema: uuidPattern.test(cinema) ? cinema : '',
    format: showtimeFormats.find((value) => value === format) ?? '',
    dates: parseShowtimeRange(dates, 'dates') ? dates : '',
    times: parseShowtimeRange(times, 'times') ? times : '',
  };
}

export function cinemaCities(cinemas: readonly Cinema[]) {
  return [...new Set(cinemas.map(({ city }) => city.trim()).filter(Boolean))].sort((left, right) =>
    left.localeCompare(right, 'vi'),
  );
}

export function showtimeFilterQuery(filters: ShowtimeFilters) {
  const dates = parseShowtimeRange(filters.dates, 'dates');
  const times = parseShowtimeRange(filters.times, 'times');
  return {
    cinemaId: filters.cinema || undefined,
    city: filters.city || undefined,
    format: filters.format || undefined,
    from: dates?.start,
    to: dates?.end,
    timeFrom: times?.start,
    timeTo: times?.end,
  };
}

export function limitShowtimeCalendar(calendar: BookingCalendar, filters: ShowtimeFilters) {
  const dates = parseShowtimeRange(filters.dates, 'dates');
  const times = parseShowtimeRange(filters.times, 'times');
  const days = calendar.filter(({ date }) => inRange(date, dates));
  if (!times) return days;

  return days
    .map(({ date, cinemas }) => ({
      date,
      cinemas: cinemas.map((venue) => ({
        ...venue,
        showtimes: venue.showtimes.filter(({ time }) => inRange(time, times)),
      })),
    }))
    .filter(({ cinemas }) => cinemas.some(({ showtimes }) => showtimes.length > 0));
}
