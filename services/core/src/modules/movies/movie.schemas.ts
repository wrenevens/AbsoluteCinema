import { z } from 'zod';
import { showtimeFilterSchema } from '../showtimes/showtime.schemas.js';

const ageRating = z.enum(['P', 'K', 'T13', 'T16', 'T18']);
const page = z.coerce.number().int().min(1);
const limit = z.coerce.number().int().min(1).max(100);
const maxSuggestionQueryLength = 100;
export const movieSuggestionLimit = 10;

export const listMoviesQuerySchema = showtimeFilterSchema.safeExtend({
  page: page.default(1),
  limit: limit.default(20),
  search: z.string().trim().min(1).optional().meta({
    description: 'Case-insensitive title substring. %, _ and backslash are treated literally.',
    example: 'interstellar',
  }),
  genreId: z.uuid().optional(),
  ageRating: ageRating.optional(),
  sortBy: z
    .enum(['title', 'releaseDate', 'createdAt', 'score', 'recommended'])
    .default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const suggestMoviesQuerySchema = z.strictObject({
  q: z
    .string()
    .trim()
    .min(1)
    .refine((q) => [...q].length <= maxSuggestionQueryLength, {
      message: 'The query must be at most 100 characters.',
    })
    .meta({
      maxLength: maxSuggestionQueryLength,
      description:
        'Enter only the search term, for example `inste`. Swagger adds the `q=` prefix to the URL. Case-insensitive title prefix. Queries of 3 or more characters also match similar spellings. %, _ and backslash are literal in prefix matching.',
      example: 'inste',
    }),
});

const movieSchema = z
  .strictObject({
    id: z.uuid(),
    title: z.string().min(1).max(200),
    description: z.string().nullable(),
    durationMinutes: z.int().positive(),
    releaseDate: z.iso.date().nullable(),
    score: z.number().min(0).max(10).multipleOf(0.1).nullable().meta({
      description:
        'Movie evaluation on a 0–10 scale, with one decimal place. Null means not yet rated.',
      multipleOf: 0.1,
    }),
    ageRating: ageRating.nullable(),
    director: z.string().max(100).nullable(),
    actors: z.string().nullable(),
    language: z.string().max(50).nullable(),
    posterUrl: z.string().max(2048).nullable(),
    trailerUrl: z.string().max(2048).nullable(),
    genreIds: z.array(z.uuid()),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Movie' });

export const movieIdParamSchema = z.strictObject({ movieId: z.uuid() });

function postgresText(schema: z.ZodString) {
  return schema.refine((value) => !value.includes('\0'), {
    message: 'Text cannot contain a zero byte.',
  });
}

export const createMovieBodySchema = z.strictObject({
  title: postgresText(movieSchema.shape.title),
  description: postgresText(z.string()).nullable().optional(),
  durationMinutes: movieSchema.shape.durationMinutes.max(2_147_483_647),
  releaseDate: z.iso
    .date()
    .refine((value) => !value.startsWith('0000'), { message: 'Year must be at least 1.' })
    .nullable()
    .optional(),
  ageRating: movieSchema.shape.ageRating.optional(),
  score: movieSchema.shape.score.optional(),
  director: postgresText(z.string().max(100)).nullable().optional(),
  actors: postgresText(z.string()).nullable().optional(),
  language: postgresText(z.string().max(50)).nullable().optional(),
  posterUrl: postgresText(z.string().max(2048)).nullable().optional(),
  trailerUrl: postgresText(z.string().max(2048)).nullable().optional(),
  genreIds: movieSchema.shape.genreIds.min(1),
});

export const updateMovieBodySchema = createMovieBodySchema.partial();

export const movieResponseSchema = z
  .strictObject({ success: z.literal(true), data: movieSchema, meta: z.null() })
  .meta({ id: 'MovieResponse' });

export const movieListResponseSchema = z
  .strictObject({
    success: z.literal(true),
    data: z.array(movieSchema),
    meta: z.strictObject({
      pagination: z.strictObject({
        page,
        limit,
        totalItems: z.int().nonnegative(),
        totalPages: z.int().nonnegative(),
      }),
    }),
  })
  .meta({ id: 'MovieListResponse' });

const movieSuggestionSchema = movieSchema.pick({ id: true, title: true, posterUrl: true }).meta({
  id: 'MovieSuggestion',
});

export const movieSuggestionResponseSchema = z
  .strictObject({
    success: z.literal(true),
    data: z.array(movieSuggestionSchema).max(movieSuggestionLimit),
    meta: z.null(),
  })
  .meta({ id: 'MovieSuggestionResponse' });

export type MovieDto = z.infer<typeof movieSchema>;
export type CreateMovieBody = z.infer<typeof createMovieBodySchema>;
export type UpdateMovieBody = z.infer<typeof updateMovieBodySchema>;
export type ListMoviesQuery = z.infer<typeof listMoviesQuerySchema>;
export type MovieSuggestionDto = z.infer<typeof movieSuggestionSchema>;
