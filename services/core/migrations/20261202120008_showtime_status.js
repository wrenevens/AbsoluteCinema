export const config = { transaction: false };
export async function up(knex) {
  await knex.raw(
    "ALTER TYPE core.showtime_status ADD VALUE IF NOT EXISTS 'draft' BEFORE 'scheduled'",
  );
  await knex.raw("ALTER TYPE core.showtime_status ADD VALUE IF NOT EXISTS 'cancelled'");
}
export async function down() {
  throw new Error('Forward-only enum change');
}
