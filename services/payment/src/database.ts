import knex, { type Knex } from 'knex';
import type { PaymentDatabase, Row } from './models.js';
export interface DatabaseConfig {
  databaseUrl: string;
  sslMode: 'require' | 'verify-full' | 'disable';
}
export function databaseAdapter(db: Knex): PaymentDatabase {
  return {
    knex: db,
    async unsafe<T = Row>(text: string, args: unknown[] = []): Promise<T[]> {
      const bindings: Knex.RawBinding[] = [];
      const query = args.length
        ? text.replace(/\$(\d+)\b/g, (_match, index: string) => {
            bindings.push(args[Number(index) - 1] as Knex.RawBinding);
            return '?';
          })
        : text;
      const result = await db.raw(query, bindings);
      if (Array.isArray(result)) return result.at(-1)?.rows ?? [];
      return result.rows ?? [];
    },
    async begin<T>(
      optionsOrCallback: string | ((tx: PaymentDatabase) => Promise<T>),
      callback?: (tx: PaymentDatabase) => Promise<T>,
    ): Promise<T> {
      return db.transaction(async (tx) => {
        if (typeof optionsOrCallback === 'string') {
          if (optionsOrCallback !== 'isolation level repeatable read read only')
            throw Error('Unsupported transaction options');
          await tx.raw('set transaction isolation level repeatable read read only');
        }
        const run = typeof optionsOrCallback === 'function' ? optionsOrCallback : callback!;
        return run(databaseAdapter(tx));
      });
    },
  };
}
export function connectDatabase(config: DatabaseConfig) {
  const db = knex({
    client: 'pg',
    connection: {
      connectionString: config.databaseUrl,
      ssl:
        config.sslMode === 'disable'
          ? false
          : { rejectUnauthorized: config.sslMode === 'verify-full' },
      application_name: 'absolute-cinema-payment',
      statement_timeout: 10000,
      connectionTimeoutMillis: 8000,
    },
    pool: { min: 0, max: 5, idleTimeoutMillis: 20000 },
    acquireConnectionTimeout: 10000,
  });
  return Object.assign(databaseAdapter(db), { knex: db, end: () => db.destroy() });
}
