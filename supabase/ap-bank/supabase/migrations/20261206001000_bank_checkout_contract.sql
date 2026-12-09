-- Versioned AP Bank integration extension. No Payment Service table access.
set role ap_ledger;
alter table ap_ledger.journal drop constraint journal_kind_check;
alter table ap_ledger.journal add constraint journal_kind_check check(kind in ('deposit','payment','seed','correction','refund'));
create or replace function ap_ledger.post(book uuid, movement text, origin uuid, debit uuid, credit uuid,
  value bigint, subject uuid, memo text default null, original uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare existing ap_ledger.journal; transaction_id uuid; debit_type text; credit_type text;
begin
  if value <= 0 or value is null or debit = credit then
    raise exception 'Invalid journal lines' using errcode='22023';
  end if;
  perform account_id from ap_ledger.balance where account_id in (debit,credit) order by account_id for update;
  select * into existing from ap_ledger.journal where dataset_id=book and kind=movement and origin_id=origin;
  if found then
    if (existing.debit_id,existing.credit_id,existing.amount,existing.actor,existing.reason,existing.original_id)
      is distinct from (debit,credit,value,subject,memo,original) then
      raise exception 'Bank reference already has a different posting' using errcode='23505';
    end if;
    return existing.id;
  end if;
  select kind into debit_type from ap_ledger.account where id=debit and dataset_id=book;
  select kind into credit_type from ap_ledger.account where id=credit and dataset_id=book;
  if debit_type is null or credit_type is null or not (
    (movement='deposit' and debit_type='cash' and credit_type='liability') or
    (movement in ('payment','refund') and debit_type='liability' and credit_type='liability' and (movement<>'refund' or original is not null)) or
    (movement='seed' and debit_type='funding' and credit_type='liability') or
    (movement='correction' and ((debit_type='funding' and credit_type='liability') or
      (debit_type='liability' and credit_type='funding')) and length(trim(memo)) >= 3)
  ) then
    raise exception 'Posting type does not permit these accounts' using errcode='22023';
  end if;
  if (debit_type='liability' and ap_ledger.balance_of(debit)<value) or
     (credit_type='cash' and ap_ledger.balance_of(credit)<value) then
    raise exception 'Insufficient funds' using errcode='AP002';
  end if;
  insert into ap_ledger.journal(dataset_id,kind,origin_id,debit_id,credit_id,amount,actor,reason,original_id)
    values(book,movement,origin,debit,credit,value,subject,memo,original) returning id into transaction_id;
  insert into ap_ledger.entry values(transaction_id,debit,'debit',value),(transaction_id,credit,'credit',value);
  update ap_ledger.balance set amount=amount + case when debit_type='liability' then -value else value end where account_id=debit;
  update ap_ledger.balance set amount=amount + case when credit_type='liability' then value else -value end where account_id=credit;
  return transaction_id;
end $$;


reset role;
set role ap_qr;
alter table ap_qr.payment drop constraint payment_status_check;
alter table ap_qr.payment add constraint payment_status_check check(status in ('open','completed','cancelled'));
alter table ap_qr.payment add column cancelled_at timestamptz;
create table ap_qr.refund (
  id uuid primary key,
  payment_id uuid not null references ap_qr.payment,
  amount bigint not null check(amount>0),
  journal_id uuid not null,
  created_at timestamptz not null default clock_timestamp()
);
alter table ap_qr.refund enable row level security;
revoke all on ap_qr.refund from public,anon,authenticated,service_role;

create function ap_qr.create_checkout(book uuid, receiver uuid, application uuid, value bigint, label text, reference uuid, deadline timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare previous ap_qr.payment; destination jsonb; caption text:=trim(coalesce(label,''));
begin
  -- Serialize same-reference retries before checking the deadline, including a lost response.
  perform pg_advisory_xact_lock(hashtextextended(reference::text,0));
  select * into previous from ap_qr.payment where id=reference;
  if found then
    if (previous.dataset_id,previous.recipient,previous.integration,previous.amount,previous.description,previous.expires_at)
      is distinct from (book,receiver,application,value,caption,deadline) then
      raise exception 'Checkout reference has different parameters' using errcode='PT409';
    end if;
    return ap_qr.integration_status(book,application,reference);
  end if;
  if deadline is null or deadline<=clock_timestamp() or deadline>clock_timestamp()+interval '30 minutes' then
    raise exception 'Checkout deadline is unavailable' using errcode='PT409';
  end if;
  if (ap_access.control(book)).payment_paused then raise exception 'QR payments are paused' using errcode='PT409'; end if;
  perform ap_accounts.lock_accounts(book,array[receiver]);
  destination:=ap_accounts.get_account(book,receiver);
  if destination is null or destination->>'kind'<>'merchant' or destination->>'status'<>'active' then
    raise exception 'An active merchant account is required' using errcode='PT409';
  end if;
  insert into ap_qr.payment(id,dataset_id,recipient,integration,amount,description,expires_at)
    values(reference,book,receiver,application,value,caption,deadline);
  return ap_qr.integration_status(book,application,reference);
end $$;

create function ap_qr.cancel_checkout(book uuid, application uuid, reference uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare payment ap_qr.payment;
begin
  -- Same lock as create_checkout fences a timed-out create arriving after cancellation.
  perform pg_advisory_xact_lock(hashtextextended(reference::text,0));
  select * into payment from ap_qr.payment where dataset_id=book and id=reference and integration=application for update;
  if not found then raise exception 'Payment reference is unavailable' using errcode='PT404'; end if;
  if payment.status='open' then
    update ap_qr.payment set status='cancelled',cancelled_at=clock_timestamp() where id=reference;
    update ap_qr.attempt set status='declined',reason='Payment was cancelled' where payment_id=reference and status='approved';
  end if;
  return ap_qr.integration_status(book,application,reference);
end $$;

create function ap_qr.refund_status(book uuid, application uuid, reference uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  select jsonb_build_object('id',r.id,'paymentId',p.id,'amount',r.amount::text,'status','completed','journalId',r.journal_id,'createdAt',r.created_at)
    into result from ap_qr.refund r join ap_qr.payment p on p.id=r.payment_id
    where r.id=reference and p.dataset_id=book and p.integration=application;
  if result is null then raise exception 'Refund reference is unavailable' using errcode='PT404'; end if;
  return result;
end $$;

create function ap_qr.refund_checkout(book uuid, application uuid, subject uuid, reference uuid, refund_id uuid, value bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare payment ap_qr.payment; prior ap_qr.refund; payer_account uuid; debit jsonb; credit jsonb; posted uuid; total numeric;
begin
  select * into payment from ap_qr.payment where dataset_id=book and id=reference and integration=application for update;
  if not found then raise exception 'Payment reference is unavailable' using errcode='PT404'; end if;
  select * into prior from ap_qr.refund where id=refund_id;
  if found then
    if prior.payment_id<>reference or prior.amount<>value then raise exception 'Refund reference has different parameters' using errcode='PT409'; end if;
    return ap_qr.refund_status(book,application,refund_id);
  end if;
  if payment.status<>'completed' then raise exception 'Only completed payments can be refunded' using errcode='PT409'; end if;
  select coalesce(sum(amount),0) into total from ap_qr.refund where payment_id=reference;
  if value is null or value<=0 or total+value>payment.amount then raise exception 'Refund exceeds captured amount' using errcode='PT409'; end if;
  select payer into payer_account from ap_qr.attempt where payment_id=reference and status='posted';
  if payer_account is null then raise exception 'Original payer is unavailable' using errcode='PT409'; end if;
  perform ap_accounts.lock_accounts(book,array[payment.recipient,payer_account]);
  debit:=ap_accounts.get_account(book,payment.recipient);
  credit:=ap_accounts.get_account(book,payer_account);
  if debit->>'status'<>'active' or credit->>'status'<>'active' then raise exception 'A refund account is unavailable' using errcode='PT409'; end if;
  if (ap_access.control(book)).payment_paused then raise exception 'Refunds are paused' using errcode='PT409'; end if;
  posted:=ap_ledger.post(book,'refund',refund_id,(debit->>'ledgerId')::uuid,(credit->>'ledgerId')::uuid,value,subject,'Merchant refund',payment.journal_id);
  insert into ap_qr.refund(id,payment_id,amount,journal_id) values(refund_id,reference,value,posted);
  perform ap_records.audit(book,subject,'payment.refunded',reference,jsonb_build_object('refundId',refund_id,'transaction',posted));
  perform ap_records.publish(book,'payment.refunded',reference,posted);
  return ap_qr.refund_status(book,application,refund_id);
end $$;
create or replace function ap_qr.submit(book uuid, principal_kind text, principal uuid, attempt_id uuid, retry_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  attempt ap_qr.attempt;
  payment ap_qr.payment;
  settings ap_access.controls;
  previous ap_qr.submission;
  payer_data jsonb;
  payee_data jsonb;
  posted uuid;
  decline text;
  result jsonb;
begin
  settings:=ap_access.control(book);
  select * into attempt from ap_qr.attempt where id=attempt_id;
  select * into payment from ap_qr.payment where id=attempt.payment_id and dataset_id=book;
  if payment.id is null or principal is null or not (
    (principal_kind='payer' and payment.integration is null and attempt.approved_by=principal) or
    (principal_kind='integration' and payment.integration is not null and payment.integration=principal)) then
    raise exception 'Payment attempt is unavailable' using errcode='PT404';
  end if;

  insert into ap_qr.submission(dataset_id,actor_type,actor_id,request_key,attempt_id)
    values(book,principal_kind,principal,retry_key,attempt_id) on conflict do nothing;
  select * into previous from ap_qr.submission
    where dataset_id=book and actor_type=principal_kind and actor_id=principal and request_key=retry_key for update;
  if previous.attempt_id<>attempt_id then
    raise exception 'Request key is already bound to another attempt' using errcode='PT409';
  end if;
  if previous.outcome->>'status'='declined' then return previous.outcome; end if;

  select p.* into payment from ap_qr.payment p where p.id=payment.id and p.dataset_id=book for update;
  select * into attempt from ap_qr.attempt where id=attempt_id for update;
  if attempt.status='posted' then
    if previous.outcome is not null then return previous.outcome; end if;
    result:=jsonb_build_object('status','completed','paymentId',payment.id,'journalId',payment.journal_id);
  elsif attempt.status='declined' then
    result:=jsonb_build_object('status','declined','paymentId',payment.id,'reason',attempt.reason);
  else
    if payment.status='completed' then
      decline:='Payment was completed by another attempt';
    elsif payment.status='cancelled' then
      decline:='Payment was cancelled';
    elsif settings.payment_paused then
      raise exception 'QR submission is paused. Retry this attempt after it resumes.' using errcode='PT409';
    else
      perform ap_accounts.lock_accounts(book,array[attempt.payer,payment.recipient]);
      payer_data:=ap_accounts.get_account(book,attempt.payer);
      payee_data:=ap_accounts.get_account(book,payment.recipient);
      decline:=case when attempt.approval_revision<settings.approval_revision then 'Approval must be renewed'
        when least(payment.expires_at,attempt.expires_at)<=clock_timestamp() then 'Payment or approval has expired'
        when payer_data->>'owner' is distinct from attempt.approved_by::text or payer_data->>'status' is distinct from 'active'
          or payee_data->>'status' is distinct from 'active' then 'An account is unavailable' end;
      if decline is null then
        begin
          posted:=ap_ledger.post(book,'payment',payment.id,(payer_data->>'ledgerId')::uuid,(payee_data->>'ledgerId')::uuid,
            payment.amount,attempt.approved_by,null,null);
        exception when sqlstate 'AP002' then decline:='Insufficient funds';
        end;
      end if;
    end if;

    if decline is not null then
      update ap_qr.attempt a set status='declined',reason=decline where a.id=attempt.id;
      perform ap_records.audit(book,attempt.approved_by,'payment.declined',payment.id,jsonb_build_object('reason',decline));
      result:=jsonb_build_object('status','declined','paymentId',payment.id,'reason',decline);
    else
      update ap_qr.attempt a set status='posted' where a.id=attempt.id;
      update ap_qr.payment p set status='completed',journal_id=posted where p.id=payment.id;
      perform ap_records.audit(book,attempt.approved_by,'payment.posted',payment.id,jsonb_build_object('transaction',posted));
      perform ap_records.publish(book,'payment.posted',payment.id,posted);
      result:=jsonb_build_object('status','completed','paymentId',payment.id,'journalId',posted);
    end if;
  end if;

  -- Correct a legacy cached success if this attempt never posted.
  update ap_qr.submission set outcome=result
    where dataset_id=book and actor_type=principal_kind and actor_id=principal and request_key=retry_key;
  return result;
end $$;


reset role;
grant execute on function ap_qr.create_checkout(uuid,uuid,uuid,bigint,text,uuid,timestamptz),ap_qr.cancel_checkout(uuid,uuid,uuid),
  ap_qr.refund_checkout(uuid,uuid,uuid,uuid,uuid,bigint),ap_qr.refund_status(uuid,uuid,uuid) to ap_integrations;
set role ap_integrations;
create or replace function ap_integrations.dispatch(credential_value text, command text, input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare app ap_integrations.app; token_id uuid; expected bytea; supplied bytea;
begin
  if credential_value is null or credential_value !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[0-9a-f]{64}$' then
    raise exception 'Integration credential is invalid' using errcode='28000';
  end if;
  token_id:=split_part(credential_value,'.',1)::uuid;
  supplied:=sha256(convert_to(split_part(credential_value,'.',2),'UTF8'));
  select a.* into app from ap_integrations.app a join ap_integrations.credential c on c.app_id=a.id where c.id=token_id and a.status='active' for share of a;
  select verifier into expected from ap_integrations.credential where id=token_id and app_id=app.id and revoked_at is null for share;
  if app.id is null or expected is distinct from supplied then
    raise exception 'Integration credential is invalid' using errcode='28000';
  end if;
  case command
    when 'create_payment' then
      return ap_qr.create_payment(app.dataset_id,app.recipient,app.id,ap_access.amount(input->>'amount'),input->>'description',(input->>'reference')::uuid);
    when 'create_checkout' then
      return ap_qr.create_checkout(app.dataset_id,app.recipient,app.id,ap_access.amount(input->>'amount'),input->>'description',(input->>'reference')::uuid,(input->>'expiresAt')::timestamptz);
    when 'cancel_payment' then
      return ap_qr.cancel_checkout(app.dataset_id,app.id,(input->>'reference')::uuid);
    when 'refund_payment' then
      return ap_qr.refund_checkout(app.dataset_id,app.id,app.owner,(input->>'reference')::uuid,(input->>'refund_id')::uuid,ap_access.amount(input->>'amount'));
    when 'refund_status' then
      return ap_qr.refund_status(app.dataset_id,app.id,(input->>'refund_id')::uuid);
    when 'payment_status' then
      if ap_qr.integration_receiver(app.dataset_id,app.id,(input->>'reference')::uuid,false) is distinct from app.recipient then
        raise exception 'Payment reference is unavailable' using errcode='PT404';
      end if;
      return ap_qr.integration_status(app.dataset_id,app.id,(input->>'reference')::uuid);
    when 'submit_payment' then
      if ap_qr.integration_receiver(app.dataset_id,app.id,(input->>'attempt_id')::uuid,true) is distinct from app.recipient then
        raise exception 'Payment attempt is unavailable' using errcode='PT404';
      end if;
      return ap_qr.submit(app.dataset_id,'integration',app.id,(input->>'attempt_id')::uuid,(input->>'request_key')::uuid);
    else raise exception 'Integration operation is unavailable' using errcode='PT404';
  end case;
end $$;

reset role;
notify pgrst,'reload schema';
