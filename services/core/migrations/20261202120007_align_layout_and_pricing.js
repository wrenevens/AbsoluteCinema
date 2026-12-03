export async function up(knex) {
  await knex.raw(`ALTER TABLE core.seats ADD COLUMN archived_at timestamptz;
 ALTER TABLE core.seats DROP CONSTRAINT seats_auditorium_id_row_no_col_no_unique;
 ALTER TABLE core.seats DROP CONSTRAINT ex_seats_no_overlap;
 DROP TRIGGER trg_seats_validate_bounds ON core.seats;
 DROP TRIGGER trg_auditoriums_validate_resize ON core.auditoriums;
 ALTER TABLE core.combos ADD COLUMN archived_at timestamptz;
 ALTER TABLE core.seat_prices ADD COLUMN format core.showtime_format NOT NULL DEFAULT '2D';
 ALTER TABLE core.seat_prices DROP CONSTRAINT seat_prices_pkey;
 ALTER TABLE core.seat_prices ADD PRIMARY KEY(format,seat_type);
 ALTER TABLE core.seat_prices ALTER COLUMN format DROP DEFAULT;
 INSERT INTO core.seat_prices(format,seat_type,price) SELECT f.format, p.seat_type,p.price FROM core.seat_prices p CROSS JOIN (VALUES ('3D'::core.showtime_format),('IMAX'::core.showtime_format)) f(format) WHERE p.format='2D';
 -- Run after creating the updated DBML schema, as a Knex SQL migration.
-- Requires permission to install btree_gist (or a DBA can install it first).

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Half-open intervals: regular/VIP [col, col+1), couple [col, col+2).
-- Audit fix: Added WHERE (archived_at IS NULL) so soft-deleted seats do not block new layouts.
ALTER TABLE core.seats ADD CONSTRAINT ex_seats_no_overlap
EXCLUDE USING gist (
    auditorium_id WITH =,
    row_no WITH =,
    (int8range(col_no::bigint, col_no::bigint +
        CASE WHEN type = 'couple' THEN 2 ELSE 1 END, '[)')) WITH &&
) WHERE (archived_at IS NULL);
CREATE UNIQUE INDEX uq_seats_active_position ON core.seats (auditorium_id, row_no, col_no) WHERE archived_at IS NULL;

CREATE OR REPLACE FUNCTION core.validate_seat_bounds() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    room_width integer;
    room_height integer;
BEGIN
    IF NEW.archived_at IS NOT NULL THEN
        RETURN NEW;
    END IF;

    -- Serialize seat edits with auditorium resizing.
    SELECT width, height INTO room_width, room_height
    FROM core.auditoriums WHERE id = NEW.auditorium_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Auditorium not found' USING ERRCODE = '23503';
    END IF;
    IF NEW.row_no < 1 OR NEW.col_no < 1 OR NEW.row_no > room_height
       OR NEW.col_no::bigint + (CASE WHEN NEW.type = 'couple' THEN 1 ELSE 0 END) > room_width THEN
        RAISE EXCEPTION 'Seat exceeds auditorium boundaries' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_seats_validate_bounds
BEFORE INSERT OR UPDATE OF auditorium_id, row_no, col_no, type, archived_at ON core.seats
FOR EACH ROW EXECUTE FUNCTION core.validate_seat_bounds();

CREATE OR REPLACE FUNCTION core.validate_auditorium_resize() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    -- Audit fix: Only check active (non-archived) seats
    IF EXISTS (
        SELECT 1 FROM core.seats s WHERE s.auditorium_id = NEW.id AND s.archived_at IS NULL
        AND (s.row_no > NEW.height OR s.col_no::bigint +
             (CASE WHEN s.type = 'couple' THEN 1 ELSE 0 END) > NEW.width)
    ) THEN
        RAISE EXCEPTION 'Resize would leave seats outside auditorium' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_auditoriums_validate_resize
BEFORE UPDATE OF width, height ON core.auditoriums
FOR EACH ROW EXECUTE FUNCTION core.validate_auditorium_resize();

-- Validate existing active seats too.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM core.seats s JOIN core.auditoriums a ON a.id = s.auditorium_id
        WHERE s.archived_at IS NULL
        AND (s.row_no < 1 OR s.col_no < 1 OR s.row_no > a.height
        OR s.col_no::bigint + (CASE WHEN s.type = 'couple' THEN 1 ELSE 0 END) > a.width)) THEN
        RAISE EXCEPTION 'Existing active seats exceed auditorium boundaries';
    END IF;
END;
$$;

`);
}
export async function down() {
  throw new Error(
    'Forward-only migration: restoring previous price and archive model would lose data.',
  );
}
