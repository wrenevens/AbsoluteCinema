-- Exercise the hosted Future Lab RPC as an authenticated caller, then roll back fixtures.
begin;
insert into auth.users(id,email,email_confirmed_at) values
  ('a3000000-0000-4000-8000-000000000001','future-owner@apbank-smoke.test',now()),
  ('a3000000-0000-4000-8000-000000000002','future-other@apbank-smoke.test',now());
set local role authenticated;
do $$
declare
  book uuid:=gen_random_uuid();
  advance_key uuid:=gen_random_uuid();
  view jsonb;
  goal_id text;
  payload jsonb:=jsonb_build_object('scenario_id',book);
begin
  perform set_config('request.jwt.claims','{"sub":"a3000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
  view:=public.ap_bank_future('create',jsonb_build_object('request_id',book,'title','Hosted Future Lab check',
    'preset','blank','date','2026-01-01','amount','3000000'));
  if view->>'wallet' is distinct from '3000000' then raise exception 'Scenario creation failed'; end if;

  perform public.ap_bank_future('rules',payload||jsonb_build_object('request_id',gen_random_uuid(),'payday_percent',20,'sale_percent',25,'round_to',10000));
  perform public.ap_bank_future('savings',payload||jsonb_build_object('request_id',gen_random_uuid(),'direction','deposit','amount','500000'));
  view:=public.ap_bank_future('goal_create',payload||jsonb_build_object('request_id',gen_random_uuid(),'title','Laptop',
    'amount','12000000','date','2026-06-01'));
  goal_id:=view->'goals'->0->>'id';
  perform public.ap_bank_future('goal_transfer',payload||jsonb_build_object('request_id',gen_random_uuid(),'id',goal_id,
    'direction','deposit','amount','100000'));
  perform public.ap_bank_future('term_open',payload||jsonb_build_object('request_id',gen_random_uuid(),'title','QA term',
    'amount','1000000','days',30));
  perform public.ap_bank_future('purchase',payload||jsonb_build_object('request_id',gen_random_uuid(),'title','Lunch',
    'amount','47000'));
  perform public.ap_bank_future('schedule_add',payload||jsonb_build_object('request_id',gen_random_uuid(),'title','Payday',
    'amount','1000000','date','2026-01-05','kind','income','cadence','once'));
  perform public.ap_bank_future('schedule_add',payload||jsonb_build_object('request_id',gen_random_uuid(),'title','Bill',
    'amount','200000','date','2026-01-06','kind','bill','cadence','once'));
  if public.ap_bank_future('quote','{"amount":"900000","months":3}')->>'total' is distinct from '921600' then
    raise exception 'Loan quote calculation failed';
  end if;
  perform public.ap_bank_future('loan_open',payload||jsonb_build_object('request_id',gen_random_uuid(),'title','QA loan',
    'amount','900000','months',3,'autopay',true));

  view:=public.ap_bank_future('advance',payload||jsonb_build_object('request_id',advance_key,'days',31));
  if view->>'date' is distinct from '2026-02-01'
    or view->>'wallet' is distinct from '3546498'
    or view->>'savings' is distinct from '705109'
    or view->'terms'->0->>'status' is distinct from 'matured'
    or view->'goals'->0->>'saved' is distinct from '100000'
    or view->'loans'->0->>'remaining' is distinct from '614400' then
    raise exception 'Future Day processing produced incorrect balances';
  end if;
  if public.ap_bank_future('advance',payload||jsonb_build_object('request_id',advance_key,'days',31)) is distinct from view then
    raise exception 'Clock advancement was not idempotent';
  end if;
  if public.ap_bank('overview')->'accounts' <> '[]'::jsonb then raise exception 'Scenario leaked into the bank ledger'; end if;

  perform set_config('request.jwt.claims','{"sub":"a3000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
  begin
    perform public.ap_bank_future('get',payload);
    raise exception 'An unrelated user retrieved the scenario';
  exception when sqlstate 'PT404' then null;
  end;
  if public.ap_bank_future('list') <> '[]'::jsonb then raise exception 'Scenario list exposed another user''s scenario'; end if;
end $$;
reset role;
rollback;
select 'AP Bank hosted Future Lab passed; synthetic data rolled back' as result, public.ap_bank_health() as health;
