import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createScheduler } from '../src/scheduler.mjs';
import { createHttpServer } from '../src/http.mjs';
import { settings } from '../src/settings.mjs';
import { migrate } from '../src/migrate.mjs';
import { databaseAdapter } from './fixtures/payment-db.mjs';
import { PGlite } from '@electric-sql/pglite';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { exportSnapshot, importSnapshot } from '../src/snapshots.mjs';
import { randomUUID } from 'node:crypto';
import { createRuntime } from '../src/runtime.mjs';
import { postgresWire } from './fixtures/postgres-wire.mjs';
import { PaymentStore } from '../src/store.mjs';

test('production PostgreSQL driver preserves JSON objects through dispatch, workers and snapshot import', async () => {
  const source = await PGlite.create(),
    destination = await PGlite.create();
  const origin = await postgresWire(source),
    target = await postgresWire(destination);
  try {
    await migrate(origin.sql);
    const store = new PaymentStore(origin.sql, origin.sql);
    const input = {
      bookingId: randomUUID(),
      amount: 15000,
      currency: 'VND',
      description: 'Actual driver JSON round trip',
      expiresAt: new Date(Date.now() + 240000).toISOString(),
      key: randomUUID(),
    };
    const payment = await store.dispatch('absolute-cinema-core', 'create', input);
    assert.equal(payment.amount, input.amount);
    const claimed = await store.worker('claim_payments', { id: payment.id });
    assert.equal(claimed.length, 1);
    assert.equal(claimed[0].id, payment.id);
    const backup = await exportSnapshot(origin.sql);
    await importSnapshot(target.sql, backup);
    const restored = await new PaymentStore(target.sql, target.sql).dispatch(
      'absolute-cinema-core',
      'get',
      { id: payment.id },
    );
    assert.equal(restored.bookingId, input.bookingId);
    assert.equal(restored.amount, input.amount);
    assert.equal(
      (
        await target.sql.unsafe('select description from pay_checkout.payment where id=$1', [
          payment.id,
        ])
      )[0].description,
      input.description,
    );
  } finally {
    await origin.close();
    await target.close();
    await source.close();
    await destination.close();
  }
});

test('deployment before Core preserves unclaimed events and delivers them after enabling the callback', async () => {
  const db = await PGlite.create(),
    sql = databaseAdapter(db);
  let deliveries = [];
  const config = {
    bankUrl: 'https://bank.example.com',
    bankPublicKey: 'public',
    bankKey: '00000000-0000-4000-8000-000000000001.' + 'a'.repeat(64),
    bankAppUrl: 'https://bank.vercel.app',
    interval: 5000,
    jwks: { keys: [] },
    webhookSecret: 's'.repeat(32),
    webhookDeliveryEnabled: false,
  };
  try {
    const paused = await createRuntime({
      sql,
      config,
      webhookFetcher: async () => {
        throw Error('Delivery must not be attempted before Core is hosted');
      },
    });
    const eventId = randomUUID();
    await db.query(
      "insert into pay_delivery.outbox(id,client_id,aggregate_id,type,payload) values($1,'absolute-cinema-core',$2,'payment.succeeded','{}')",
      [eventId, randomUUID()],
    );
    assert.deepEqual(await paused.worker.run(), { payments: 0, refunds: 0, events: 0 });
    const queued = (await db.query('select * from pay_delivery.outbox where id=$1', [eventId]))
      .rows[0];
    assert.equal(queued.attempts, 0);
    assert.equal(queued.lease_id, null);
    assert.equal(queued.delivered_at, null);
    const resumed = await createRuntime({
      sql,
      config: {
        ...config,
        webhookDeliveryEnabled: true,
        webhookUrl: 'https://core.example.com/events',
      },
      webhookFetcher: async (url, init) => {
        deliveries.push({ url, event: JSON.parse(init.body), headers: init.headers });
        return new Response(null, { status: 204 });
      },
    });
    assert.equal(await resumed.worker.events(), 1);
    assert.equal(await resumed.worker.events(), 0);
    assert.equal(deliveries.length, 1);
    assert.equal(deliveries[0].event.eventId, eventId);
    assert.match(deliveries[0].headers['X-Webhook-Signature'], /^v1=[0-9a-f]{64}$/);
    assert.notEqual(
      (await db.query('select delivered_at from pay_delivery.outbox where id=$1', [eventId]))
        .rows[0].delivered_at,
      null,
    );
  } finally {
    await db.close();
  }
});

