export async function up(knex) {
  await knex.raw(`
    CREATE TABLE core.notification_outbox (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_key text NOT NULL UNIQUE,
      type text NOT NULL CHECK(type IN ('email_verification','password_reset','payment_requested','ticket_issued','payment_expired','booking_cancelled','refund_requested','refund_completed','refund_attention')),
      recipient text NOT NULL, subject_id uuid, auth_token_hash char(64), payload jsonb NOT NULL,
      status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','retrying','sent','failed','expired','cancelled')),
      expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      accepted_at timestamptz, attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
      next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(), lease_id uuid, lease_until timestamptz,
      last_error text
    );
    CREATE INDEX ix_notification_due ON core.notification_outbox(next_attempt_at,created_at) WHERE status IN ('queued','retrying');
    CREATE FUNCTION core.queue_booking_notification(kind text,bid uuid,refund_amount integer DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
    DECLARE payload jsonb; target text; deadline timestamptz;
    BEGIN
      SELECT b.contact_email,
        CASE WHEN kind='payment_requested' THEN b.hold_expires_at
             WHEN kind='ticket_issued' THEN st.end_time ELSE clock_timestamp()+interval '2 days' END,
        jsonb_build_object('bookingId',b.id,'bookingCode',b.code,'movieTitle',m.title,
          'cinemaName',c.name,'auditoriumName',a.name,
          'startsAt',to_char(st.start_time AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          'endsAt',to_char(st.end_time AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          'amount',COALESCE(refund_amount,b.total_amount),'currency','VND',
          'seats',COALESCE((SELECT jsonb_agg(jsonb_build_object('rowNo',s.row_no,'colNo',s.col_no) ORDER BY s.row_no,s.col_no)
            FROM core.booking_seats bs JOIN core.seats s ON s.id=bs.seat_id WHERE bs.booking_id=b.id),'[]'::jsonb))
          || CASE WHEN kind='ticket_issued' THEN jsonb_build_object('qrToken',b.qr_token) ELSE '{}'::jsonb END
          || CASE WHEN kind='payment_requested' THEN jsonb_build_object('bankUrl',(SELECT response->'qr'->>'bankUrl' FROM core.booking_payments WHERE booking_id=b.id)) ELSE '{}'::jsonb END
      INTO target,deadline,payload FROM core.bookings b
      JOIN core.showtimes st ON st.id=b.showtime_id JOIN core.movies m ON m.id=st.movie_id
      JOIN core.cinemas c ON c.id=st.cinema_id JOIN core.auditoriums a ON a.id=st.auditorium_id WHERE b.id=bid;
      IF target IS NULL OR deadline<=clock_timestamp() THEN RETURN; END IF;
      INSERT INTO core.notification_outbox(event_key,type,recipient,subject_id,payload,expires_at)
      VALUES(kind||':'||bid::text,kind,target,bid,payload,deadline) ON CONFLICT(event_key) DO NOTHING;
    END; $$;
    CREATE FUNCTION core.notification_booking_changed() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.status IN ('paid','checked_in') AND OLD.status NOT IN ('paid','checked_in') THEN
        PERFORM core.queue_booking_notification('ticket_issued',NEW.id);
      ELSIF NEW.status='cancelled' AND OLD.status<>'cancelled' THEN
        PERFORM core.queue_booking_notification('booking_cancelled',NEW.id);
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER notification_booking_changed AFTER UPDATE ON core.bookings FOR EACH ROW EXECUTE FUNCTION core.notification_booking_changed();
    CREATE FUNCTION core.notification_payment_changed() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.status='pending' AND NEW.response->'bank'->>'status'='open' AND NEW.response->'qr'->>'bankUrl' IS NOT NULL AND NOT NEW.cancel_requested THEN
        PERFORM core.queue_booking_notification('payment_requested',NEW.booking_id);
      ELSIF NEW.status='expired' THEN
        PERFORM core.queue_booking_notification('payment_expired',NEW.booking_id);
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER notification_payment_changed AFTER INSERT OR UPDATE ON core.booking_payments FOR EACH ROW EXECUTE FUNCTION core.notification_payment_changed();
    CREATE FUNCTION core.notification_refund_changed() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.amount>0 THEN
        IF TG_OP='INSERT' OR OLD.amount IS NULL THEN
          PERFORM core.queue_booking_notification('refund_requested',NEW.booking_id,NEW.amount);
        END IF;
        IF NEW.refunded_at IS NOT NULL THEN
          PERFORM core.queue_booking_notification('refund_completed',NEW.booking_id,NEW.amount);
        ELSIF NEW.attempt_count>=8 AND EXISTS(SELECT 1 FROM core.bookings WHERE id=NEW.booking_id AND paid_at<clock_timestamp()-interval '1 hour') THEN
          PERFORM core.queue_booking_notification('refund_attention',NEW.booking_id,NEW.amount);
        END IF;
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER notification_refund_changed AFTER INSERT OR UPDATE ON core.booking_refunds FOR EACH ROW EXECUTE FUNCTION core.notification_refund_changed();
    -- Preserve the previous unsent-ticket backlog without re-sending sent tickets.
    SELECT core.queue_booking_notification('ticket_issued',id) FROM core.bookings WHERE status IN ('paid','checked_in') AND ticket_sent_at IS NULL;
  `);
}
export async function down(knex) {
  await knex.raw(`
    DROP TRIGGER notification_refund_changed ON core.booking_refunds;
    DROP TRIGGER notification_payment_changed ON core.booking_payments;
    DROP TRIGGER notification_booking_changed ON core.bookings;
    DROP FUNCTION core.notification_refund_changed(); DROP FUNCTION core.notification_payment_changed();
    DROP FUNCTION core.notification_booking_changed(); DROP FUNCTION core.queue_booking_notification(text,uuid,integer);
    DROP TABLE core.notification_outbox;
  `);
}
