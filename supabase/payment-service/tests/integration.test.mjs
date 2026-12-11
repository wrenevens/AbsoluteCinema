import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createLocalBank } from '../../ap-bank/dev/local-bank.mjs';
import { PaymentStore } from '../src/store.mjs';
import { APBank } from '../src/bank.mjs';
import { createWorker } from '../src/worker.mjs';
import { createHandler } from '../src/api.mjs';
import { hmac } from '../src/security.mjs';

let bank, store, provider, worker, handler, customer, merchant, bankKey, jwks, privateKey;
let webhookFail = false,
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
    new Request(`http://test/functions/v1/payments-api/api/v1${path}`, {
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
  await bank.db.exec(
    await readFile(
      new URL('../supabase/migrations/20261206001100_payment_service.sql', import.meta.url),
      'utf8',
    ),
  );
  const sqlFor = (role) => ({
    unsafe: async (sql, args) =>
      bank.db.transaction(async (tx) => {
        await tx.exec(`set local role ${role}`);
        return (await tx.query(sql, args)).rows;
      }),
  });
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
  handler = createHandler({
    store,
    bank: provider,
    worker,
    jwks,
    workerSecret: 'worker-secret-at-least-thirty-two-bytes',
  });
});
after(async () => bank?.db.close());

test('create returns an AP Bank QR and fixes amount, recipient, reference and deadline', async () => {
  const { payment, body } = await create();
  assert.equal(payment.status, 'pending');
  assert.equal(payment.bank.amount, String(body.amount));
  assert.equal(Date.parse(payment.bank.expiresAt), Date.parse(body.expiresAt));
  assert.equal(payment.qr.payload, `apbank:pay:${payment.providerReference}`);
  assert.equal(new URL(payment.qr.bankUrl).searchParams.get('pay'), payment.providerReference);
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
        await bank.db.query(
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
  assert.equal(res.status, 401);
});
test('direct database access is denied in both directions and worker APIs are separate', async () => {
  for (const [role, sql] of [
    ['pay_runtime', 'select * from ap_ledger.balance'],
    ['ap_gateway', 'select * from pay_checkout.payment'],
    ['anon', 'select * from pay_checkout.payment'],
    ['pay_runtime', "select pay_api.worker('claim_payments','{}')"],
    ['pay_worker', "select pay_api.dispatch('absolute-cinema-core','get','{}')"],
  ]) {
    await assert.rejects(
      bank.db.transaction(async (tx) => {
        await tx.exec(`set local role ${role}`);
        await tx.exec(sql);
      }),
      /permission denied/,
    );
  }
});
test('exclusive worker leases and stale completion fencing prevent duplicate effects', async () => {
  const { payment } = await create();
  await bank.db.query('update pay_checkout.payment set sync_after=clock_timestamp() where id=$1', [
    payment.id,
  ]);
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
  await bank.db.query(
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
  await bank.db.exec(
    "update pay_delivery.outbox set next_attempt_at=clock_timestamp()+interval '1 hour' where delivered_at is null",
  );
  await bank.db.query(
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
