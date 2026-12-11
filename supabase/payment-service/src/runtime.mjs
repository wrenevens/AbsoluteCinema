import { APBank } from './bank.mjs';
import { PaymentStore } from './store.mjs';
import { createWorker } from './worker.mjs';
import { createHandler } from './api.mjs';

export async function runtime({ postgres, env, mode }) {
  const required = (name) => {
    const value = env(name);
    if (!value) throw Error(`Missing ${name}`);
    return value;
  };
  const options = {
    max: 1,
    prepare: false,
    ssl: env('PAY_DB_SSL') === 'false' ? false : 'require',
    connect_timeout: 5,
    idle_timeout: 10,
  };
  const apiSql = postgres(required('PAY_API_DATABASE_URL'), options);
  const workerSql = postgres(required('PAY_WORKER_DATABASE_URL'), options);
  const store = new PaymentStore(apiSql, workerSql);
  const credential = env('PAY_BANK_KEY') || (await store.worker('bank_key'))?.key;
  if (!credential) throw Error('AP Bank merchant integration is not configured');
  const bank = new APBank({
    url: required('PAY_BANK_URL'),
    publishableKey: required('PAY_BANK_PUBLISHABLE_KEY'),
    bankKey: credential,
    appUrl: required('PAY_BANK_APP_URL'),
  });
  const webhookUrl = env('PAY_CORE_WEBHOOK_URL'),
    secret = env('PAY_CORE_WEBHOOK_SECRET');
  if (webhookUrl && !webhookUrl.startsWith('https://') && env('PAY_LOCAL') !== 'true')
    throw Error('Webhook HTTPS is required');
  const worker = createWorker({
    store,
    bank,
    webhooks: { 'absolute-cinema-core': { url: webhookUrl, secret } },
  });
  const jwks = JSON.parse(required('PAY_CORE_JWKS'));
  return createHandler({
    store,
    bank,
    worker,
    jwks,
    workerSecret: required('PAY_WORKER_SECRET'),
    mode,
  });
}
