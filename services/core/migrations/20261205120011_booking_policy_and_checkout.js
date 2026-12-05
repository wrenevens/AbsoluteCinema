export async function up(knex) {
  await knex.raw(`
    CREATE TABLE core.booking_policy (
      singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
      paid_cancellation_enabled boolean NOT NULL DEFAULT true,
      cancellation_cutoff_minutes integer NOT NULL DEFAULT 120 CHECK (cancellation_cutoff_minutes BETWEEN 0 AND 10080),
      refund_percent integer NOT NULL DEFAULT 100 CHECK (refund_percent BETWEEN 0 AND 100),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    INSERT INTO core.booking_policy DEFAULT VALUES;

    ALTER TABLE core.booking_refunds ADD COLUMN amount integer CHECK (amount >= 0);
    ALTER TABLE core.bookings ADD COLUMN session_token_hash char(64),
      ADD COLUMN idempotency_key uuid, ADD COLUMN request_hash char(64);
    CREATE UNIQUE INDEX uq_bookings_session_request
      ON core.bookings (showtime_id, session_token_hash, idempotency_key);
    ALTER TABLE core.booking_seats DROP CONSTRAINT booking_seats_pkey,
      ADD PRIMARY KEY (booking_id, seat_id), ADD COLUMN active boolean NOT NULL DEFAULT true;
    UPDATE core.booking_seats AS s SET active = false FROM core.bookings AS b
      WHERE b.id = s.booking_id AND b.status IN ('cancelled', 'expired');
    CREATE UNIQUE INDEX uq_booking_seats_active
      ON core.booking_seats (showtime_id, seat_id) WHERE active;
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP INDEX core.uq_booking_seats_active;
    ALTER TABLE core.booking_seats DROP CONSTRAINT booking_seats_pkey,
      ADD PRIMARY KEY (showtime_id, seat_id), DROP COLUMN active;
    DROP INDEX core.uq_bookings_session_request;
    ALTER TABLE core.bookings DROP COLUMN session_token_hash, DROP COLUMN idempotency_key,
      DROP COLUMN request_hash;
    ALTER TABLE core.booking_refunds DROP COLUMN amount;
    DROP TABLE core.booking_policy;
  `);
}
