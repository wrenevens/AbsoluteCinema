set role ap_qr;

create table ap_qr.payment (
  id uuid primary key,
  dataset_id uuid not null references ap_access.dataset,
  recipient uuid not null,
  integration uuid,
  amount bigint not null check (amount>0),
  description text not null check (length(description)<=100),
  status text not null default 'open' check(status in ('open','completed')),
  journal_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default (clock_timestamp()+interval '20 minutes'),
  unique(dataset_id,id)
);
create index ap_payment_recipient on ap_qr.payment(dataset_id,recipient,created_at desc);

create table ap_qr.attempt (
  id uuid primary key,
  payment_id uuid not null references ap_qr.payment,
  payer uuid not null,
  approved_by uuid not null,
  approval_revision integer not null,
  status text not null default 'approved' check(status in ('approved','posted','declined')),
  reason text,
  approved_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null
);
create index ap_attempt_payment on ap_qr.attempt(payment_id,approved_by,approved_at desc);

create table ap_qr.submission (
  dataset_id uuid not null references ap_access.dataset,
  actor_type text not null check (actor_type in ('payer','integration')),
  actor_id uuid not null,
  request_key uuid not null,
  attempt_id uuid not null references ap_qr.attempt,
  outcome jsonb,
  primary key(dataset_id,actor_type,actor_id,request_key)
);

create function ap_qr.payment_json(book uuid, reference uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',p.id,'recipient',ap_accounts.get_account(book,p.recipient)->>'name',
    'description',p.description,'amount',p.amount::text,'currency','VND',
    'status',case when p.status='open' and p.expires_at<=statement_timestamp() then 'expired' else p.status end,
    'journalId',p.journal_id,'createdAt',p.created_at,'expiresAt',p.expires_at)
  from ap_qr.payment p where p.dataset_id=book and p.id=reference
$$;

create function ap_qr.create_payment(book uuid, receiver uuid, integration_id uuid, value bigint, label text, reference uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare destination jsonb; previous ap_qr.payment; caption text := trim(coalesce(label,''));
begin
  if (ap_access.control(book)).payment_paused then raise exception 'QR payments are paused' using errcode='PT409'; end if;
  perform ap_accounts.lock_accounts(book,array[receiver]);
  destination:=ap_accounts.get_account(book,receiver);
  if destination is null or destination->>'kind'<>'merchant' or destination->>'status'<>'active' then
    raise exception 'An active merchant account is required' using errcode='PT409';
  end if;
  insert into ap_qr.payment(id,dataset_id,recipient,integration,amount,description) values(reference,book,receiver,integration_id,value,caption)
    on conflict(id) do nothing;
  select * into previous from ap_qr.payment where id=reference and dataset_id=book;
  if not found or (previous.recipient,previous.integration,previous.amount,previous.description) is distinct from
      (receiver,integration_id,value,caption) then
    raise exception 'This payment reference is already in use' using errcode='PT409';
  end if;
  return ap_qr.payment_json(book,reference);
end $$;

create function ap_qr.approve(book uuid, subject uuid, reference uuid, payer_account uuid, attempt_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare payment ap_qr.payment; origin jsonb; attempt ap_qr.attempt; settings ap_access.controls;
begin
  settings:=ap_access.control(book);
  select * into payment from ap_qr.payment where dataset_id=book and id=reference for update;
  if not found then raise exception 'Payment reference is unavailable' using errcode='PT404'; end if;
  perform ap_accounts.lock_accounts(book,array[payer_account]);
  origin:=ap_accounts.owned(book,subject,payer_account);
  if settings.payment_paused or payment.status<>'open' or payment.expires_at<=clock_timestamp() or origin->>'status'<>'active' or payer_account=payment.recipient then
    raise exception 'This payment is unavailable for approval' using errcode='PT409';
  end if;
  insert into ap_qr.attempt(id,payment_id,payer,approved_by,approval_revision,expires_at)
  values(attempt_id,reference,payer_account,subject,settings.approval_revision,least(payment.expires_at,clock_timestamp()+interval '5 minutes'))
  on conflict(id) do nothing;
  select * into attempt from ap_qr.attempt where id=attempt_id and payment_id=reference and approved_by=subject and payer=payer_account;
  if not found then raise exception 'Attempt identifier is already in use' using errcode='PT409'; end if;
  perform ap_records.audit(book,subject,'payment.approved',reference,jsonb_build_object('attempt',attempt_id));
  return (to_jsonb(attempt)-'approved_by'-'payer') || jsonb_build_object('requiresIntegration',payment.integration is not null);
end $$;

create function ap_qr.submit(book uuid, principal_kind text, principal uuid, attempt_id uuid, retry_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare attempt ap_qr.attempt; payment ap_qr.payment; settings ap_access.controls; previous ap_qr.submission;
  payer_data jsonb; payee_data jsonb; posted uuid; decline text; result jsonb;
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
  select * into previous from ap_qr.submission where dataset_id=book and actor_type=principal_kind and actor_id=principal and request_key=retry_key for update;
  if previous.attempt_id<>attempt_id then
    raise exception 'Request key is already bound to another attempt' using errcode='PT409';
  end if;
  if previous.outcome is not null then return previous.outcome; end if;
  select p.* into payment from ap_qr.payment p where p.id=payment.id and p.dataset_id=book for update;
  select * into attempt from ap_qr.attempt where id=attempt_id for update;
  if payment.status='completed' then
    result:=jsonb_build_object('status','completed','paymentId',payment.id,'journalId',payment.journal_id);
  elsif attempt.status='declined' then
    result:=jsonb_build_object('status','declined','paymentId',payment.id,'reason',attempt.reason);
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
  update ap_qr.submission set outcome=result where dataset_id=book and actor_type=principal_kind and actor_id=principal and request_key=retry_key;
  return result;
end $$;

create function ap_qr.payer_status(book uuid, subject uuid, reference uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('payment',ap_qr.payment_json(book,reference),
    'attempts',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'status',a.status,'reason',a.reason,
    'expiresAt',a.expires_at) order by a.approved_at desc) from ap_qr.attempt a
    where a.approved_by=subject and a.payment_id=reference),'[]'::jsonb))
