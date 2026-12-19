export async function up(knex) {
  await knex.schema.withSchema('core').alterTable('movie_details', (table) => {
    table.decimal('score', 3, 1);
    table.check('score between 0 and 10', [], 'ck_movie_details_score_range');
  });
}

export async function down(knex) {
  await knex.schema.withSchema('core').alterTable('movie_details', (table) => {
    table.dropChecks('ck_movie_details_score_range');
    table.dropColumn('score');
  });
}
