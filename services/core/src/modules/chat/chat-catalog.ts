import type { Knex } from 'knex';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth.types.js';
import { createCinemaRepository } from '../cinemas/cinema.repository.js';
import { createComboRepository } from '../combos/combo.repository.js';
import { createGenreRepository } from '../genres/genre.repository.js';
import { createMovieRepository } from '../movies/movie.repository.js';
import { createSeatPriceRepository } from '../seat-prices/seat-price.repository.js';
import { createShowtimeRepository } from '../showtimes/showtime.repository.js';
import { catalogContext } from './chat-context.js';

const resources = ['movies', 'genres', 'cinemas', 'showtimes', 'combos', 'seat_prices'] as const;
const movieSorts = ['title', 'score', 'recommended', 'releaseDate'] as const;
const searchArgs = z.strictObject({
  resource: z.enum(resources),
  search: z
    .string()
    .trim()
    .max(100)
    .refine((value) => !value.includes('\0'))
    .optional(),
  page: z.int().min(1).max(100).default(1),
  limit: z.int().min(1).max(5).default(3),
  movieId: z.uuid().optional(),
  cinemaId: z.uuid().optional(),
  genreId: z.uuid().optional(),
  movieSort: z.enum(movieSorts).optional(),
  date: z.iso
    .date()
    .refine((value) => !value.startsWith('0000'))
    .optional(),
});

export const catalogTool = {
  type: 'function',
  function: {
    name: 'search_catalog',
    description:
      'Read public cinema data. For listings, search by name or title, then paginate. Use movieSort to rank movies by score, release date, or recommendations. Use identifiers or a local date to narrow upcoming showtimes. Seat prices accept format or seat type as search terms.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['resource'],
      properties: {
        resource: { type: 'string', enum: resources },
        search: { type: 'string', maxLength: 100 },
        page: { type: 'integer', minimum: 1, maximum: 100 },
        limit: { type: 'integer', minimum: 1, maximum: 5 },
        movieId: { type: 'string', description: 'Optional UUID for showtimes' },
        cinemaId: { type: 'string', description: 'Optional UUID for showtimes' },
        genreId: { type: 'string', description: 'Optional genre UUID for movies' },
        movieSort: {
          type: 'string',
          enum: movieSorts,
          description:
            'For movies: recommended prioritizes recent high-scoring releases; score ranks highest first; releaseDate ranks newest first; title sorts alphabetically.',
        },
        date: { type: 'string', description: 'Optional YYYY-MM-DD in Vietnam for showtimes' },
      },
    },
  },
} as const;

export type AuthorizeChat = (
  user: AuthUser | undefined,
) => Promise<{ id: string; sessionId: string }>;

export function createChatCatalog(db: Knex, authorize: AuthorizeChat) {
  const movies = createMovieRepository(db);
  const cinemas = createCinemaRepository(db);
  const genres = createGenreRepository(db);
  const showtimes = createShowtimeRepository(db);
  const combos = createComboRepository(db);
  const seatPrices = createSeatPriceRepository(db);

  return async function runCatalog(user: AuthUser | undefined, name: string, args: unknown) {
    await authorize(user);
    const parsed = searchArgs.safeParse(args);
    if (name !== catalogTool.function.name || !parsed.success) {
      return { content: JSON.stringify({ error: 'INVALID_TOOL_ARGUMENTS' }), omittedWords: 0 };
    }
    const { resource, search, page, limit, movieId, cinemaId, genreId, date, movieSort } =
      parsed.data;
    const query = { page, limit, search: search || undefined, sortOrder: 'asc' as const };

    function pageResult<T extends Record<string, unknown>>(items: T[], totalItems: number) {
      return catalogContext(items, {
        page,
        limit,
        totalItems,
        totalPages: Math.ceil(totalItems / limit),
      });
    }

    switch (resource) {
      case 'movies': {
        const sortBy = movieSort ?? 'title';
        const { items, totalItems } = await movies.list({
          ...query,
          genreId,
          sortBy,
          sortOrder: sortBy === 'title' ? 'asc' : 'desc',
        });
        return pageResult(
          items.map(
            ({
              id,
              title,
              durationMinutes,
              releaseDate,
              score,
              ageRating,
              director,
              language,
              description,
            }) => ({
              id,
              title,
              durationMinutes,
              releaseDate,
              score,
              ageRating,
              director,
              language,
              description,
            }),
          ),
          totalItems,
        );
      }
      case 'genres': {
        const { items, totalItems } = await genres.list({ ...query, sortBy: 'name' });
        return pageResult(
          items.map(({ id, name }) => ({ id, name })),
          totalItems,
        );
      }
      case 'cinemas': {
        const { items, totalItems } = await cinemas.list({ ...query, sortBy: 'name' });
        return pageResult(
          items.map(({ id, name, address, city, phoneNumber }) => ({
            id,
            name,
            address,
            city,
            phoneNumber,
          })),
          totalItems,
        );
      }
      case 'showtimes': {
        const { items, totalItems } = await showtimes.list(
          { page, limit, movieId, cinemaId, from: date, to: date },
          query.search,
        );
        return pageResult(
          items.map(({ movieTitle, cinemaName, city, startsAt, format, id }) => ({
            id,
            movieTitle,
            cinemaName,
            city,
            startsAt,
            format,
          })),
          totalItems,
        );
      }
      case 'combos': {
        const { items, totalItems } = await combos.list({ ...query, sortBy: 'name' });
        return pageResult(
          items.map(({ name, price, description }) => ({
            name,
            price,
            description,
            currency: 'VND',
          })),
          totalItems,
        );
      }
      case 'seat_prices': {
        const term = search?.toLowerCase() ?? '';
        const matches = (await seatPrices.list()).filter(({ format, seatType }) =>
          `${format} ${seatType}`.toLowerCase().includes(term),
        );
        return pageResult(
          matches
            .slice((page - 1) * limit, page * limit)
            .map((price) => ({ ...price, currency: 'VND' })),
          matches.length,
        );
      }
    }
  };
}

export type ChatCatalog = ReturnType<typeof createChatCatalog>;
