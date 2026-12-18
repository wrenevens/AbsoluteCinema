import assert from 'node:assert/strict';
import { beforeAll as before, afterAll as after, test, vi } from 'vitest';
import express from 'express';
import pino from 'pino';
import { testHandler } from './fixtures/http.mjs';
import { createApp } from '../src/app.js';
import { randomBytes, randomUUID } from 'node:crypto';
import { createPaymentDatabase } from './fixtures/payment-db.mjs';
import { createLocalBank } from './fixtures/bank.mjs';
import { PaymentStore } from '../src/store.js';
import { APBank } from '../src/bank.js';
import { createWorker } from '../src/worker.js';
import { hmac } from '../src/security.js';
import { createCoreDatabase } from '../../core/tests/helpers/pglite.mjs';
import { hashToken } from '../../core/src/modules/auth/auth.crypto.js';
import { createBookingsRouter } from '../../core/src/modules/bookings/booking.router.js';
import { createBankPaymentClient } from '../../core/src/modules/bookings/bank-payment-client.js';
import { createBookingService } from '../../core/src/modules/bookings/booking.service.js';
import { createPaymentCoordinator } from '../../core/src/modules/bookings/payment-coordinator.js';
import { createPaymentWebhook } from '../../core/src/modules/bookings/payment-webhook.js';
import { processTicketEmails } from '../../core/src/modules/tickets/ticket-delivery.js';
import { errorHandler } from '../../core/src/http/errors.js';

vi.mock('../../core/src/config.js', () => ({ config: {} }));

let paymentDb,
  bank,
  store,
  provider,
  worker,
  handler,
  customer,
  merchant,
  bankKey,
  jwks,
  privateKey;
let webhookFail = false,
  bankOffline = false,
  deliveries = [];
const secret = 'test-webhook-secret-at-least-thirty-two-bytes';
const expiry = () => new Date(Date.now() + 240000).toISOString();
const b64 = (value) =>
  Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
async function token(scope = 'payments:create', overrides = {}) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'EdDSA', typ: 'JWT', kid: 'test-1' })}.${b64({ iss: 'core-service', sub: 'absolute-cinema-core', aud: 'payment-service', iat: now, exp: now + 60, jti: randomUUID(), scope: [scope], ...overrides })}`;
  return `${body}.${Buffer.from(await crypto.subtle.sign('Ed25519', privateKey, Buffer.from(body))).toString('base64url')}`;
}
async function request(path, method = 'GET', body, scope = 'payments:read', key) {
  const headers = { Authorization: `Bearer ${await token(scope)}` };
  if (key) headers['Idempotency-Key'] = key;
  const response = await handler(
    new Request(`http://test/api/v1${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  return { status: response.status, ...(await response.json()) };
}
async function create(amount = 120000) {
  const body = {
    bookingId: randomUUID(),
    amount,
    currency: 'VND',
    description: 'AbsoluteCinema booking',
    expiresAt: expiry(),
  };
  const key = randomUUID(),
    result = await request('/payments', 'POST', body, 'payments:create', key);
  assert.equal(result.status, 201, JSON.stringify(result));
  return { body, key, payment: result.data };
}
async function approve(payment) {
  const attempt_id = randomUUID();
  await bank.call('personal', 'payment_approve', {
    reference: payment.providerReference,
    account_id: customer,
    attempt_id,
  });
  return attempt_id;
}
async function sync(id) {
  return request(`/payments/${id}/sync`, 'POST', {}, 'payments:write');
}
async function paid(amount = 120000) {
  const { payment } = await create(amount);
  await approve(payment);
  assert.equal((await sync(payment.id)).data.status, 'succeeded');
  return payment;
}
before(async () => {
  bank = await createLocalBank();
  paymentDb = await createPaymentDatabase();
  const sqlFor = () => ({ unsafe: async (sql, args) => (await paymentDb.query(sql, args)).rows });
  store = new PaymentStore(sqlFor('pay_runtime'), sqlFor('pay_worker'));
  customer = (
    await bank.call('personal', 'open_account', { kind: 'personal', name: 'Cinema customer' })
  ).id;
  merchant = (
    await bank.call('merchant', 'open_account', { kind: 'merchant', name: 'AbsoluteCinema' })
  ).id;
  await bank.call('operator', 'staff_fund', {
    account_id: customer,
    amount: '3000000',
    reference: randomUUID(),
    reason: 'Payment integration test funding',
  });
  const app = await bank.call('merchant', 'integration', {
    command: 'register',
    account_id: merchant,
    label: 'AbsoluteCinema Payment',
  });
  await bank.call('operator', 'integration', { command: 'approve', app_id: app.id });
  bankKey = (await bank.call('merchant', 'integration', { command: 'issue', app_id: app.id })).key;
  provider = new APBank({
    url: 'http://bank',
    bankKey,
    publishableKey: 'public',
    appUrl: 'http://localhost:5175',
    fetcher: async (_url, init) => {
      if (bankOffline) return new Response(null, { status: 503 });
      const { bank_key, command, input } = JSON.parse(init.body);
      try {
        return Response.json(await bank.partner(bank_key, command, input));
      } catch (e) {
        return Response.json({ code: e.code }, { status: e.code === 'PT404' ? 404 : 409 });
      }
    },
  });
  worker = createWorker({
    store,
    bank: provider,
    webhooks: { 'absolute-cinema-core': { url: 'http://core/events', secret } },
    fetcher: async (url, init) => {
      deliveries.push({ url, ...init });
      return new Response(null, { status: webhookFail ? 503 : 204 });
    },
  });
  const keys = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  privateKey = keys.privateKey;
  jwks = { keys: [{ ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'test-1' }] };
  handler = testHandler(
    createApp({
      routes: {
        store,
        bank: provider,
        worker,
        jwks,
      },
      ready: async () => {},
      logger: pino({ level: 'silent' }),
      rateLimitMax: 10000,
    }),
  );
});
after(async () => {
  await bank?.db.close();
  await paymentDb?.close();
});

