import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createLocalBank, users } from '../dev/local-bank.mjs';

let bank, customer, merchant, outsider, point;
const call = (actor, command, input) => bank.call(actor, command, input);
const balance = async (actor, id) =>
  (await call(actor, 'overview')).accounts.find((account) => account.id === id).balance;

before(async () => {
  bank = await createLocalBank();
  customer = (await call('personal', 'open_account', { kind: 'personal', name: 'Alex Nguyen' })).id;
  merchant = (await call('merchant', 'open_account', { kind: 'merchant', name: 'Morrow Coffee' }))
    .id;
  outsider = (await call('other', 'open_account', { kind: 'personal', name: 'Other User' })).id;
  [point] = await call('operator', 'staff_cash_points');
});

after(async () => await bank?.db.close());

test('onboarding is idempotent and isolates account views', async () => {
  assert.equal(
    (await call('personal', 'open_account', { kind: 'personal', name: 'Repeated request' })).id,
    customer,
  );
  assert.equal((await call('personal', 'overview')).accounts.length, 1);
  await assert.rejects(
    call('other', 'activity', { account_id: customer }),
    /Account is unavailable/,
  );
  await assert.rejects(call('personal', 'staff_reconcile'), /Staff permission/);
});

test('cash acceptance is durable, posts once, and receipts require ownership', async () => {
  const reference = randomUUID(),
    evidence = randomUUID();
  await call('personal', 'deposit_request', { account_id: customer, amount: '120000', reference });
  await assert.rejects(
    call('personal', 'staff_cash_accept', {
      reference,
      point_id: point.id,
      amount: '100000',
      evidence,
    }),
    /Cash point is unavailable/,
  );
  const intake = await call('operator', 'staff_cash_accept', {
    reference,
    point_id: point.id,
    amount: '100000',
    evidence,
  });
  assert.equal(intake.status, 'accepted');
  assert.equal(await balance('personal', customer), '0');
  const first = await call('operator', 'staff_cash_post', { reference });
  const retry = await call('operator', 'staff_cash_post', { reference });
  assert.equal(first.journalId, retry.journalId);
  assert.equal(await balance('personal', customer), '100000');
  assert.equal(
    (await call('personal', 'receipt', { account_id: customer, reference: first.journalId }))
      .channel,
    'Main branch',
  );
  await assert.rejects(
    call('other', 'receipt', { account_id: outsider, reference: first.journalId }),
    /Receipt is unavailable/,
  );
});

const mint = async (amount = '50000') =>
  (
    await call('merchant', 'payment_create', {
      account_id: merchant,
      amount,
      description: 'Test order',
      reference: randomUUID(),
    })
  ).id;
async function approval(user, account, reference) {
  const attempt_id = randomUUID();
  await call(user, 'payment_approve', { reference, account_id: account, attempt_id });
  return attempt_id;
}

test('only the approved payer can submit, and a completed QR posts once', async () => {
  const reference = await mint(),
    attempt_id = await approval('personal', customer, reference),
    otherAttempt = await approval('other', outsider, reference);
  const request_key = randomUUID();
  await assert.rejects(call('other', 'payment_submit', { attempt_id, request_key }), /unavailable/);
  const first = await call('personal', 'payment_submit', { attempt_id, request_key });
  assert.deepEqual(await call('personal', 'payment_submit', { attempt_id, request_key }), first);
  assert.deepEqual(
    await call('personal', 'payment_submit', { attempt_id, request_key: randomUUID() }),
    first,
  );
  const losingStatus = await call('other', 'payment_status', { reference });
  assert.equal(losingStatus.payment.status, 'completed');
  assert.ok(!('journalId' in losingStatus.payment));
  assert.equal(losingStatus.attempts[0].status, 'declined');

  const losingKey = randomUUID();
  const { userId } = await call('other', 'overview');
  // A deployment may already contain a false success cached for a competing attempt.
  await bank.db.query(
    `insert into ap_qr.submission(dataset_id,actor_type,actor_id,request_key,attempt_id,outcome)
    values(ap_access.default_dataset(),'payer',$1,$2,$3,$4::jsonb)`,
    [userId, losingKey, otherAttempt, JSON.stringify(first)],
  );
  const declined = {
    status: 'declined',
    paymentId: reference,
    reason: 'Payment was completed by another attempt',
  };
  assert.deepEqual(
    await call('other', 'payment_submit', { attempt_id: otherAttempt, request_key: losingKey }),
    declined,
  );
  assert.deepEqual(
    await call('other', 'payment_submit', { attempt_id: otherAttempt, request_key: losingKey }),
    declined,
  );
  assert.deepEqual(
    await call('other', 'payment_submit', { attempt_id: otherAttempt, request_key: randomUUID() }),
    declined,
  );
  assert.equal(await balance('personal', customer), '50000');
  assert.equal(await balance('merchant', merchant), '50000');
  assert.equal((await call('other', 'payment_status', { reference })).attempts.length, 1);
  const receipt = await call('personal', 'receipt_details', {
    account_id: customer,
    reference: first.journalId,
  });
  assert.equal(receipt.recipient, 'Morrow Coffee');
  assert.equal(receipt.reference, reference);
  assert.deepEqual(
    await call('personal', 'receipt', { account_id: customer, reference: first.journalId }),
    Object.fromEntries(Object.entries(receipt).filter(([key]) => key !== 'recipient')),
  );
  assert.equal(
    (
      await call('merchant', 'receipt_details', {
        account_id: merchant,
        reference: first.journalId,
      })
    ).recipient,
    'Morrow Coffee',
  );
  await assert.rejects(
    call('other', 'receipt_details', { account_id: outsider, reference: first.journalId }),
    /Receipt is unavailable/,
  );
  await assert.rejects(
    call('other', 'receipt_details', { account_id: customer, reference: first.journalId }),
    /Account is unavailable/,
  );
});

