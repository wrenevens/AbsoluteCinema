set role ap_access;
create function ap_access.set_staff(book uuid, subject uuid, target uuid, new_role text, active boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform ap_access.require_staff(book,subject,array['owner']);
  if target=subject or new_role not in ('operator','teller') or new_role is null or active is null or
     not exists(select 1 from auth.users where id=target and email_confirmed_at is not null) or
     ap_access.staff_role(book,target)='owner' then
    raise exception 'Select a verified user for the teller or operator role' using errcode='22023';
  end if;
  insert into ap_access.staff(dataset_id,user_id,role,enabled) values(book,target,new_role,active)
    on conflict(dataset_id,user_id) do update set role=excluded.role,enabled=excluded.enabled;
  return jsonb_build_object('userId',target,'role',new_role,'enabled',active);
end $$;
reset role;
grant execute on function ap_access.set_staff(uuid,uuid,uuid,text,boolean) to ap_gateway;

grant usage,create on schema public to ap_gateway;
set role ap_gateway;

create function public.ap_bank(command text, input jsonb default '{}'::jsonb) returns jsonb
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
    when 'staff_accounts' then return ap_accounts.directory(book,subject);
    when 'staff_transactions' then
      perform ap_access.require_staff(book,subject,array['owner','operator']);
      if account_id is not null then
        account_data:=ap_accounts.get_account(book,account_id);
        if account_data is null then raise exception 'Account is unavailable' using errcode='PT404'; end if;
      end if;
      return ap_ledger.search(book,(account_data->>'ledgerId')::uuid,reference);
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

create function public.ap_bank_partner(bank_key text, command text, input jsonb default '{}'::jsonb) returns jsonb
language sql security definer set search_path='' as $$
  select ap_integrations.dispatch(bank_key,command,input)
$$;

create function public.ap_bank_health() returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('service','AP Bank','version','0.2.0','mode','simulation')
$$;

revoke all on function public.ap_bank(text,jsonb), public.ap_bank_partner(text,text,jsonb), public.ap_bank_health()
  from public,anon,authenticated,service_role;
grant execute on function public.ap_bank(text,jsonb) to authenticated;
grant execute on function public.ap_bank_partner(text,text,jsonb),public.ap_bank_health() to anon,authenticated;

reset role;
revoke create on schema public from ap_gateway;

-- Tables stay private. RLS is an additional barrier if a later deployment changes grants.
do $$
declare item record;
begin
  for item in select schemaname,tablename from pg_catalog.pg_tables where schemaname in
    ('ap_access','ap_accounts','ap_ledger','ap_cash','ap_qr','ap_records','ap_integrations') loop
    execute format('alter table %I.%I enable row level security',item.schemaname,item.tablename);
    execute format('revoke all on table %I.%I from public,anon,authenticated,service_role',item.schemaname,item.tablename);
  end loop;
end $$;
notify pgrst,'reload schema';
