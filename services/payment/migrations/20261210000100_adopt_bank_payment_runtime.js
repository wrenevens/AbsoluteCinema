import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// Adopt the already-deployed schema without recreating a financial table or row.
// The immutable SQL bundle is executed by Knex only on an empty installation.
export async function up(knex) {
  await knex.raw(
    "select pg_advisory_xact_lock(hashtextextended('absolute-cinema-payment-migrations',0))",
  );
  const body = (
    await readFile(new URL('../sql/001_payment_service.sql', import.meta.url), 'utf8')
  ).replace(/\r\n/g, '\n');
  const checksum = createHash('sha256').update(body).digest('hex');
  const {
    rows: [state],
  } = await knex.raw(
    "select to_regclass('pay_checkout.payment') as payment,to_regclass('pay_ops.schema_migration') as history",
  );
  if (state.payment) {
    if (!state.history)
      throw Error(
        'Existing financial schema has no recognized migration record; refusing to alter it',
      );
    const prior = await knex
      .withSchema('pay_ops')
      .table('schema_migration')
      .where({ version: '001_payment_service.sql' })
      .first();
    if (prior?.checksum !== checksum)
      throw Error('Applied migration changed: 001_payment_service.sql');
    for (const table of [
      'pay_access.idempotency',
      'pay_provider.operation',
      'pay_refunds.refund',
      'pay_delivery.outbox',
      'pay_ops.audit',
      'pay_ops.case_record',
    ]) {
      const {
        rows: [row],
      } = await knex.raw('select to_regclass(?) as present', [table]);
      if (!row.present)
        throw Error('Existing financial schema is incomplete; refusing to alter it');
    }
    return;
  }
  if (state.history)
    throw Error(
      'Legacy migration record exists without financial schema; restore or investigate first',
    );
  await knex.raw(body);
  await knex.raw(
    'create table pay_ops.schema_migration(version text primary key,checksum text not null,applied_at timestamptz not null default clock_timestamp())',
  );
  await knex
    .withSchema('pay_ops')
    .table('schema_migration')
    .insert({ version: '001_payment_service.sql', checksum });
}
export async function down() {
  // Deliberately retain financial schemas and the legacy marker. Rolling back
  // this Knex adoption only removes its Knex history entry; an older binary can
  // still read every payment, idempotency key, lease and outbox event.
}
