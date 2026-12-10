import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createLocalBank } from '../dev/local-bank.mjs';

let bank;
before(async () => {
  bank = await createLocalBank();
});
after(async () => await bank?.db.close());

const call = (person, command, input = {}) => bank.call(person, `future_${command}`, input);
function create(person, overrides = {}) {
  return call(person, 'create', {
    request_id: randomUUID(),
    title: 'My future',
    preset: 'blank',
    date: '2026-01-31',
    amount: '2000000',
    ...overrides,
  });
}
const change = (person, scenario, command, input = {}) =>
  call(person, command, {
    scenario_id: scenario.id,
    request_id: randomUUID(),
    ...input,
  });

test('scenarios stay private, presets seed the calendar, and replay cannot create a duplicate', async () => {
  const request_id = randomUUID();
  const first = await create('personal', { preset: 'student', request_id });
  assert.equal(first.goals[0].title, 'Laptop');
  assert.deepEqual(
    first.schedule.map((item) => item.kind),
    ['income', 'bill'],
  );
  assert.equal((await create('personal', { preset: 'student', request_id })).id, first.id);
  await assert.rejects(
    create('personal', { request_id, preset: 'merchant' }),
    /reference is unavailable/,
  );
  await assert.rejects(call('other', 'get', { scenario_id: first.id }), /unavailable/);
  await assert.rejects(change('other', first, 'advance', { days: 7 }), /unavailable/);
  assert.deepEqual(await call('other', 'list'), []);
  const independent = await create('personal', { title: 'Alternative' });
  assert.notEqual(independent.id, first.id);
  assert.deepEqual(
    (await call('personal', 'list')).map((item) => item.id).sort(),
    [first.id, independent.id].sort(),
  );
  const grants = await bank.db
    .query(`select has_schema_privilege('authenticated','ap_future','usage') as direct,
    has_function_privilege('anon','public.ap_bank_future(text,jsonb)','execute') as anonymous`);
  assert.deepEqual(grants.rows[0], { direct: false, anonymous: false });
});

test('savings, goals and purchase round-ups settle independently and monthly interest credits once', async () => {
  const scenario = await create('personal');
  await change('personal', scenario, 'savings', { direction: 'deposit', amount: '500000' });
  let view = await change('personal', scenario, 'goal_create', {
    title: 'Laptop',
    amount: '3000000',
    date: '2026-08-01',
  });
  const goal = view.goals[0];
  view = await change('personal', scenario, 'goal_transfer', {
    id: goal.id,
    direction: 'deposit',
    amount: '400000',
  });
  assert.equal(view.goals[0].saved, '400000');
  await change('personal', scenario, 'rules', {
    payday_percent: 10,
    sale_percent: 0,
    round_to: 10000,
  });
  const purchase = await change('personal', scenario, 'purchase', {
    title: 'QR lunch',
    amount: '47000',
  });
  assert.equal(purchase.wallet, '1050000');
  assert.equal(purchase.savings, '503000');
  assert.equal(purchase.events.find((event) => event.kind === 'round_up').amount, '3000');
  const request_id = randomUUID();
  view = await change('personal', scenario, 'advance', { days: 28, request_id });
  assert.equal(view.date, '2026-02-28');
  assert.equal(view.savings, '504509');
  assert.equal(view.nextInterest, '2026-03-31');
  assert.deepEqual(await change('personal', scenario, 'advance', { days: 28, request_id }), view);
  await assert.rejects(
    change('personal', scenario, 'advance', { days: 29, request_id }),
    /already used/,
  );
  view = await change('personal', scenario, 'goal_transfer', {
    id: goal.id,
    direction: 'withdraw',
    amount: '100000',
  });
  assert.equal(view.goals[0].saved, '300000');
  assert.equal(view.wallet, '1150000');
  await assert.rejects(
    change('personal', scenario, 'savings', { direction: 'withdraw', amount: '600000' }),
    /enough simulated/,
  );
});

test('fixed terms pay principal and interest once while early release returns only principal', async () => {
  const scenario = await create('personal');
  let view = await change('personal', scenario, 'term_open', {
    title: '30-day term',
    amount: '1000000',
    days: 30,
  });
  assert.equal(view.wallet, '1000000');
  assert.equal(view.terms[0].interest, '3698');
  view = await change('personal', scenario, 'term_open', {
    title: 'Cash buffer',
    amount: '300000',
    days: 90,
  });
  const buffer = view.terms.find((term) => term.title === 'Cash buffer');
  view = await change('personal', scenario, 'term_release', { id: buffer.id });
  assert.equal(view.wallet, '1000000');
  await assert.rejects(
    change('personal', scenario, 'term_release', { id: buffer.id }),
    /unavailable/,
  );
  view = await change('personal', scenario, 'advance', { days: 30 });
  assert.equal(view.wallet, '2003698');
  assert.deepEqual(
    view.terms.map((term) => term.status),
    ['matured', 'closed_early'],
  );
  assert.equal((await change('personal', scenario, 'advance', { days: 30 })).wallet, '2003698');
});

