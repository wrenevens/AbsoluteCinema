import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';
import pg from 'pg';
import { baseURL, localCorePort } from './environment';

const root = new URL('../', import.meta.url);
const dbHost = '127.0.0.1';

function start(command: string, args: string[], cwd: URL, env: NodeJS.ProcessEnv) {
  const child = spawn(command, args, { cwd, env, stdio: 'inherit' });
  const finished = new Promise<string | null>((resolve) => {
    child.once('error', (error) => resolve(error.message));
    child.once('close', (code, signal) => resolve(code === 0 ? null : String(signal ?? code)));
  });
  return { child, finished };
}

async function checkPort(port: number) {
  await new Promise<void>((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(port, () => probe.close(() => resolve()));
  });
}

async function waitForService(name: string, port: number, run: ReturnType<typeof start>) {
  const ready = async (signal: AbortSignal) => {
    while (!signal.aborted) {
      const response = await fetch(`http://localhost:${port}/ready`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(500)]),
      }).catch(() => undefined);
      if (response?.ok) return;
      await delay(200, undefined, { signal });
    }
  };
  const timeout = AbortSignal.timeout(30_000);
  const controller = new AbortController();
  try {
    await Promise.race([
      ready(AbortSignal.any([controller.signal, timeout])),
      run.finished.then((failure) => {
        throw new Error(`${name} exited before becoming ready (${failure ?? 'exit 0'}).`);
      }),
    ]);
    if (timeout.aborted) throw timeout.reason;
  } catch (error) {
    if (timeout.aborted)
      throw new Error(`${name} did not become ready on port ${port}.`, { cause: error });
    throw error;
  } finally {
    controller.abort();
  }
}