test('create returns an AP Bank QR and fixes amount, recipient, reference and deadline', async () => {
  const { payment, body } = await create();
  assert.equal(payment.status, 'pending');
  assert.equal(payment.bank.amount, String(body.amount));
  assert.equal(Date.parse(payment.bank.expiresAt), Date.parse(body.expiresAt));
  assert.equal(payment.qr.payload, `apbank:pay:${payment.providerReference}`);
  assert.equal(new URL(payment.qr.bankUrl).searchParams.get('pay'), payment.providerReference);
});

test('keeps the QR unavailable until AP Bank has opened the checkout', async () => {
  bankOffline = true;
  let payment;
  try {
    ({ payment } = await create());
    assert.equal(payment.status, 'pending');
    assert.equal(payment.bank, null);
    assert.equal(payment.qr, null);
  } finally {
    bankOffline = false;
  }
  const { data } = await sync(payment.id);
  assert.ok(data.qr?.bankUrl);
});

test('drives Core checkout through Bank approval, signed settlement, QR email and refund', async () => {
  const fixture = await createCoreDatabase();
  const { db } = fixture;
  try {
    const [user, cinemaId, room, movie, showtimeId, seat] = Array.from({ length: 6 }, randomUUID);
    await db('core.users').insert({ id: user });
    await db('core.cinemas').insert({ id: cinemaId, name: 'Integration Cinema' });
    await db('core.auditoriums').insert({
      id: room,
      cinema_id: cinemaId,
      name: 'Room',
      width: 2,
      height: 2,
    });
    await db('core.movies').insert({ id: movie, title: 'Integration movie' });
    await db('core.seats').insert({
      id: seat,
      auditorium_id: room,
      row_no: 1,
      col_no: 1,
      type: 'regular',
    });
    await db('core.seat_prices').insert({ seat_type: 'regular', format: '2D', price: 10000 });
    await db('core.showtimes').insert({
      id: showtimeId,
      cinema_id: cinemaId,
      auditorium_id: room,
      movie_id: movie,
      created_by: user,
      format: '2D',
      status: 'on_sale',
      start_time: new Date(Date.now() + 86_400_000),
      end_time: new Date(Date.now() + 90_000_000),
    });
    const signingJwk = { ...(await crypto.subtle.exportKey('jwk', privateKey)), kid: 'test-1' };
    const coordinator = createPaymentCoordinator(
      db,
      await createBankPaymentClient({
        url: 'http://payment.test/api/v1',
        privateJwk: signingJwk,
        fetcher: (url, init) => handler(new Request(url, init)),
      }),
    );
    const service = createBookingService(db, undefined, coordinator);
    const session = randomBytes(32).toString('base64url');
    const owner = { userId: null, sessionHash: hashToken(session) };
    const coreApp = express();
    coreApp.use('/api/v1', createPaymentWebhook(db, secret));
    coreApp.use(express.json());
    coreApp.use(
      '/api/v1',
      createBookingsRouter(service, (_req, _res, next) => next()),
    );
    coreApp.use(errorHandler);
    const coreHandler = testHandler(coreApp);

    await service.hold(showtimeId, owner, [seat]);
    const checkout = await coreHandler(
      new Request('http://core.test/api/v1/bookings', {
        method: 'POST',
        headers: { 'X-Booking-Session': session, 'Idempotency-Key': randomUUID() },
        body: JSON.stringify({
          showtimeId,
          seatIds: [seat],
          combos: [],
          contactName: 'Sample customer',
          contactEmail: 'sample@example.test',
          contactPhone: '0912345678',
        }),
      }),
    );
    assert.equal(checkout.status, 201);
    const { data: booking } = await checkout.json();
    const savedBooking = await db('core.bookings').where({ id: booking.bookingId }).first();
    assert.equal(savedBooking.status, 'pending');
    const savedSeats = await db('core.booking_seats').where({ booking_id: booking.bookingId });
    assert.deepEqual(
      savedSeats.map((row) => row.seat_id),
      [seat],
    );
    assert.equal(
      await db('core.seat_holds').where({ showtime_id: showtimeId, seat_id: seat }).first(),
      undefined,
    );

    const pending = await service.pay(booking.bookingId, owner);
    assert.equal(pending.status, 'pending');
    assert.ok(!pending.qrToken);
    const reference = new URL(pending.payment.qr.bankUrl).searchParams.get('pay');
    await approve({ providerReference: reference });

    const deliver = async (type) => {
      await worker.run();
      const event = deliveries.findLast(({ body }) => {
        const event = JSON.parse(body);
        return event.eventType === type && event.data.bookingId === booking.bookingId;
      });
      assert.ok(event, type);
      const response = await coreHandler(
        new Request('http://core.test/api/v1/webhooks/payment-provider', {
          method: 'POST',
          headers: event.headers,
          body: event.body,
        }),
      );
      assert.equal(response.status, 200, await response.text());
      const { eventId } = JSON.parse(event.body);
      assert.ok(await db('core.webhook_events').where({ event_id: eventId }).first());
    };
    const { payment_id: paymentId } = await db('core.booking_payments')
      .where({ booking_id: booking.bookingId })
      .first();
    assert.equal((await sync(paymentId)).data.status, 'succeeded');
    await deliver('PaymentSucceeded');
    const confirmed = await service.get(booking.bookingId, owner);
    assert.equal(confirmed.status, 'paid');
    assert.match(confirmed.qrToken, /^[a-f0-9]{64}$/);
    const delivered = [];
    assert.deepEqual(
      await processTicketEmails(db, async (ticket) => {
        delivered.push(ticket);
      }),
      { sent: 1, deferred: 0 },
    );
    assert.equal(delivered[0].qrToken, confirmed.qrToken);
    assert.equal(delivered[0].startsAt, confirmed.startsAt);
    assert.equal(delivered[0].endsAt, confirmed.endsAt);

    await service.cancel(booking.bookingId, owner);
    await coordinator.processRefunds();
    await deliver('RefundSucceeded');
    assert.equal((await service.get(booking.bookingId, owner)).refund.status, 'refunded');
  } finally {
    await fixture.close();
  }
});
test('bank approval posts once and emits a durable success event', async () => {
  const payment = await paid();
  const result = await sync(payment.id);
  assert.equal(result.data.status, 'succeeded');
  const count = (
    await bank.db.query('select count(*) from ap_ledger.journal where origin_id=$1', [
      payment.providerReference,
    ])
  ).rows[0].count;
  assert.equal(Number(count), 1);
  assert.equal(
    Number(
      (
        await paymentDb.query(
          "select count(*) from pay_delivery.outbox where aggregate_id=$1 and type='PaymentSucceeded'",
          [payment.id],
        )
      ).rows[0].count,
    ),
    1,
  );
});
test('matching idempotency retries return the same payment; conflicting amount rejects', async () => {
  const { body, key, payment } = await create();
  assert.equal(
    (await request('/payments', 'POST', body, 'payments:create', key)).data.id,
    payment.id,
  );
  assert.equal(
    (await request('/payments', 'POST', { ...body, amount: 1 }, 'payments:create', key)).status,
    409,
  );
  assert.equal(
    (await request('/payments', 'POST', { ...body, amount: 1 }, 'payments:create', randomUUID()))
      .status,
    409,
  );
});
test('bank deadline retries cannot extend the original checkout', async () => {
  const { payment, body } = await create();
  const replay = await bank.partner(bankKey, 'create_checkout', {
    reference: payment.providerReference,
    amount: String(body.amount),
    description: body.description,
    expiresAt: body.expiresAt,
  });
  assert.equal(replay.id, payment.providerReference);
  await assert.rejects(
    bank.partner(bankKey, 'create_checkout', {
      reference: payment.providerReference,
      amount: String(body.amount),
      description: body.description,
      expiresAt: new Date(Date.now() + 250000).toISOString(),
    }),
    /different parameters/,
  );
});
test('cancellation fences approved attempts and prevents a debit', async () => {
  const { payment } = await create(),
    attempt = await approve(payment);
  assert.equal(
    (await request(`/payments/${payment.id}/cancel`, 'POST', {}, 'payments:write')).data.status,
    'cancelled',
  );
  assert.equal(
    (
      await bank.partner(bankKey, 'submit_payment', {
        attempt_id: attempt,
        request_key: randomUUID(),
      })
    ).status,
    'declined',
  );
});
test('cancellation after completion reports success and cannot erase a transfer', async () => {
  const payment = await paid();
  assert.equal(
    (await request(`/payments/${payment.id}/cancel`, 'POST', {}, 'payments:write')).data.status,
    'succeeded',
  );
});
test('insufficient funds declines an attempt while allowing another payer attempt', async () => {
  const { payment } = await create(10000000);
  await approve(payment);
  assert.equal((await sync(payment.id)).data.status, 'pending');
  assert.equal(
    (await provider.status({ bank_reference: payment.providerReference })).attempts[0].status,
    'declined',
  );
});
test('expired bank payments reject approval and finalize without debit', async () => {
  const { payment } = await create();
  await bank.db.query(
    "update ap_qr.payment set expires_at=clock_timestamp()-interval '1 second' where id=$1",
    [payment.providerReference],
  );
  await assert.rejects(approve(payment), /unavailable/);
  assert.equal((await sync(payment.id)).data.status, 'expired');
});
test('partial refunds post separately, replay safely and enforce the cumulative cap', async () => {
  const payment = await paid(),
    key = randomUUID(),
    body = { amount: 30000, reason: 'Customer cancellation' };
  const refund = await request(
    `/payments/${payment.id}/refunds`,
    'POST',
    body,
    'refunds:create',
    key,
  );
  assert.equal(refund.status, 202, JSON.stringify(refund));
  const queued = await request(`/refunds/${refund.data.id}`);
  assert.equal(queued.status, 200);
  assert.equal(queued.data.status, 'pending');
  await worker.refunds();
  assert.equal((await request(`/refunds/${refund.data.id}`)).data.status, 'succeeded');
  assert.equal(
    (await request(`/payments/${payment.id}/refunds`, 'POST', body, 'refunds:create', key)).data.id,
    refund.data.id,
  );
  const same = await bank.partner(bankKey, 'refund_payment', {
    reference: payment.providerReference,
    refund_id: refund.data.id,
    amount: '30000',
  });
  assert.equal(same.status, 'completed');
  assert.equal(
    (
      await request(
        `/payments/${payment.id}/refunds`,
        'POST',
        { ...body, amount: 100000 },
        'refunds:create',
        randomUUID(),
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await request(
        `/payments/${payment.id}/refunds`,
        'POST',
        { ...body, amount: 40000 },
        'refunds:create',
        key,
      )
    ).status,
    409,
  );
});
test('unauthorized JWTs, wrong audience, excessive TTL and wrong scope reject', async () => {
  for (const overrides of [
    { aud: 'bank' },
    { iss: 'attacker' },
    { exp: Math.floor(Date.now() / 1000) + 120 },
    { sub: 'unknown' },
  ]) {
    const res = await handler(
      new Request('http://test/api/v1/payments', {
        method: 'POST',
        headers: { Authorization: `Bearer ${await token('payments:create', overrides)}` },
        body: '{}',
      }),
    );
    assert.equal(res.status, 401);
  }
  const res = await handler(
    new Request('http://test/api/v1/payments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${await token('payments:read')}` },
      body: '{}',
    }),
  );
  assert.equal(res.status, 403);
});
test('Payment and Bank use separate databases with no shared schemas', async () => {
  for (const name of ['ap_ledger.balance', 'ap_accounts.account', 'auth.users', 'core.bookings'])
    await assert.rejects(paymentDb.query(`select * from ${name}`), /does not exist/);
  await assert.rejects(bank.db.query('select * from pay_checkout.payment'), /does not exist/);
  await paymentDb.exec('create role payment_untrusted nologin');
  await assert.rejects(
    paymentDb.transaction(async (tx) => {
      await tx.exec('set local role payment_untrusted');
      await tx.exec('select * from pay_checkout.payment');
    }),
    /permission denied/,
  );
});
test('exclusive worker leases and stale completion fencing prevent duplicate effects', async () => {
  const { payment } = await create();
  await paymentDb.query(
    'update pay_checkout.payment set sync_after=clock_timestamp() where id=$1',
    [payment.id],
  );
  const claim = await store.worker('claim_payments', { id: payment.id });
  assert.equal(claim.length, 1);
  assert.equal((await store.worker('claim_payments', { id: payment.id })).length, 0);
  await store.worker('payment_result', {
    id: payment.id,
    lease: randomUUID(),
    result: { status: 'cancelled' },
  });
  assert.equal(
    (await store.dispatch('absolute-cinema-core', 'get', { id: payment.id })).status,
    'pending',
  );
  await paymentDb.query(
    "update pay_checkout.payment set lease_until=clock_timestamp()-interval '1 second' where id=$1",
    [payment.id],
  );
  assert.equal((await store.worker('claim_payments', { id: payment.id })).length, 1);
});
test('webhook failures persist; retries have the same event ID and valid raw-body HMAC', async () => {
  webhookFail = true;
  await worker.events();
  const failed = deliveries.at(-1);
  assert.ok(failed);
  await paymentDb.exec(
    "update pay_delivery.outbox set next_attempt_at=clock_timestamp()+interval '1 hour' where delivered_at is null",
  );
  await paymentDb.query(
    'update pay_delivery.outbox set next_attempt_at=clock_timestamp() where id=$1',
    [failed.headers['X-Webhook-Event-Id']],
  );
  webhookFail = false;
  await worker.events();
  const sent = deliveries.at(-1);
  const headers = sent.headers;
  assert.equal(
    headers['X-Webhook-Signature'],
    `v1=${await hmac(secret, `${headers['X-Webhook-Timestamp']}.${headers['X-Webhook-Event-Id']}.${sent.body}`)}`,
  );
  assert.ok(
    deliveries.some(
      (d) =>
        d.headers['X-Webhook-Event-Id'] === failed.headers['X-Webhook-Event-Id'] && d !== failed,
    ),
  );
});
test('all new refund postings remain balanced with the original ledger', async () => {
  assert.deepEqual((await bank.call('operator', 'staff_reconcile')).differences, []);
});

