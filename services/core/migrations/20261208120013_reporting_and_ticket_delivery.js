export async function up(knex) {
  await knex.raw(`
    ALTER TABLE core.showtimes ADD COLUMN sales_capacity integer CHECK (sales_capacity >= 0);
    ALTER TABLE core.bookings ADD COLUMN ticket_retry_at timestamptz NOT NULL DEFAULT now();
    CREATE INDEX ix_bookings_pending_ticket_delivery
      ON core.bookings (ticket_retry_at, id)
      WHERE ticket_sent_at IS NULL AND status IN ('paid', 'checked_in');
    CREATE INDEX ix_showtimes_start_time ON core.showtimes (start_time);
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP INDEX core.ix_showtimes_start_time;
    DROP INDEX core.ix_bookings_pending_ticket_delivery;
    ALTER TABLE core.bookings DROP COLUMN ticket_retry_at;
    ALTER TABLE core.showtimes DROP COLUMN sales_capacity;
  `);
}
