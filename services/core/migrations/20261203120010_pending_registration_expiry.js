// Pending registrations reserve an email for exactly 15 minutes from creation.
export async function up(knex) {
  await knex.raw(`
    ALTER TABLE auth.accounts ADD COLUMN verification_expires_at timestamptz;
    UPDATE auth.accounts a
    SET verification_expires_at = u.created_at + interval '15 minutes'
    FROM core.users u
    WHERE u.id = a.user_id AND a.email_verified_at IS NULL;
    ALTER TABLE auth.accounts ADD CONSTRAINT ck_accounts_verification_expiry
      CHECK ((email_verified_at IS NULL) = (verification_expires_at IS NOT NULL));
    CREATE INDEX ix_accounts_pending_expiry ON auth.accounts(verification_expires_at)
      WHERE email_verified_at IS NULL;
    UPDATE auth.one_time_tokens t
    SET expires_at = LEAST(t.expires_at, a.verification_expires_at)
    FROM auth.accounts a
    WHERE t.user_id = a.user_id AND t.purpose = 'email_verification'
      AND t.used_at IS NULL AND a.verification_expires_at IS NOT NULL;
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP INDEX auth.ix_accounts_pending_expiry;
    ALTER TABLE auth.accounts DROP CONSTRAINT ck_accounts_verification_expiry;
    ALTER TABLE auth.accounts DROP COLUMN verification_expires_at;
  `);
  // Previously shortened tokens and deleted pending accounts cannot be restored.
}
