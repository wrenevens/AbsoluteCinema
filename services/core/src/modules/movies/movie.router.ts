import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';
import { ApiError } from '../../http/errors.js';
import { created, noContent, ok } from '../../http/responses.js';
import { authorize } from '../../middleware/auth.js';
import { createImageUpload } from '../media/image-upload.js';
import type { MovieRepository } from './movie.repository.js';
import {
  createMovieBodySchema,
  listMoviesQuerySchema,
  movieIdParamSchema,
  suggestMoviesQuerySchema,
  updateMovieBodySchema,
} from './movie.schemas.js';

const moviePoster = createImageUpload({
  bodyField: 'movie',
  fileField: 'poster',
  folder: 'movie-posters',
});

function parseMovieParams<T>(
  schema: z.ZodType<T>,
  params: unknown,
  section: 'query' | 'params' = 'query',
): T {
  const parsed = schema.safeParse(params);
  if (parsed.success) return parsed.data;

  throw new ApiError(
    400,
    'VALIDATION_ERROR',
    'Invalid request parameters.',
    parsed.error.issues.map((issue) => ({
      field: issue.path.join('.') || section,
      message: issue.message,
    })),
  );
}

export function createMoviesRouter(repo: MovieRepository, authenticate: RequestHandler): Router {
  const router = Router();

  // Express must match the static path before the movie ID parameter.
  router.get('/movies/suggest', async (req, res, next) => {
    try {
      const { q } = parseMovieParams(suggestMoviesQuerySchema, req.query);
      ok(res, await repo.suggest(q));
    } catch (err) {
      next(err);
    }
  });

  router.get('/movies', async (req, res, next) => {
    try {
      const query = parseMovieParams(listMoviesQuerySchema, req.query);
      const { page, limit } = query;
      const { items, totalItems } = await repo.list(query);
      ok(res, items, {
        pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/movies/:movieId', async (req, res, next) => {
    try {
      const { movieId } = parseMovieParams(movieIdParamSchema, req.params, 'params');
      const movie = await repo.findById(movieId);
      if (!movie) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Movie not found.');
      ok(res, movie);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/movies',
    authenticate,
    authorize('movies:write'),
    moviePoster.read,
    async (req, res, next) => {
      try {
        const body = parseMovieBody(createMovieBodySchema, req.body);
        const movie = await moviePoster.save(
          req.file,
          (posterUrl) => repo.create(posterUrl ? { ...body, posterUrl } : body),
          (publicId) => req.log?.warn({ publicId }, 'Movie poster cleanup failed'),
        );
        created(res, movie, '/api/v1/movies/' + movie.id);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/movies/:movieId',
    authenticate,
    authorize('movies:write'),
    moviePoster.read,
    async (req, res, next) => {
      try {
        const { movieId } = parseMovieParams(movieIdParamSchema, req.params, 'params');
        const body = parseMovieBody(updateMovieBodySchema, req.body);
        const movie = await moviePoster.save(
          req.file,
          async (posterUrl) => {
            const saved = await repo.update(movieId, posterUrl ? { ...body, posterUrl } : body);
            if (!saved) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Movie not found.');
            return saved;
          },
          (publicId) => req.log?.warn({ publicId }, 'Movie poster cleanup failed'),
        );
        ok(res, movie);
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/movies/:movieId',
    authenticate,
    authorize('movies:write'),
    async (req, res, next) => {
      try {
        const { movieId } = parseMovieParams(movieIdParamSchema, req.params, 'params');
        const deleted = await repo.delete(movieId);
        if (!deleted) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Movie not found.');
        noContent(res);
      } catch (err) {
        if ((err as { code?: string } | null)?.code === '23503') {
          next(new ApiError(409, 'RESOURCE_IN_USE', 'Movie is referenced by another resource.'));
          return;
        }
        next(err);
      }
    },
  );

  return router;
}

function parseMovieBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (parsed.success) return parsed.data;

  const hasGenreIds = typeof body === 'object' && body !== null && Object.hasOwn(body, 'genreIds');
  const genreRequired = parsed.error.issues.find(
    (issue) =>
      issue.path.length === 1 &&
      issue.path[0] === 'genreIds' &&
      (!hasGenreIds || issue.code === 'too_small'),
  );
  const invalidStructure = parsed.error.issues.some(
    (issue) =>
      issue !== genreRequired &&
      (issue.code === 'invalid_type' || issue.code === 'unrecognized_keys'),
  );
  if (genreRequired && !invalidStructure) {
    throw new ApiError(422, 'MOVIE_GENRE_REQUIRED', 'A movie needs at least one genre.');
  }

  throw new ApiError(
    invalidStructure ? 400 : 422,
    'VALIDATION_ERROR',
    'Invalid movie data.',
    parsed.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    })),
  );
}
