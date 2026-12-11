export async function up(knex) {
  await knex.raw(`
    ALTER TABLE core.booking_payments
      ADD COLUMN cancel_requested_by uuid REFERENCES core.users(id),
      ADD COLUMN cancel_reason core.cancel_reason;
  `);
}

export async function down(knex) {
  await knex.raw(`
    ALTER TABLE core.booking_payments DROP COLUMN cancel_requested_by, DROP COLUMN cancel_reason;
  `);
}
