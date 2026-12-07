export async function up(knex) {
  await knex.raw(`
    ALTER TABLE core.bookings
      ADD COLUMN contact_phone varchar(15),
      ADD CONSTRAINT ck_bookings_contact_phone CHECK (contact_phone ~ '^[0-9]{9,15}$');
  `);
}

export async function down(knex) {
  await knex.schema.withSchema('core').alterTable('bookings', (table) => {
    table.dropColumn('contact_phone');
  });
}
