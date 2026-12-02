import { defaultMovie, featuredMovies, type Movie } from './movies';
import { demoSeats } from './seats';

const cinema = {
  vanHanh: 'CGV Vạn Hạnh Mall',
  districtOne: 'Absolute Cinema Quận 1',
  districtSeven: 'Absolute Cinema Quận 7',
} as const;

export const cinemas = Object.values(cinema);
export const formats = ['IMax', '2D'] as const;
export const showtimeDates = Array.from({ length: 7 }, (_, index) => `2026-11-${16 + index}`);

export type Cinema = (typeof cinemas)[number];
export type MovieFormat = (typeof formats)[number];

export interface Showtime {
  id: string;
  date: string;
  time: string;
  endTime: string;
  cinema: Cinema;
  room: string;
  format: MovieFormat;
  seatsAvailable: number;
  capacity: number;
}

export interface ShowtimeNavigation {
  showtimeIds?: readonly string[];
  timeFilter?: string | null;
}

type ShowtimeSeed = Pick<Showtime, 'date' | 'time' | 'cinema' | 'format'>;

const mockPrograms = [
  {
    vanHanh: ['10:00', '11:30', '12:00', '14:45', '15:30', '16:15', '18:00', '19:00', '20:00'],
    districtSeven: [
      '11:30',
      '13:00',
      '15:00',
      '15:30',
      '16:00',
      '17:00',
      '18:00',
      '19:00',
      '20:00',
    ],
  },
  {
    vanHanh: ['10:30', '12:15', '14:00', '16:45', '19:15', '21:00'],
    districtSeven: ['11:00', '13:30', '15:45', '18:00', '20:15'],
  },
  {
    vanHanh: ['10:00', '12:45', '14:30', '17:30', '20:00'],
    districtSeven: ['11:45', '13:15', '16:00', '18:30', '21:15'],
  },
  {
    vanHanh: ['09:45', '11:45', '13:45', '16:30', '18:45', '21:30'],
    districtSeven: ['10:15', '12:45', '15:15', '17:45', '19:30'],
  },
  {
    vanHanh: ['10:15', '12:20', '14:15', '17:00', '19:45'],
    districtSeven: ['11:15', '13:45', '16:15', '19:00', '21:00'],
  },
] as const;

const existingShowtimes: Partial<Record<string, readonly ShowtimeSeed[]>> = {
  'train-to-busan': [
    { date: '2026-11-17', time: '12:30', cinema: cinema.districtOne, format: 'IMax' },
    { date: '2026-11-19', time: '18:30', cinema: cinema.districtSeven, format: '2D' },
  ],
  mai: [
    { date: '2026-11-18', time: '14:00', cinema: cinema.districtSeven, format: '2D' },
    { date: '2026-11-19', time: '20:45', cinema: cinema.districtOne, format: '2D' },
  ],
  'mat-biec': [
    { date: '2026-11-19', time: '16:15', cinema: cinema.districtOne, format: '2D' },
    { date: '2026-11-20', time: '22:15', cinema: cinema.districtSeven, format: '2D' },
  ],
};

const rooms: Record<Cinema, string> = {
  [cinema.vanHanh]: 'Phòng 02',
  [cinema.districtOne]: 'Phòng 01',
  [cinema.districtSeven]: 'Phòng 03',
};

const seatsAvailable = demoSeats.filter((seat) => !seat.booked).length;

const localTime = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function buildShowtimes(movie: Movie, movieIndex: number) {
  const defaultMovieIndex = featuredMovies.indexOf(defaultMovie);
  const programOffset =
    (movieIndex - defaultMovieIndex + featuredMovies.length) % featuredMovies.length;
  const districtSevenFormat = movie.genres.includes('Hành động') ? 'IMax' : '2D';
  const seeds = showtimeDates.flatMap<ShowtimeSeed>((date, dayIndex) => {
    const program = mockPrograms[(dayIndex + programOffset) % mockPrograms.length];

    return [
      ...program.vanHanh.map<ShowtimeSeed>((time) => ({
        date,
        time,
        cinema: cinema.vanHanh,
        format: '2D',
      })),
      ...program.districtSeven.map<ShowtimeSeed>((time) => ({
        date,
        time,
        cinema: cinema.districtSeven,
        format: districtSevenFormat,
      })),
    ];
  });

  const showtimes = new Map<string, Showtime>();
  [...seeds, ...(existingShowtimes[movie.id] ?? [])].forEach((seed) => {
    const id = [movie.id, seed.date, seed.cinema, seed.format, seed.time].join('|');
    const startsAt = Date.parse(`${seed.date}T${seed.time}:00+07:00`);

    showtimes.set(id, {
      ...seed,
      id,
      room: seed.format === 'IMax' ? 'Phòng IMAX' : rooms[seed.cinema],
      endTime: localTime.format(startsAt + movie.durationMinutes * 60_000),
      seatsAvailable,
      capacity: demoSeats.length,
    });
  });

  return [...showtimes.values()].sort(
    (left, right) => left.date.localeCompare(right.date) || left.time.localeCompare(right.time),
  );
}

const showtimesByMovie = new Map(
  featuredMovies.map((movie, index) => [movie.id, buildShowtimes(movie, index)]),
);

export function getMovieShowtimes(movie: Movie): readonly Showtime[] {
  return showtimesByMovie.get(movie.id) ?? [];
}

export const nowShowing = [defaultMovie, featuredMovies[3], featuredMovies[1]].map((movie) => ({
  movie,
  showtimes: getMovieShowtimes(movie),
}));

const shortDate = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
});
const fullDate = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatShowtimeDate(date: string, includeYear = false) {
  return (includeYear ? fullDate : shortDate)
    .formatToParts(new Date(date))
    .map(({ type, value }) => (type === 'literal' ? '/' : value))
    .join('');
}
