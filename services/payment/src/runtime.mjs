import { APBank } from './bank.mjs';
import { PaymentStore } from './store.mjs';
import { createWorker } from './worker.mjs';
import { createHandler } from './api.mjs';
import { createScheduler } from './scheduler.mjs';
import { migrate } from './migrate.mjs';

export async function createRuntime({
  sql,
  config,
  onError = () => {},
  bankFetcher = fetch,
  webhookFetcher = fetch,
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
  return {
    store,
    worker,
    scheduler,
    handler: createHandler({ store, bank, worker, jwks: config.jwks }),
    ready: () => sql.unsafe('select 1'),
  };
}
