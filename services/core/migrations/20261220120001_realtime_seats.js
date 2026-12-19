export async function up(knex) {
  await knex.raw(`
    CREATE FUNCTION core.notify_seat_change() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        PERFORM pg_notify('cinema_seat_changes', OLD.showtime_id::text);
      ELSE
        PERFORM pg_notify('cinema_seat_changes', NEW.showtime_id::text);
        IF TG_OP = 'UPDATE' AND OLD.showtime_id IS DISTINCT FROM NEW.showtime_id THEN
          PERFORM pg_notify('cinema_seat_changes', OLD.showtime_id::text);
        END IF;
      END IF;
      RETURN NULL;
    END;
    $$;

    CREATE TRIGGER realtime_seat_holds AFTER INSERT OR UPDATE OR DELETE ON core.seat_holds
      FOR EACH ROW EXECUTE FUNCTION core.notify_seat_change();
    CREATE TRIGGER realtime_booking_seats AFTER INSERT OR UPDATE OR DELETE ON core.booking_seats
      FOR EACH ROW EXECUTE FUNCTION core.notify_seat_change();
    CREATE TRIGGER realtime_booking_status AFTER UPDATE OF status, hold_expires_at ON core.bookings
      FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status OR OLD.hold_expires_at IS DISTINCT FROM NEW.hold_expires_at)
      EXECUTE FUNCTION core.notify_seat_change();

    CREATE FUNCTION core.notify_seat_payment_change() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE slot_id uuid;
    BEGIN
      IF TG_OP = 'UPDATE' AND OLD.status = NEW.status THEN
        RETURN NULL;
      END IF;
      SELECT showtime_id INTO slot_id FROM core.bookings
        WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.booking_id ELSE NEW.booking_id END;
      IF slot_id IS NOT NULL THEN
        PERFORM pg_notify('cinema_seat_changes', slot_id::text);
      END IF;
      RETURN NULL;
    END;
    $$;
    CREATE TRIGGER realtime_booking_payment AFTER INSERT OR UPDATE OF status OR DELETE ON core.booking_payments
      FOR EACH ROW EXECUTE FUNCTION core.notify_seat_payment_change();

    CREATE FUNCTION core.notify_showtime_seat_change() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      PERFORM pg_notify('cinema_seat_changes', (CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END)::text);
      RETURN NULL;
    END;
    $$;
    CREATE TRIGGER realtime_showtime AFTER UPDATE OF status, start_time, auditorium_id, format OR DELETE ON core.showtimes
      FOR EACH ROW EXECUTE FUNCTION core.notify_showtime_seat_change();

    CREATE FUNCTION core.notify_seat_catalog_change() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      PERFORM pg_notify('cinema_seat_changes', '*');
      RETURN NULL;
    END;
    $$;
    CREATE TRIGGER realtime_seat_layout AFTER INSERT OR UPDATE OR DELETE ON core.seats
      FOR EACH STATEMENT EXECUTE FUNCTION core.notify_seat_catalog_change();
    CREATE TRIGGER realtime_seat_price AFTER INSERT OR UPDATE OR DELETE ON core.seat_prices
      FOR EACH STATEMENT EXECUTE FUNCTION core.notify_seat_catalog_change();
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP TRIGGER realtime_seat_holds ON core.seat_holds;
    DROP TRIGGER realtime_booking_seats ON core.booking_seats;
    DROP TRIGGER realtime_booking_status ON core.bookings;
    DROP TRIGGER realtime_booking_payment ON core.booking_payments;
    DROP TRIGGER realtime_showtime ON core.showtimes;
    DROP TRIGGER realtime_seat_layout ON core.seats;
    DROP TRIGGER realtime_seat_price ON core.seat_prices;
    DROP FUNCTION core.notify_seat_change();
    DROP FUNCTION core.notify_seat_payment_change();
    DROP FUNCTION core.notify_showtime_seat_change();
    DROP FUNCTION core.notify_seat_catalog_change();
  `);
}
