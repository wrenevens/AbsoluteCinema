import { config as dotenv } from 'dotenv';
import type { Server } from 'node:http';
import pino from 'pino';
import { settings } from './settings.js';
import { connectDatabase } from './database.js';
import { createRuntime } from './runtime.js';
import { createApp } from './app.js';
import { migrate } from './migrate.js';
import type { Scheduler } from './models.js';
dotenv({ path: new URL('../../../.env', import.meta.url), quiet: true });
dotenv({ quiet: true });
const logger = pino({ name: 'payment-service', level: process.env.LOG_LEVEL ?? 'info' });
let server: Server | undefined,
  scheduler: Scheduler | undefined,
  database: ReturnType<typeof connectDatabase> | undefined,
  stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  const watchdog = setTimeout(() => process.exit(1), 25000);
  watchdog.unref();
  if (server) {
    server.closeIdleConnections();
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  }
  await scheduler?.stop();
  await database?.end();
  clearTimeout(watchdog);
  logger.info('Payment stopped');
}
try {
  let app, port: number;
  const mode =
    process.env.PAYMENT_MODE ?? (process.env.NODE_ENV === 'production' ? 'ap-bank' : 'simulated');
  if (mode === 'simulated') {
    const { config } = await import('./config.js');
    if (config.env === 'production') throw Error('Local simulation is disabled in production');
    const url = `postgresql://${encodeURIComponent(config.db.user)}:${encodeURIComponent(config.db.password)}@${config.db.host}:${config.db.port}/${config.db.database}`;
    database = connectDatabase({ databaseUrl: url, sslMode: 'disable' });
    await migrate(database);
    app = createApp({
      ready: () => database!.unsafe('select 1'),
      simulation: { db: database.knex, serviceKey: config.serviceKey },
      corsOrigins: config.corsOrigin.split(','),
      logger,
    });
    port = config.port;
  } else {
    const config = settings();
    database = connectDatabase(config);
    const runtime = await createRuntime({
      sql: database,
      config,
      onError: (fields) => logger.error(fields, 'Worker pass failed'),
    });
    scheduler = runtime.scheduler;
    app = runtime.app;
    port = config.port;
  }
  server = await new Promise<Server>((resolve, reject) => {
    const listening = app.listen(port, '0.0.0.0', () => resolve(listening));
    listening.once('error', reject);
  });
  scheduler?.start();
  logger.info({ port, runtime: 'typescript-express-knex' }, 'Payment started');
  process.on('SIGTERM', () => void stop());
  process.on('SIGINT', () => void stop());
} catch (error) {
  const message =
    error instanceof Error &&
    /^(Invalid Payment configuration:|Missing |PAY_|DATABASE_|Payment requires|Applied migration changed|Existing financial)/.test(
      error.message,
    )
      ? error.message
      : 'Startup or migration failed';
  logger.error({ reason: message }, 'Payment start failed');
  await database?.end();
  process.exitCode = 1;
}