export default async function setupLocalE2E() {
  const env = {
    ...parse(await readFile(new URL('.env', root))),
    ...process.env,
  };
  const services = [
    { name: 'notification', port: localCorePort + 2 },
    { name: 'payment', port: localCorePort + 1 },
    { name: 'core', port: localCorePort },
  ];
  if (!Number.isInteger(localCorePort) || localCorePort < 1 || localCorePort > 65533) {
    throw new Error('E2E_CORE_PORT must be an integer between 1 and 65533.');
  }
  await Promise.all(services.map(({ port }) => checkPort(port)));

  const id = randomUUID().replaceAll('-', '');
  const coreDatabase = `cinema_e2e_core_${id}`;
  const paymentDatabase = `cinema_e2e_payment_${id}`;
  const frontend = new URL(baseURL).origin;
  const dbPort = Number(env.POSTGRES_PORT ?? '5432');
  const adminConfig = {
    host: dbHost,
    port: dbPort,
    user: env.E2E_POSTGRES_USER ?? 'postgres',
    password: env.POSTGRES_ADMIN_PASSWORD,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
  };
  const admin = new pg.Client({ ...adminConfig, database: 'postgres' });
  const databases: string[] = [];
  const running: ReturnType<typeof start>[] = [];

  const cleanup = async () => {
    try {
      await Promise.all(
        running.map(async ({ child, finished }) => {
          child.kill('SIGTERM');
          const kill = setTimeout(() => child.kill('SIGKILL'), 5_000).unref();
          try {
            await finished;
          } finally {
            clearTimeout(kill);
          }
        }),
      );
      const errors: unknown[] = [];
      for (const database of databases) {
        try {
          await admin.query(
            `DROP DATABASE IF EXISTS ${pg.escapeIdentifier(database)} WITH (FORCE)`,
          );
        } catch (error) {
          errors.push(
            new Error(`Could not remove temporary E2E database ${database}.`, { cause: error }),
          );
        }
      }
      if (errors.length) throw new AggregateError(errors, 'Local E2E database cleanup failed.');
    } finally {
      await admin.end();
    }
  };

  try {
    const { CORE_DB_USER, PAYMENT_DB_USER } = env;
    if (!CORE_DB_USER || !PAYMENT_DB_USER) {
      throw new Error('Set CORE_DB_USER and PAYMENT_DB_USER in .env before running local E2E.');
    }
    await admin.connect();
    for (const [database, owner] of [
      [coreDatabase, CORE_DB_USER],
      [paymentDatabase, PAYMENT_DB_USER],
    ]) {
      const quoted = pg.escapeIdentifier(database);
      await admin.query(`CREATE DATABASE ${quoted} OWNER ${pg.escapeIdentifier(owner)}`);
      databases.push(database);
      await admin.query(`REVOKE ALL ON DATABASE ${quoted} FROM PUBLIC`);
    }

    const coreAdmin = new pg.Client({ ...adminConfig, database: coreDatabase });
    try {
      await coreAdmin.connect();
      await coreAdmin.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
      await coreAdmin.query('CREATE EXTENSION IF NOT EXISTS btree_gist');
    } finally {
      await coreAdmin.end();
    }

    const testEnv = {
      ...env,
      NODE_ENV: 'development',
      LOG_LEVEL: process.env.LOG_LEVEL ?? 'warn',
      CORE_DB_HOST: dbHost,
      CORE_DB_PORT: String(dbPort),
      CORE_DB_NAME: coreDatabase,
      PAYMENT_DB_HOST: dbHost,
      PAYMENT_DB_PORT: String(dbPort),
      PAYMENT_DB_NAME: paymentDatabase,
      CORE_PORT: String(localCorePort),
      PAYMENT_PORT: String(localCorePort + 1),
      NOTIFICATION_PORT: String(localCorePort + 2),
      PAYMENT_MODE: 'simulated',
      PAYMENT_INTERNAL_URL: `http://localhost:${localCorePort + 1}`,
      NOTIFICATION_INTERNAL_URL: `http://localhost:${localCorePort + 2}`,
      CORS_ORIGIN: frontend,
      APP_BASE_URL: frontend,
      EMAIL_PROVIDER: 'smtp',
      NOTIFICATION_LINK_ORIGINS: frontend,
      SMTP_SECURE: 'false',
      SMTP_REQUIRE_TLS: 'false',
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: env.MAILPIT_SMTP_PORT ?? '1025',
      SEED_ADMIN_EMAIL: env.SEED_ADMIN_EMAIL ?? 'admin@cinema.local',
      SEED_ADMIN_PASSWORD: env.SEED_ADMIN_PASSWORD ?? 'Admin@123456',
      SEED_DEMO_PASSWORD: env.SEED_DEMO_PASSWORD ?? 'Demo@123456',
    };
    process.env.SEED_ADMIN_EMAIL = testEnv.SEED_ADMIN_EMAIL;
    process.env.SEED_ADMIN_PASSWORD = testEnv.SEED_ADMIN_PASSWORD;
    process.env.SEED_DEMO_PASSWORD = testEnv.SEED_DEMO_PASSWORD;
    process.env.E2E_MAILPIT_URL ??= `http://localhost:${env.MAILPIT_UI_PORT ?? '8025'}`;

    for (const script of ['db:migrate', 'db:seed:local']) {
      const npmArgs = ['run', script, '-w', 'services/core'];
      // npm.cmd cannot be spawned directly without a shell on Windows.
      const { finished } = process.env.npm_execpath
        ? start(process.execPath, [process.env.npm_execpath, ...npmArgs], root, testEnv)
        : start('npm', npmArgs, root, testEnv);
      const failure = await finished;
      if (failure) throw new Error(`Core ${script} failed (${failure}).`);
    }

    await Promise.all(
      services.map(async ({ name, port }) => {
        const cwd = new URL(`services/${name}/`, root);
        const entry = fileURLToPath(new URL('src/server.ts', cwd));
        const run = start(process.execPath, ['--import', 'tsx', entry], cwd, testEnv);
        running.push(run);
        await waitForService(name, port, run);
      }),
    );
  } catch (error) {
    try {
      await cleanup();
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], 'Local E2E setup and cleanup failed.', {
        cause: cleanupError,
      });
    }
    throw error;
  }

  return cleanup;
}
