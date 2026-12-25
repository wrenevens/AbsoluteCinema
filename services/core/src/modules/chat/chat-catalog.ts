import type { Knex } from 'knex';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth.types.js';
import { createCinemaRepository } from '../cinemas/cinema.repository.js';
import { createComboRepository } from '../combos/combo.repository.js';
import { createGenreRepository } from '../genres/genre.repository.js';
import { createMovieRepository } from '../movies/movie.repository.js';
import { createSeatPriceRepository } from '../seat-prices/seat-price.repository.js';
import { seatPriceFormatSchema, seatPriceTypeSchema } from '../seat-prices/seat-price.schemas.js';
import { createShowtimeRepository } from '../showtimes/showtime.repository.js';
import { showtimeQuerySchema } from '../showtimes/showtime.schemas.js';
import { catalogContext } from './chat-context.js';

const resources = ['movies', 'genres', 'cinemas', 'showtimes', 'combos', 'seat_prices'] as const;
const movieSorts = ['title', 'score', 'recommended', 'releaseDate'] as const;
const seatPriceIds = seatPriceFormatSchema.options.flatMap((format) =>
  seatPriceTypeSchema.options.map((seatType) => `${format}:${seatType}` as const),
);
const searchArgs = z
  .strictObject({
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
    from: showtimeQuerySchema.shape.from,
    to: showtimeQuerySchema.shape.to,
    timeFrom: showtimeQuerySchema.shape.timeFrom,
    timeTo: showtimeQuerySchema.shape.timeTo,
    city: showtimeQuerySchema.shape.city,
    format: seatPriceFormatSchema.optional(),
    seatType: seatPriceTypeSchema.optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to)
  .refine(({ timeFrom, timeTo }) => !timeFrom || !timeTo || timeFrom <= timeTo);

const searchableFields = ['search', 'limit', 'page', 'resource'];
const filtersByResource: Record<(typeof resources)[number], readonly string[]> = {
  movies: ['genreId', 'movieSort', 'from', 'to'],
  genres: [],
  cinemas: ['city'],
  showtimes: ['movieId', 'cinemaId', 'from', 'to', 'timeFrom', 'timeTo', 'city', 'format'],
  combos: [],
  seat_prices: ['format', 'seatType'],
};

const detailsArgs = z.strictObject({
  resource: z.enum(resources),
  ids: z.array(z.string().max(36)).min(1).max(3),
  fields: z.array(z.string().max(24)).min(1).max(8).optional(),
});
const uuid = z.uuid();
const seatPriceId = z.enum(seatPriceIds);

export const catalogTools = [
  {
    type: 'function',
    function: {
      name: 'search_catalog',
      description:
        'List matching public entities and their IDs, in pages. Use filters before fetching details. Showtimes are future and on sale.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['resource'],
        properties: {
          resource: { type: 'string', enum: resources },
          search: {
            type: 'string',
            maxLength: 100,
            description: 'Name or title substring; showtimes also match cinema and city.',
          },
          page: { type: 'integer', minimum: 1, maximum: 100 },
          limit: { type: 'integer', minimum: 1, maximum: 5 },
          movieId: { type: 'string', description: 'Showtimes: movie ID.' },
          cinemaId: { type: 'string', description: 'Showtimes: cinema ID.' },
          genreId: { type: 'string', description: 'Movies: genre ID.' },
          movieSort: {
            type: 'string',
            enum: movieSorts,
            description: 'Movie ordering; score and releaseDate sort newest or highest first.',
          },
          from: {
            type: 'string',
            description: 'Inclusive YYYY-MM-DD, Vietnam local showtime date or movie release date.',
          },
          to: {
            type: 'string',
            description: 'Inclusive YYYY-MM-DD, same as from for a single date.',
          },
          timeFrom: { type: 'string', description: 'Showtimes: earliest local HH:mm.' },
          timeTo: { type: 'string', description: 'Showtimes: latest local HH:mm.' },
          city: { type: 'string', description: 'Cinemas or showtimes: exact catalog city name.' },
          format: {
            type: 'string',
            enum: seatPriceFormatSchema.options,
            description: 'Showtimes or seat prices.',
          },
          seatType: {
            type: 'string',
            enum: seatPriceTypeSchema.options,
            description: 'Seat prices only.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_catalog_details',
      description:
        'Read public details for up to 3 IDs from the same resource. Request only the fields needed. Seat prices also accept a known format:seatType ID such as 2D:vip.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['resource', 'ids'],
        properties: {
          resource: { type: 'string', enum: resources },
          ids: {
            type: 'array',
            items: { type: 'string', maxLength: 36 },
            minItems: 1,
            maxItems: 3,
          },
          fields: {
            type: 'array',
            items: { type: 'string' },
            minItems: 1,
            maxItems: 8,
            description:
              'Defaults to key facts. Movies: durationMinutes, releaseDate, score, ageRating, director, actors, language, description. Cinemas: city, address, phoneNumber. Showtimes: startsAt, endsAt, format, auditoriumName, city. Combos: price, description. Seat prices: price. Genres only have a name.',
          },
        },
      },
    },
  },
] as const;

const [searchTool, detailsTool] = catalogTools;
const invalidArguments = {
  content: JSON.stringify({ error: 'INVALID_TOOL_ARGUMENTS' }),
  omittedWords: 0,
};

const supportedDetailFields: Record<(typeof resources)[number], readonly string[]> = {
  movies: [
    'durationMinutes',
    'releaseDate',
    'score',
    'ageRating',
    'director',
    'actors',
    'language',
    'description',
  ],
  cinemas: ['city', 'address', 'phoneNumber'],
  showtimes: ['startsAt', 'endsAt', 'format', 'auditoriumName', 'city'],
  combos: ['price', 'description'],
  seat_prices: ['price'],
  genres: [],
};

const defaultDetailFields: Partial<typeof supportedDetailFields> = {
  movies: ['durationMinutes', 'releaseDate', 'score', 'ageRating'],
  combos: ['price'],
};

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

  async function searchCatalog(args: unknown) {
    const parsed = searchArgs.safeParse(args);
    if (!parsed.success) return invalidArguments;
    const {
      resource,
      search,
      page,
      limit,
      movieId,
      cinemaId,
      genreId,
      movieSort,
      from,
      to,
      timeFrom,
      timeTo,
      city,
      format,
      seatType,
    } = parsed.data;
    const allowed = [...searchableFields, ...filtersByResource[resource]];
    if (!Object.keys(parsed.data).every((key) => allowed.includes(key))) return invalidArguments;

    const query = { page, limit, search: search || undefined, sortOrder: 'asc' as const };
    function pageResult(items: Record<string, unknown>[], totalItems: number) {
      return catalogContext(items, {
        pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
      });
    }

    switch (resource) {
      case 'movies': {
        const sortBy = movieSort ?? 'title';
        const { items, totalItems } = await movies.list(
          { ...query, genreId, sortBy, sortOrder: sortBy === 'title' ? 'asc' : 'desc' },
          { from, to },
        );
        return pageResult(
          items.map(({ id, title }) => ({ id, title })),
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
        const { items, totalItems } = await cinemas.list({ ...query, city, sortBy: 'name' });
        return pageResult(
          items.map(({ id, name, city }) => ({ id, name, city })),
          totalItems,
        );
      }
      case 'showtimes': {
        const { items, totalItems } = await showtimes.list(
          { page, limit, movieId, cinemaId, from, to, timeFrom, timeTo, city, format },
          query.search,
        );
        return pageResult(
          items.map(({ id, movieTitle, cinemaName, startsAt, format }) => ({
            id,
            movieTitle,
            cinemaName,
            startsAt,
            format,
          })),
          totalItems,
        );
      }
      case 'combos': {
        const { items, totalItems } = await combos.list({ ...query, sortBy: 'name' });
        return pageResult(
          items.map(({ id, name }) => ({ id, name })),
          totalItems,
        );
      }
      case 'seat_prices': {
        const term = search?.toLowerCase() ?? '';
        const matches = (await seatPrices.list()).filter(
          (price) =>
            (!format || price.format === format) &&
            (!seatType || price.seatType === seatType) &&
            `${price.format} ${price.seatType}`.toLowerCase().includes(term),
        );
        return pageResult(
          matches.slice((page - 1) * limit, page * limit).map(({ format, seatType }) => ({
            id: `${format}:${seatType}`,
          })),
          matches.length,
        );
      }
    }
  }

  async function getCatalogDetails(args: unknown) {
    const parsed = detailsArgs.safeParse(args);
    if (!parsed.success) return invalidArguments;
    const { resource, ids, fields } = parsed.data;
    const idSchema = resource === 'seat_prices' ? seatPriceId : uuid;
    const supportedFields = supportedDetailFields[resource];
    const selected = fields ?? defaultDetailFields[resource] ?? supportedFields;
    if (
      !ids.every((id) => idSchema.safeParse(id).success) ||
      !selected.every((field) => supportedFields.includes(field))
    ) {
      return invalidArguments;
    }

    const items: Record<string, unknown>[] = [];
    const missingIds: string[] = [];
    const lookups = {
      movies: movies.findById,
      genres: genres.findById,
      cinemas: cinemas.findById,
      showtimes: showtimes.findById,
      combos: combos.findById,
      seat_prices: async (id: string) => {
        const [format, seatType] = id.split(':');
        return seatPrices.findByFormatAndType(
          seatPriceFormatSchema.parse(format),
          seatPriceTypeSchema.parse(seatType),
        );
      },
    };
    const uniqueIds = [...new Set(ids)];
    const rows = await Promise.all(uniqueIds.map((id) => lookups[resource](id)));
    const included = new Set(['title', 'name', 'movieTitle', 'cinemaName', ...selected]);
    for (const [index, row] of rows.entries()) {
      const id = uniqueIds[index];
      if (!row) {
        missingIds.push(id);
        continue;
      }
      items.push({
        id,
        ...Object.fromEntries(Object.entries(row).filter(([key]) => included.has(key))),
      });
    }
    return catalogContext(items, missingIds.length ? { missingIds } : {});
  }

  return async function runCatalog(user: AuthUser | undefined, name: string, args: unknown) {
    await authorize(user);
    if (name === searchTool.function.name) return searchCatalog(args);
    if (name === detailsTool.function.name) return getCatalogDetails(args);
    return invalidArguments;
  };
}

export type ChatCatalog = ReturnType<typeof createChatCatalog>;