$$;

create function ap_qr.merchant_payments(book uuid, receiver uuid, start_time timestamptz, end_time timestamptz, page_limit integer) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(ap_qr.payment_json(book,p.id) order by p.created_at desc),'[]'::jsonb)
    from (select id,created_at from ap_qr.payment where dataset_id=book and recipient=receiver
      and (start_time is null or created_at>=start_time) and (end_time is null or created_at<end_time)
      order by created_at desc,id desc limit least(greatest(coalesce(page_limit,50),1),5000)) p
$$;

create function ap_qr.integration_status(book uuid, application uuid, reference uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from ap_qr.payment where dataset_id=book and id=reference and integration=application) then
    raise exception 'Payment reference is unavailable' using errcode='PT404';
  end if;
  return ap_qr.payment_json(book,reference) || jsonb_build_object('attempts',coalesce((
    select jsonb_agg(jsonb_build_object('id',a.id,'status',a.status,'expiresAt',a.expires_at) order by a.approved_at desc)
    from ap_qr.attempt a where a.payment_id=reference),'[]'::jsonb));
end $$;

create function ap_qr.integration_receiver(book uuid, application uuid, reference uuid, for_attempt boolean) returns uuid
language sql stable security definer set search_path='' as $$
  select p.recipient from ap_qr.payment p where p.dataset_id=book and p.integration=application and
  p.id=case when for_attempt then (select a.payment_id from ap_qr.attempt a where a.id=reference) else reference end
$$;

reset role;
grant usage on schema ap_qr to ap_integrations,ap_gateway;
grant execute on function ap_qr.create_payment(uuid,uuid,uuid,bigint,text,uuid),ap_qr.submit(uuid,text,uuid,uuid,uuid) to ap_integrations,ap_gateway;
grant execute on function ap_qr.approve(uuid,uuid,uuid,uuid,uuid),ap_qr.payer_status(uuid,uuid,uuid),
  ap_qr.merchant_payments(uuid,uuid,timestamptz,timestamptz,integer) to ap_gateway;
