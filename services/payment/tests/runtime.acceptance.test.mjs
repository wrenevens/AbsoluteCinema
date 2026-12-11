import assert from 'node:assert/strict';
import { test } from 'vitest';
import supertest from 'supertest';
import pino from 'pino';
import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { createScheduler } from '../src/scheduler.js';
import { createApp } from '../src/app.js';
import { settings } from '../src/settings.js';
import { migrate, migrationOptions } from '../src/migrate.js';
import { seed } from '../seeds/001_reference_client.js';
import { exportSnapshot, importSnapshot } from '../src/snapshots.js';
import { PaymentStore } from '../src/store.js';
import { createRuntime } from '../src/runtime.js';
import { postgresWire } from './fixtures/postgres-wire.mjs';
import { databaseAdapter } from './fixtures/payment-db.mjs';
import { migrate as legacyMigrate } from './fixtures/legacy-migration.mjs';
import { paymentOpenApi } from '../src/openapi.js';
const silent = pino({ level: 'silent' });
const input = () => ({
  bookingId: randomUUID(),
  amount: 15000,
  currency: 'VND',
  description: 'Knex preservation check',
  expiresAt: new Date(Date.now() + 240000).toISOString(),
  key: randomUUID(),
});
const valid = {
  DATABASE_URL: 'postgresql://payment:password@render-internal/database',
  PAY_BANK_URL: 'https://bank.example.com',
  PAY_BANK_APP_URL: 'https://ap-bank.vercel.app',
  PAY_BANK_PUBLISHABLE_KEY: 'public',
  PAY_BANK_KEY: '00000000-0000-4000-8000-000000000001.' + 'a'.repeat(64),
  PAY_CORE_JWKS: JSON.stringify({
    keys: [{ kid: 'core-1', kty: 'OKP', crv: 'Ed25519', x: 'public' }],
  }),
  PAY_CORE_WEBHOOK_SECRET: 's'.repeat(32),
  PAY_CORE_DELIVERY_ENABLED: 'false',
  LOG_LEVEL: 'silent',
};
async function dbFixture() {
  const db = await PGlite.create();
  const wire = await postgresWire(db);
  return {
    db,
    sql: wire.sql,
    async close() {
      await wire.close();
      await db.close();
    },
  };
}

test('fresh Knex migrations, seed and rollback/reapply retain financial records', async () => {
  const source = await dbFixture();
  try {
    assert.equal((await migrate(source.sql)).length, 3);
    assert.deepEqual(await migrate(source.sql), []);
    await source.sql
      .knex('pay_access.client')
      .where({ id: 'absolute-cinema-core' })
      .update({ active: false });
    await seed(source.sql.knex);
    assert.equal((await source.sql.knex('pay_access.client').first()).active, false);
    await source.sql
      .knex('pay_access.client')
      .where({ id: 'absolute-cinema-core' })
      .update({ active: true });
    const store = new PaymentStore(source.sql, source.sql),
      body = input();
    const payment = await store.dispatch('absolute-cinema-core', 'create', body);
    const snapshot = await exportSnapshot(source.sql);
    await source.sql.knex.migrate.down({
      ...migrationOptions,
      name: '20261210000100_adopt_bank_payment_runtime.js',
    });
    const after = await exportSnapshot(source.sql);
    assert.deepEqual(JSON.parse(after.payload).tables, JSON.parse(snapshot.payload).tables);
    assert.equal((await migrate(source.sql)).length, 1);
    assert.equal((await store.dispatch('absolute-cinema-core', 'create', body)).id, payment.id);
    assert.deepEqual(
      (
        await source.db.query(
          "select rolname from pg_roles where rolname in ('anon','authenticated','service_role')",
        )
      ).rows,
      [],
    );
  } finally {
    await source.close();
  }
});

