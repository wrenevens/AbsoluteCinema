import { APBank } from './bank.js';
import { PaymentStore } from './store.js';
import { createWorker } from './worker.js';
import { createScheduler } from './scheduler.js';
import { migrate } from './migrate.js';
import type { PaymentDatabase } from './models.js';
import type { PaymentConfig } from './settings.js';
import { createApp } from './app.js';
import pino from 'pino';
export async function createRuntime({
  sql,
  config,
  onError = () => {},
  bankFetcher = fetch,
  webhookFetcher = fetch,
}: {
  sql: PaymentDatabase;
  config: PaymentConfig;
  onError?: (fields: { code: string }) => void;
  bankFetcher?: typeof fetch;
  webhookFetcher?: typeof fetch;
}) {
  await migrate(sql);
  const store = new PaymentStore(sql, sql);
  const bank = new APBank({
    url: config.bankUrl,
    publishableKey: config.bankPublicKey,
    bankKey: config.bankKey,
    appUrl: config.bankAppUrl,
    fetcher: bankFetcher,
  });
  const worker = createWorker({
    store,
    bank,
    webhooks: { 'absolute-cinema-core': { url: config.webhookUrl, secret: config.webhookSecret } },
    deliveryEnabled: config.webhookDeliveryEnabled,
    fetcher: webhookFetcher,
  });
  const scheduler = createScheduler(() => worker.run(), {
    interval: config.interval,
    onError: () => onError({ code: 'WORKER_PASS_FAILED' }),
  });
  const ready = () => sql.unsafe('select 1');
  return {
    store,
    bank,
    worker,
    scheduler,
    ready,
    app: createApp({
      routes: { store, bank, worker, jwks: config.jwks },
      ready,
      scheduler,
      workerSecret: config.workerSecret,
      simulation:
        config.legacyRefunds && sql.knex
          ? { db: sql.knex, serviceKey: config.serviceKey, refundOnly: true }
          : undefined,
      corsOrigins: config.corsOrigins,
      rateLimitMax: config.rateLimit,
      logger: pino({ name: 'payment-service', level: config.logLevel }),
    }),
  };
}
