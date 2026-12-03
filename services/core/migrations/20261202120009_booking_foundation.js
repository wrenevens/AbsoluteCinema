export async function up(knex) {
  await knex.raw(`
    CREATE TYPE core.cancel_reason AS ENUM ('customer','staff','showtime_cancelled');

    CREATE TABLE core.showtimes (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      cinema_id uuid NOT NULL REFERENCES core.cinemas(id),
      auditorium_id uuid,
      movie_id uuid NOT NULL REFERENCES core.movies(id),
      start_time timestamptz NOT NULL,
      end_time timestamptz NOT NULL,
      format core.showtime_format NOT NULL,
      status core.showtime_status NOT NULL DEFAULT 'draft',
      created_by uuid NOT NULL REFERENCES core.users(id),
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (id, cinema_id),
      FOREIGN KEY (auditorium_id, cinema_id) REFERENCES core.auditoriums(id, cinema_id),
      CHECK (end_time > start_time),
      CHECK (status IN ('draft', 'scheduled', 'cancelled') OR auditorium_id IS NOT NULL)
    );
    CREATE INDEX ix_showtimes_cinema_start ON core.showtimes (cinema_id, start_time);
    CREATE INDEX ix_showtimes_movie_start ON core.showtimes (movie_id, start_time);
    CREATE INDEX ix_showtimes_auditorium_start ON core.showtimes (auditorium_id, start_time);
    CREATE INDEX ix_showtimes_drafts_by_creator ON core.showtimes (created_by, start_time) WHERE status = 'draft';
    ALTER TABLE core.showtimes ADD CONSTRAINT ex_showtimes_no_overlap
      EXCLUDE USING gist (
        auditorium_id WITH =,
        tstzrange(start_time, end_time, '[)') WITH &&
      ) WHERE (status NOT IN ('draft', 'cancelled'));

    CREATE TABLE core.seat_holds (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      showtime_id uuid NOT NULL REFERENCES core.showtimes(id) ON DELETE CASCADE,
      seat_id uuid NOT NULL REFERENCES core.seats(id),
      user_id uuid REFERENCES core.users(id),
      session_token_hash char(64) NOT NULL,
      expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (showtime_id, seat_id),
      CHECK (expires_at > created_at AND expires_at <= created_at + interval '10 minutes')
    );
    CREATE INDEX ix_seat_holds_session ON core.seat_holds (session_token_hash);
    CREATE INDEX ix_seat_holds_expires_at ON core.seat_holds (expires_at);

    CREATE TABLE core.bookings (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code char(10) NOT NULL UNIQUE,
      qr_token char(64) NOT NULL UNIQUE,
      showtime_id uuid NOT NULL,
      cinema_id uuid NOT NULL,
      user_id uuid REFERENCES core.users(id),
      contact_name varchar(100) NOT NULL,
      contact_email varchar(254) NOT NULL,
      total_amount int NOT NULL CHECK (total_amount >= 0),
      status core.booking_status NOT NULL DEFAULT 'pending',
      hold_expires_at timestamptz NOT NULL,
      paid_at timestamptz,
      ticket_sent_at timestamptz,
      checked_in_at timestamptz,
      checked_in_by uuid REFERENCES core.users(id),
      cancelled_at timestamptz,
      cancelled_by uuid REFERENCES core.users(id),
      cancel_reason core.cancel_reason,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (id, showtime_id),
      FOREIGN KEY (showtime_id, cinema_id) REFERENCES core.showtimes(id, cinema_id),
      CHECK (code ~ '^[0-9A-HJKMNP-TV-Z]{10}$'),
      CHECK (hold_expires_at > created_at AND hold_expires_at <= created_at + interval '30 minutes'),
      CHECK (status NOT IN ('paid', 'checked_in') OR paid_at IS NOT NULL),
      CHECK (ticket_sent_at IS NULL OR paid_at IS NOT NULL),
      CHECK ((status = 'checked_in') = (checked_in_at IS NOT NULL)),
      CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL AND cancel_reason IS NOT NULL))
    );
    CREATE INDEX ix_bookings_showtime_status ON core.bookings (showtime_id, status);
    CREATE INDEX ix_bookings_user_created ON core.bookings (user_id, created_at);
    CREATE INDEX ix_bookings_cinema_paid_at ON core.bookings (cinema_id, paid_at);
    CREATE UNIQUE INDEX uq_bookings_active_hold ON core.bookings (user_id, showtime_id) WHERE status = 'pending';
    CREATE INDEX ix_bookings_pending_expiry ON core.bookings (hold_expires_at) WHERE status = 'pending';
    CREATE INDEX ix_bookings_ticket_unsent ON core.bookings (paid_at) WHERE status = 'paid' AND ticket_sent_at IS NULL;

    CREATE TABLE core.booking_seats (
      showtime_id uuid NOT NULL,
      seat_id uuid NOT NULL REFERENCES core.seats(id),
      booking_id uuid NOT NULL,
      price int NOT NULL CHECK (price >= 0),
      PRIMARY KEY (showtime_id, seat_id),
      FOREIGN KEY (booking_id, showtime_id) REFERENCES core.bookings(id, showtime_id) ON DELETE CASCADE
    );
    CREATE INDEX ix_booking_seats_booking_id ON core.booking_seats (booking_id);

    CREATE TABLE core.booking_combos (
      booking_id uuid NOT NULL REFERENCES core.bookings(id),
      combo_id uuid NOT NULL REFERENCES core.combos(id),
      quantity smallint NOT NULL CHECK (quantity >= 1),
      unit_price int NOT NULL CHECK (unit_price >= 0),
      PRIMARY KEY (booking_id, combo_id)
    );
    CREATE INDEX ix_booking_combos_combo_id ON core.booking_combos (combo_id);

    CREATE TABLE core.booking_refunds (
      booking_id uuid PRIMARY KEY REFERENCES core.bookings(id),
      attempt_count int NOT NULL DEFAULT 0,
      next_attempt_at timestamptz NOT NULL DEFAULT now(),
      requested_at timestamptz NOT NULL DEFAULT now(),
      refunded_at timestamptz,
      CHECK (refunded_at IS NULL OR refunded_at >= requested_at)
    );
    CREATE INDEX ix_booking_refunds_due ON core.booking_refunds (next_attempt_at) WHERE refunded_at IS NULL;

    CREATE TABLE core.webhook_events (
      event_id uuid PRIMARY KEY,
      received_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX ix_webhook_events_received_at ON core.webhook_events (received_at);

    CREATE INDEX ix_cinema_details_city ON core.cinema_details (city);
    CREATE INDEX ix_auditoriums_cinema_id ON core.auditoriums (cinema_id);
    CREATE INDEX ix_seats_auditorium_active ON core.seats (auditorium_id) WHERE archived_at IS NULL;
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP INDEX IF EXISTS core.ix_cinema_details_city;
    DROP INDEX IF EXISTS core.ix_auditoriums_cinema_id;
    DROP INDEX IF EXISTS core.ix_seats_auditorium_active;
    DROP TABLE IF EXISTS core.webhook_events;
    DROP TABLE IF EXISTS core.booking_refunds;
    DROP TABLE IF EXISTS core.booking_combos;
    DROP TABLE IF EXISTS core.booking_seats;
    DROP TABLE IF EXISTS core.bookings;
    DROP TABLE IF EXISTS core.seat_holds;
    DROP TABLE IF EXISTS core.showtimes;
    DROP TYPE IF EXISTS core.cancel_reason;
  `);
}
