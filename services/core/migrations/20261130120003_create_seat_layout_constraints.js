// PostgreSQL-only rules from docs/database/core_layout_constraints.sql.
// Enforces grid bounds, couple-seat overlap (btree_gist) and safe resizing.

export async function up(knex) {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public');

  await knex.raw(`
    ALTER TABLE core.seats ADD CONSTRAINT ex_seats_no_overlap
    EXCLUDE USING gist (
      auditorium_id WITH =,
      row_no WITH =,
      (int8range(col_no::bigint, col_no::bigint +
          CASE WHEN type = 'couple' THEN 2 ELSE 1 END, '[)')) WITH &&
    )
  `);

  await knex.raw(`
    CREATE FUNCTION core.validate_seat_bounds() RETURNS trigger
    LANGUAGE plpgsql AS $$
    DECLARE
        room_width integer;
        room_height integer;
    BEGIN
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
    $$
  `);
  await knex.raw(`
    CREATE TRIGGER trg_seats_validate_bounds
    BEFORE INSERT OR UPDATE OF auditorium_id, row_no, col_no, type ON core.seats
    FOR EACH ROW EXECUTE FUNCTION core.validate_seat_bounds()
  `);

  await knex.raw(`
    CREATE FUNCTION core.validate_auditorium_resize() RETURNS trigger
    LANGUAGE plpgsql AS $$
    BEGIN
        IF EXISTS (
            SELECT 1 FROM core.seats s WHERE s.auditorium_id = NEW.id
            AND (s.row_no > NEW.height OR s.col_no::bigint +
                 (CASE WHEN s.type = 'couple' THEN 1 ELSE 0 END) > NEW.width)
        ) THEN
            RAISE EXCEPTION 'Resize would leave seats outside auditorium' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
    END;
    $$
  `);
  await knex.raw(`
    CREATE TRIGGER trg_auditoriums_validate_resize
    BEFORE UPDATE OF width, height ON core.auditoriums
    FOR EACH ROW EXECUTE FUNCTION core.validate_auditorium_resize()
  `);

  await knex.raw(`
    DO $$
    BEGIN
        IF EXISTS (SELECT 1 FROM core.seats s JOIN core.auditoriums a ON a.id = s.auditorium_id
            WHERE s.row_no < 1 OR s.col_no < 1 OR s.row_no > a.height
            OR s.col_no::bigint + (CASE WHEN s.type = 'couple' THEN 1 ELSE 0 END) > a.width) THEN
            RAISE EXCEPTION 'Existing seats exceed auditorium boundaries';
        END IF;
    END;
    $$
  `);
}

export async function down(knex) {
  await knex.raw('DROP TRIGGER IF EXISTS trg_auditoriums_validate_resize ON core.auditoriums');
  await knex.raw('DROP TRIGGER IF EXISTS trg_seats_validate_bounds ON core.seats');
  await knex.raw('DROP FUNCTION IF EXISTS core.validate_auditorium_resize()');
  await knex.raw('DROP FUNCTION IF EXISTS core.validate_seat_bounds()');
  await knex.raw('ALTER TABLE core.seats DROP CONSTRAINT IF EXISTS ex_seats_no_overlap');
}
