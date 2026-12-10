import { config as dotenv } from 'dotenv';
import { settings } from './settings.mjs';
import { connectDatabase } from './database.mjs';
import { createRuntime } from './runtime.mjs';
import { createHttpServer } from './http.mjs';

dotenv({ path: new URL('../../../.env', import.meta.url), quiet: true });
dotenv({ quiet: true });
const log = (event, fields = {}) => console.log(JSON.stringify({ event, ...fields }));
let sql,
  server,
  runtime,
  stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  const watchdog = setTimeout(() => process.exit(1), 25000);
  watchdog.unref();
  if (server) {
    server.closeIdleConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  await runtime?.scheduler.stop();
  if (sql) await sql.end({ timeout: 5 });
  clearTimeout(watchdog);
  log('payment.stopped');
}
try {
  const config = settings();
  sql = connectDatabase(config);
  runtime = await createRuntime({ sql, config, onError: (fields) => log('payment.error', fields) });
  server = createHttpServer({
    ...runtime,
    workerSecret: config.workerSecret,
    onError: (fields) => log('payment.error', fields),
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, '0.0.0.0', resolve);
  });
  runtime.scheduler.start();
  log('payment.started', { port: config.port, platform: 'standalone-node' });
  process.on('SIGTERM', () => void stop());
  process.on('SIGINT', () => void stop());
} catch (error) {
  // Configuration diagnostics name the missing field; database URLs and tokens are never logged.
  const safe = /^(Missing |Invalid PORT|PAY_|DATABASE_|Payment requires)/.test(error.message)
    ? error.message
    : 'Startup or migration failed';
  log('payment.start_failed', { reason: safe });
  if (sql) await sql.end({ timeout: 2 }).catch(() => {});
  process.exitCode = 1;
}