test('Knex adopts the deployed legacy schema without modifying payments, refunds, idempotency or outbox', async () => {
  const source = await dbFixture();
  try {
    await legacyMigrate(databaseAdapter(source.db));
    const store = new PaymentStore(source.sql, source.sql),
      body = input();
    const payment = await store.dispatch('absolute-cinema-core', 'create', body);
    const [job] = await store.worker('claim_payments', { id: payment.id });
    await store.worker('payment_result', {
      id: payment.id,
      lease: job.lease_id,
      result: {
        id: payment.providerReference,
        status: 'completed',
        amount: String(payment.amount),
        currency: 'VND',
        journalId: randomUUID(),
      },
    });
    await store.dispatch('absolute-cinema-core', 'refund', {
      id: payment.id,
      amount: 5000,
      reason: 'Preserve queued refund',
      key: randomUUID(),
    });
    await store.worker('operation', {
      id: payment.id,
      kind: 'create',
      reference: payment.providerReference,
    });
    const before = JSON.parse((await exportSnapshot(source.sql)).payload).tables;
    await migrate(source.sql);
    const after = JSON.parse((await exportSnapshot(source.sql)).payload).tables;
    assert.deepEqual(after, before);
    assert.equal((await store.dispatch('absolute-cinema-core', 'create', body)).id, payment.id);
    assert.equal(
      (await source.db.query('select count(*)::int n from pay_ops.schema_migration')).rows[0].n,
      1,
    );
    assert.equal(
      (await source.db.query('select count(*)::int n from public.knex_migrations')).rows[0].n,
      3,
    );
  } finally {
    await source.close();
  }
});

test('adoption refuses an unrecognized legacy checksum without changing financial rows', async () => {
  const source = await dbFixture();
  try {
    await legacyMigrate(databaseAdapter(source.db));
    const store = new PaymentStore(source.sql, source.sql);
    await store.dispatch('absolute-cinema-core', 'create', input());
    await source.sql.unsafe("update pay_ops.schema_migration set checksum='unexpected'");
    const before = JSON.parse((await exportSnapshot(source.sql)).payload).tables;
    await assert.rejects(migrate(source.sql), /Applied migration changed/);
    assert.deepEqual(JSON.parse((await exportSnapshot(source.sql)).payload).tables, before);
  } finally {
    await source.close();
  }
});

test('ordinary database owner can migrate and snapshots round-trip through real Knex/pg bindings', async () => {
  const source = await dbFixture(),
    target = await dbFixture();
  try {
    await source.sql.unsafe(
      'create role payment_database_owner nologin nosuperuser nocreaterole; grant create on database postgres to payment_database_owner; grant usage,create on schema public to payment_database_owner; set role payment_database_owner;',
    );
    await migrate(source.sql);
    const store = new PaymentStore(source.sql, source.sql),
      body = input(),
      payment = await store.dispatch('absolute-cinema-core', 'create', body);
    assert.equal((await store.worker('claim_payments', { id: payment.id }))[0].id, payment.id);
    const backup = await exportSnapshot(source.sql);
    await assert.rejects(
      importSnapshot(target.sql, { ...backup, payload: backup.payload + 'x' }),
      /checksum/,
    );
    await importSnapshot(target.sql, backup);
    const restored = await new PaymentStore(target.sql, target.sql).dispatch(
      'absolute-cinema-core',
      'get',
      { id: payment.id },
    );
    assert.equal(restored.bookingId, body.bookingId);
    assert.equal(restored.providerReference, payment.providerReference);
    assert.equal(
      (
        await target.sql.unsafe(
          'select description,lease_id from pay_checkout.payment where id=$1',
          [payment.id],
        )
      )[0].lease_id,
      null,
    );
    await assert.rejects(importSnapshot(target.sql, backup), /empty destination/);
    assert.ok(!backup.payload.includes('bank_key'));
  } finally {
    await source.close();
    await target.close();
  }
});

