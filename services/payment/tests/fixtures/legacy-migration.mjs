import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

export async function migrate(sql, folder = new URL('../../sql/', import.meta.url)) {
  return sql.begin(async (transaction) => {
    await transaction.unsafe(
      "select pg_advisory_xact_lock(hashtextextended('absolute-cinema-payment-migrations',0))",
    );
    await transaction.unsafe(
      'create schema if not exists pay_ops; revoke all on schema pay_ops from public; create table if not exists pay_ops.schema_migration(version text primary key,checksum text not null,applied_at timestamptz not null default clock_timestamp())',
    );
    const applied = [];
    for (const name of (await readdir(folder))
      .filter((name) => /^\d+_[a-z0-9_]+\.sql$/.test(name))
      .sort()) {
      const body = (await readFile(new URL(name, folder), 'utf8')).replace(/\r\n/g, '\n'),
        checksum = createHash('sha256').update(body).digest('hex');
      const prior = await transaction.unsafe(
        'select checksum from pay_ops.schema_migration where version=$1',
        [name],
      );
      if (prior.length) {
        if (prior[0].checksum !== checksum) throw Error(`Applied migration changed: ${name}`);
        continue;
      }
      await transaction.unsafe(body);
      await transaction.unsafe(
        'insert into pay_ops.schema_migration(version,checksum) values($1,$2)',
        [name, checksum],
      );
      applied.push(name);
    }
    return applied;
  });
}
