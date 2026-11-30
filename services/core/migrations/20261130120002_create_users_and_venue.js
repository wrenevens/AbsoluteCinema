// Frozen modules: users, cinema, auditorium and seat layout (docs/database/core.dbml).
// The cross-schema FK from auth.user_roles to core.cinemas is added in 0004.

export async function up(knex) {
  await knex.schema.withSchema('core').createTable('users', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.withSchema('core').createTable('user_profiles', (table) => {
    table.uuid('user_id').primary().references('id').inTable('core.users').onDelete('CASCADE');
    table.string('full_name', 100);
    table.string('phone_number', 20);
    table.date('date_of_birth');
  });

  await knex.schema.withSchema('core').createTable('cinemas', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name', 100).notNullable();
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.withSchema('core').createTable('cinema_details', (table) => {
    table.uuid('cinema_id').primary().references('id').inTable('core.cinemas').onDelete('CASCADE');
    table.string('address', 255).notNullable();
    table.string('city', 100).notNullable();
    table.string('phone_number', 20);
  });

  await knex.schema.withSchema('core').createTable('auditoriums', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('cinema_id').notNullable().references('id').inTable('core.cinemas');
    table.string('name', 50).notNullable();
    table.integer('width').notNullable();
    table.integer('height').notNullable();
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.unique(['id', 'cinema_id'], { indexName: 'uq_auditoriums_id_cinema' });
    table.unique(['cinema_id', 'name'], { indexName: 'uq_auditoriums_cinema_name' });
  });
  await knex.raw(`
    ALTER TABLE core.auditoriums ADD CONSTRAINT ck_auditoriums_size_range
    CHECK (width BETWEEN 1 AND 100 AND height BETWEEN 1 AND 100)
  `);

  await knex.schema.withSchema('core').createTable('seats', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('auditorium_id').notNullable().references('id').inTable('core.auditoriums');
    table.integer('row_no').notNullable();
    table.integer('col_no').notNullable();
    table.specificType('type', 'core.seat_type').notNullable();
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.unique(['auditorium_id', 'row_no', 'col_no']);
  });
  await knex.raw(`
    ALTER TABLE core.seats ADD CONSTRAINT ck_seats_coordinates_positive
    CHECK (row_no >= 1 AND col_no >= 1)
  `);
}

export async function down(knex) {
  await knex.schema.withSchema('core').dropTableIfExists('seats');
  await knex.schema.withSchema('core').dropTableIfExists('auditoriums');
  await knex.schema.withSchema('core').dropTableIfExists('cinema_details');
  await knex.schema.withSchema('core').dropTableIfExists('cinemas');
  await knex.schema.withSchema('core').dropTableIfExists('user_profiles');
  await knex.schema.withSchema('core').dropTableIfExists('users');
}