grant execute on function ap_qr.integration_status(uuid,uuid,uuid),ap_qr.integration_receiver(uuid,uuid,uuid,boolean) to ap_integrations;
grant execute on function ap_access.amount(text) to ap_integrations;

set role ap_integrations;

create table ap_integrations.app (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references ap_access.dataset,
  owner uuid not null,
  recipient uuid not null,
  label text not null check(length(label) between 2 and 80),
  status text not null default 'pending' check(status in ('pending','active','revoked')),
  created_at timestamptz not null default clock_timestamp()
);

create table ap_integrations.credential (
  id uuid primary key,
  app_id uuid not null references ap_integrations.app,
  verifier bytea not null,
  created_at timestamptz not null default clock_timestamp(),
  revoked_at timestamptz
);

create function ap_integrations.manage(book uuid, subject uuid, command text, input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare app ap_integrations.app; key_id uuid; secret text;
begin
  if command='list' then
    return (select coalesce(jsonb_agg(to_jsonb(a)-'owner'-'dataset_id' order by created_at desc),'[]'::jsonb)
      from ap_integrations.app a where a.dataset_id=book and (a.owner=subject or ap_access.staff_role(book,subject)='owner'));
  end if;
  if command='register' then
    if ap_accounts.owned(book,subject,(input->>'account_id')::uuid)->>'kind'<>'merchant' then
      raise exception 'A merchant receiving account is required' using errcode='22023';
    end if;
    insert into ap_integrations.app(dataset_id,owner,recipient,label)
    values(book,subject,(input->>'account_id')::uuid,trim(input->>'label')) returning * into app;
    return to_jsonb(app)-'dataset_id'-'owner';
  end if;
  if command in ('approve','disable') then
    perform ap_access.require_staff(book,subject,array['owner']);
    update ap_integrations.app set status=case when command='approve' then 'active' else 'revoked' end
      where dataset_id=book and id=(input->>'app_id')::uuid returning * into app;
    if not found then raise exception 'Integration is unavailable' using errcode='PT404'; end if;
    if command='disable' then
      update ap_integrations.credential set revoked_at=clock_timestamp() where app_id=app.id and revoked_at is null;
    end if;
    perform ap_records.audit(book,subject,'integration.'||command,app.id,'{}'::jsonb);
    return to_jsonb(app)-'dataset_id'-'owner';
  end if;
  select * into app from ap_integrations.app where dataset_id=book and id=(input->>'app_id')::uuid and owner=subject for update;
  if not found then raise exception 'Integration is unavailable' using errcode='PT404'; end if;
  if command='key_list' then
    return (select coalesce(jsonb_agg(to_jsonb(c)-'verifier' order by created_at desc),'[]'::jsonb)
      from ap_integrations.credential c where c.app_id=app.id);
  end if;
  if command='issue' and app.status='active' then
    key_id:=gen_random_uuid();
    secret:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
    insert into ap_integrations.credential(id,app_id,verifier) values(key_id,app.id,sha256(convert_to(secret,'UTF8')));
    perform ap_records.audit(book,subject,'integration.key.issued',app.id,jsonb_build_object('keyId',key_id));
    return jsonb_build_object('id',key_id,'key',key_id::text||'.'||secret);
  end if;
  if command='revoke' then
    update ap_integrations.credential set revoked_at=clock_timestamp() where app_id=app.id and id=(input->>'key_id')::uuid and revoked_at is null;
    if not found then raise exception 'Credential is unavailable' using errcode='PT404'; end if;
    perform ap_records.audit(book,subject,'integration.key.revoked',app.id,jsonb_build_object('keyId',input->>'key_id'));
    return jsonb_build_object('status','revoked');
  end if;
  raise exception 'Integration operation is unavailable' using errcode='PT409';
end $$;

create function ap_integrations.dispatch(credential_value text, command text, input jsonb) returns jsonb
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
grant usage on schema ap_integrations to ap_gateway;
grant execute on function ap_integrations.manage(uuid,uuid,text,jsonb),ap_integrations.dispatch(text,text,jsonb) to ap_gateway;
