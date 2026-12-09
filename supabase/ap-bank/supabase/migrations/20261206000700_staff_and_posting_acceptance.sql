-- A deferred trigger runs when the API request commits, after its RPC definer returns.
-- The journal owner validates both lines without giving callers direct ledger access.
set role ap_ledger;
alter function ap_ledger.check_lines() security definer;

create function ap_ledger.search_window(book uuid, ledger_id uuid, bank_ref uuid,
  from_time timestamptz, through_time timestamptz) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'reference',j.origin_id,'kind',j.kind,
    'amount',j.amount::text,'postedAt',j.posted_at,'reason',j.reason,'originalId',j.original_id)
    order by j.posted_at desc,j.id desc),'[]'::jsonb)
  from (select * from ap_ledger.journal where dataset_id=book
    and (ledger_id is null or ledger_id in (debit_id,credit_id))
    and (bank_ref is null or bank_ref in (id,origin_id))
    and (from_time is null or posted_at>=from_time)
    and (through_time is null or posted_at<through_time)
    order by posted_at desc,id desc limit 100) j
$$;

create or replace function ap_ledger.search(book uuid, ledger_id uuid, bank_ref uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select ap_ledger.search_window(book,ledger_id,bank_ref,null,null)
$$;
grant execute on function ap_ledger.search_window(uuid,uuid,uuid,timestamptz,timestamptz) to ap_gateway;
reset role;

-- The test-user designation sits in admin-controlled Auth metadata.
create function ap_access.is_test_user(subject uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from auth.users where id=subject and email_confirmed_at is not null
    and raw_app_meta_data->'ap_bank_test'='true'::jsonb)
$$;
revoke all on function ap_access.is_test_user(uuid) from public,anon,authenticated,service_role;
grant execute on function ap_access.is_test_user(uuid) to ap_accounts;

set role ap_accounts;
create function ap_accounts.provision_test_account(book uuid, subject uuid, target uuid, account_kind text, label text)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  perform ap_access.require_staff(book,subject,array['owner','operator']);
  if not ap_access.is_test_user(target) then
    raise exception 'Select a verified, administrator-designated test user' using errcode='42501';
  end if;
  return ap_accounts.onboard(book,target,account_kind,label);
end $$;
grant execute on function ap_accounts.provision_test_account(uuid,uuid,uuid,text,text) to ap_gateway;

create or replace function ap_accounts.directory(book uuid, subject uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  perform ap_access.require_staff(book,subject,array['owner','operator','teller']);
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'number',a.number::text,'name',p.name,'kind',p.kind,
    'status',a.status,'balance',ap_ledger.balance_of(a.ledger_id)::text,'demoEligible',ap_access.is_test_user(p.user_id))
    order by a.number),'[]'::jsonb)
  into result from ap_accounts.account a join ap_accounts.profile p on p.id=a.profile_id where a.dataset_id=book;
  return result;
end $$;

