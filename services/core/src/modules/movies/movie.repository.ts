import type { Knex } from 'knex';
import { ApiError } from '../../http/errors.js';
import { filterShowtimeSchedule } from '../showtimes/showtime.repository.js';
import {
  movieSuggestionLimit,
  type CreateMovieBody,
  type ListMoviesQuery,
  type MovieDto,
  type MovieSuggestionDto,
  type UpdateMovieBody,
} from './movie.schemas.js';

type MovieRow = {
  id: string;
  title: string;
  description: string | null;
  duration_minutes: number;
  release_date: string | null;
  score: string | number | null;
  age_rating: MovieDto['ageRating'];
  director: string | null;
  actors: string | null;
  language: string | null;
  poster_url: string | null;
  trailer_url: string | null;
  genre_ids: string[];
  created_at: Date | string;
};

const sortColumns: Record<Exclude<ListMoviesQuery['sortBy'], 'recommended'>, string> = {
  title: 'movie.title',
  releaseDate: 'details.release_date',
  createdAt: 'movie.created_at',
  score: 'details.score',
};
const suggestionWordSimilarityThreshold = '0.30';

function allowsFuzzySuggestion(q: string): boolean {
  return [...q].length >= 3;
}

function escapeLikePattern(value: string): string {
  // PostgreSQL LIKE uses backslash to escape wildcard characters.
  return value.replace(/[\\%_]/g, '\\$&');
}