test('paydays, sales and bills process in order with allocation rules and recurring dates', async () => {
  const scenario = await create('merchant', { date: '2026-01-30', amount: '0' });
  await change('merchant', scenario, 'rules', {
    payday_percent: 20,
    sale_percent: 25,
    round_to: 0,
  });
  for (const [title, kind, amount, cadence] of [
    ['Monthly pay', 'income', '400000', 'monthly'],
    ['Market sales', 'sale', '100000', 'weekly'],
    ['Stock delivery', 'bill', '600000', 'once'],
    ['Shipping', 'bill', '20000', 'once'],
  ])
    await change('merchant', scenario, 'schedule_add', {
      title,
      kind,
      amount,
      cadence,
      date: '2026-01-31',
    });
  let view = await change('merchant', scenario, 'advance', { days: 1 });
  assert.equal(view.wallet, '375000');
  assert.equal(view.savings, '105000');
  assert.ok(view.events.some((event) => event.kind === 'bill_missed' && event.amount === '600000'));
  assert.ok(view.events.some((event) => event.kind === 'bill_paid' && event.amount === '20000'));
  assert.equal(view.schedule[0].date, '2026-02-07');
  assert.equal(view.schedule[1].date, '2026-02-28');
  view = await change('merchant', scenario, 'schedule_stop', { id: view.schedule[0].id });
  assert.equal(view.schedule.length, 1);
  view = await change('merchant', scenario, 'advance', { days: 28 });
  assert.equal(view.schedule[0].date, '2026-03-31');
  assert.equal(view.wallet, '695000');
});

test('loan quote matches disbursement, late-payment recovery, manual repayment, and loan scope', async () => {
  const scenario = await create('personal', { amount: '0', date: '2026-01-01' });
  const quote = await call('personal', 'quote', { amount: '900000', months: 3 });
  assert.equal(quote.total, '921600');
  assert.equal(quote.installment, '307200');
  let view = await change('personal', scenario, 'loan_open', {
    title: 'Laptop loan',
    amount: '900000',
    months: 3,
    autopay: true,
  });
  assert.equal(view.wallet, '900000');
  const loan = view.loans[0];
  assert.equal(loan.remaining, quote.total);
  assert.equal(loan.installments.length, 3);
  await change('personal', scenario, 'purchase', { title: 'Laptop purchase', amount: '900000' });
  view = await change('personal', scenario, 'advance', { days: 31 });
  assert.equal(view.loans[0].installments[0].late, '2026-02-01');
  assert.equal(view.loans[0].installments[0].paid, null);
  await change('personal', scenario, 'schedule_add', {
    title: 'Payday',
    kind: 'income',
    cadence: 'once',
    amount: '1000000',
    date: '2026-02-02',
  });
  view = await change('personal', scenario, 'advance', { days: 1 });
  assert.equal(view.loans[0].installments[0].paid, '2026-02-02');
  assert.equal(view.loans[0].remaining, '614400');
  view = await change('personal', scenario, 'loan_autopay', { id: loan.id, enabled: false });
  assert.equal(view.loans[0].autopay, false);
  view = await change('personal', scenario, 'loan_pay', { id: loan.id });
  assert.equal(view.loans[0].remaining, '307200');
  view = await change('personal', scenario, 'loan_pay', { id: loan.id });
  assert.equal(view.loans[0].remaining, '0');
  assert.equal(view.wallet, '78400');
  assert.equal(view.events.filter((event) => event.kind === 'installment_due').length, 1);
  await assert.rejects(change('personal', scenario, 'loan_pay', { id: loan.id }), /unavailable/);
});

test('fast-forward simulations do not debit the banking ledger', async () => {
  const account = (
    await bank.call('other', 'open_account', { kind: 'personal', name: 'Future QA' })
  ).id;
  const scenario = await create('other', { preset: 'merchant' });
  await change('other', scenario, 'purchase', { title: 'Scenario stock', amount: '807000' });
  await change('other', scenario, 'advance', { days: 30 });
  const overview = await bank.call('other', 'overview');
  assert.equal(overview.accounts.find((item) => item.id === account).balance, '0');
  assert.deepEqual(await bank.call('other', 'activity', { account_id: account }), []);
});
