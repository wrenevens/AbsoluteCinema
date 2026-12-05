export async function up(knex) {
  await knex.raw(`
    CREATE TABLE payment.simulated_transactions (
      booking_id uuid PRIMARY KEY,
      amount integer NOT NULL CHECK (amount >= 0),
      paid_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      refund_amount integer CHECK (refund_amount BETWEEN 0 AND amount),
      refunded_at timestamptz,
      CHECK ((refund_amount IS NULL) = (refunded_at IS NULL))
    );
  `);
}
export async function down(knex) {
  await knex.schema.withSchema('payment').dropTable('simulated_transactions');
}