test('paused Core callback preserves unclaimed events and resumes signed delivery', async () => {
  const source = await dbFixture();
  try {
    const config = settings(valid),
      id = randomUUID(),
      deliveries = [];
    const paused = await createRuntime({
      sql: source.sql,
      config,
      webhookFetcher: async () => {
        throw Error('Must not deliver');
      },
    });
    await source.sql.unsafe(
      "insert into pay_delivery.outbox(id,client_id,aggregate_id,type,payload) values($1,'absolute-cinema-core',$2,'PaymentSucceeded','{}')",
      [id, randomUUID()],
    );
    assert.deepEqual(await paused.worker.run(), { payments: 0, refunds: 0, events: 0 });
    const [queued] = await source.sql.unsafe('select * from pay_delivery.outbox where id=$1', [id]);
    assert.equal(queued.attempts, 0);
    assert.equal(queued.lease_id, null);
    const resumed = await createRuntime({
      sql: source.sql,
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
    assert.equal(deliveries[0].event.eventId, id);
    assert.match(deliveries[0].headers['X-Webhook-Signature'], /^v1=[0-9a-f]{64}$/);
  } finally {
    await source.close();
  }
});

test('scheduler serializes overlapping passes and stops without additional timers', async () => {
  let release,
    passes = 0,
    errors = 0;
  const scheduled = [];
  const scheduler = createScheduler(
    async () => {
      passes++;
      await new Promise((resolve) => {
        release = resolve;
      });
      throw Error('Retry');
    },
    {
      setTimer: (fn) => {
        scheduled.push(fn);
        return { unref() {} };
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
  await scheduler.stop();
  await scheduled[0]();
  assert.equal(passes, 1);
});

test('Express serves OpenAPI, health/readiness and consistent errors, size limits, CORS, IDs and worker authentication', async () => {
  let ready = true,
    ticks = 0;
  const secret = 'w'.repeat(32);
  const app = createApp({
    ready: async () => {
      if (!ready) throw Error('db');
    },
    scheduler: {
      tick: async () => {
        ticks++;
      },
    },
    workerSecret: secret,
    logger: silent,
    corsOrigins: ['https://cinema.example.com'],
    rateLimitMax: 10000,
  });
  const api = supertest(app);
  assert.equal((await api.get('/health')).status, 200);
  assert.equal((await api.get('/ready')).status, 200);
  ready = false;
  assert.equal((await api.get('/ready')).status, 503);
  assert.equal((await api.get('/api-docs/')).status, 200);
  const spec = (await api.get('/api-docs/openapi.json')).body;
  assert.equal(spec.openapi, '3.1.0');
  assert.ok(spec.paths['/api/v1/payments']);
  const oversized = await api
    .post('/api/v1/payments')
    .set('Content-Type', 'application/json')
    .send(JSON.stringify({ data: 'x'.repeat(20000) }));
  assert.equal(oversized.status, 413);
  assert.equal(
    (await api.post('/api/v1/payments').set('Content-Type', 'application/json').send('{')).status,
    400,
  );
  assert.equal((await api.post('/api/v1/internal/jobs/run').send({})).status, 401);
  assert.equal(
    (await api.post('/api/v1/internal/jobs/run').set('X-Worker-Key', secret).send({})).status,
    202,
  );
  assert.equal(ticks, 1);
  assert.equal(
    (
      await api
        .post('/api/v1/internal/jobs/run')
        .set('X-Worker-Key', secret)
        .send({ unknown: true })
    ).status,
    422,
  );
  assert.equal((await api.get('/ready').set('Origin', 'https://other.example.com')).status, 403);
  const missing = await api
    .get('/api/v1/unknown')
    .set('X-Request-ID', 'test-request-1')
    .set('X-Correlation-ID', 'test-flow-1');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.meta.requestId, 'test-request-1');
  assert.equal(missing.headers['x-correlation-id'], 'test-flow-1');
});

test('global rate limit returns 429 with the shared envelope', async () => {
  const app = createApp({ ready: async () => {}, logger: silent, rateLimitMax: 1 });
  const api = supertest(app);
  assert.equal((await api.get('/api/v1/unknown')).status, 404);
  const result = await api.get('/api/v1/unknown');
  assert.equal(result.status, 429);
  assert.equal(result.body.error.code, 'RATE_LIMITED');
  assert.ok(result.body.meta.requestId);
});

test('Zod configuration rejects bank database reuse, private JWKS, insecure URLs and invalid delivery flags', () => {
  assert.equal(settings(valid).webhookDeliveryEnabled, false);
  for (const override of [
    { DATABASE_URL: 'postgresql://owner:secret@db.bank.supabase.co/postgres' },
    { PAY_BANK_KEY: '' },
    { PAY_CORE_DELIVERY_ENABLED: 'typo' },
    { PAY_CORE_DELIVERY_ENABLED: 'true' },
    { PAY_BANK_APP_URL: 'http://bank.example.com' },
    { NODE_ENV: 'production', DATABASE_SSL_MODE: 'disable' },
    {
      PAY_CORE_JWKS: JSON.stringify({
        keys: [{ kid: '1', kty: 'OKP', crv: 'Ed25519', x: 'public', d: 'private' }],
      }),
    },
  ])
    assert.throws(() => settings({ ...valid, ...override }));
});

test('OpenAPI is generated from the same strict Zod validation schemas', () => {
  const spec = paymentOpenApi();
  assert.equal(spec.openapi, '3.1.0');
  assert.ok(spec.paths['/api/v1/payments'].post);
  assert.ok(spec.paths['/api/v1/payments/{id}/refunds'].post);
  assert.ok(spec.components.schemas.Payment);
  assert.equal(
    spec.paths['/api/v1/payments'].post.requestBody.content['application/json'].schema
      .additionalProperties,
    false,
  );
});
