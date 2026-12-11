import type { AdminApi, CrudResource } from './contracts';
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

/* -------------------------------------------------------------------------- */
/* Mapping                                                                      */
/* -------------------------------------------------------------------------- */

const SEAT_TYPE_LABELS: Record<string, string> = {
  regular: 'Standard',
  vip: 'VIP',
  couple: 'Couple',
};

function mapCinema(dto: CinemaDto): Branch {
  return {
    id: dto.id,
    name: dto.name,
    address: dto.address,
    city: dto.city,
    phone: dto.phoneNumber ?? '',
    rooms: 0,
    createdAt: dto.createdAt,
  };
}

function mapGenre(dto: GenreDto): Genre {
  return {
    id: dto.id,
    name: dto.name,
    movieCount: 0,
  };
}

function mapMovie(dto: MovieDto, genreNames: Map<string, string>): Movie {
  return {
    id: dto.id,
    title: dto.title,
    duration: dto.durationMinutes,
    director: dto.director ?? '',
    cast: dto.actors ?? '',
    genreIds: dto.genreIds,
    genres: dto.genreIds.map((id) => genreNames.get(id) ?? id),
    releaseDate: dto.releaseDate ?? '',
    language: dto.language ?? '',
    rating: dto.ageRating ?? '',
    image: dto.posterUrl ?? '',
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
    width: dto.width,
    height: dto.height,
    seatMap: `${dto.height} × ${dto.width}`,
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
  };
}

function movieBody(input: Partial<Movie>) {
  return {
    title: input.title,
    description: input.description === undefined ? undefined : input.description || null,
    durationMinutes: input.duration,
    releaseDate: input.releaseDate === undefined ? undefined : input.releaseDate || null,
    ageRating: input.rating || undefined,
    director: input.director === undefined ? undefined : input.director || null,
    actors: input.cast === undefined ? undefined : input.cast || null,
    language: input.language === undefined ? undefined : input.language || null,
    posterUrl: input.image === undefined ? undefined : input.image || null,
    trailerUrl: input.trailer === undefined ? undefined : input.trailer || null,
    genreIds: input.genreIds,
  };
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
      const names = await genreLookup();
      const dto = await request<MovieDto>('/movies', {
        method: 'POST',
        body: JSON.stringify(movieBody(input)),
      });
      return mapMovie(dto, names);
    },
    async update(id, input) {
      const names = await genreLookup();
      const dto = await request<MovieDto>(`/movies/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(movieBody(input)),
      });
      return mapMovie(dto, names);
    },
    async remove(id) {
      await request<void>(`/movies/${id}`, { method: 'DELETE' });
    },
  };

  const rooms: CrudResource<Room> = {
    async list(query = {}) {
      const cinemas = query.branchId
        ? [await request<CinemaDto>(`/cinemas/${query.branchId}`)]
        : await requestAll<CinemaDto>('/cinemas');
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
      const dto = await request<AuditoriumDto>(`/cinemas/${input.branchId}/auditoriums`, {
        method: 'POST',
        body: JSON.stringify({ name: input.name, width: input.width, height: input.height }),
      });
      return mapAuditorium(dto, input.branch ?? dto.cinemaId);
    },
    async update(id, input) {
      const dto = await request<AuditoriumDto>(`/auditoriums/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: input.name,
          width: input.width,
          height: input.height,
        }),
      });
      return mapAuditorium(dto, input.branch ?? dto.cinemaId);
    },
    async remove(id) {
      await request<void>(`/auditoriums/${id}`, { method: 'DELETE' });
    },
  };

  const pricingRules: AdminApi['pricingRules'] = {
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
    async update(id, input) {
      const [format, seatType] = id.split('-');
      const dto = await request<SeatPriceDto>(`/seat-prices/${format}/${seatType}`, {
        method: 'PUT',
        body: JSON.stringify({ price: input.price }),
      });
      return mapSeatPrice(dto);
    },
  };

  return { branches, genres, movies, rooms, pricingRules };
}
