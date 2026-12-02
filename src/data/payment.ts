import { defaultMovie, type Movie } from './movies';
import { seatTypes, type Seat } from './seats';
import { formatShowtimeDate, type Cinema, type Showtime } from './showtimes';

export const paymentResultPath = '/booking/result';

export interface PaymentTicket {
  code: string;
  movie: Pick<Movie, 'title' | 'poster'>;
  showtime: Pick<Showtime, 'date' | 'time' | 'endTime' | 'cinema' | 'room' | 'format'>;
  seats: readonly string[];
  total: number;
}

const bookingAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const bookingYear = new Intl.DateTimeFormat('en', {
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});
const weekday = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', timeZone: 'UTC' });

export function createPaymentTicket(
  { title, poster }: Movie,
  { date, time, endTime, cinema, room, format }: Showtime,
  seats: readonly Seat[],
  total: number,
): PaymentTicket {
  const suffix = Array.from(
    crypto.getRandomValues(new Uint8Array(4)),
    (byte) => bookingAlphabet[byte % bookingAlphabet.length],
  ).join('');

  return {
    code: `AC-${bookingYear.format(new Date())}-${suffix}`,
    movie: { title, poster },
    showtime: { date, time, endTime, cinema, room, format },
    seats: seats.map(({ id }) => id),
    total,
  };
}

export const samplePaymentTicket: PaymentTicket = {
  code: 'AC-2026-DEMO',
  movie: { title: defaultMovie.title, poster: defaultMovie.poster },
  showtime: {
    date: '2026-11-22',
    time: '12:12',
    endTime: '14:14',
    cinema: 'CGV Vạn Hạnh Mall',
    room: 'Phòng 04',
    format: '2D',
  },
  seats: ['F7'],
  total: seatTypes.vip.price,
};

const cinemaAddresses: Partial<Record<Cinema, string>> = {
  'CGV Vạn Hạnh Mall': 'Số 11 đường Sư Vạn Hạnh, phường Hòa Hưng, TP. Hồ Chí Minh',
};

export function getTicketCinemaAddress(cinema: Cinema) {
  return cinemaAddresses[cinema];
}

export function formatTicketDate(date: string) {
  return `${weekday.format(new Date(date))}, ${formatShowtimeDate(date, true)}`;
}

export function formatTicketTime({ time, endTime, format }: PaymentTicket['showtime']) {
  const endDay = endTime < time ? ' (+1 ngày)' : '';
  return `${time}–${endTime}${endDay} · ${format}`;
}
