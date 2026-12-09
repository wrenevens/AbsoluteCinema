-- Exercises real PostgreSQL and rolls back all synthetic identities and transactions.
begin;
do $$
declare payer uuid:=gen_random_uuid(); seller uuid:=gen_random_uuid(); staff uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
  payer_account uuid; seller_account uuid; other_account uuid; posted_id uuid; point uuid; deposit uuid:=gen_random_uuid();
  payment uuid:=gen_random_uuid(); attempt uuid:=gen_random_uuid(); request_key uuid:=gen_random_uuid();
  competing_attempt uuid:=gen_random_uuid(); competing_key uuid:=gen_random_uuid();
  result jsonb; replay jsonb; subject uuid;
begin
  foreach subject in array array[payer,seller,staff,other] loop
    insert into auth.users(id,email,email_confirmed_at) values(subject,subject::text||'@apbank-smoke.test',now());
  end loop;
  insert into ap_access.staff values(ap_access.default_dataset(),staff,'owner',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',payer,'role','authenticated')::text,true);
  payer_account:=(public.ap_bank('open_account','{"kind":"personal","name":"Smoke Test Customer"}')->>'id')::uuid;
  perform public.ap_bank('deposit_request',jsonb_build_object('account_id',payer_account,'amount','100000','reference',deposit));
  perform set_config('request.jwt.claims',jsonb_build_object('sub',staff,'role','authenticated')::text,true);
  point:=(public.ap_bank('staff_cash_points')->0->>'id')::uuid;
  perform public.ap_bank('staff_cash_accept',jsonb_build_object('point_id',point,'reference',deposit,'amount','100000','evidence',deposit));
  result:=public.ap_bank('staff_cash_post',jsonb_build_object('reference',deposit));
  if result->>'status' is distinct from 'posted' then raise exception 'Deposit did not post'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',seller,'role','authenticated')::text,true);
  seller_account:=(public.ap_bank('open_account','{"kind":"merchant","name":"Smoke Test Merchant"}')->>'id')::uuid;
  perform public.ap_bank('payment_create',jsonb_build_object('account_id',seller_account,'reference',payment,'amount','50000'));
  perform set_config('request.jwt.claims',jsonb_build_object('sub',other,'role','authenticated')::text,true);
  other_account:=(public.ap_bank('open_account','{"kind":"personal","name":"Smoke Test Competing Payer"}')->>'id')::uuid;
  perform public.ap_bank('payment_approve',jsonb_build_object('account_id',other_account,'reference',payment,'attempt_id',competing_attempt));
  perform set_config('request.jwt.claims',jsonb_build_object('sub',payer,'role','authenticated')::text,true);
  perform public.ap_bank('payment_approve',jsonb_build_object('account_id',payer_account,'reference',payment,'attempt_id',attempt));
  result:=public.ap_bank('payment_submit',jsonb_build_object('attempt_id',attempt,'request_key',request_key));
  replay:=public.ap_bank('payment_submit',jsonb_build_object('attempt_id',attempt,'request_key',request_key));
  if result->>'status' is distinct from 'completed' or result<>replay then raise exception 'Payment did not post exactly once'; end if;
  posted_id:=(result->>'journalId')::uuid;
  if public.ap_bank_receipt(payer_account,posted_id)->>'recipient' is distinct from 'Smoke Test Merchant' then
    raise exception 'Receipt did not contain the merchant';
  end if;
  if public.ap_bank('overview')->'accounts'->0->>'balance' is distinct from '50000' then raise exception 'Payer balance mismatch'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',other,'role','authenticated')::text,true);
  result:=public.ap_bank('payment_status',jsonb_build_object('reference',payment));
  if (result->'payment') ? 'journalId' or result->'attempts'->0->>'status' is distinct from 'declined' then
    raise exception 'Competing payer received the wrong status';
  end if;
  result:=public.ap_bank('payment_submit',jsonb_build_object('attempt_id',competing_attempt,'request_key',competing_key));
  replay:=public.ap_bank('payment_submit',jsonb_build_object('attempt_id',competing_attempt,'request_key',competing_key));
  if result->>'status' is distinct from 'declined' or result ? 'journalId' or result<>replay then
    raise exception 'Competing attempt did not preserve its own outcome';
  end if;
  begin
    perform public.ap_bank_receipt(other_account,posted_id);
    raise exception 'Competing payer could read the winner''s receipt';
  exception when sqlstate 'PT404' then null;
  end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',seller,'role','authenticated')::text,true);
  if public.ap_bank('overview')->'accounts'->0->>'balance' is distinct from '50000' then raise exception 'Merchant balance mismatch'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',staff,'role','authenticated')::text,true);
  if jsonb_array_length(public.ap_bank('staff_reconcile')->'differences')<>0 then raise exception 'Reconciliation failed'; end if;
  if has_function_privilege('anon','public.ap_bank(text,jsonb)','execute') or has_schema_privilege('authenticated','ap_ledger','usage')
    or has_function_privilege('anon','public.ap_bank_receipt(uuid,uuid)','execute') then
    raise exception 'Unexpected application role privileges';
  end if;
end $$;
set constraints all immediate;
rollback;
select 'AP Bank hosted smoke passed; synthetic data rolled back' as result;
