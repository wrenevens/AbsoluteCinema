import type { PaymentDatabase, Row } from './models.js';
export interface Snapshot {
  checksum: string;
  payload: string;
}
interface SnapshotData {
  format: number;
  exportedAt: string;
  tables: Record<string, Row[]>;
}
import { createHash } from 'node:crypto';
import { migrate } from './migrate.js';

const tables = [
  'pay_access.client',
  'pay_checkout.payment',
  'pay_access.idempotency',
  'pay_provider.operation',
  'pay_refunds.refund',
  'pay_delivery.outbox',
  'pay_ops.audit',
  'pay_ops.case_record',
];
export async function exportSnapshot(sql: PaymentDatabase): Promise<Snapshot> {
  const data: SnapshotData = { format: 1, exportedAt: new Date().toISOString(), tables: {} };
  await sql.begin('isolation level repeatable read read only', async (tx) => {
    for (const name of tables) data.tables[name] = await tx.unsafe(`select * from ${name}`);
  });
  const payload = JSON.stringify(data);
  return { checksum: createHash('sha256').update(payload).digest('hex'), payload };
}
export async function importSnapshot(sql: PaymentDatabase, snapshot: Snapshot) {
  if (
    typeof snapshot?.payload !== 'string' ||
    createHash('sha256').update(snapshot.payload).digest('hex') !== snapshot.checksum
  )
    throw Error('Backup checksum mismatch');
  const data = JSON.parse(snapshot.payload) as SnapshotData;
  if (
    data.format !== 1 ||
    !data.tables ||
    Object.keys(data.tables).sort().join() !== [...tables].sort().join() ||
    Object.values(data.tables).some((rows) => !Array.isArray(rows))
  )
    throw Error('Unsupported backup format');
  await migrate(sql);
  await sql.begin(async (tx) => {
    await tx.unsafe(
      "select pg_advisory_xact_lock(hashtextextended('absolute-cinema-payment-data-import',0))",
    );
    for (const name of tables.filter((name) => name !== 'pay_access.client')) {
      if (Number((await tx.unsafe(`select count(*) as n from ${name}`))[0].n) !== 0)
        throw Error('Import requires an empty destination database');
    }
    for (const name of tables) {
      for (const original of data.tables[name]) {
        const row = { ...original };
        if (name === 'pay_ops.audit') delete row.id;
        if ('lease_id' in row) {
          row.lease_id = null;
          row.lease_until = null;
        }
        if (name === 'pay_access.client') {
          await tx.unsafe(
            'insert into pay_access.client(id,active) values($1,$2) on conflict(id) do update set active=excluded.active',
            [row.id, row.active],
          );
        } else {
          const columns = Object.keys(row);
          if (!columns.length || columns.some((column) => !/^[a-z_]+$/.test(column)))
            throw Error('Invalid backup column');
          const names = columns.map((column) => `"${column}"`).join(',');
          const values = columns.map((column) => `record."${column}"`).join(',');
          // Postgres casts timestamps, UUIDs and nested JSON through the actual row type.
          await tx.unsafe(
            `insert into ${name}(${names}) select ${values} from jsonb_populate_record(null::${name},$1::text::jsonb) record`,
            [JSON.stringify(row)],
          );
        }
      }
    }
  });
}
