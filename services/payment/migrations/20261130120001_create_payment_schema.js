// Payment schema from docs/database/payment.dbml.
// Booking identifiers are logical references only: no cross-database FK.

export async function up(knex) {
  await knex.raw('CREATE SCHEMA IF NOT EXISTS payment');
  await knex.raw(`CREATE TYPE payment.payment_status AS ENUM ('pending', 'succeeded', 'failed')`);
  await knex.raw(`CREATE TYPE payment.event_type AS ENUM ('payment_succeeded', 'payment_failed')`);

  await knex.schema.withSchema('payment').createTable('payments', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('booking_id').notNullable();
    table.integer('amount').notNullable();
    table.specificType('status', 'payment.payment_status').notNullable().defaultTo('pending');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.index(['booking_id'], 'ix_payments_booking_id');
  });

  await knex.schema.withSchema('payment').createTable('outbox_events', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('payment_id').notNullable().references('id').inTable('payment.payments');
    table.specificType('type', 'payment.event_type').notNullable();
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('delivered_at', { useTz: true });
  });
  await knex.raw(`
    CREATE INDEX ix_outbox_events_undelivered
    ON payment.outbox_events (created_at) WHERE delivered_at IS NULL
  `);
}

export async function down(knex) {
  await knex.raw('DROP INDEX IF EXISTS payment.ix_outbox_events_undelivered');
  await knex.schema.withSchema('payment').dropTableIfExists('outbox_events');
  await knex.schema.withSchema('payment').dropTableIfExists('payments');
  await knex.raw('DROP TYPE IF EXISTS payment.event_type');
  await knex.raw('DROP TYPE IF EXISTS payment.payment_status');
  await knex.raw('DROP SCHEMA IF EXISTS payment CASCADE');
}
