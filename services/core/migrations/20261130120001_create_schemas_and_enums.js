// Foundation: schemas and native enum types from docs/database/core.dbml.
// Do not edit a migration after it has been applied anywhere; add a new one.

const ENUMS = [
  ['auth.role', ['customer', 'staff', 'manager', 'admin']],
  ['auth.one_time_token_purpose', ['email_verification', 'password_reset']],
  ['core.seat_type', ['regular', 'vip', 'couple']],
  ['core.showtime_format', ['2D', '3D', 'IMAX']],
  ['core.showtime_status', ['scheduled', 'on_sale', 'started', 'completed']],
  ['core.booking_status', ['pending', 'paid', 'checked_in', 'cancelled', 'expired']],
  ['core.age_rating', ['P', 'K', 'T13', 'T16', 'T18']],
];

export async function up(knex) {
  await knex.raw('CREATE SCHEMA IF NOT EXISTS auth');
  await knex.raw('CREATE SCHEMA IF NOT EXISTS core');

  for (const [typeName, values] of ENUMS) {
    const list = values.map((value) => `'${value}'`).join(', ');
    await knex.raw(`CREATE TYPE ${typeName} AS ENUM (${list})`);
  }
}

export async function down(knex) {
  for (const [typeName] of [...ENUMS].reverse()) {
    await knex.raw(`DROP TYPE IF EXISTS ${typeName}`);
  }
  await knex.raw('DROP SCHEMA IF EXISTS core CASCADE');
  await knex.raw('DROP SCHEMA IF EXISTS auth CASCADE');
}