test('a bank create that commits before a lost response is recovered without another checkout', async () => {
  const original = provider.create.bind(provider);
  provider.create = async (payment) => {
    await original(payment);
    const error = new Error('Lost bank response');
    error.code = 'PROVIDER_UNAVAILABLE';
    throw error;
  };
  let payment;
  try {
    payment = (await create()).payment;
  } finally {
    provider.create = original;
  }
  assert.equal(payment.status, 'pending');
  assert.equal(
    Number(
      (
        await bank.db.query('select count(*) from ap_qr.payment where id=$1', [
          payment.providerReference,
        ])
      ).rows[0].count,
    ),
    1,
  );
  await approve(payment);
  assert.equal((await sync(payment.id)).data.status, 'succeeded');
  assert.equal(
    Number(
      (
        await bank.db.query('select count(*) from ap_ledger.journal where origin_id=$1', [
          payment.providerReference,
        ])
      ).rows[0].count,
    ),
    1,
  );
});
test('a refund with insufficient merchant funds remains queued and resumes after funding', async () => {
  const payment = await paid();
  const status = await provider.status({ bank_reference: payment.providerReference });
  const amount = (await bank.call('merchant', 'overview')).accounts.find(
    (account) => account.id === merchant,
  ).balance;
  await bank.call('operator', 'staff_fund', {
    account_id: merchant,
    amount,
    reference: randomUUID(),
    reason: 'Refund failure acceptance test',
    direction: 'decrease',
    original: status.journalId,
  });
  const refund = await request(
    `/payments/${payment.id}/refunds`,
    'POST',
    { amount: 30000, reason: 'Refund retry test' },
    'refunds:create',
    randomUUID(),
  );
  assert.equal(refund.status, 202);
  await worker.refunds();
  assert.equal((await request(`/refunds/${refund.data.id}`)).data.status, 'pending');
  await bank.call('operator', 'staff_fund', {
    account_id: merchant,
    amount,
    reference: randomUUID(),
    reason: 'Restore merchant test funding',
  });
  await paymentDb.query(
    'update pay_refunds.refund set next_attempt_at=clock_timestamp() where id=$1',
    [refund.data.id],
  );
  await worker.refunds();
  assert.equal((await request(`/refunds/${refund.data.id}`)).data.status, 'succeeded');
  assert.deepEqual((await bank.call('operator', 'staff_reconcile')).differences, []);
});