function toDto(row: MovieRow): MovieDto {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    durationMinutes: row.duration_minutes,
    releaseDate: row.release_date,
    score: row.score === null ? null : Number(row.score),
    ageRating: row.age_rating,
    director: row.director,
    actors: row.actors,
    language: row.language,
    posterUrl: row.poster_url,
    trailerUrl: row.trailer_url,
    genreIds: row.genre_ids,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

type ReleaseRange = { from?: string; to?: string };

export function buildMovieListQueries(
  db: Knex,
  query: ListMoviesQuery,
  releaseRange?: ReleaseRange,
) {
  const filtered = db('core.movies as movie').innerJoin(
    'core.movie_details as details',
    'details.movie_id',
    'movie.id',
  );

  if (query.search) {
    const pattern = `%${escapeLikePattern(query.search)}%`;
    filtered.whereRaw('lower(movie.title) like lower(?)', [pattern]);
  }
  if (query.genreId) {
    filtered.whereExists(
      db('core.movie_genres as filter_genre')
        .select(db.raw('1'))
        .where('filter_genre.movie_id', db.ref('movie.id'))
        .where('filter_genre.genre_id', query.genreId),
    );
  }
  if (query.ageRating) {
    filtered.where('details.age_rating', query.ageRating);
  }
  if (releaseRange?.from) filtered.where('details.release_date', '>=', releaseRange.from);
  if (releaseRange?.to) filtered.where('details.release_date', '<=', releaseRange.to);
  if (
    query.cinemaId ||
    query.city ||
    query.format ||
    query.from ||
    query.to ||
    query.timeFrom ||
    query.timeTo
  ) {
    const showtimes = db('core.showtimes as st')
      .select(db.raw('1'))
      .join('core.auditoriums as a', 'a.id', 'st.auditorium_id')
      .where('st.movie_id', db.ref('movie.id'))
      .where('st.status', 'on_sale')
      .where('st.start_time', '>', db.fn.now());
    if (query.city) showtimes.join('core.cinema_details as cd', 'cd.cinema_id', 'st.cinema_id');
    filterShowtimeSchedule(showtimes, query);
    filtered.whereExists(showtimes);
  }

  const count = filtered.clone().count<{ count: string | number }[]>({ count: '*' }).first();

  const items = selectMovieColumns(db, filtered);
  if (query.sortBy === 'recommended') {
    // Compare release dates using the cinema's local calendar day.
    items
      .orderByRaw(
        `case
        when details.release_date > (now() at time zone 'Asia/Ho_Chi_Minh')::date then 2
        when details.score >= 7.5
          and details.release_date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date - 180 then 0
        else 1
      end asc`,
      )
      .orderBy('details.score', query.sortOrder, 'last')
      .orderBy('details.release_date', 'desc', 'last');
  } else {
    items.orderBy(sortColumns[query.sortBy], query.sortOrder, 'last');
  }
  items.orderBy('movie.id', 'asc');

  return { count, items };
}

function selectMovieColumns(db: Knex, query: Knex.QueryBuilder) {
  return query.select<MovieRow[]>(
    'movie.id',
    'movie.title',
    'movie.created_at',
    'details.description',
    'details.duration_minutes',
    db.raw("to_char(details.release_date, 'YYYY-MM-DD') as release_date"),
    'details.score',
    'details.age_rating',
    'details.director',
    'details.actors',
    'details.language',
    'details.poster_url',
    'details.trailer_url',
    db.raw(`array(
        select link.genre_id from core.movie_genres as link
        where link.movie_id = movie.id order by link.genre_id
      ) as genre_ids`),
  );
}

export function buildMovieSuggestionQuery(db: Knex, q: string) {
  const prefix = escapeLikePattern(q) + '%';
  const matches = db('core.movies as movie')
    .leftJoin('core.movie_details as details', 'details.movie_id', 'movie.id')
    .select<MovieSuggestionDto[]>('movie.id', 'movie.title', 'details.poster_url as posterUrl')
    .whereRaw('lower(movie.title) like lower(?)', [prefix])
    .orderByRaw('(lower(movie.title) = lower(?)) desc', [q]);

  if (allowsFuzzySuggestion(q)) {
    // %> measures how closely q matches a portion of the indexed title.
    matches.orWhereRaw('lower(movie.title) %> lower(?)', [q]).orderByRaw(
      `(lower(movie.title) like lower(?)) desc,
        case when lower(movie.title) not like lower(?) then word_similarity(lower(?), lower(movie.title)) end desc nulls last,
        case when lower(movie.title) not like lower(?) then similarity(lower(?), lower(movie.title)) end desc nulls last`,
      [prefix, prefix, q, prefix, q],
    );
  }

  return matches
    .orderByRaw('lower(movie.title) asc')
    .orderBy('movie.id', 'asc')
    .limit(movieSuggestionLimit);
}

async function findMovieById(db: Knex, movieId: string): Promise<MovieDto | null> {
  const query = db('core.movies as movie')
    .innerJoin('core.movie_details as details', 'details.movie_id', 'movie.id')
    .where('movie.id', movieId);
  const row = await selectMovieColumns(db, query).first();
  return row ? toDto(row) : null;
}

function movieDetailValues(body: UpdateMovieBody) {
  return {
    description: body.description,
    duration_minutes: body.durationMinutes,
    release_date: body.releaseDate,
    score: body.score,
    age_rating: body.ageRating,
    director: body.director,
    actors: body.actors,
    language: body.language,
    poster_url: body.posterUrl,
    trailer_url: body.trailerUrl,
  };
}

async function requireMovieGenres(trx: Knex.Transaction, genreIds: string[]): Promise<string[]> {
  const ids = [...new Set(genreIds.map((id) => id.toLowerCase()))];
  // Protect validated genres against concurrent deletion until the links are written.
  const genres = await trx('core.genres')
    .whereIn('id', ids)
    .orderBy('id')
    .forKeyShare()
    .select<{ id: string }[]>('id');
  const found = new Set(genres.map(({ id }) => id));
  const missing = ids.filter((id) => !found.has(id));
  if (missing.length > 0) {
    throw new ApiError(422, 'GENRE_NOT_FOUND', 'One or more genres do not exist.', [
      { field: 'genreIds', message: 'Unknown genre IDs: ' + missing.join(', ') },
    ]);
  }
  return ids;
}

async function insertMovieGenres(trx: Knex.Transaction, movieId: string, genreIds: string[]) {
  await trx('core.movie_genres').insert(
    genreIds.map((genreId) => ({ movie_id: movieId, genre_id: genreId })),
  );
}

async function readSavedMovie(trx: Knex.Transaction, movieId: string): Promise<MovieDto> {
  const movie = await findMovieById(trx, movieId);
  if (!movie) throw new Error('Saved movie is missing its details.');
  return movie;
}

export function createMovieRepository(db: Knex) {
  return {
    findById(movieId: string): Promise<MovieDto | null> {
      return findMovieById(db, movieId);
    },

    async create(body: CreateMovieBody): Promise<MovieDto> {
      return db.transaction(async (trx) => {
        const genreIds = await requireMovieGenres(trx, body.genreIds);
        const [{ id }] = await trx('core.movies')
          .insert({ title: body.title })
          .returning<{ id: string }[]>('id');
        await trx('core.movie_details').insert({ movie_id: id, ...movieDetailValues(body) });
        await insertMovieGenres(trx, id, genreIds);
        return readSavedMovie(trx, id);
      });
    },

    async update(movieId: string, body: UpdateMovieBody): Promise<MovieDto | null> {
      return db.transaction(async (trx) => {
        // Serialize writes to the movie and its links, even for a genre-only update.
        const movie = await trx('core.movies').where('id', movieId).forUpdate().first('id');
        if (!movie) return null;

        const genreIds =
          body.genreIds === undefined ? undefined : await requireMovieGenres(trx, body.genreIds);
        if (body.title !== undefined) {
          await trx('core.movies').where('id', movieId).update({ title: body.title });
        }
        if (genreIds !== undefined) {
          await trx('core.movie_genres').where('movie_id', movieId).delete();
          await insertMovieGenres(trx, movieId, genreIds);
        }
        const details = movieDetailValues(body);
        if (Object.values(details).some((value) => value !== undefined)) {
          await trx('core.movie_details').where('movie_id', movieId).update(details);
        }
        return readSavedMovie(trx, movieId);
      });
    },

    async delete(movieId: string): Promise<boolean> {
      // Catalog child rows cascade. Non-cascading foreign keys reject the delete atomically.
      return (await db('core.movies').where('id', movieId).delete()) > 0;
    },

    async list(
      query: ListMoviesQuery,
      releaseRange?: ReleaseRange,
    ): Promise<{ items: MovieDto[]; totalItems: number }> {
      // PostgreSQL text cannot contain a zero byte, so this substring cannot match.
      if (query.search?.includes('\0')) return { items: [], totalItems: 0 };

      return db.transaction(
        async (trx) => {
          const { count, items } = buildMovieListQueries(trx, query, releaseRange);
          const countRow = await count;
          const totalItems = Number(countRow?.count ?? 0);
          if (query.page > Math.ceil(totalItems / query.limit)) {
            return { items: [], totalItems };
          }

          const rows = await items.limit(query.limit).offset((query.page - 1) * query.limit);
          return { items: rows.map(toDto), totalItems };
        },
        { isolationLevel: 'repeatable read', readOnly: true },
      );
    },

    async suggest(q: string): Promise<MovieSuggestionDto[]> {
      // PostgreSQL text cannot contain a zero byte, so this prefix cannot match.
      if (q.includes('\0')) return [];
      if (!allowsFuzzySuggestion(q)) return buildMovieSuggestionQuery(db, q);

      return db.transaction(
        async (trx) => {
          await trx.raw('select set_config(?, ?, true)', [
            'pg_trgm.word_similarity_threshold',
            suggestionWordSimilarityThreshold,
          ]);
          return buildMovieSuggestionQuery(trx, q);
        },
        { readOnly: true },
      );
    },
  };
}

export type MovieRepository = ReturnType<typeof createMovieRepository>;
