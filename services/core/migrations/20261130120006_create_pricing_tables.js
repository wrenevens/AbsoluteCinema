// Frozen modules: seat pricing and combo (docs/database/core.dbml).

export async function up(knex) {
  await knex.schema.withSchema('core').createTable('seat_prices', (table) => {
    table.specificType('seat_type', 'core.seat_type').primary();
    table.integer('price').notNullable();
  });
  await knex.raw(`
    ALTER TABLE core.seat_prices ADD CONSTRAINT ck_seat_prices_price_nonnegative
    CHECK (price >= 0)
  `);

  await knex.schema.withSchema('core').createTable('combos', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name', 100).notNullable();
    table.integer('price').notNullable();
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
  await knex.raw(`
    ALTER TABLE core.combos ADD CONSTRAINT ck_combos_price_nonnegative
    CHECK (price >= 0)
  `);

  await knex.schema.withSchema('core').createTable('combo_details', (table) => {
    table.uuid('combo_id').primary().references('id').inTable('core.combos').onDelete('CASCADE');
    table.text('description');
    table.string('image_url', 2048);
  });
}

export async function down(knex) {
  await knex.schema.withSchema('core').dropTableIfExists('combo_details');
  await knex.schema.withSchema('core').dropTableIfExists('combos');
  await knex.schema.withSchema('core').dropTableIfExists('seat_prices');
}
