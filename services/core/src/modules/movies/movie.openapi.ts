import { OpenApiGeneratorV31, OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import YAML from 'yaml';
import {
  createMovieBodySchema,
  listMoviesQuerySchema,
  movieIdParamSchema,
  movieListResponseSchema,
  movieResponseSchema,
  movieSuggestionResponseSchema,
  suggestMoviesQuerySchema,
  updateMovieBodySchema,
} from './movie.schemas.js';

function movieErrorResponse(description: string) {
  return {
    description,
    content: {
      'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
    },
  };
}

const movieWriteErrors = {
  400: { $ref: '#/components/responses/BadRequest' },
  401: movieErrorResponse('UNAUTHORIZED: Access token missing or invalid.'),
  403: movieErrorResponse('FORBIDDEN: Admin access required.'),
};

const multipartMovie = {
  schema: {
    type: 'object' as const,
    additionalProperties: false,
    required: ['movie', 'poster'],
    properties: {
      movie: { type: 'string' as const, description: 'JSON encoded movie write body.' },
      poster: {
        type: 'string' as const,
        format: 'binary',
        description: 'JPEG, PNG or WebP image, up to 5 MB. Takes precedence over posterUrl.',
      },
    },
  },
};

const posterWriteErrors = {
  413: movieErrorResponse('POSTER_TOO_LARGE: Poster exceeds 5 MB.'),
  502: movieErrorResponse('POSTER_UPLOAD_FAILED: Cloudinary upload failed.'),
  503: movieErrorResponse('POSTER_UPLOAD_UNAVAILABLE: Cloudinary is not configured.'),
};

const invalidMovieData = movieErrorResponse(
  'MOVIE_GENRE_REQUIRED for a missing required or empty genre list, GENRE_NOT_FOUND for unknown genres, INVALID_POSTER for invalid images, or VALIDATION_ERROR for invalid movie data.',
);

export function generateMovieOpenApi() {
  const registry = new OpenAPIRegistry();
  registry.registerComponent('securitySchemes', 'bearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
  });
  registry.registerPath({
    method: 'get',
    path: '/movies',
    operationId: 'get_movies',
    tags: ['Movies'],
    summary: 'List movies',
    description:
      'Returns a paginated list of movies. Schedule filters match the same future on-sale showtime, with date and time bounds in Asia/Ho_Chi_Minh. Defaults to newest catalog entries first. Recommended sorting prioritizes released movies scoring at least 7.5 within the last 180 days, then other movies, with upcoming releases last. Within each group, score and newest release date determine order. Ties are ordered by id. Unknown query parameters are rejected.',
    security: [],
    request: { query: listMoviesQuerySchema },
    responses: {
      200: {
        description: 'Movies listed successfully.',
        content: {
          'application/json': {
            schema: movieListResponseSchema,
            example: {
              success: true,
              data: [],
              meta: { pagination: { page: 1, limit: 20, totalItems: 0, totalPages: 0 } },
            },
          },
        },
      },
      400: { $ref: '#/components/responses/BadRequest' },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/movies/suggest',
    operationId: 'get_movies_suggest',
    tags: ['Movies'],
    summary: 'Suggest movies by title or similar spelling',
    description:
      'Returns up to 10 suggestions, with exact title and prefix matches first. Queries of 1–2 characters use prefix matching only. For longer queries, approximate matches are ranked by word similarity and similarity. Ties are ordered by lowercased title and then by id. An unmatched query returns an empty array.',
    security: [],
    request: { query: suggestMoviesQuerySchema },
    responses: {
      200: {
        description: 'Movie suggestions returned successfully.',
        content: {
          'application/json': {
            schema: movieSuggestionResponseSchema,
            example: {
              success: true,
              data: [
                {
                  id: '00000000-0000-4000-8000-000000000030',
                  title: 'Interstellar',
                  posterUrl: null,
                },
              ],
              meta: null,
            },
          },
        },
      },
      400: { $ref: '#/components/responses/BadRequest' },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/movies/{movieId}',
    operationId: 'get_movies_by_movieId',
    tags: ['Movies'],
    summary: 'Get a movie by ID',
    security: [],
    request: { params: movieIdParamSchema },
    responses: {
      200: {
        description: 'Movie with its details and genre IDs.',
        content: { 'application/json': { schema: movieResponseSchema } },
      },
      400: { $ref: '#/components/responses/BadRequest' },
      404: { $ref: '#/components/responses/NotFound' },
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/movies',
    operationId: 'post_movies',
    tags: ['Movies'],
    summary: 'Create a movie',
    description: 'Requires Admin access. Saves the movie, details and genre links atomically.',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        required: true,
        content: {
          'application/json': { schema: createMovieBodySchema },
          'multipart/form-data': multipartMovie,
        },
      },
    },
    responses: {
      201: {
        description: 'Movie created.',
        headers: { Location: { schema: { type: 'string', format: 'uri-reference' } } },
        content: { 'application/json': { schema: movieResponseSchema } },
      },
      ...movieWriteErrors,
      422: invalidMovieData,
      ...posterWriteErrors,
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/movies/{movieId}',
    operationId: 'patch_movies_by_movieId',
    tags: ['Movies'],
    summary: 'Update a movie',
    description:
      'Requires Admin access. Omitted fields keep their values. Null clears nullable fields. An empty object makes no changes. If provided, genreIds replaces all genre links atomically.',
    security: [{ bearerAuth: [] }],
    request: {
      params: movieIdParamSchema,
      body: {
        required: true,
        content: {
          'application/json': { schema: updateMovieBodySchema },
          'multipart/form-data': multipartMovie,
        },
      },
    },
    responses: {
      200: {
        description: 'Movie after applying the update.',
        content: { 'application/json': { schema: movieResponseSchema } },
      },
      ...movieWriteErrors,
      404: { $ref: '#/components/responses/NotFound' },
      422: invalidMovieData,
      ...posterWriteErrors,
    },
  });

  registry.registerPath({
    method: 'delete',
    path: '/movies/{movieId}',
    operationId: 'delete_movies_by_movieId',
    tags: ['Movies'],
    summary: 'Delete a movie',
    description: 'Requires Admin access. Deletion conflicts with existing showtime references.',
    security: [{ bearerAuth: [] }],
    request: { params: movieIdParamSchema },
    responses: {
      204: { description: 'Movie deleted.' },
      ...movieWriteErrors,
      404: { $ref: '#/components/responses/NotFound' },
      409: movieErrorResponse('RESOURCE_IN_USE: The movie is referenced by another resource.'),
    },
  });

  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: { title: 'Movie Catalog', version: '1.0.0' },
  });
}

export function updateMovieOpenApi(source: string): string {
  const document = YAML.parseDocument(source);
  if (document.errors.length) throw document.errors[0];

  const { paths, components } = generateMovieOpenApi();
  for (const [path, methods] of Object.entries(paths ?? {})) {
    for (const [method, operation] of Object.entries(methods)) {
      document.setIn(['paths', path, method], operation);
    }
  }
  for (const [name, schema] of Object.entries(components?.schemas ?? {})) {
    document.setIn(['components', 'schemas', name], schema);
  }
  const bearerPath = ['components', 'securitySchemes', 'bearerAuth'];
  const bearer = components?.securitySchemes?.bearerAuth;
  if (bearer && !document.hasIn(bearerPath)) document.setIn(bearerPath, bearer);
  return document.toString({ lineWidth: 0, flowCollectionPadding: false });
}
