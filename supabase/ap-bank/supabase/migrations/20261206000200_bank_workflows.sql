set role ap_records;

create table ap_records.event (
  id bigint generated always as identity primary key,
  dataset_id uuid not null references ap_access.dataset,
  actor uuid not null,
  action text not null,
  subject uuid,
  details jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);

create table ap_records.outbox (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references ap_access.dataset,
  topic text not null,
  reference uuid not null,
  transaction_id uuid not null,
  version smallint not null default 1,
  occurred_at timestamptz not null default clock_timestamp(),
  unique(dataset_id,topic,reference)
);

create table ap_records.report (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references ap_access.dataset,
  reporter uuid not null,
  reference uuid,
  description text not null check(length(description) between 5 and 2000),
  status text not null default 'open' check(status in ('open','reviewing','resolved')),
  resolution text,
  created_at timestamptz not null default clock_timestamp()
);

create function ap_records.audit(book uuid, subject uuid, operation text, target uuid, payload jsonb) returns void
language sql security definer set search_path='' as $$
  insert into ap_records.event(dataset_id,actor,action,subject,details) values(book,subject,operation,target,payload)
$$;

create function ap_records.publish(book uuid, event_topic text, origin uuid, transaction_id uuid) returns void
language sql security definer set search_path='' as $$
  insert into ap_records.outbox(dataset_id,topic,reference,transaction_id) values(book,event_topic,origin,transaction_id) on conflict do nothing
$$;

