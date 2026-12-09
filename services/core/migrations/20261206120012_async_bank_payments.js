export async function up(knex) {
  await knex.raw(`
    CREATE TABLE core.booking_payments (
      booking_id uuid PRIMARY KEY REFERENCES core.bookings(id),
      request_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
      payment_id uuid UNIQUE,
      amount integer NOT NULL CHECK(amount>0),
      expires_at timestamptz NOT NULL,
      status text NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','pending','succeeded','cancelled','expired','reconciliation_pending')),
      cancel_requested boolean NOT NULL DEFAULT false,
      response jsonb, lease_id uuid, lease_until timestamptz,
      next_attempt_at timestamptz NOT NULL DEFAULT now(),
      last_error text, created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX ix_booking_payments_due ON core.booking_payments(next_attempt_at)
      WHERE status IN ('requested','pending','reconciliation_pending');
    ALTER TABLE core.booking_refunds ADD COLUMN request_id uuid NOT NULL DEFAULT gen_random_uuid(),
      ADD COLUMN refund_id uuid, ADD COLUMN lease_id uuid, ADD COLUMN lease_until timestamptz;
  `);
}
export async function down(knex) {
  await knex.raw(`ALTER TABLE core.booking_refunds DROP COLUMN request_id,DROP COLUMN refund_id,DROP COLUMN lease_id,DROP COLUMN lease_until;
    DROP TABLE core.booking_payments;`);
}
