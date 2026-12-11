-- Payment owns only pay_* schemas. Bank and Cinema IDs are opaque references.
do $$
declare name text;
begin
  foreach name in array array['pay_owner','pay_runtime','pay_worker'] loop
    if not exists(select 1 from pg_roles where rolname=name) then execute format('create role %I nologin noinherit',name); end if;
    execute format('grant %I to %I',name,current_user);
  end loop;
  foreach name in array array['pay_access','pay_checkout','pay_provider','pay_refunds','pay_delivery','pay_ops','pay_api'] loop
    execute format('create schema %I authorization pay_owner',name);
    execute format('revoke all on schema %I from public,anon,authenticated,service_role',name);
  end loop;
end $$;
alter default privileges for role pay_owner revoke execute on functions from public;
set role pay_owner;

create table pay_access.client(id text primary key, active boolean not null default true);
insert into pay_access.client values('absolute-cinema-core',true);
create table pay_checkout.payment(
  id uuid primary key default gen_random_uuid(), client_id text not null references pay_access.client,
  booking_id uuid not null, amount integer not null check(amount>0), currency text not null check(currency='VND'),
  description text not null check(length(description) between 1 and 100),
  expires_at timestamptz not null, created_at timestamptz not null default clock_timestamp(),
  status text not null default 'pending' check(status in ('pending','succeeded','expired','cancelled')),
  cancel_requested boolean not null default false, bank_reference uuid not null unique,
  bank_result jsonb, journal_id uuid, succeeded_at timestamptz,
  sync_after timestamptz not null default clock_timestamp(), lease_id uuid, lease_until timestamptz,
  last_error text, unique(client_id,booking_id),
  check((status='succeeded')=(journal_id is not null and succeeded_at is not null))
);
create index pay_payment_due on pay_checkout.payment(sync_after) where status='pending';
create table pay_access.idempotency(
  client_id text not null references pay_access.client, key uuid not null, operation text not null,
  input jsonb not null, resource_id uuid not null, created_at timestamptz not null default clock_timestamp(),
  primary key(client_id,key)
);
create table pay_provider.operation(
  id uuid primary key default gen_random_uuid(), payment_id uuid not null references pay_checkout.payment,
  kind text not null check(kind in ('create','submit','cancel','refund')), reference uuid not null,
  result jsonb, updated_at timestamptz not null default clock_timestamp(), unique(payment_id,kind,reference)
);
create table pay_provider.credential(
  name text primary key check(name='ap-bank'), bank_key text not null
);
create table pay_refunds.refund(
  id uuid primary key default gen_random_uuid(), payment_id uuid not null references pay_checkout.payment,
  amount integer not null check(amount>0), reason text not null check(length(reason) between 3 and 200),
  status text not null default 'pending' check(status in ('pending','succeeded')),
  journal_id uuid, created_at timestamptz not null default clock_timestamp(), succeeded_at timestamptz,
  next_attempt_at timestamptz not null default clock_timestamp(), attempts integer not null default 0,
  lease_id uuid, lease_until timestamptz, last_error text,
  check((status='succeeded')=(journal_id is not null and succeeded_at is not null))
);
create index pay_refund_due on pay_refunds.refund(next_attempt_at) where status='pending';
create table pay_delivery.outbox(
  id uuid primary key default gen_random_uuid(), client_id text not null references pay_access.client,
  aggregate_id uuid not null, type text not null, payload jsonb not null,
  created_at timestamptz not null default clock_timestamp(), delivered_at timestamptz,
  attempts integer not null default 0, next_attempt_at timestamptz not null default clock_timestamp(),
  lease_id uuid, lease_until timestamptz, last_error text, unique(aggregate_id,type)
);
create index pay_outbox_due on pay_delivery.outbox(next_attempt_at) where delivered_at is null;
create table pay_ops.audit(
  id bigint generated always as identity primary key, client_id text, action text not null,
  reference uuid, detail jsonb not null default '{}', created_at timestamptz not null default clock_timestamp()
);
create table pay_ops.case_record(
  id uuid primary key default gen_random_uuid(), payment_id uuid not null references pay_checkout.payment,
  reason text not null, resolved_at timestamptz, created_at timestamptz not null default clock_timestamp(),
  unique(payment_id,reason)
);

