// Authentication and authorization tables. Provisional: auth is marked
// "NEED MINOR FIXES" in the module status list; schema changes need a NEW
// migration once the fixes are agreed.

export async function up(knex) {
  await knex.schema.withSchema('auth').createTable('accounts', (table) => {
    table.uuid('user_id').primary().references('id').inTable('core.users').onDelete('CASCADE');
    table.string('email', 254).notNullable();
    table.text('password_hash').notNullable();
    table.timestamp('email_verified_at', { useTz: true });
    table.timestamp('locked_at', { useTz: true });
    table.unique(['email'], { indexName: 'uq_accounts_email' });
  });

  await knex.schema.withSchema('auth').createTable('user_roles', (table) => {
    table.uuid('user_id').primary().references('id').inTable('core.users').onDelete('CASCADE');
    table.specificType('role', 'auth.role').notNullable();
    table.uuid('cinema_id').references('id').inTable('core.cinemas');
  });
  await knex.raw(`
    ALTER TABLE auth.user_roles ADD CONSTRAINT ck_user_roles_cinema_scope
    CHECK ((role IN ('staff', 'manager')) = (cinema_id IS NOT NULL))
  `);

  await knex.schema.withSchema('auth').createTable('refresh_tokens', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('user_id')
      .notNullable()
      .references('user_id')
      .inTable('auth.accounts')
      .onDelete('CASCADE');
    table.uuid('family_id').notNullable();
    table.specificType('token_hash', 'char(64)').notNullable();
    table.timestamp('expires_at', { useTz: true }).notNullable();
    table.timestamp('used_at', { useTz: true });
    table.timestamp('revoked_at', { useTz: true });
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.unique(['token_hash'], { indexName: 'uq_refresh_tokens_token_hash' });
    table.index(['user_id'], 'ix_refresh_tokens_user_id');
    table.index(['family_id'], 'ix_refresh_tokens_family_id');
  });

  await knex.schema.withSchema('auth').createTable('one_time_tokens', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('user_id')
      .notNullable()
      .references('user_id')
      .inTable('auth.accounts')
      .onDelete('CASCADE');
    table.specificType('purpose', 'auth.one_time_token_purpose').notNullable();
    table.specificType('token_hash', 'char(64)').notNullable();
    table.timestamp('expires_at', { useTz: true }).notNullable();
    table.timestamp('used_at', { useTz: true });
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.unique(['token_hash'], { indexName: 'uq_one_time_tokens_token_hash' });
    table.index(['user_id', 'purpose'], 'ix_one_time_tokens_user_purpose');
  });
}

export async function down(knex) {
  await knex.schema.withSchema('auth').dropTableIfExists('one_time_tokens');
  await knex.schema.withSchema('auth').dropTableIfExists('refresh_tokens');
  await knex.schema.withSchema('auth').dropTableIfExists('user_roles');
  await knex.schema.withSchema('auth').dropTableIfExists('accounts');
}
