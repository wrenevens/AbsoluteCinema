import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

export const users = {
  personal: 'a1000000-0000-4000-8000-000000000001',
  merchant: 'a1000000-0000-4000-8000-000000000002',
  operator: 'a1000000-0000-4000-8000-000000000003',
  other: 'a1000000-0000-4000-8000-000000000004',
};

export async function migrationBundle() {
  const folder = new URL('../../../../supabase/ap-bank/supabase/migrations/', import.meta.url);
  const files = (await readdir(folder)).filter((file) => file.endsWith('.sql')).sort();
  const migrations = await Promise.all(
    files.map((file) => readFile(new URL(file, folder), 'utf8')),
  );
  return ['begin;', ...migrations, 'commit;'].join('\n\n');
}

export async function createLocalBank({ samples = false } = {}) {
  const db = await PGlite.create();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email_confirmed_at timestamptz, raw_app_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  `);
  await db.exec(await migrationBundle());
  for (const user of Object.values(users)) {
    await db.query('insert into auth.users values($1, now(), \'{"ap_bank_test":true}\')', [user]);
  }
  await db.query(
    "insert into ap_access.staff values(ap_access.default_dataset(), $1, 'owner', true)",
    [users.operator],
  );

  function call(persona, command, input = {}) {
    if (!Object.hasOwn(users, persona)) throw new Error('Unknown demo persona');
    return db.transaction(async (tx) => {
      await tx.exec('set local role authenticated');
      await tx.query("select set_config('request.jwt.claims',$1,true)", [
        JSON.stringify({ sub: users[persona], role: 'authenticated' }),
      ]);
      if (command === 'receipt_details') {
        return (
          await tx.query('select public.ap_bank_receipt($1,$2) as value', [
            input.account_id,
            input.reference,
          ])
        ).rows[0].value;
      }
      const future = command.startsWith('future_');
      const result = future
        ? await tx.query('select public.ap_bank_future($1,$2::jsonb) as value', [
            command.slice(7),
            JSON.stringify(input),
          ])
        : await tx.query('select public.ap_bank($1,$2::jsonb) as value', [
            command,
            JSON.stringify(input),
          ]);
      await tx.exec('set constraints all immediate');
      return result.rows[0].value;
    });
  }

  function partner(bankKey, command, input = {}) {
    return db.transaction(async (tx) => {
      await tx.exec('set local role anon');
      const result = await tx.query('select public.ap_bank_partner($1,$2,$3::jsonb) as value', [
        bankKey,
        command,
        JSON.stringify(input),
      ]);
      await tx.exec('set constraints all immediate');
      return result.rows[0].value;
    });
  }

  if (samples) {
    const { id: customer } = await call('personal', 'open_account', {
      kind: 'personal',
      name: 'Alex Nguyen',
    });
    const { id: merchant } = await call('merchant', 'open_account', {
      kind: 'merchant',
      name: 'Morrow Coffee',
    });
    for (const [index, amount] of ['18000000', '2500000'].entries()) {
      const result = await call('operator', 'staff_fund', {
        account_id: customer,
        amount,
        reference: randomUUID(),
        reason: 'Opening demo funding',
      });
      await db.query(
        'update ap_ledger.journal set posted_at=now()-make_interval(days=>$1::int) where id=$2',
        [8 - index * 4, result.journalId],
      );
    }
    const [point] = await call('operator', 'staff_cash_points');
    const { id: deposit } = await call('personal', 'deposit_request', {
      account_id: customer,
      amount: '3500000',
      reference: randomUUID(),
    });
    await call('operator', 'staff_cash_accept', {
      reference: deposit,
      point_id: point.id,
      amount: '3500000',
      evidence: 'fixture-opening-cash',
    });
    const posted = await call('operator', 'staff_cash_post', { reference: deposit });
    await db.query("update ap_ledger.journal set posted_at=now()-interval '2 days' where id=$1", [
      posted.journalId,
    ]);
    const examples = [
      ['Studio supplies', '2350000', 6],
      ['Coffee and pastries', '320000', 5],
      ['Monthly workspace', '3680000', 4],
      ['Workshop booking', '1940000', 3],
      ['Weekend order', '850000', 2],
      ['Team lunch', '1350000', 1],
      ['Coffee and breakfast', '180000', 0],
    ];
    for (const [description, amount, day] of examples) {
      const reference = randomUUID(),
        attempt_id = randomUUID();
      await call('merchant', 'payment_create', {
        account_id: merchant,
        amount,
        description,
        reference,
      });
      await call('personal', 'payment_approve', { reference, account_id: customer, attempt_id });
      const payment = await call('personal', 'payment_submit', {
        attempt_id,
        request_key: randomUUID(),
      });
      await db.query(
        'update ap_ledger.journal set posted_at=now()-make_interval(days=>$1::int) where id=$2',
        [day, payment.journalId],
      );
    }
  }
  return { db, call, partner };
}