create function pay_checkout.view_payment(reference uuid) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',id,'bookingId',booking_id,'amount',amount,'currency',currency,'status',status,
    'expiresAt',expires_at,'createdAt',created_at,'cancelRequested',cancel_requested,
    'provider','ap-bank','providerReference',bank_reference,'bank',bank_result,'succeededAt',succeeded_at)
  from pay_checkout.payment where id=reference
$$;
create function pay_refunds.view_refund(reference uuid) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',r.id,'paymentId',r.payment_id,'bookingId',p.booking_id,'amount',r.amount,
    'currency','VND','status',r.status,'createdAt',r.created_at,'succeededAt',r.succeeded_at)
  from pay_refunds.refund r join pay_checkout.payment p on p.id=r.payment_id where r.id=reference
$$;
create function pay_delivery.emit(principal_client text, aggregate uuid, event_type text, data jsonb) returns void
language sql set search_path='' as $$
  insert into pay_delivery.outbox(client_id,aggregate_id,type,payload) values(principal_client,aggregate,event_type,data)
  on conflict(aggregate_id,type) do nothing
$$;

create function pay_api.dispatch(principal_client text, command text, input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p pay_checkout.payment; r pay_refunds.refund; prior pay_access.idempotency; request_key uuid; amount_total bigint;
begin
  if not exists(select 1 from pay_access.client where id=principal_client and active) then raise exception 'Service client is unavailable' using errcode='PT403'; end if;
  if command in ('create','refund') then
    request_key:=(input->>'key')::uuid;
    if request_key is null then raise exception 'An idempotency key is required' using errcode='22023'; end if;
    perform pg_advisory_xact_lock(hashtextextended(principal_client||request_key::text,1));
    select * into prior from pay_access.idempotency where client_id=principal_client and pay_access.idempotency.key=request_key;
    if found then
      if prior.operation<>command or prior.input is distinct from input then raise exception 'Idempotency key has different parameters' using errcode='PT409'; end if;
      return case when command='create' then pay_checkout.view_payment(prior.resource_id) else pay_refunds.view_refund(prior.resource_id) end;
    end if;
  end if;
  if command='create' then
    perform pg_advisory_xact_lock(hashtextextended(principal_client||(input->>'bookingId'),2));
    select * into p from pay_checkout.payment where client_id=principal_client and booking_id=(input->>'bookingId')::uuid;
    if found then
      if (p.amount,p.currency,p.description,p.expires_at) is distinct from ((input->>'amount')::int,input->>'currency',input->>'description',(input->>'expiresAt')::timestamptz) then
        raise exception 'Booking already has a different payment' using errcode='PT409';
      end if;
    else
      if (input->>'expiresAt')::timestamptz<=clock_timestamp() or (input->>'expiresAt')::timestamptz>clock_timestamp()+interval '30 minutes' then
        raise exception 'Checkout deadline is unavailable' using errcode='PT410';
      end if;
      insert into pay_checkout.payment(client_id,booking_id,amount,currency,description,expires_at,bank_reference)
      values(principal_client,(input->>'bookingId')::uuid,(input->>'amount')::int,input->>'currency',input->>'description',(input->>'expiresAt')::timestamptz,gen_random_uuid()) returning * into p;
    end if;
    insert into pay_access.idempotency(client_id,key,operation,input,resource_id) values(principal_client,request_key,command,input,p.id);
    insert into pay_ops.audit(client_id,action,reference) values(principal_client,'payment.requested',p.id);
    return pay_checkout.view_payment(p.id);
  elsif command='refund_status' then
    select r1.* into r from pay_refunds.refund r1 join pay_checkout.payment p1 on p1.id=r1.payment_id where r1.id=(input->>'id')::uuid and p1.client_id=principal_client;
    if not found then raise exception 'Refund is unavailable' using errcode='PT404'; end if;
    return pay_refunds.view_refund(r.id);
  end if;
  select * into p from pay_checkout.payment where client_id=principal_client and id=(input->>'id')::uuid for update;
  if not found then raise exception 'Payment is unavailable' using errcode='PT404'; end if;
  if command='get' then return pay_checkout.view_payment(p.id);
  elsif command='cancel' then
    update pay_checkout.payment set cancel_requested=true,sync_after=clock_timestamp() where id=p.id and status='pending';
    return pay_checkout.view_payment(p.id);
  elsif command='sync' then
    update pay_checkout.payment set sync_after=clock_timestamp() where id=p.id and status='pending';
    return pay_checkout.view_payment(p.id);
  elsif command='refund' then
    if p.status<>'succeeded' then raise exception 'Only succeeded payments can be refunded' using errcode='PT409'; end if;
    select coalesce(sum(amount),0) into amount_total from pay_refunds.refund where payment_id=p.id;
    if (input->>'amount')::int<=0 or amount_total+(input->>'amount')::int>p.amount then raise exception 'Refund exceeds captured amount' using errcode='PT409'; end if;
    insert into pay_refunds.refund(payment_id,amount,reason) values(p.id,(input->>'amount')::int,input->>'reason') returning * into r;
    insert into pay_access.idempotency(client_id,key,operation,input,resource_id) values(principal_client,request_key,command,input,r.id);
    insert into pay_ops.audit(client_id,action,reference) values(principal_client,'refund.requested',r.id);
    return pay_refunds.view_refund(r.id);
  end if;
  raise exception 'Payment operation is unavailable' using errcode='PT404';
end $$;

create function pay_api.worker(command text,input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p pay_checkout.payment; r pay_refunds.refund; op pay_provider.operation; event pay_delivery.outbox; result jsonb; final_status text; deadline timestamptz;
begin
  if command='bank_key' then
    return (select jsonb_build_object('key',bank_key) from pay_provider.credential where name='ap-bank');
  elsif command='claim_payments' then
    with due as (
      select id from pay_checkout.payment where status='pending' and sync_after<=clock_timestamp()
        and (lease_until is null or lease_until<clock_timestamp()) and ((input->>'id') is null or id=(input->>'id')::uuid)
      order by sync_after for update skip locked limit 4
    ), claimed as (
      update pay_checkout.payment p1 set lease_id=gen_random_uuid(),lease_until=clock_timestamp()+interval '45 seconds' from due where p1.id=due.id returning p1.*
    ) select coalesce(jsonb_agg(to_jsonb(claimed)),'[]') into result from claimed;
    return result;
  elsif command='operation' then
    insert into pay_provider.operation(payment_id,kind,reference) values((input->>'id')::uuid,input->>'kind',(input->>'reference')::uuid)
      on conflict(payment_id,kind,reference) do nothing;
    select * into op from pay_provider.operation where payment_id=(input->>'id')::uuid and kind=input->>'kind' and reference=(input->>'reference')::uuid;
    return to_jsonb(op);
  elsif command='operation_result' then
    update pay_provider.operation set result=input->'result',updated_at=clock_timestamp() where id=(input->>'id')::uuid;
    return '{}'::jsonb;
  elsif command='payment_result' then
    select * into p from pay_checkout.payment where id=(input->>'id')::uuid and lease_id=(input->>'lease')::uuid for update;
    if not found or p.status<>'pending' then return '{}'::jsonb; end if;
    result:=input->'result';
    final_status:=case result->>'status' when 'completed' then 'succeeded' when 'cancelled' then case when p.expires_at<=clock_timestamp() and not p.cancel_requested then 'expired' else 'cancelled' end when 'expired' then 'expired' else 'pending' end;
    if final_status='succeeded' and (result->>'journalId' is null or result->>'amount' is distinct from p.amount::text or result->>'currency' is distinct from 'VND' or result->>'id' is distinct from p.bank_reference::text) then
      raise exception 'Provider payment binding mismatch' using errcode='PT409';
    end if;
    update pay_checkout.payment set status=final_status,bank_result=result,
      journal_id=case when final_status='succeeded' then (result->>'journalId')::uuid end,
      succeeded_at=case when final_status='succeeded' then clock_timestamp() end,
      lease_id=null,lease_until=null,sync_after=clock_timestamp()+interval '5 seconds',last_error=null where id=p.id;
    if final_status<>'pending' then
      perform pay_delivery.emit(p.client_id,p.id,case final_status when 'succeeded' then 'PaymentSucceeded' when 'expired' then 'PaymentExpired' else 'PaymentCancelled' end,pay_checkout.view_payment(p.id));
      insert into pay_ops.audit(client_id,action,reference,detail) values(p.client_id,'payment.'||final_status,p.id,jsonb_build_object('bankReference',p.bank_reference));
    end if;
    return pay_checkout.view_payment(p.id);
  elsif command='payment_error' then
    update pay_checkout.payment set lease_id=null,lease_until=null,sync_after=clock_timestamp()+interval '15 seconds',last_error=left(input->>'error',160)
      where id=(input->>'id')::uuid and lease_id=(input->>'lease')::uuid;
    insert into pay_ops.case_record(payment_id,reason) values((input->>'id')::uuid,'Provider outcome requires reconciliation') on conflict do nothing;
    return '{}'::jsonb;
  elsif command='claim_refunds' then
    with due as (
      select id from pay_refunds.refund where status='pending' and next_attempt_at<=clock_timestamp() and (lease_until is null or lease_until<clock_timestamp())
        order by next_attempt_at for update skip locked limit 4
    ), claimed as (
      update pay_refunds.refund r1 set lease_id=gen_random_uuid(),lease_until=clock_timestamp()+interval '45 seconds' from due where r1.id=due.id returning r1.*
    ) select coalesce(jsonb_agg(to_jsonb(claimed)||jsonb_build_object('bank_reference',p1.bank_reference)),'[]') into result from claimed join pay_checkout.payment p1 on p1.id=claimed.payment_id;
    return result;
  elsif command='refund_result' then
    select * into r from pay_refunds.refund where id=(input->>'id')::uuid and lease_id=(input->>'lease')::uuid for update;
    if not found or r.status<>'pending' then return '{}'::jsonb; end if;
    select * into p from pay_checkout.payment where id=r.payment_id;
    result:=input->'result';
    if result->>'status'='completed' then
      if (result->>'id') is distinct from r.id::text or (result->>'paymentId') is distinct from p.bank_reference::text or (result->>'amount') is distinct from r.amount::text or result->>'journalId' is null then
        raise exception 'Provider refund binding mismatch' using errcode='PT409';
      end if;
      update pay_refunds.refund set status='succeeded',journal_id=(result->>'journalId')::uuid,succeeded_at=clock_timestamp(),lease_id=null,lease_until=null,last_error=null where id=r.id;
      perform pay_delivery.emit(p.client_id,r.id,'RefundSucceeded',pay_refunds.view_refund(r.id));
      insert into pay_ops.audit(client_id,action,reference) values(p.client_id,'refund.succeeded',r.id);
    else
      update pay_refunds.refund set lease_id=null,lease_until=null,attempts=attempts+1,last_error=left(input->>'error',160),
        next_attempt_at=clock_timestamp()+make_interval(secs=>least(3600,15*power(2,least(attempts,8)))::int) where id=r.id;
      insert into pay_ops.case_record(payment_id,reason) values(p.id,'Refund requires reconciliation') on conflict do nothing;
    end if;
    return pay_refunds.view_refund(r.id);
  elsif command='claim_events' then
    with due as (
      select id from pay_delivery.outbox where delivered_at is null and next_attempt_at<=clock_timestamp() and (lease_until is null or lease_until<clock_timestamp()) order by next_attempt_at for update skip locked limit 4
    ), claimed as (
      update pay_delivery.outbox e set lease_id=gen_random_uuid(),lease_until=clock_timestamp()+interval '45 seconds' from due where e.id=due.id returning e.*
    ) select coalesce(jsonb_agg(to_jsonb(claimed)),'[]') into result from claimed;
    return result;
  elsif command='event_result' then
    update pay_delivery.outbox set delivered_at=case when (input->>'ok')::boolean then clock_timestamp() end,
      lease_id=null,lease_until=null,attempts=attempts+1,last_error=left(input->>'error',160),
      next_attempt_at=clock_timestamp()+make_interval(secs=>least(3600,5*power(2,least(attempts,10)))::int)
      where id=(input->>'id')::uuid and lease_id=(input->>'lease')::uuid and delivered_at is null;
    return '{}'::jsonb;
  end if;
  raise exception 'Worker operation is unavailable' using errcode='PT404';
end $$;

reset role;
grant usage on schema pay_api to pay_runtime,pay_worker;
grant execute on function pay_api.dispatch(text,text,jsonb) to pay_runtime;
grant execute on function pay_api.worker(text,jsonb) to pay_worker;
do $$ declare item record; begin
  for item in select schemaname,tablename from pg_tables where schemaname like 'pay\_%' escape '\' loop
    execute format('alter table %I.%I enable row level security',item.schemaname,item.tablename);
    execute format('revoke all on %I.%I from public,anon,authenticated,service_role,pay_runtime,pay_worker',item.schemaname,item.tablename);
  end loop;
end $$;
