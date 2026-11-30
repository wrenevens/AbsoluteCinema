// Frozen modules: genre and movie (docs/database/core.dbml).
// Movie details and genres are written in one service transaction.

export async function up(knex) {
  await knex.schema.withSchema('core').createTable('genres', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name', 50).notNullable().unique();
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.withSchema('core').createTable('movies', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('title', 200).notNullable();
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
  // pg_trgm autocomplete index (installed by infrastructure/postgres/init.sql).
  await knex.raw(`
    CREATE INDEX ix_movies_title_trgm ON core.movies USING gin (lower(title) gin_trgm_ops)
  `);

  await knex.schema.withSchema('core').createTable('movie_genres', (table) => {
    table
      .uuid('movie_id')
      .notNullable()
      .references('id')
      .inTable('core.movies')
      .onDelete('CASCADE');
    table.uuid('genre_id').notNullable().references('id').inTable('core.genres');
    table.primary(['movie_id', 'genre_id']);
    table.index(['genre_id'], 'ix_movie_genres_genre_id');
  });

  await knex.schema.withSchema('core').createTable('movie_details', (table) => {
    table.uuid('movie_id').primary().references('id').inTable('core.movies').onDelete('CASCADE');
    table.text('description');
    table.integer('duration_minutes').notNullable();
    table.date('release_date');
    table.specificType('age_rating', 'core.age_rating');
    table.string('director', 100);
    table.text('actors');
    table.string('language', 50);
    table.string('poster_url', 2048);
    table.string('trailer_url', 2048);
  });
  await knex.raw(`
    ALTER TABLE core.movie_details ADD CONSTRAINT ck_movie_details_duration_positive
    CHECK (duration_minutes > 0)
  `);
}

export async function down(knex) {
  await knex.schema.withSchema('core').dropTableIfExists('movie_details');
  await knex.schema.withSchema('core').dropTableIfExists('movie_genres');
  await knex.schema.withSchema('core').dropTableIfExists('movies');
  await knex.schema.withSchema('core').dropTableIfExists('genres');
}