create or replace function ap_accounts.fund(book uuid, subject uuid, account_id uuid, origin uuid,
  value bigint, memo text, original uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare target jsonb; offset_id uuid; privilege text;
begin
  perform ap_access.require_staff(book,subject,array['owner','operator']);
  privilege:=ap_access.staff_role(book,subject);
  perform ap_accounts.lock_accounts(book,array[account_id]);
  target:=ap_accounts.get_account(book,account_id);
  if target is null or target->>'status'<>'active' then
    raise exception 'Account is unavailable' using errcode='PT404';
  end if;
  if privilege='operator' and (value<=0 or original is not null or not ap_access.is_test_user((target->>'owner')::uuid)) then
    raise exception 'Operators may only add funds to designated test accounts' using errcode='42501';
  end if;
  select ledger_id into offset_id from ap_accounts.funding_account where dataset_id=book;
  if value<0 then
    return ap_ledger.post(book,'correction',origin,(target->>'ledgerId')::uuid,offset_id,-value,subject,memo,original);
  end if;
  return ap_ledger.post(book,case when original is null then 'seed' else 'correction' end,
    origin,offset_id,(target->>'ledgerId')::uuid,value,subject,memo,original);
end $$;
reset role;

grant create on schema public to ap_gateway;
set role ap_gateway;
create or replace function public.ap_bank(command text, input jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  subject uuid:=ap_access.actor();
  book uuid:=ap_access.default_dataset();
  account_id uuid:=(input->>'account_id')::uuid;
  reference uuid:=(input->>'reference')::uuid;
  point_id uuid:=(input->>'point_id')::uuid;
  account_data jsonb; result jsonb; txn uuid; start_at timestamptz; end_at timestamptz;
begin
  case command
    when 'overview' then
      return jsonb_build_object('userId',subject,'accounts',ap_accounts.visible(book,subject),'staffRole',ap_access.staff_role(book,subject));
    when 'open_account' then
      return jsonb_build_object('id',ap_accounts.onboard(book,subject,input->>'kind',input->>'name'));
    when 'open_additional_account' then
      return jsonb_build_object('id',ap_accounts.open_additional(book,subject,input->>'kind',reference));
    when 'activity' then
      account_data:=ap_accounts.owned(book,subject,account_id);
      return ap_ledger.activity(book,(account_data->>'ledgerId')::uuid,(input->>'before_time')::timestamptz,
        (input->>'before_id')::uuid,(input->>'limit')::integer);
    when 'receipt' then
      account_data:=ap_accounts.owned(book,subject,account_id);
      result:=ap_ledger.transaction_for(book,(account_data->>'ledgerId')::uuid,reference);
      if result is null then raise exception 'Receipt is unavailable' using errcode='PT404'; end if;
      if result->>'kind'='deposit' then
        result:=result||jsonb_build_object('channel',ap_cash.deposit_json(book,(result->>'reference')::uuid)->>'point');
      end if;
      return result||jsonb_build_object('accountName',account_data->>'name','accountNumber',account_data->>'number');
    when 'deposit_request' then
      return jsonb_build_object('id',ap_cash.request_deposit(book,subject,account_id,ap_access.amount(input->>'amount'),reference));
    when 'deposits' then return ap_cash.list_deposits(book,subject,false);
    when 'deposit_cancel' then return ap_cash.cancel(book,subject,reference);
    when 'payment_create' then
      perform ap_accounts.owned(book,subject,account_id);
      return ap_qr.create_payment(book,account_id,null,ap_access.amount(input->>'amount'),input->>'description',reference);
    when 'payment_status' then
      result:=ap_qr.payer_status(book,subject,reference);
      if result->>'payment' is null then raise exception 'Payment reference is unavailable' using errcode='PT404'; end if;
      if jsonb_array_length(result->'attempts')=0 then
        result:=jsonb_set(result,'{payment}',(result->'payment')-'journalId');
      end if;
      return result;
    when 'payment_approve' then return ap_qr.approve(book,subject,reference,account_id,(input->>'attempt_id')::uuid);
    when 'payment_submit' then return ap_qr.submit(book,'payer',subject,(input->>'attempt_id')::uuid,(input->>'request_key')::uuid);
    when 'merchant_payments' then
      account_data:=ap_accounts.owned(book,subject,account_id);
      if account_data->>'kind'<>'merchant' then raise exception 'Merchant account required' using errcode='42501'; end if;
      start_at:=(input->>'start_at')::timestamptz;
      end_at:=(input->>'end_at')::timestamptz;
      if start_at is not null and end_at is not null and start_at>=end_at then
        raise exception 'Select a valid export period' using errcode='22023';
      end if;
      return ap_qr.merchant_payments(book,account_id,start_at,end_at,(input->>'limit')::integer);
    when 'report_create' then return ap_records.create_report(book,subject,reference,input->>'description');
    when 'reports' then return ap_records.reports(book,subject,false);
    when 'integration' then return ap_integrations.manage(book,subject,input->>'command',input);
    when 'staff_open_test_account' then
      txn:=ap_accounts.provision_test_account(book,subject,(input->>'user_id')::uuid,input->>'kind',input->>'name');
      perform ap_records.audit(book,subject,'account.test_provisioned',txn,jsonb_build_object('kind',input->>'kind'));
      return jsonb_build_object('id',txn);
    when 'staff_accounts' then return ap_accounts.directory(book,subject);
    when 'staff_transactions' then
      perform ap_access.require_staff(book,subject,array['owner','operator']);
      if account_id is not null then
        account_data:=ap_accounts.get_account(book,account_id);
        if account_data is null then raise exception 'Account is unavailable' using errcode='PT404'; end if;
      end if;
      start_at:=(input->>'start_at')::timestamptz;
      end_at:=(input->>'end_at')::timestamptz;
      if start_at is not null and end_at is not null and start_at>=end_at then
        raise exception 'Select a valid transaction period' using errcode='22023';
      end if;
      return ap_ledger.search_window(book,(account_data->>'ledgerId')::uuid,reference,start_at,end_at);
    when 'staff_deposits' then return ap_cash.list_deposits(book,subject,true);
    when 'staff_cash_points' then return ap_cash.points(book,subject);
    when 'staff_cash_accept' then return ap_cash.accept_cash(book,subject,reference,point_id,
      ap_access.amount(input->>'amount'),input->>'evidence',coalesce((input->>'review')::boolean,false));
    when 'staff_cash_post' then return ap_cash.post_cash(book,subject,reference);
    when 'staff_cash_return' then return ap_cash.return_cash(book,subject,reference,input->>'reason');
    when 'staff_session' then return ap_cash.manage_session(book,subject,point_id,input->>'action',
      case when input->>'total'='0' then 0 when input->>'total' is not null then ap_access.amount(input->>'total') end,input->>'reason');
    when 'staff_account_status' then
      result:=ap_accounts.set_status(book,subject,account_id,input->>'status');
      perform ap_records.audit(book,subject,'account.status',account_id,jsonb_build_object('status',input->>'status'));
      return result;
    when 'staff_fund' then
      if coalesce(length(trim(input->>'reason')),0)<3 then
        raise exception 'Enter a funding or correction reason' using errcode='22023';
      end if;
      if input->>'original' is not null then
        account_data:=ap_accounts.get_account(book,account_id);
        if ap_ledger.transaction_for(book,(account_data->>'ledgerId')::uuid,(input->>'original')::uuid) is null then
          raise exception 'Original transaction is unavailable for this account' using errcode='PT404';
        end if;
      end if;
      if input->>'direction'='decrease' and input->>'original' is null then
        raise exception 'A correction requires the original transaction reference' using errcode='22023';
      end if;
      txn:=ap_accounts.fund(book,subject,account_id,reference,ap_access.amount(input->>'amount')*
        case when input->>'direction'='decrease' then -1 else 1 end,input->>'reason',(input->>'original')::uuid);
      perform ap_records.audit(book,subject,'account.adjustment',account_id,jsonb_build_object('transaction',txn));
      return jsonb_build_object('journalId',txn);
    when 'staff_reports' then return ap_records.reports(book,subject,true);
    when 'staff_report_status' then return ap_records.resolve(book,subject,reference,input->>'status',input->>'reason');
    when 'staff_audit' then return ap_records.audit_trail(book,subject);
    when 'staff_reconcile' then
      perform ap_access.require_staff(book,subject,array['owner','operator']);
      return ap_ledger.reconcile(book);
    when 'staff_controls' then
      perform ap_access.require_staff(book,subject,array['owner','operator']);
      return to_jsonb(ap_access.control(book));
    when 'staff_set_controls' then
      result:=ap_access.set_controls(book,subject,(input->>'payment_paused')::boolean,(input->>'deposit_paused')::boolean,
        coalesce((input->>'invalidate')::boolean,false));
      perform ap_records.audit(book,subject,'security.controls',null,result);
      return result;
    when 'staff_set_role' then
      result:=ap_access.set_staff(book,subject,(input->>'user_id')::uuid,input->>'role',(input->>'enabled')::boolean);
      perform ap_records.audit(book,subject,'security.staff',(input->>'user_id')::uuid,result);
      return result;
    when 'staff_assign_teller' then
      perform ap_cash.assign(book,subject,point_id,(input->>'user_id')::uuid,(input->>'enabled')::boolean);
      return jsonb_build_object('status','saved');
    else raise exception 'AP Bank operation is unavailable' using errcode='PT404';
  end case;
end $$;

create or replace function public.ap_bank_health() returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('service','AP Bank','version','0.2.2','mode','simulation')
$$;

reset role;
revoke create on schema public from ap_gateway;
notify pgrst,'reload schema';
