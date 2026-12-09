import type { AdminApi, CrudResource, ReadResource } from './contracts';
import { AdminApiNotImplementedError } from './contracts';
import {
  branches as branchDataset,
  movies as movieDataset,
  rooms as roomDataset,
  showtimes as showtimeDataset,
} from './dataset';
import { AdminApiError, request, requestAll, requestPage } from './http-client';
import type {
  Branch,
  Genre,
  ListQuery,
  Movie,
  Paged,
  PricingRule,
  QueryValue,
  Room,
  Showtime,
} from './types';

/* -------------------------------------------------------------------------- */
/* Core DTOs (the subset the admin portal consumes)                            */
/* -------------------------------------------------------------------------- */

interface CinemaDto {
  id: string;
  name: string;
  address: string;
  city: string;
  phoneNumber: string | null;
  createdAt: string;
}

interface GenreDto {
  id: string;
  name: string;
  createdAt: string;
}

interface MovieDto {
  id: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  releaseDate: string | null;
  ageRating: string | null;
  director: string | null;
  actors: string | null;
  language: string | null;
  posterUrl: string | null;
  trailerUrl: string | null;
  genreIds: string[];
  createdAt: string;
}

interface AuditoriumDto {
  id: string;
  cinemaId: string;
  name: string;
  width: number;
  height: number;
  createdAt: string;
}

interface SeatPriceDto {
  format: '2D' | '3D' | 'IMAX';
  seatType: 'regular' | 'vip' | 'couple';
  price: number;
}

interface ShowtimeDto {
  id: string;
  cinemaId: string;
  auditoriumId: string | null;
  movieId: string;
  startsAt: string;
  endsAt: string;
  format: '2D' | '3D' | 'IMAX';
  status: 'draft' | 'scheduled' | 'on_sale' | 'started' | 'completed' | 'cancelled';
}

function mapShowtime(dto: ShowtimeDto): Showtime {
  return {
    id: dto.id,
    branchId: dto.cinemaId,
    branch: branchDataset.find(({ id }) => id === dto.cinemaId)?.name ?? '—',
    roomId: dto.auditoriumId,
    room: roomDataset.find(({ id }) => id === dto.auditoriumId)?.name ?? '—',
    movieId: dto.movieId,
    movie: movieDataset.find(({ id }) => id === dto.movieId)?.title ?? '—',
    start: dto.startsAt,
    end: dto.endsAt,
    format: dto.format,
    status: dto.status === 'on_sale' ? 'on-sale' : dto.status,
    price: null,
    capacity: null,
    sold: null,
  };
}

const showtimeCollection = (cinemaId: string) => `/cinemas/${cinemaId}/showtimes`;

function showtimeBody({ movieId, roomId, start, end, format }: Partial<Showtime>) {
  return { movieId, auditoriumId: roomId, startsAt: start, endsAt: end, format };
}

const findShowtime = (id: string) =>
  (showtimeDataset as unknown as Showtime[]).find((showtime) => showtime.id === id);

function requireShowtime(id: string) {
  const showtime = findShowtime(id);
  if (!showtime) throw new AdminApiError(404, 'RESOURCE_NOT_FOUND', 'Không tìm thấy suất chiếu.');
  return showtime;
}

/* -------------------------------------------------------------------------- */
/* Mapping                                                                      */
/* -------------------------------------------------------------------------- */

const SEAT_TYPE_LABELS: Record<string, string> = {
  regular: 'Standard',
  vip: 'VIP',
  couple: 'Couple',
};

const SEAT_TYPE_VALUES: Record<string, SeatPriceDto['seatType']> = {
  standard: 'regular',
  regular: 'regular',
  vip: 'vip',
  couple: 'couple',
};

function mapCinema(dto: CinemaDto): Branch {
  return {
    id: dto.id,
    name: dto.name,
    address: dto.address,
    city: dto.city,
    phone: dto.phoneNumber ?? '',
    email: '',
    hours: '08:00 – 23:30',
    rooms: 0,
    status: 'active',
    updatedAt: dto.createdAt,
    image: '/images/cinema.png',
  };
}

function mapGenre(dto: GenreDto): Genre {
  return {
    id: dto.id,
    name: dto.name,
    description: '',
    movieCount: 0,
    status: 'active',
  };
}

