import { uuidPattern } from '../movies/queries';
import type { Auditorium, BookingVenue, Cinema } from './venues';
import type { ShowtimeFormat } from '../../customer/api/showtimes';

export const previewCombos = [
  { id: 'CB01', name: 'Combo bắp nước', unitPrice: 99_000 },
  { id: 'CB02', name: 'Combo gia đình', unitPrice: 189_000 },
  { id: 'CB03', name: 'Combo bắp đôi', unitPrice: 129_000 },
  { id: 'CB04', name: 'Combo bắp caramel', unitPrice: 159_000 },
] as const;

type ComboId = (typeof previewCombos)[number]['id'];
export type ComboQuantities = Partial<Record<ComboId, number>>;

export function selectedComboLines(quantities: ComboQuantities) {
  return previewCombos.flatMap((combo) => {
    const quantity = quantities[combo.id] ?? 0;
    return quantity > 0 ? [{ ...combo, quantity, subtotal: combo.unitPrice * quantity }] : [];
  });
}

export type SelectedCombo = ReturnType<typeof selectedComboLines>[number];

export interface BookingMovie {
  id: string;
  title: string;
  durationMinutes: number;
  ageRating: string | null;
}

export const sampleMovie: BookingMovie = {
  id: 'train-to-busan',
  title: 'Train to Busan',
  durationMinutes: 118,
  ageRating: 'T18',
};

const programs = [
  ['10:00', '11:30', '12:00', '14:45', '15:30', '16:15', '18:00', '19:00', '20:00'],
  ['10:30', '12:15', '14:00', '16:45', '19:15', '21:00'],
  ['10:00', '12:45', '14:30', '17:30', '20:00'],
  ['09:45', '11:45', '13:45', '16:30', '18:45', '21:30'],
];

export const previewFormat = '2D';

export interface BookingShowtime {
  id: string;
  date: string;
  time: string;
  endTime: string;
  endsNextDay: boolean;
  cinema: Cinema;
  auditorium: Auditorium;
  format: ShowtimeFormat;
  canSelect?: boolean;
  movieTitle?: string;
}

export type PreviewShowtime = BookingShowtime & { format: typeof previewFormat };

interface PreviewShowtimeReference {
  movieId: string;
  auditoriumId: string;
  date: string;
  time: string;
}

export const bookingContactId = 'lien-he';

export const cinemaDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export const localTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const dayMs = 86_400_000;

function previewTimes(day: number) {
  const index = Math.floor(day / dayMs) % programs.length;
  return programs[(index + programs.length) % programs.length];
}

function compactUuid(uuid: string) {
  const bytes = uuid
    .replaceAll('-', '')
    .replace(/../g, (pair) => String.fromCharCode(Number.parseInt(pair, 16)));
  return btoa(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function expandUuid(compact: string) {
  const bytes = atob(compact.replaceAll('-', '+').replaceAll('_', '/'));
  const hex = Array.from(bytes, (byte) => byte.charCodeAt(0).toString(16).padStart(2, '0')).join(
    '',
  );
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

// Keep the preview link self-contained so it works when opened in a new tab.
export function previewShowtimeId({ movieId, auditoriumId, date, time }: PreviewShowtimeReference) {
  const room = compactUuid(auditoriumId);
  const startsAt = `${date.replaceAll('-', '')}${time.replace(':', '')}`;
  const movie = movieId === sampleMovie.id ? '' : `-${compactUuid(movieId)}`;
  return `demo-${room}-${startsAt}${movie}`;
}

function previewShowtimeReference(id: string | null): PreviewShowtimeReference | undefined {
  const compact = /^demo-([\w-]{22})-(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(?:-([\w-]{22}))?$/.exec(
    id ?? '',
  );
  if (compact) {
    const [, room, year, month, day, hours, minutes, movie] = compact;
    return {
      movieId: movie ? expandUuid(movie) : sampleMovie.id,
      auditoriumId: expandUuid(room),
      date: `${year}-${month}-${day}`,
      time: `${hours}:${minutes}`,
    };
  }

  const [mode, movieId, auditoriumId, date, time, extra] = id?.split('|') ?? [];
  if (mode !== 'preview' || extra !== undefined) return undefined;
  return { movieId, auditoriumId, date, time };
}

export function readPreviewShowtime(id: string | null) {
  const reference = previewShowtimeReference(id);
  if (!reference) return undefined;
  const { movieId, auditoriumId, date, time } = reference;
  if (
    (movieId !== sampleMovie.id && !uuidPattern.test(movieId ?? '')) ||
    !uuidPattern.test(auditoriumId ?? '') ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')
  )
    return undefined;

  const day = Date.parse(date);
  if (
    !Number.isFinite(day) ||
    new Date(day).toISOString().slice(0, 10) !== date ||
    !previewTimes(day).includes(time)
  )
    return undefined;
  return reference;
}

export function previewShowtime(
  movie: BookingMovie,
  cinema: Cinema,
  auditorium: Auditorium,
  date: string,
  time: string,
): PreviewShowtime {
  const endsAt = Date.parse(`${date}T${time}:00+07:00`) + movie.durationMinutes * 60_000;
  return {
    id: previewShowtimeId({ movieId: movie.id, auditoriumId: auditorium.id, date, time }),
    date,
    time,
    endTime: localTime.format(endsAt),
    endsNextDay: cinemaDay.format(endsAt) !== date,
    cinema,
    auditorium,
    format: previewFormat,
  };
}

export function previewDays() {
  const today = Date.parse(cinemaDay.format(new Date()));
  return Array.from({ length: 7 }, (_, offset) => {
    const day = today + offset * dayMs;
    return { date: new Date(day).toISOString().slice(0, 10), times: previewTimes(day) };
  });
}

export function previewCalendar(movie: BookingMovie, venues: readonly BookingVenue[]) {
  return previewDays().map(({ date, times }) => ({
    date,
    cinemas: venues.map(({ auditoriums, ...cinema }) => ({
      cinema,
      showtimes: times.flatMap((time) =>
        auditoriums.map((auditorium) => previewShowtime(movie, cinema, auditorium, date, time)),
      ),
    })),
  }));
}

export type BookingCalendar = {
  date: string;
  cinemas: { cinema: Cinema; showtimes: BookingShowtime[] }[];
}[];

export function formatBookingDate(date: string, includeYear = false) {
  const [year, month, day] = date.split('-');
  return includeYear ? `${day}/${month}/${year}` : `${day}/${month}`;
}

export function formatBookingPrice(amount: number) {
  return vnd.format(amount);
}

export function movieShowtimesPath(
  movieId: string,
  { preview, showtimeId }: { preview?: boolean; showtimeId?: string } = {},
) {
  const path = `/movie/${encodeURIComponent(movieId)}/showtimes`;
  const params = new URLSearchParams();
  if (preview) params.set('preview', '1');
  if (showtimeId) params.set('showtime', showtimeId);
  return params.size > 0 ? `${path}?${params}` : path;
}

export function movieSeatsPath(showtimeId: string) {
  return `/booking/${encodeURIComponent(showtimeId)}`;
}
