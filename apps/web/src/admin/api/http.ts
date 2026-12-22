import { imageWriteBody } from '@/admin/lib/image-upload';
import type { AdminApi, CrudResource, MovieWriteInput } from './contracts';
import { isResourceNotFound } from '@/services/apiClient';
import { request, requestAll, requestPage } from './http-client';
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
  score: number | null;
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
    createdAt: dto.createdAt,
  };
}

function mapGenre(dto: GenreDto): Genre {
  return {
    id: dto.id,
    name: dto.name,
  };
}

function mapMovie(dto: MovieDto): Movie {
  return {
    id: dto.id,
    title: dto.title,
    duration: dto.durationMinutes,
    director: dto.director ?? '',
    cast: dto.actors ?? '',
    genreIds: dto.genreIds,
    releaseDate: dto.releaseDate ?? '',
    score: dto.score ?? null,
    language: dto.language ?? '',
    rating: dto.ageRating ?? '',
    image: dto.posterUrl ?? '',
    description: dto.description ?? '',
    trailer: dto.trailerUrl ?? '',
  };
}

function mapAuditorium(dto: AuditoriumDto): Room {
  return {
    id: dto.id,
    branchId: dto.cinemaId,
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

function movieBody(input: MovieWriteInput) {
  const movie = {
    title: input.title,
    description: input.description === undefined ? undefined : input.description || null,
    durationMinutes: input.duration,
    releaseDate: input.releaseDate === undefined ? undefined : input.releaseDate || null,
    score: input.score,
    ageRating: input.rating || undefined,
    director: input.director === undefined ? undefined : input.director || null,
    actors: input.cast === undefined ? undefined : input.cast || null,
    language: input.language === undefined ? undefined : input.language || null,
    posterUrl: input.posterFile || input.image === undefined ? undefined : input.image || null,
    trailerUrl: input.trailer === undefined ? undefined : input.trailer || null,
    genreIds: input.genreIds,
  };
  return imageWriteBody(movie, input.posterFile, 'movie', 'poster');
}

async function getOrNull<T>(path: string, signal?: AbortSignal): Promise<T | null> {
  try {
    return await request<T>(path, { signal });
  } catch (error) {
    if (isResourceNotFound(error)) return null;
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

export function createHttpAdminApi(): AdminApi {
  const branches: CrudResource<Branch> = {
    async list(query = {}, signal) {
      const page = await requestPage<CinemaDto>(
        '/cinemas',
        pageQuery(query, { city: query.city }),
        signal,
      );
      return { items: page.items.map(mapCinema), meta: page.meta };
    },
    async get(id, signal) {
      const dto = await getOrNull<CinemaDto>(`/cinemas/${id}`, signal);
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
    async list(query = {}, signal) {
      const page = await requestPage<GenreDto>('/genres', pageQuery(query), signal);
      return { items: page.items.map(mapGenre), meta: page.meta };
    },
    async get(id, signal) {
      const dto = await getOrNull<GenreDto>(`/genres/${id}`, signal);
      return dto ? mapGenre(dto) : null;
    },
    async create(input) {
      const dto = await request<GenreDto>('/genres', {
        method: 'POST',
        body: JSON.stringify({ name: input.name }),
      });
      return mapGenre(dto);
    },
    async update(id, input) {
      const dto = await request<GenreDto>(`/genres/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: input.name }),
      });
      return mapGenre(dto);
    },
    async remove(id) {
      await request<void>(`/genres/${id}`, { method: 'DELETE' });
    },
  };

  const movies: AdminApi['movies'] = {
    async list(query = {}, signal) {
      const page = await requestPage<MovieDto>(
        '/movies',
        pageQuery(query, { genreId: query.genreId, ageRating: query.ageRating }),
        signal,
      );
      return { items: page.items.map(mapMovie), meta: page.meta };
    },
    async get(id, signal) {
      const dto = await getOrNull<MovieDto>(`/movies/${id}`, signal);
      return dto ? mapMovie(dto) : null;
    },
    async create(input) {
      const dto = await request<MovieDto>('/movies', {
        method: 'POST',
        body: movieBody(input),
      });
      return mapMovie(dto);
    },
    async update(id, input) {
      const dto = await request<MovieDto>(`/movies/${id}`, {
        method: 'PATCH',
        body: movieBody(input),
      });
      return mapMovie(dto);
    },
    async remove(id) {
      await request<void>(`/movies/${id}`, { method: 'DELETE' });
    },
  };

  const rooms: AdminApi['rooms'] = {
    async list(query = {}, signal) {
      const items = query.branchId
        ? (
            await requestAll<AuditoriumDto>(`/cinemas/${query.branchId}/auditoriums`, {}, signal)
          ).map(mapAuditorium)
        : [];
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
    async get(id, signal) {
      const dto = await getOrNull<AuditoriumDto>(`/auditoriums/${id}`, signal);
      return dto ? mapAuditorium(dto) : null;
    },
    async create(input) {
      const dto = await request<AuditoriumDto>(`/cinemas/${input.branchId}/auditoriums`, {
        method: 'POST',
        body: JSON.stringify({
          name: input.name,
          width: input.width,
          height: input.height,
          seats: input.seats,
        }),
      });
      return mapAuditorium(dto);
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
      return mapAuditorium(dto);
    },
    async remove(id) {
      await request<void>(`/auditoriums/${id}`, { method: 'DELETE' });
    },
  };

  const pricingRules: AdminApi['pricingRules'] = {
    async list(_query, signal) {
      const items = await request<SeatPriceDto[]>('/seat-prices', { signal });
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
    async get(id, signal) {
      const [format, seatType] = id.split('-');
      const dto = await getOrNull<SeatPriceDto>(`/seat-prices/${format}/${seatType}`, signal);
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