function mapMovie(dto: MovieDto, genreNames: Map<string, string>): Movie {
  return {
    id: dto.id,
    title: dto.title,
    duration: dto.durationMinutes,
    director: dto.director ?? '',
    cast: dto.actors ?? '',
    genres: dto.genreIds.map((id) => genreNames.get(id) ?? id),
    releaseDate: dto.releaseDate ?? '',
    language: dto.language ?? '',
    rating: dto.ageRating ?? 'P',
    status: 'showing',
    revenue: 0,
    tickets: 0,
    image: dto.posterUrl ?? '/images/cinema.png',
    description: dto.description ?? '',
    trailer: dto.trailerUrl ?? '',
  };
}

function mapAuditorium(dto: AuditoriumDto, cinemaName: string): Room {
  return {
    id: dto.id,
    branchId: dto.cinemaId,
    branch: cinemaName,
    name: dto.name,
    format: '2D',
    capacity: dto.width * dto.height,
    seatMap: `${dto.height} × ${dto.width}`,
    status: 'active',
    occupied: 0,
  };
}

function mapSeatPrice(dto: SeatPriceDto): PricingRule {
  return {
    id: `${dto.format}-${dto.seatType}`,
    name: 'Bảng giá tiêu chuẩn',
    branch: 'Tất cả cụm rạp',
    seatType: SEAT_TYPE_LABELS[dto.seatType] ?? dto.seatType,
    format: dto.format,
    price: dto.price,
    status: 'active',
    effectiveFrom: '',
  };
}

function movieBody(input: Partial<Movie>, genreIds: string[] | undefined) {
  return {
    title: input.title,
    description: input.description,
    durationMinutes: input.duration,
    releaseDate: input.releaseDate,
    ageRating: input.rating,
    director: input.director,
    actors: input.cast,
    language: input.language,
    posterUrl: input.image,
    trailerUrl: input.trailer,
    genreIds,
  };
}

function parseSeatMap(value: string | undefined): { width: number; height: number } {
  const match = String(value ?? '').match(/^(\d+)\s*[x×]\s*(\d+)$/i);
  if (!match) return { height: 8, width: 12 };
  return { height: Number(match[1]), width: Number(match[2]) };
}

async function getOrNull<T>(path: string): Promise<T | null> {
  try {
    return await request<T>(path);
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 404) return null;
    throw error;
  }
}

function pageQuery(query: ListQuery = {}, extra: Record<string, QueryValue> = {}) {
  return {
    page: query.page,
    limit: query.limit,
    search: query.search,
    ...extra,
  };
}

/* -------------------------------------------------------------------------- */
/* Unsupported domains                                                         */
/* -------------------------------------------------------------------------- */

function unsupportedCrud<T>(domain: string): CrudResource<T> {
  return {
    list: () => Promise.reject(new AdminApiNotImplementedError(domain)),
    get: () => Promise.reject(new AdminApiNotImplementedError(domain)),
    create: () => Promise.reject(new AdminApiNotImplementedError(domain)),
    update: () => Promise.reject(new AdminApiNotImplementedError(domain)),
    remove: () => Promise.reject(new AdminApiNotImplementedError(domain)),
  };
}

function unsupportedRead<T>(domain: string): ReadResource<T> {
  return {
    list: () => Promise.reject(new AdminApiNotImplementedError(domain)),
    get: () => Promise.reject(new AdminApiNotImplementedError(domain)),
  };
}

/* -------------------------------------------------------------------------- */
/* Resources                                                                   */
/* -------------------------------------------------------------------------- */

let genreLookupPromise: Promise<Map<string, string>> | null = null;

function genreLookup(): Promise<Map<string, string>> {
  if (!genreLookupPromise) {
    genreLookupPromise = requestAll<GenreDto>('/genres')
      .then((genres) => new Map(genres.map((genre) => [genre.id, genre.name])))
      .catch((error) => {
        genreLookupPromise = null;
        throw error;
      });
  }
  return genreLookupPromise;
}

async function resolveGenreIds(names: string[]): Promise<string[]> {
  if (names.length === 0) return [];
  const genres = await requestAll<GenreDto>('/genres');
  const byName = new Map(genres.map((genre) => [genre.name.toLocaleLowerCase('vi-VN'), genre.id]));
  return names
    .map((name) => byName.get(name.toLocaleLowerCase('vi-VN')))
    .filter((id): id is string => Boolean(id));
}