create function ap_records.create_report(book uuid, subject uuid, reference uuid, description text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result ap_records.report;
begin
  insert into ap_records.report(dataset_id,reporter,reference,description) values(book,subject,reference,trim(description)) returning * into result;
  return to_jsonb(result)-'reporter'-'dataset_id';
end $$;

create function ap_records.reports(book uuid, subject uuid, staff_view boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if staff_view then perform ap_access.require_staff(book,subject,array['owner','operator']); end if;
  select coalesce(jsonb_agg(to_jsonb(r)-'reporter'-'dataset_id' order by created_at desc),'[]'::jsonb) into result
  from (select * from ap_records.report where dataset_id=book and (staff_view or reporter=subject)
    order by created_at desc limit 100) r;
  return result;
end $$;

create function ap_records.resolve(book uuid, subject uuid, report_id uuid, new_state text, memo text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare previous ap_records.report; result ap_records.report;
begin
  perform ap_access.require_staff(book,subject,array['owner','operator']);
  select * into previous from ap_records.report where dataset_id=book and id=report_id for update;
  if not found then raise exception 'Report is unavailable' using errcode='PT404'; end if;
  if new_state not in ('reviewing','resolved') or new_state is null or previous.status='resolved' or
     (new_state='resolved' and coalesce(length(trim(memo)),0)<3) then
    raise exception 'A valid status and resolution are required' using errcode='22023';
  end if;
  update ap_records.report set status=new_state,resolution=nullif(trim(memo),'') where id=report_id returning * into result;
  perform ap_records.audit(book,subject,'report.status',report_id,jsonb_build_object('before',previous.status,'after',new_state));
  return to_jsonb(result)-'reporter'-'dataset_id';
end $$;

create function ap_records.audit_trail(book uuid, subject uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  perform ap_access.require_staff(book,subject,array['owner','operator']);
  select coalesce(jsonb_agg(to_jsonb(e)-'dataset_id' order by occurred_at desc),'[]'::jsonb) into result
  from (select * from ap_records.event where dataset_id=book order by occurred_at desc limit 100) e;
  return result;
end $$;

reset role;
grant execute on function ap_access.require_staff(uuid,uuid,text[]) to ap_records;
grant usage on schema ap_records to ap_cash,ap_qr,ap_gateway,ap_integrations;
grant execute on function ap_records.audit(uuid,uuid,text,uuid,jsonb),ap_records.publish(uuid,text,uuid,uuid) to ap_cash,ap_qr,ap_gateway,ap_integrations;
grant execute on function ap_records.create_report(uuid,uuid,uuid,text),ap_records.reports(uuid,uuid,boolean),
  ap_records.resolve(uuid,uuid,uuid,text,text),ap_records.audit_trail(uuid,uuid) to ap_gateway;

set role ap_cash;

create table ap_cash.point (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references ap_access.dataset,
  name text not null,
  ledger_id uuid not null unique,
  unique(dataset_id,id)
);
insert into ap_cash.point (dataset_id,name,ledger_id)
  values (ap_access.default_dataset(),'Main branch',ap_ledger.open_account(ap_access.default_dataset(),'cash'));

create table ap_cash.assignment (
  point_id uuid not null references ap_cash.point,
  teller uuid not null,
  primary key(point_id,teller)
);

create table ap_cash.session (
  id uuid primary key default gen_random_uuid(),
  point_id uuid not null references ap_cash.point,
  state text not null default 'open' check(state in ('open','closing','closed')),
  expected bigint,
  unposted bigint,
  counted bigint,
  note text,
  opened_at timestamptz not null default clock_timestamp(),
  closed_at timestamptz
);
create unique index ap_cash_active_session on ap_cash.session(point_id) where state <> 'closed';
insert into ap_cash.session(point_id) select id from ap_cash.point;

create table ap_cash.deposit (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references ap_access.dataset,
  account_id uuid not null,
  requested_by uuid not null,
  declared bigint check(declared>0),
  status text not null default 'requested' check(status in ('requested','accepted','posted','review','cancelled','returned')),
  journal_id uuid,
  review_reason text,
  created_at timestamptz not null default clock_timestamp(),
  unique(dataset_id,id)
);
create index ap_cash_deposit_recent on ap_cash.deposit(dataset_id,requested_by,created_at desc);

create table ap_cash.acceptance (
  deposit_id uuid primary key references ap_cash.deposit,
  point_id uuid not null references ap_cash.point,
  session_id uuid not null references ap_cash.session,
  teller uuid not null,
  amount bigint not null check(amount>0),
  evidence text not null check(length(evidence) between 3 and 160),
  accepted_at timestamptz not null default clock_timestamp(),
  unique(point_id,evidence)
);

create function ap_cash.require_point(book uuid, subject uuid, target uuid) returns void
language plpgsql security definer set search_path='' as $$
declare privilege text := ap_access.staff_role(book,subject);
begin
  if privilege is null or not exists(select 1 from ap_cash.point where dataset_id=book and id=target) or
    (privilege='teller' and not exists(select 1 from ap_cash.assignment where point_id=target and teller=subject for share)) then
    raise exception 'Cash point is unavailable' using errcode='42501';
  end if;
end $$;

create function ap_cash.assign(book uuid, subject uuid, target uuid, teller_id uuid, enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform ap_access.require_staff(book,subject,array['owner']);
  if not exists(select 1 from ap_cash.point where dataset_id=book and id=target) or
     coalesce(ap_access.staff_role(book,teller_id),'')<>'teller' then
    raise exception 'Select a teller and cash point in this bank' using errcode='22023';
  end if;
  if enabled then insert into ap_cash.assignment values(target,teller_id) on conflict do nothing;
  else delete from ap_cash.assignment where point_id=target and teller=teller_id; end if;
  perform ap_records.audit(book,subject,'cash.assignment',target,jsonb_build_object('teller',teller_id,'enabled',enabled));
end $$;

create function ap_cash.request_deposit(book uuid, subject uuid, target uuid, value bigint, reference uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare existing ap_cash.deposit; account_data jsonb;
begin
  account_data:=ap_accounts.owned(book,subject,target);
  if (ap_access.control(book)).deposit_paused or account_data->>'status'<>'active' then
    raise exception 'Deposits are unavailable for this account' using errcode='PT409';
  end if;
  insert into ap_cash.deposit(id,dataset_id,account_id,requested_by,declared) values(reference,book,target,subject,value)
    on conflict(id) do nothing;
  select * into existing from ap_cash.deposit where id=reference and dataset_id=book and requested_by=subject;
  if not found or (existing.account_id,existing.declared) is distinct from (target,value) then
    raise exception 'Deposit reference is unavailable or already in use' using errcode='PT409';
  end if;
  return reference;
end $$;

create function ap_cash.deposit_json(book uuid, reference uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',d.id,'accountId',d.account_id,'status',d.status,'declared',d.declared::text,
    'amount',a.amount::text,'point',p.name,'pointId',a.point_id,'journalId',d.journal_id,
    'createdAt',d.created_at,'acceptedAt',a.accepted_at,'reason',d.review_reason)
  from ap_cash.deposit d left join ap_cash.acceptance a on a.deposit_id=d.id left join ap_cash.point p on p.id=a.point_id
  where d.dataset_id=book and d.id=reference
$$;

create function ap_cash.list_deposits(book uuid, subject uuid, staff_view boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; privilege text;
begin
  if staff_view then
    perform ap_access.require_staff(book,subject,array['owner','operator','teller']);
    privilege:=ap_access.staff_role(book,subject);
  end if;
  select coalesce(jsonb_agg(ap_cash.deposit_json(book,d.id) order by created_at desc),'[]'::jsonb) into result
  from (select d.id,d.created_at from ap_cash.deposit d left join ap_cash.acceptance a on a.deposit_id=d.id
  where d.dataset_id=book and ((not staff_view and d.requested_by=subject) or
    (staff_view and (privilege in ('owner','operator') or (a.point_id is null and exists (
      select 1 from ap_cash.assignment x join ap_cash.point p on p.id=x.point_id where x.teller=subject and p.dataset_id=book)) or exists
      (select 1 from ap_cash.assignment x where x.teller=subject and x.point_id=a.point_id))))
  order by d.created_at desc limit 50) d;
  return result;
end $$;

create function ap_cash.cancel(book uuid, subject uuid, reference uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  update ap_cash.deposit set status='cancelled' where id=reference and dataset_id=book and requested_by=subject and status='requested';
  if not found then raise exception 'Only an unaccepted deposit can be cancelled' using errcode='PT409'; end if;
  return ap_cash.deposit_json(book,reference);
end $$;

create function ap_cash.accept_cash(book uuid, subject uuid, reference uuid, target uuid, value bigint, proof text,
  exception_intake boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare request ap_cash.deposit; prior ap_cash.acceptance; session_id uuid; review_note text; pause boolean;
begin
  perform ap_cash.require_point(book,subject,target);
  pause:=(ap_access.control(book)).deposit_paused;
  perform id from ap_cash.point where id=target and dataset_id=book for share;
  select s.id into session_id from ap_cash.session s where s.point_id=target and s.state in ('open','closing') for update;
  select * into request from ap_cash.deposit where dataset_id=book and id=reference for update;
  if not found then raise exception 'Deposit reference is unavailable' using errcode='PT404'; end if;
  select * into prior from ap_cash.acceptance where deposit_id=reference;
  if found then
    if (prior.point_id,prior.amount,prior.evidence) is distinct from (target,value,trim(proof)) then
      raise exception 'Different custody evidence already exists' using errcode='PT409';
    end if;
    return ap_cash.deposit_json(book,reference);
  end if;
  if exception_intake then
    perform ap_access.require_staff(book,subject,array['owner','operator']);
    review_note:='Cash custody requires review';
    if session_id is null then
      select s.id into session_id from ap_cash.session s where s.point_id=target order by opened_at desc limit 1;
    end if;
  end if;
  if session_id is null or request.status not in ('requested','cancelled') or
     (not exception_intake and (pause or request.status<>'requested' or not exists(select 1 from ap_cash.session where id=session_id and state='open'))) then
    raise exception 'Cash intake is unavailable. Record retained cash through operator review.' using errcode='PT409';
  end if;
  perform ap_accounts.lock_accounts(book,array[request.account_id]);
  if ap_accounts.get_account(book,request.account_id)->>'status' <> 'active' then
    if not exception_intake then raise exception 'Destination account is suspended' using errcode='PT409'; end if;
    review_note:='Destination account is suspended';
  end if;
  insert into ap_cash.acceptance values(reference,target,session_id,subject,value,trim(proof),clock_timestamp());
  update ap_cash.deposit set status=case when review_note is null then 'accepted' else 'review' end,review_reason=review_note where id=reference;
  perform ap_records.audit(book,subject,'deposit.accepted',reference,jsonb_build_object('amount',value::text,'point',target));
  return ap_cash.deposit_json(book,reference);
end $$;

create function ap_cash.post_cash(book uuid, subject uuid, reference uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare request ap_cash.deposit; proof ap_cash.acceptance; point ap_cash.point; target jsonb; posted uuid;
begin
  select a.* into proof from ap_cash.acceptance a join ap_cash.deposit d on d.id=a.deposit_id where a.deposit_id=reference and d.dataset_id=book;
  if not found then raise exception 'Cash acceptance is unavailable' using errcode='PT404'; end if;
  perform ap_cash.require_point(book,subject,proof.point_id);
  perform ap_access.control(book);
  select * into point from ap_cash.point where id=proof.point_id and dataset_id=book for share;
  perform id from ap_cash.session where point_id=point.id and state='open' for update;
  select * into request from ap_cash.deposit where id=reference and dataset_id=book for update;
  if request.status='posted' then return ap_cash.deposit_json(book,reference); end if;
  if request.status not in ('accepted','review') then raise exception 'Deposit cannot post in its current state' using errcode='PT409'; end if;
  if request.status='review' then perform ap_access.require_staff(book,subject,array['owner','operator']); end if;
  perform ap_accounts.lock_accounts(book,array[request.account_id]);
  target := ap_accounts.get_account(book,request.account_id);
  if target->>'status' <> 'active' or not exists(select 1 from ap_cash.session where point_id=point.id and state='open') then
    update ap_cash.deposit set status='review',review_reason='Awaiting an active destination and open cash session' where id=reference;
    return ap_cash.deposit_json(book,reference);
  end if;
  posted:=ap_ledger.post(book,'deposit',reference,point.ledger_id,(target->>'ledgerId')::uuid,proof.amount,subject,null,null);
  update ap_cash.deposit set status='posted',journal_id=posted,review_reason=null where id=reference;
  perform ap_records.audit(book,subject,'deposit.posted',reference,jsonb_build_object('transaction',posted));
  perform ap_records.publish(book,'deposit.posted',reference,posted);
  return ap_cash.deposit_json(book,reference);
end $$;

create function ap_cash.return_cash(book uuid, subject uuid, reference uuid, memo text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare cash_point uuid;
begin
  perform ap_access.require_staff(book,subject,array['owner','operator']);
  select a.point_id into cash_point from ap_cash.acceptance a join ap_cash.deposit d on d.id=a.deposit_id where a.deposit_id=reference and d.dataset_id=book;
  perform id from ap_cash.point where id=cash_point and dataset_id=book for share;
  perform id from ap_cash.session where point_id=cash_point and state='open' for update;
  if not found or coalesce(length(trim(memo)),0)<3 then raise exception 'Open the cash point and record a return reason' using errcode='PT409'; end if;
  update ap_cash.deposit set status='returned',review_reason=trim(memo) where dataset_id=book and id=reference and status in ('accepted','review');
  if not found then raise exception 'Deposit cannot be returned' using errcode='PT409'; end if;
  perform ap_records.audit(book,subject,'deposit.returned',reference,jsonb_build_object('reason',trim(memo)));
  return ap_cash.deposit_json(book,reference);
end $$;

create function ap_cash.points(book uuid, subject uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare privilege text := ap_access.staff_role(book,subject); result jsonb;
begin
  if privilege is null then raise exception 'Staff permission is required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'session',s.id,'state',coalesce(s.state,'closed'),
    'expected',s.expected::text,'unposted',s.unposted::text,'counted',s.counted::text) order by p.name),'[]'::jsonb) into result
  from ap_cash.point p left join lateral (select * from ap_cash.session s where s.point_id=p.id order by opened_at desc limit 1) s on true
  where p.dataset_id=book and (privilege in ('owner','operator') or exists(select 1 from ap_cash.assignment a where a.point_id=p.id and a.teller=subject));
  return result;
end $$;

create function ap_cash.manage_session(book uuid, subject uuid, target uuid, command text, total bigint, memo text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare point ap_cash.point; active ap_cash.session; pending bigint;
begin
  perform ap_access.require_staff(book,subject,array['owner','operator']);
  select * into point from ap_cash.point where id=target and dataset_id=book for update;
  if not found then raise exception 'Cash point is unavailable' using errcode='PT404'; end if;
  select * into active from ap_cash.session where point_id=target and state<>'closed' for update;
  case
    when command='open' and active.id is null then
      insert into ap_cash.session(point_id) values(target) returning * into active;
    when command='freeze' and active.state='open' then
      select coalesce(sum(a.amount),0) into pending from ap_cash.acceptance a join ap_cash.deposit d on d.id=a.deposit_id
      where a.point_id=target and d.status in ('accepted','review');
      update ap_cash.session set state='closing',expected=ap_ledger.balance_of(point.ledger_id),unposted=pending where id=active.id returning * into active;
    when command='close' and active.state='closing' and total>=0 then
      select coalesce(sum(a.amount),0) into pending from ap_cash.acceptance a join ap_cash.deposit d on d.id=a.deposit_id
      where a.point_id=target and d.status in ('accepted','review');
      if total<>active.expected+pending and coalesce(length(trim(memo)),0)<3 then
        raise exception 'Record a reason for the cash discrepancy' using errcode='22023';
      end if;
      update ap_cash.session set state='closed',counted=total,unposted=pending,note=nullif(trim(memo),''),closed_at=clock_timestamp() where id=active.id returning * into active;
    when command='resume' and active.state='closing' then
      update ap_cash.session set state='open',expected=null,unposted=null where id=active.id returning * into active;
    else raise exception 'The cash session cannot make that transition' using errcode='PT409';
  end case;
  perform ap_records.audit(book,subject,'cash.session.'||command,active.id,jsonb_build_object('point',target));
  return to_jsonb(active);
end $$;

reset role;
grant usage on schema ap_cash to ap_gateway;
grant execute on function ap_cash.request_deposit(uuid,uuid,uuid,bigint,uuid),ap_cash.deposit_json(uuid,uuid),
  ap_cash.list_deposits(uuid,uuid,boolean),ap_cash.cancel(uuid,uuid,uuid),ap_cash.accept_cash(uuid,uuid,uuid,uuid,bigint,text,boolean),
  ap_cash.post_cash(uuid,uuid,uuid),ap_cash.return_cash(uuid,uuid,uuid,text),ap_cash.assign(uuid,uuid,uuid,uuid,boolean),
  ap_cash.points(uuid,uuid),ap_cash.manage_session(uuid,uuid,uuid,text,bigint,text) to ap_gateway;