test('portable migrations apply once on a database with no Supabase roles or extensions', async () => {
  const db = await PGlite.create(),
    sql = databaseAdapter(db);
  try {
    assert.equal((await migrate(sql)).length, 1);
    assert.deepEqual(await migrate(sql), []);
    assert.deepEqual(
      (
        await db.query(
          "select rolname from pg_roles where rolname in ('anon','authenticated','pay_owner')",
        )
      ).rows,
      [],
    );
    assert.equal(
      (await db.query('select count(*) as n from pay_ops.schema_migration')).rows[0].n,
      1,
    );
  } finally {
    await db.close();
  }
});
test('migrations need only an ordinary database owner and reject changes to applied versions', async () => {
  const db = await PGlite.create();
  const folder = await mkdtemp(join(tmpdir(), 'payment-migration-'));
  try {
    const database = (await db.query('select current_database() as name')).rows[0].name;
    await db.exec(
      `create role payment_database_owner nologin nosuperuser nocreaterole; grant create on database "${database}" to payment_database_owner; set role payment_database_owner;`,
    );
    const sql = databaseAdapter(db);
    await migrate(sql);
    assert.deepEqual(await migrate(sql), []);
    await writeFile(join(folder, '001_payment_service.sql'), 'select 1;');
    await assert.rejects(migrate(sql, pathToFileURL(folder + '/')), /Applied migration changed/);
  } finally {
    await db.close();
    await rm(folder, { recursive: true, force: true });
  }
});
test('worker scheduler never overlaps, retries failures, and shuts down without new timers', async () => {
  let release,
    passes = 0,
    errors = 0,
    scheduled = [];
  const scheduler = createScheduler(
    async () => {
      passes++;
      await new Promise((resolve) => {
        release = resolve;
      });
      throw Error('retry');
    },
    {
      setTimer: (fn) => {
        scheduled.push(fn);
        return 1;
      },
      clearTimer: () => {},
      onError: () => {
        errors++;
      },
    },
  );
  const first = scheduler.tick();
  await Promise.resolve();
  const second = scheduler.tick();
  await Promise.resolve();
  assert.equal(passes, 1);
  release();
  await Promise.all([first, second]);
  assert.equal(errors, 1);
  assert.equal(scheduled.length, 1);
  await scheduler.stop();
  await scheduled[0]();
  assert.equal(passes, 1);
});
test('Render HTTP adapter binds correctly, checks readiness, limits bodies and protects job triggers', async () => {
  let ticks = 0,
    ready = true;
  const secret = 'worker-secret-at-least-thirty-two-characters';
  const server = createHttpServer({
    handler: async (request) =>
      Response.json({ success: true, data: { path: new URL(request.url).pathname }, meta: null }),
    ready: async () => {
      if (!ready) throw Error('db');
    },
    scheduler: {
      tick: async () => {
        ticks++;
      },
    },
    workerSecret: secret,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(url + '/health')).status, 200);
    assert.equal((await fetch(url + '/ready')).status, 200);
    ready = false;
    assert.equal((await fetch(url + '/ready')).status, 503);
    assert.equal(
      (await fetch(url + '/api/v1/payments', { method: 'POST', body: 'x'.repeat(20000) })).status,
      413,
    );
    assert.equal((await fetch(url + '/api/v1/internal/jobs/run', { method: 'POST' })).status, 401);
    assert.equal(
      (
        await fetch(url + '/api/v1/internal/jobs/run', {
          method: 'POST',
          headers: { 'X-Worker-Key': secret },
        })
      ).status,
      202,
    );
    assert.equal(ticks, 1);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
test('configuration rejects bank database reuse, private signing keys and missing deployment secrets', () => {
  const valid = {
    DATABASE_URL: 'postgresql://payment:password@render-internal/database',
    PAY_BANK_URL: 'https://bank.supabase.co',
    PAY_BANK_APP_URL: 'https://bank.vercel.app',
    PAY_BANK_PUBLISHABLE_KEY: 'public',
    PAY_BANK_KEY: '00000000-0000-4000-8000-000000000001.' + 'a'.repeat(64),
    PAY_CORE_JWKS: JSON.stringify({
      keys: [{ kid: '1', kty: 'OKP', crv: 'Ed25519', x: 'public' }],
    }),
    PAY_CORE_WEBHOOK_URL: 'https://core.onrender.com/api/v1/webhooks/payment-provider',
    PAY_CORE_WEBHOOK_SECRET: 's'.repeat(32),
  };
  assert.equal(settings(valid).port, 3001);
  assert.equal(settings(valid).webhookDeliveryEnabled, true);
  const beforeCore = { ...valid, PAY_CORE_WEBHOOK_URL: '', PAY_CORE_DELIVERY_ENABLED: 'false' };
  assert.equal(settings(beforeCore).webhookDeliveryEnabled, false);
  assert.equal(settings(beforeCore).webhookUrl, undefined);
  assert.throws(
    () => settings({ ...beforeCore, PAY_CORE_DELIVERY_ENABLED: 'true' }),
    /Missing PAY_CORE_WEBHOOK_URL/,
  );
  assert.throws(
    () => settings({ ...beforeCore, PAY_CORE_DELIVERY_ENABLED: 'typo' }),
    /must be true or false/,
  );
  assert.throws(
    () => settings({ ...beforeCore, PAY_CORE_WEBHOOK_URL: 'http://example.com' }),
    /HTTPS/,
  );
  assert.throws(
    () =>
      settings({
        ...valid,
        DATABASE_URL: 'postgresql://owner:password@db.bank.supabase.co/postgres',
      }),
    /separate PostgreSQL/,
  );
  assert.throws(
    () =>
      settings({
        ...valid,
        PAY_CORE_JWKS: JSON.stringify({
          keys: [{ kid: '1', kty: 'OKP', crv: 'Ed25519', x: 'public', d: 'private' }],
        }),
      }),
    /only public/,
  );
  assert.throws(() => settings({ ...valid, PAY_BANK_KEY: '' }), /Missing PAY_BANK_KEY/);
  assert.throws(
    () => settings({ ...valid, NODE_ENV: 'production', DATABASE_SSL_MODE: 'disable' }),
    /TLS/,
  );
});
test('data transfer preserves references and JSON, clears process leases, and rejects corrupt or duplicate imports', async () => {
  const source = await PGlite.create(),
    destination = await PGlite.create();
  try {
    const original = databaseAdapter(source),
      target = databaseAdapter(destination);
    await migrate(original);
    const input = {
      bookingId: randomUUID(),
      amount: 120000,
      currency: 'VND',
      description: 'Cinema snapshot',
      expiresAt: new Date(Date.now() + 240000).toISOString(),
      key: randomUUID(),
    };
    const payment = (
      await original.unsafe(
        "select pay_api.dispatch('absolute-cinema-core','create',$1::jsonb) as result",
        [JSON.stringify(input)],
      )
    )[0].result;
    await original.unsafe("select pay_api.worker('claim_payments','{}')");
    const snapshot = await exportSnapshot(original);
    await assert.rejects(
      importSnapshot(target, { ...snapshot, payload: snapshot.payload + 'x' }),
      /checksum/,
    );
    await importSnapshot(target, snapshot);
    const restored = (await target.unsafe('select * from pay_checkout.payment'))[0];
    assert.equal(restored.id, payment.id);
    assert.equal(restored.bank_reference, payment.providerReference);
    assert.equal(restored.lease_id, null);
    assert.equal(restored.lease_until, null);
    const replay = (
      await target.unsafe(
        "select pay_api.dispatch('absolute-cinema-core','create',$1::jsonb) as result",
        [JSON.stringify(input)],
      )
    )[0].result;
    assert.equal(replay.id, payment.id);
    await assert.rejects(importSnapshot(target, snapshot), /empty destination/);
    assert.ok(!snapshot.payload.includes('bank_key'));
  } finally {
    await source.close();
    await destination.close();
  }
});
