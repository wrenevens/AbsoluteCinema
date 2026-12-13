import { queryOptions, skipToken } from '@tanstack/react-query';
import { customerShowtimesApi, type PublicShowtime } from '../../customer/api/showtimes';
import { cinemaDay, localTime, type BookingCalendar, type BookingShowtime } from './preview';

export function showtimesList(movieId?: string) {
  return queryOptions({
    queryKey: ['showtimes', 'list', movieId],
    queryFn: ({ signal }) => customerShowtimesApi.list(movieId, signal),
  });
}

export function showtimeSeats(id?: string) {
  return queryOptions({
    queryKey: ['showtimes', 'seats', id],
    queryFn: id ? ({ signal }) => customerShowtimesApi.getSeats(id, signal) : skipToken,
    refetchInterval: 5_000,
    refetchOnWindowFocus: 'always',
    retry: false,
  });
}

function localDate(value: string) {
  return cinemaDay.format(new Date(value));
}

export function toBookingShowtime(showtime: PublicShowtime): BookingShowtime {
  const date = localDate(showtime.startsAt);
  return {
    id: showtime.id,
    date,
    time: localTime.format(new Date(showtime.startsAt)),
    endTime: localTime.format(new Date(showtime.endsAt)),
    endsNextDay: localDate(showtime.endsAt) !== date,
    cinema: { id: showtime.cinemaId, name: showtime.cinemaName, city: showtime.city ?? '' },
    auditorium: {
      id: showtime.auditoriumId ?? '',
      name: showtime.auditoriumName ?? 'Chưa xếp phòng',
      cinemaId: showtime.cinemaId,
    },
    format: showtime.format,
    canSelect: showtime.canSelect,
    movieTitle: showtime.movieTitle,
  };
}

export function liveCalendar(showtimes: PublicShowtime[]): BookingCalendar {
  const dates = new Map<string, BookingCalendar[number]>();
  for (const slot of showtimes) {
    const showtime = toBookingShowtime(slot);
    const { date, cinema } = showtime;
    let day = dates.get(date);
    if (!day) {
      day = { date, cinemas: [] };
      dates.set(date, day);
    }
    let venue = day.cinemas.find((entry) => entry.cinema.id === cinema.id);
    if (!venue) {
      venue = { cinema, showtimes: [] };
      day.cinemas.push(venue);
    }
    venue.showtimes.push(showtime);
  }
  return [...dates.values()];
}