export function createHttpAdminApi(): AdminApi {
  const branches: CrudResource<Branch> = {
    async list(query = {}) {
      const page = await requestPage<CinemaDto>('/cinemas', pageQuery(query, { city: query.city }));
      return { items: page.items.map(mapCinema), meta: page.meta };
    },
    async get(id) {
      const dto = await getOrNull<CinemaDto>(`/cinemas/${id}`);
      return dto ? mapCinema(dto) : null;
    },
    async create(input) {
      const dto = await request<CinemaDto>('/cinemas', {
        method: 'POST',
        body: JSON.stringify({
          name: input.name,
          address: input.address,
          city: input.city,
          phoneNumber: input.phone || null,
        }),
      });
      return mapCinema(dto);
    },
    async update(id, input) {
      const dto = await request<CinemaDto>(`/cinemas/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: input.name,
          address: input.address,
          city: input.city,
          phoneNumber: input.phone === undefined ? undefined : input.phone || null,
        }),
      });
      return mapCinema(dto);
    },
    async remove(id) {
      await request<void>(`/cinemas/${id}`, { method: 'DELETE' });
    },
  };

  const genres: CrudResource<Genre> = {
    async list(query = {}) {
      const page = await requestPage<GenreDto>('/genres', pageQuery(query));
      return { items: page.items.map(mapGenre), meta: page.meta };
    },
    async get(id) {
      const dto = await getOrNull<GenreDto>(`/genres/${id}`);
      return dto ? mapGenre(dto) : null;
    },
    async create(input) {
      const dto = await request<GenreDto>('/genres', {
        method: 'POST',
        body: JSON.stringify({ name: input.name }),
      });
      genreLookupPromise = null;
      return mapGenre(dto);
    },
    async update(id, input) {
      const dto = await request<GenreDto>(`/genres/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: input.name }),
      });
      genreLookupPromise = null;
      return mapGenre(dto);
    },
    async remove(id) {
      await request<void>(`/genres/${id}`, { method: 'DELETE' });
      genreLookupPromise = null;
    },
  };

  const movies: CrudResource<Movie> = {
    async list(query = {}) {
      const [page, names] = await Promise.all([
        requestPage<MovieDto>(
          '/movies',
          pageQuery(query, {
            genreId: query.genreId,
            ageRating: query.ageRating,
          }),
        ),
        genreLookup(),
      ]);
      return { items: page.items.map((dto) => mapMovie(dto, names)), meta: page.meta };
    },
    async get(id) {
      const [dto, names] = await Promise.all([getOrNull<MovieDto>(`/movies/${id}`), genreLookup()]);
      return dto ? mapMovie(dto, names) : null;
    },
    async create(input) {
      const dto = await request<MovieDto>('/movies', {
        method: 'POST',
        body: JSON.stringify(movieBody(input, await resolveGenreIds(input.genres ?? []))),
      });
      return mapMovie(dto, await genreLookup());
    },
    async update(id, input) {
      const genreIds = input.genres ? await resolveGenreIds(input.genres) : undefined;
      const dto = await request<MovieDto>(`/movies/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(movieBody(input, genreIds)),
      });
      return mapMovie(dto, await genreLookup());
    },
    async remove(id) {
      await request<void>(`/movies/${id}`, { method: 'DELETE' });
    },
  };

  const rooms: CrudResource<Room> = {
    async list(query = {}) {
      const cinemas = await requestAll<CinemaDto>('/cinemas');
      const scoped = query.branchId
        ? cinemas.filter((cinema) => cinema.id === query.branchId)
        : cinemas;
      const auditoriums = await Promise.all(
        scoped.map(async (cinema) => {
          const list = await requestAll<AuditoriumDto>(`/cinemas/${cinema.id}/auditoriums`);
          return list.map((dto) => mapAuditorium(dto, cinema.name));
        }),
      );
      const items = auditoriums.flat();
      return {
        items,
        meta: {
          page: 1,
          limit: Math.max(1, items.length),
          totalItems: items.length,
          totalPages: items.length > 0 ? 1 : 0,
        },
      } satisfies Paged<Room>;
    },
    async get(id) {
      const dto = await getOrNull<AuditoriumDto>(`/auditoriums/${id}`);
      if (!dto) return null;
      const cinema = await getOrNull<CinemaDto>(`/cinemas/${dto.cinemaId}`);
      return mapAuditorium(dto, cinema?.name ?? dto.cinemaId);
    },
    async create(input) {
      const size = parseSeatMap(input.seatMap);
      const dto = await request<AuditoriumDto>(`/cinemas/${input.branchId}/auditoriums`, {
        method: 'POST',
        body: JSON.stringify({ name: input.name, ...size }),
      });
      return mapAuditorium(dto, input.branch);
    },
    async update(id, input) {
      const size = input.seatMap ? parseSeatMap(input.seatMap) : undefined;
      const dto = await request<AuditoriumDto>(`/auditoriums/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: input.name,
          ...(size ?? {}),
        }),
      });
      return mapAuditorium(dto, input.branch ?? dto.cinemaId);
    },
    async remove(id) {
      await request<void>(`/auditoriums/${id}`, { method: 'DELETE' });
    },
  };

  const pricingRules: CrudResource<PricingRule> = {
    async list() {
      const items = await requestAll<SeatPriceDto>('/seat-prices');
      return {
        items: items.map(mapSeatPrice),
        meta: {
          page: 1,
          limit: Math.max(1, items.length),
          totalItems: items.length,
          totalPages: items.length > 0 ? 1 : 0,
        },
      } satisfies Paged<PricingRule>;
    },
    async get(id) {
      const [format, seatType] = id.split('-');
      const dto = await getOrNull<SeatPriceDto>(`/seat-prices/${format}/${seatType}`);
      return dto ? mapSeatPrice(dto) : null;
    },
    create: () => Promise.reject(new AdminApiNotImplementedError('seat-prices:create')),
    async update(id, input) {
      const [format, seatType] = id.split('-');
      const dto = await request<SeatPriceDto>(`/seat-prices/${format}/${seatType}`, {
        method: 'PUT',
        body: JSON.stringify({ price: input.price }),
      });
      return mapSeatPrice(dto);
    },
    remove: () => Promise.reject(new AdminApiNotImplementedError('seat-prices:delete')),
  };

  const showtimes: AdminApi['showtimes'] = {
    async list(query = {}) {
      const { branchId, page = 1, limit = 100 } = query;
      if (branchId && branchId !== 'all') {
        const result = await requestPage<ShowtimeDto>(showtimeCollection(branchId), {
          page,
          limit,
        });
        return { ...result, items: result.items.map(mapShowtime) };
      }
      const cinemas = await requestAll<CinemaDto>('/cinemas');
      const lists = await Promise.all(
        cinemas.map(({ id }) => requestAll<ShowtimeDto>(showtimeCollection(id))),
      );
      const entries = lists.flat().sort((a, b) => b.startsAt.localeCompare(a.startsAt));
      return {
        items: entries.slice((page - 1) * limit, page * limit).map(mapShowtime),
        meta: {
          page,
          limit,
          totalItems: entries.length,
          totalPages: Math.ceil(entries.length / limit),
        },
      };
    },
    async get(id) {
      return findShowtime(id) ?? null;
    },
    async create(input) {
      const dto = await request<ShowtimeDto>(showtimeCollection(input.branchId), {
        method: 'POST',
        body: JSON.stringify(showtimeBody(input)),
      });
      return mapShowtime(dto);
    },
    async update(id, input) {
      const current = requireShowtime(id);
      const dto = await request<ShowtimeDto>(`${showtimeCollection(current.branchId)}/${id}`, {
        method: 'PUT',
        body: JSON.stringify(showtimeBody({ ...current, ...input })),
      });
      return mapShowtime(dto);
    },
    remove: () => Promise.reject(new AdminApiNotImplementedError('showtimes:delete')),
    async transition(id, status) {
      const current = requireShowtime(id);
      const dto = await request<ShowtimeDto>(
        `${showtimeCollection(current.branchId)}/${id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: status === 'on-sale' ? 'on_sale' : status }),
        },
      );
      return mapShowtime(dto);
    },
  };

  return {
    source: 'http',
    branches,
    genres,
    movies,
    rooms,
    pricingRules,
    showtimes,
    surcharges: unsupportedCrud('surcharges'),
    concessions: unsupportedCrud('concessions'),
    combos: unsupportedCrud('combos'),
    customers: unsupportedCrud('customers'),
    employees: unsupportedCrud('employees'),
    bookings: {
      ...unsupportedRead('bookings'),
      cancel: () => Promise.reject(new AdminApiNotImplementedError('bookings:cancel')),
    },
    tickets: {
      ...unsupportedRead('tickets'),
      checkIn: () => Promise.reject(new AdminApiNotImplementedError('tickets:check-in')),
    },
    auditLogs: {
      ...unsupportedRead('audit-logs'),
      activities: () => Promise.reject(new AdminApiNotImplementedError('audit-logs:activities')),
    },
    calendar: {
      days: () => Promise.reject(new AdminApiNotImplementedError('calendar')),
      events: () => Promise.reject(new AdminApiNotImplementedError('calendar')),
    },
    settings: {
      get: () => Promise.reject(new AdminApiNotImplementedError('settings')),
      update: () => Promise.reject(new AdminApiNotImplementedError('settings')),
    },
    analytics: {
      query: () => Promise.reject(new AdminApiNotImplementedError('analytics')),
    },
  };
}

// Keep the seat type map referenced so future write mappers can reuse it.
export { SEAT_TYPE_VALUES };