test('retry conflict, insufficient funds, and stale approvals have no debit effect', async () => {
  const reference = await mint('90000'),
    attempt_id = await approval('personal', customer, reference),
    request_key = randomUUID();
  const result = await call('personal', 'payment_submit', { attempt_id, request_key });
  assert.equal(result.reason, 'Insufficient funds');
  const next = await mint('20000'),
    second = await approval('personal', customer, next);
  await assert.rejects(
    call('personal', 'payment_submit', { attempt_id: second, request_key }),
    /Request key/,
  );
  await call('operator', 'staff_set_controls', { invalidate: true });
  assert.equal(
    (await call('personal', 'payment_submit', { attempt_id: second, request_key: randomUUID() }))
      .reason,
    'Approval must be renewed',
  );
  assert.equal(await balance('personal', customer), '50000');
});

test('integration credentials are scoped, can submit approvals, and can be revoked', async () => {
  const app = await call('merchant', 'integration', {
    command: 'register',
    account_id: merchant,
    label: 'Checkout test',
  });
  await assert.rejects(
    call('merchant', 'integration', { command: 'issue', app_id: app.id }),
    /unavailable/,
  );
  await call('operator', 'integration', { command: 'approve', app_id: app.id });
  const credential = await call('merchant', 'integration', { command: 'issue', app_id: app.id });
  const reference = randomUUID();
  await bank.partner(credential.key, 'create_payment', {
    amount: '20000',
    reference,
    description: 'Integration checkout',
  });
  const attempt_id = await approval('personal', customer, reference);
  await assert.rejects(
    call('personal', 'payment_submit', { attempt_id, request_key: randomUUID() }),
    /unavailable/,
  );
  assert.equal(
    (await bank.partner(credential.key, 'payment_status', { reference })).attempts[0].id,
    attempt_id,
  );
  const request_key = randomUUID(),
    result = await bank.partner(credential.key, 'submit_payment', { attempt_id, request_key });
  assert.equal(result.status, 'completed');
  assert.equal(await balance('merchant', merchant), '70000');
  await call('merchant', 'integration', {
    command: 'revoke',
    app_id: app.id,
    key_id: credential.id,
  });
  await assert.rejects(
    bank.partner(credential.key, 'submit_payment', { attempt_id, request_key }),
    /invalid/,
  );
});

test('cash close requires a variance note and ledger balances reconcile', async () => {
  const frozen = await call('operator', 'staff_session', { point_id: point.id, action: 'freeze' });
  assert.equal(Number(frozen.expected), 100000);
  await assert.rejects(
    call('operator', 'staff_session', { point_id: point.id, action: 'close', total: '99000' }),
    /discrepancy/,
  );
  const closed = await call('operator', 'staff_session', {
    point_id: point.id,
    action: 'close',
    total: '99000',
    reason: 'Counted teller variance',
  });
  assert.equal(closed.state, 'closed');
  assert.deepEqual((await call('operator', 'staff_reconcile')).differences, []);
});

test('API roles have no direct ledger access and a malformed posting rolls back', async () => {
  const grants = (
    await bank.db.query(`select has_schema_privilege('authenticated','ap_ledger','USAGE') as ledger,
    has_function_privilege('anon','public.ap_bank(text,jsonb)','EXECUTE') as human,
    has_function_privilege('anon','public.ap_bank_receipt(uuid,uuid)','EXECUTE') as receipt`)
  ).rows[0];
  assert.deepEqual(grants, { ledger: false, human: false, receipt: false });
  await assert.rejects(
    bank.db
      .exec(`insert into ap_ledger.journal(dataset_id,kind,origin_id,debit_id,credit_id,amount,actor)
    select dataset_id,'payment',gen_random_uuid(),debit_id,credit_id,1,actor from ap_ledger.journal where kind='payment' limit 1`),
    /expected journal lines/,
  );
});

test('operator scope permits test provisioning and funding, and transaction search applies the date window', async () => {
  await call('operator', 'staff_set_role', {
    user_id: users.other,
    role: 'operator',
    enabled: true,
  });
  const initial = await balance('personal', customer);
  const input = {
    account_id: customer,
    reference: randomUUID(),
    amount: '1700',
    reason: 'Designated local test funding',
  };
  const { journalId } = await call('other', 'staff_fund', input);
  assert.equal(await balance('personal', customer), String(BigInt(initial) + 1700n));
  await assert.rejects(
    call('other', 'staff_fund', {
      ...input,
      reference: randomUUID(),
      direction: 'decrease',
      original: journalId,
    }),
    /only add funds/,
  );
  const target = randomUUID();
  await bank.db.query('insert into auth.users values($1,now(),\'{"ap_bank_test":true}\')', [
    target,
  ]);
  await assert.rejects(
    call('personal', 'staff_open_test_account', {
      user_id: target,
      kind: 'merchant',
      name: 'Local Test Merchant',
    }),
    /Staff permission/,
  );
  assert.ok(
    (
      await call('other', 'staff_open_test_account', {
        user_id: target,
        kind: 'merchant',
        name: 'Local Test Merchant',
      })
    ).id,
  );
  await bank.db.query("update auth.users set raw_app_meta_data='{}' where id=$1", [users.personal]);
  await assert.rejects(
    call('other', 'staff_fund', { ...input, reference: randomUUID() }),
    /only add funds/,
  );
  assert.deepEqual(
    await call('other', 'staff_transactions', {
      reference: journalId,
      start_at: '2000-01-01Z',
      end_at: '2000-01-02Z',
    }),
    [],
  );
  assert.equal(
    (await call('other', 'staff_transactions', { reference: journalId }))[0].id,
    journalId,
  );
});
