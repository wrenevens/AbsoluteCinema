import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import YAML from 'yaml';
import { generateMovieOpenApi, updateMovieOpenApi } from '../src/modules/movies/movie.openapi.js';
import {
  listMoviesQuerySchema,
  movieSuggestionResponseSchema,
  suggestMoviesQuerySchema,
} from '../src/modules/movies/movie.schemas.js';

const source = readFileSync(new URL('../openai.yaml', import.meta.url), 'utf8');
const generated = generateMovieOpenApi();

type CoreSpecification = {
  paths: Record<string, unknown>;
  components: {
    schemas: Record<string, unknown>;
    securitySchemes: Record<string, unknown>;
  };
};

describe('Movie Catalog OpenAPI', () => {
  it('publishes the generated GET operation and Movie schemas in the existing YAML', () => {
    const published = YAML.parse(source) as CoreSpecification;
    expect(Object.keys(published.paths['/movies'] as object)).toEqual(['get', 'post']);
    expect(published.paths['/movies']).toEqual(generated.paths?.['/movies']);
    for (const [name, schema] of Object.entries(generated.components?.schemas ?? {})) {
      expect(published.components.schemas[name]).toEqual(schema);
    }
  });

  it('uses the runtime query schema keys, defaults and bounds in OpenAPI', () => {
    const operation = generated.paths?.['/movies']?.get;
    const parameters = Object.fromEntries(
      (operation?.parameters ?? [])
        .filter((param) => 'name' in param)
        .map((param) => [param.name, param.schema]),
    );
    const defaults = listMoviesQuerySchema.parse({});

    expect(Object.keys(parameters)).toEqual(Object.keys(listMoviesQuerySchema.shape));
    expect(parameters).toMatchObject({
      page: { type: 'integer', default: defaults.page, minimum: 1 },
      limit: { type: 'integer', default: defaults.limit, minimum: 1, maximum: 100 },
      search: { type: 'string', minLength: 1 },
      genreId: { type: 'string', format: 'uuid' },
      ageRating: { enum: ['P', 'K', 'T13', 'T16', 'T18'] },
      sortBy: {
        enum: ['title', 'releaseDate', 'createdAt', 'score', 'recommended'],
        default: defaults.sortBy,
      },
      sortOrder: { enum: ['asc', 'desc'], default: defaults.sortOrder },
    });
    expect(operation?.security).toEqual([]);
    expect(operation?.responses['400']).toEqual({ $ref: '#/components/responses/BadRequest' });
  });

  it('preserves every existing operation and component when adding the Movie fragment', () => {
    const withMovies = YAML.parse(source) as CoreSpecification;
    const original = structuredClone(withMovies);
    delete original.paths['/movies'];
    delete original.components.schemas.Movie;
    delete original.components.schemas.MovieListResponse;

    expect(YAML.parse(updateMovieOpenApi(YAML.stringify(original)))).toEqual(withMovies);
  });

  it('documents the public Suggest operation with the runtime query and response limits', () => {
    const published = YAML.parse(source) as CoreSpecification;
    const path = generated.paths?.['/movies/suggest'];
    const operation = path?.get;
    const schemas = generated.components?.schemas;

    expect(Object.keys(path ?? {})).toEqual(['get']);
    expect(published.paths['/movies/suggest']).toEqual(path);
    expect(operation?.security).toEqual([]);
    expect(operation?.parameters).toEqual([
      expect.objectContaining({
        name: Object.keys(suggestMoviesQuerySchema.shape)[0],
        in: 'query',
        required: true,
        schema: expect.objectContaining({
          type: 'string',
          minLength: 1,
          maxLength: 100,
          example: 'inste',
        }),
        description: expect.stringContaining('Enter only the search term'),
      }),
    ]);
    expect(operation?.responses['400']).toEqual({ $ref: '#/components/responses/BadRequest' });
    const success = operation?.responses['200'];
    expect(success).toMatchObject({
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/MovieSuggestionResponse' } },
      },
    });
    const example =
      success && 'content' in success && success.content?.['application/json']?.example;
    expect(movieSuggestionResponseSchema.safeParse(example).success).toBe(true);
    expect(schemas?.MovieSuggestion).toMatchObject({
      properties: { posterUrl: { type: ['string', 'null'] } },
      required: ['id', 'title', 'posterUrl'],
      additionalProperties: false,
    });
    expect(schemas?.MovieSuggestionResponse).toMatchObject({
      properties: {
        data: {
          type: 'array',
          maxItems: 10,
          items: { $ref: '#/components/schemas/MovieSuggestion' },
        },
        meta: { type: 'null' },
      },
    });
  });

  it('adds Suggest without changing the published List or any other operation or component', () => {
    const withSuggest = YAML.parse(source) as CoreSpecification;
    const beforeSuggest = structuredClone(withSuggest);
    delete beforeSuggest.paths['/movies/suggest'];
    delete beforeSuggest.components.schemas.MovieSuggestion;
    delete beforeSuggest.components.schemas.MovieSuggestionResponse;

    expect(YAML.parse(updateMovieOpenApi(YAML.stringify(beforeSuggest)))).toEqual(withSuggest);
  });

  it('preserves the Auth security definition when it already exists', () => {
    const published = YAML.parse(source) as CoreSpecification;
    const scheme = {
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      description: 'Access token from Auth.',
    };
    published.components.securitySchemes.bearerAuth = scheme;
    const regenerated = YAML.parse(updateMovieOpenApi(YAML.stringify(published)));
    expect(regenerated.components.securitySchemes.bearerAuth).toEqual(scheme);
  });

  it('documents prefix priority, the short-query rule and fuzzy ranking', () => {
    const operation = generated.paths?.['/movies/suggest']?.get;
    expect(operation?.description).toContain('exact title and prefix matches first');
    expect(operation?.description).toContain('1–2 characters use prefix matching only');
    expect(operation?.description).toContain('ranked by word similarity and similarity');
  });

  it('publishes the public Detail with a required UUID and the shared Movie DTO', () => {
    const published = YAML.parse(source) as CoreSpecification;
    const path = generated.paths?.['/movies/{movieId}'];
    expect(published.paths['/movies/{movieId}']).toEqual(path);
    expect(Object.keys(path ?? {})).toEqual(['get', 'patch', 'delete']);
    expect(path?.get).toMatchObject({
      security: [],
      parameters: [{ name: 'movieId', in: 'path', required: true, schema: { format: 'uuid' } }],
      responses: {
        200: {
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/MovieResponse' } },
          },
        },
        404: { $ref: '#/components/responses/NotFound' },
      },
    });
    expect(generated.components?.schemas?.MovieResponse).toMatchObject({
      properties: { data: { $ref: '#/components/schemas/Movie' }, meta: { type: 'null' } },
    });
  });

  it('publishes a protected PATCH with optional fields, nullability and validation errors', () => {
    const operation = generated.paths?.['/movies/{movieId}']?.patch;
    expect(operation).toMatchObject({
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              additionalProperties: false,
              properties: {
                description: { type: ['string', 'null'] },
                title: { type: 'string' },
                genreIds: { minItems: 1 },
              },
            },
          },
        },
      },
      responses: {
        200: expect.any(Object),
        404: { $ref: '#/components/responses/NotFound' },
        422: { description: expect.stringContaining('GENRE_NOT_FOUND') },
      },
    });
    expect(operation?.requestBody).not.toMatchObject({
      content: { 'application/json': { schema: { required: expect.anything() } } },
    });
  });

  it('publishes protected DELETE with an empty 204 and the resource conflict code', () => {
    const operation = generated.paths?.['/movies/{movieId}']?.delete;
    expect(operation).toMatchObject({
      security: [{ bearerAuth: [] }],
      parameters: [{ name: 'movieId', in: 'path', required: true }],
      responses: {
        204: { description: 'Movie deleted.' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { description: expect.stringContaining('RESOURCE_IN_USE') },
      },
    });
    expect(operation?.responses['204']).not.toHaveProperty('content');
  });

  it('publishes a protected Create with runtime body constraints and domain errors', () => {
    const operation = generated.paths?.['/movies']?.post;
    expect(operation).toMatchObject({
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              additionalProperties: false,
              required: ['title', 'durationMinutes', 'genreIds'],
              properties: {
                durationMinutes: { exclusiveMinimum: 0 },
                genreIds: { minItems: 1 },
              },
            },
          },
        },
      },
      responses: {
        201: { headers: { Location: expect.any(Object) } },
        401: expect.any(Object),
        403: expect.any(Object),
        422: { description: expect.stringContaining('GENRE_NOT_FOUND') },
      },
    });
    expect(generated.components?.securitySchemes?.bearerAuth).toMatchObject({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
  });
});
