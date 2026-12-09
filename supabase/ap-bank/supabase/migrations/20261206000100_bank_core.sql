-- AP Bank owns these schemas. Public RPC wrappers are installed separately.
do $$
declare role_name text;
begin
  foreach role_name in array array['ap_access','ap_accounts','ap_ledger','ap_cash','ap_qr','ap_records','ap_integrations','ap_gateway'] loop
    if not exists (select 1 from pg_roles where rolname = role_name) then
      execute format('create role %I nologin', role_name);
    end if;
    execute format('grant %I to %I', role_name, current_user);
    if role_name <> 'ap_gateway' then
      execute format('create schema %I authorization %I', role_name, role_name);
      execute format('revoke all on schema %I from public, anon, authenticated, service_role', role_name);
      execute format('alter default privileges for role %I revoke execute on functions from public', role_name);
    end if;
  end loop;
end $$;

grant usage on schema auth to ap_access;
grant execute on function auth.uid() to ap_access;
grant select (id, email_confirmed_at) on auth.users to ap_access;

set role ap_access;

create table ap_access.dataset (
  id uuid primary key,
  name text not null
);
insert into ap_access.dataset values ('a0000000-0000-4000-8000-000000000001','AP Bank school simulation');

create table ap_access.staff (
  dataset_id uuid not null references ap_access.dataset,
  user_id uuid not null,
  role text not null check (role in ('owner','operator','teller')),
  enabled boolean not null default true,
  primary key (dataset_id, user_id)
);

create table ap_access.controls (
  dataset_id uuid primary key references ap_access.dataset,
  payment_paused boolean not null default false,
  deposit_paused boolean not null default false,
  approval_revision integer not null default 1 check (approval_revision > 0)
);
insert into ap_access.controls(dataset_id) select id from ap_access.dataset;

create function ap_access.default_dataset() returns uuid language sql immutable
as $$ select 'a0000000-0000-4000-8000-000000000001'::uuid $$;

create function ap_access.actor() returns uuid
language plpgsql security definer set search_path = '' as $$
declare subject uuid := auth.uid();
begin
  if subject is null or not exists (
    select 1 from auth.users where id = subject and email_confirmed_at is not null
  ) then
    raise exception 'A verified account is required' using errcode = '42501';
  end if;
  return subject;
end $$;

create function ap_access.staff_role(book uuid, subject uuid) returns text
language sql security definer set search_path = '' as $$
  select role from ap_access.staff where dataset_id = book and user_id = subject and enabled for share
$$;

create function ap_access.require_staff(book uuid, subject uuid, permitted text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(ap_access.staff_role(book, subject) = any(permitted), false) = false then
    raise exception 'Staff permission is required' using errcode = '42501';
  end if;
end $$;

create function ap_access.control(book uuid) returns ap_access.controls
language sql security definer set search_path = '' as $$
  select * from ap_access.controls where dataset_id = book for share
$$;

create function ap_access.amount(value text) returns bigint language plpgsql immutable
set search_path = '' as $$
begin
  if value is null or value !~ '^[1-9][0-9]{0,11}$' then
    raise exception 'Enter a positive whole VND amount' using errcode = '22023';
  end if;
  return value::bigint;
end $$;

create function ap_access.set_controls(book uuid, subject uuid, paused_payment boolean,
  paused_deposit boolean, invalidate boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  perform ap_access.require_staff(book, subject, array['owner']);
  update ap_access.controls c set
    payment_paused = coalesce(paused_payment, c.payment_paused),
    deposit_paused = coalesce(paused_deposit, c.deposit_paused),
    approval_revision = c.approval_revision + case when invalidate then 1 else 0 end
  where c.dataset_id = book returning to_jsonb(c) into result;
  return result;
end $$;

reset role;

grant usage on schema ap_access to ap_accounts, ap_ledger, ap_cash, ap_qr, ap_integrations, ap_gateway, ap_records;
grant references on table ap_access.dataset to ap_accounts, ap_ledger, ap_cash, ap_qr, ap_integrations, ap_records;
grant execute on function ap_access.default_dataset(), ap_access.actor(), ap_access.amount(text) to ap_gateway;
grant execute on function ap_access.default_dataset() to ap_cash,ap_accounts;
grant execute on function ap_access.staff_role(uuid,uuid), ap_access.require_staff(uuid,uuid,text[]), ap_access.control(uuid)
  to ap_gateway, ap_accounts, ap_cash, ap_qr, ap_integrations;
grant execute on function ap_access.set_controls(uuid,uuid,boolean,boolean,boolean) to ap_gateway;

set role ap_ledger;

create table ap_ledger.account (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references ap_access.dataset,
  kind text not null check (kind in ('cash','liability','funding')),
  unique (dataset_id,id)
);

create table ap_ledger.balance (
  account_id uuid primary key references ap_ledger.account,
  amount bigint not null default 0
);

create table ap_ledger.journal (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references ap_access.dataset,
  kind text not null check (kind in ('deposit','payment','seed','correction')),
  origin_id uuid not null,
  debit_id uuid not null,
  credit_id uuid not null,
  amount bigint not null check (amount > 0),
  actor uuid not null,
  reason text,
  original_id uuid,
  posted_at timestamptz not null default clock_timestamp(),
  unique (dataset_id,kind,origin_id), unique(dataset_id,id),
  foreign key (dataset_id,debit_id) references ap_ledger.account(dataset_id,id),
  foreign key (dataset_id,credit_id) references ap_ledger.account(dataset_id,id),
  foreign key (dataset_id,original_id) references ap_ledger.journal(dataset_id,id),
  check (debit_id <> credit_id)
);

create table ap_ledger.entry (
  journal_id uuid not null references ap_ledger.journal,
  account_id uuid not null references ap_ledger.account,
  side text not null check (side in ('debit','credit')),
  amount bigint not null check (amount > 0),
  primary key (journal_id, side)
);
create index ap_entry_account on ap_ledger.entry(account_id,journal_id);
create index ap_journal_time on ap_ledger.journal(dataset_id,posted_at desc,id desc);

create function ap_ledger.check_lines() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from ap_ledger.entry e where e.journal_id=new.id and e.amount=new.amount
    and (e.side='debit' and e.account_id=new.debit_id or e.side='credit' and e.account_id=new.credit_id)) <> 2 then
    raise exception 'A posting must contain both expected journal lines';
  end if;
  return null;
end $$;
create constraint trigger ap_balanced_posting after insert on ap_ledger.journal
  deferrable initially deferred for each row execute function ap_ledger.check_lines();

create function ap_ledger.open_account(book uuid, account_kind text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  insert into ap_ledger.account(dataset_id,kind) values(book,account_kind) returning id into new_id;
  insert into ap_ledger.balance(account_id) values(new_id);
  return new_id;
end $$;

create function ap_ledger.balance_of(id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select amount from ap_ledger.balance where account_id = id
$$;

create function ap_ledger.post(book uuid, movement text, origin uuid, debit uuid, credit uuid,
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
    (movement='payment' and debit_type='liability' and credit_type='liability') or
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

create function ap_ledger.activity(book uuid, ledger_id uuid, before_time timestamptz, before_id uuid, page_limit integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_data order by posted_at desc,id desc),'[]'::jsonb) from (
    select j.id,j.posted_at,jsonb_build_object('id',j.id,'kind',j.kind,'reference',j.origin_id,
      'direction',case when e.side='credit' then 'in' else 'out' end,'amount',j.amount::text,'postedAt',j.posted_at) row_data
    from ap_ledger.entry e join ap_ledger.journal j on j.id=e.journal_id
    where e.account_id=ledger_id and j.dataset_id=book and (before_time is null or (j.posted_at,j.id)<(before_time,before_id))
    order by j.posted_at desc,j.id desc limit least(greatest(coalesce(page_limit,25),1),100)
  ) r
$$;

create function ap_ledger.transaction_for(book uuid, ledger_id uuid, reference uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id',j.id,'kind',j.kind,'reference',j.origin_id,'amount',j.amount::text,
    'direction',case when j.credit_id=ledger_id then 'in' else 'out' end,'postedAt',j.posted_at,
    'originalId',j.original_id,'currency','VND')
  from ap_ledger.journal j where j.dataset_id=book and j.id=reference and ledger_id in (j.debit_id,j.credit_id)
$$;

create function ap_ledger.reconcile(book uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with computed as (
    select a.id,b.amount::numeric stored,coalesce(sum(
      case when (a.kind='liability')=(e.side='credit') then e.amount::numeric else -e.amount::numeric end),0) expected
    from ap_ledger.account a join ap_ledger.balance b on b.account_id=a.id
    left join ap_ledger.entry e on e.account_id=a.id where a.dataset_id=book group by a.id,b.amount
  ) select jsonb_build_object('checked',count(*),'differences',coalesce(jsonb_agg(
    jsonb_build_object('ledgerAccount',id,'stored',stored::text,'expected',expected::text)) filter(where stored<>expected),'[]'::jsonb))
  from computed
$$;

create function ap_ledger.search(book uuid, ledger_id uuid, bank_ref uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'reference',j.origin_id,'kind',j.kind,
    'amount',j.amount::text,'postedAt',j.posted_at,'reason',j.reason,'originalId',j.original_id)
    order by j.posted_at desc,j.id desc),'[]'::jsonb)
  from (select * from ap_ledger.journal where dataset_id=book
    and (ledger_id is null or ledger_id in (debit_id,credit_id))
    and (bank_ref is null or bank_ref in (id,origin_id))
    order by posted_at desc,id desc limit 100) j
$$;

reset role;
grant usage on schema ap_ledger to ap_accounts,ap_cash,ap_qr,ap_gateway;
grant execute on function ap_ledger.open_account(uuid,text) to ap_accounts,ap_cash;
grant execute on function ap_ledger.balance_of(uuid) to ap_accounts,ap_cash;
grant execute on function ap_ledger.post(uuid,text,uuid,uuid,uuid,bigint,uuid,text,uuid) to ap_accounts,ap_cash,ap_qr;
grant execute on function ap_ledger.activity(uuid,uuid,timestamptz,uuid,integer),ap_ledger.transaction_for(uuid,uuid,uuid),ap_ledger.reconcile(uuid) to ap_gateway;
grant execute on function ap_ledger.search(uuid,uuid,uuid) to ap_gateway;

set role ap_accounts;

create table ap_accounts.profile (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references ap_access.dataset,
  user_id uuid not null,
  kind text not null check (kind in ('personal','merchant')),
  name text not null check(length(name) between 2 and 80),
  created_at timestamptz not null default now(),
  unique(dataset_id,user_id,kind),unique(dataset_id,id)
);

create table ap_accounts.account (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null,
  profile_id uuid not null,
  ledger_id uuid not null unique,
  opening_ref uuid,
  number bigint generated always as identity (start with 100001) unique,
  status text not null default 'active' check(status in ('active','suspended')),
  foreign key(dataset_id,profile_id) references ap_accounts.profile(dataset_id,id),
  unique(profile_id,opening_ref),unique(dataset_id,id)
);
create unique index ap_primary_account on ap_accounts.account(profile_id) where opening_ref is null;

create function ap_accounts.onboard(book uuid, subject uuid, account_kind text, label text) returns uuid
language plpgsql security definer set search_path='' as $$
declare created_profile_id uuid; account_id uuid;
begin
  if account_kind not in ('personal','merchant') or account_kind is null or length(trim(label)) not between 2 and 80 or label is null then
    raise exception 'Enter an account name between 2 and 80 characters' using errcode='22023';
  end if;
  insert into ap_accounts.profile as p (dataset_id,user_id,kind,name) values(book,subject,account_kind,trim(label))
    on conflict(dataset_id,user_id,kind) do update set name=p.name returning id into created_profile_id;
  select a.id into account_id from ap_accounts.account a where a.profile_id=created_profile_id and opening_ref is null;
  if account_id is null then
    insert into ap_accounts.account(dataset_id,profile_id,ledger_id) values(book,created_profile_id,ap_ledger.open_account(book,'liability')) returning id into account_id;
  end if;
  return account_id;
end $$;

create function ap_accounts.open_additional(book uuid, subject uuid, account_kind text, request_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare holder uuid; account_id uuid;
begin
  select id into holder from ap_accounts.profile where dataset_id=book and user_id=subject and kind=account_kind for update;
  if holder is null or request_id is null then raise exception 'Open an initial account first' using errcode='PT409'; end if;
  select id into account_id from ap_accounts.account where profile_id=holder and opening_ref=request_id;
  if account_id is null then
    insert into ap_accounts.account(dataset_id,profile_id,ledger_id,opening_ref)
      values(book,holder,ap_ledger.open_account(book,'liability'),request_id) returning id into account_id;
  end if;
  return account_id;
end $$;

create function ap_accounts.visible(book uuid, subject uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'number',a.number::text,'name',p.name,
    'kind',p.kind,'status',a.status,'balance',ap_ledger.balance_of(a.ledger_id)::text,'currency','VND') order by p.kind desc),'[]'::jsonb)
  from ap_accounts.account a join ap_accounts.profile p on p.id=a.profile_id
  where a.dataset_id=book and p.user_id=subject
$$;

create function ap_accounts.get_account(book uuid, account_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',a.id,'ledgerId',a.ledger_id,'name',p.name,'number',a.number::text,
    'status',a.status,'kind',p.kind,'owner',p.user_id) from ap_accounts.account a
  join ap_accounts.profile p on p.id=a.profile_id where a.dataset_id=book and a.id=account_id
$$;

create function ap_accounts.owned(book uuid, subject uuid, account_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare info jsonb := ap_accounts.get_account(book,account_id);
begin
  if info is null or info->>'owner' <> subject::text then
    raise exception 'Account is unavailable' using errcode='PT404';
  end if;
  return info;
end $$;

create function ap_accounts.lock_accounts(book uuid, ids uuid[]) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform id from ap_accounts.account where dataset_id=book and id=any(ids) order by id for share;
end $$;

create function ap_accounts.directory(book uuid, subject uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  perform ap_access.require_staff(book,subject,array['owner','operator','teller']);
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'number',a.number::text,'name',p.name,'kind',p.kind,
    'status',a.status,'balance',ap_ledger.balance_of(a.ledger_id)::text) order by a.number),'[]'::jsonb)
  into result from ap_accounts.account a join ap_accounts.profile p on p.id=a.profile_id where a.dataset_id=book;
  return result;
end $$;

create function ap_accounts.set_status(book uuid, subject uuid, account_id uuid, state text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform ap_access.require_staff(book,subject,array['owner','operator']);
  if state not in ('active','suspended') or state is null then raise exception 'Invalid status' using errcode='22023'; end if;
  update ap_accounts.account set status=state where dataset_id=book and id=account_id;
  if not found then raise exception 'Account is unavailable' using errcode='PT404'; end if;
  return ap_accounts.get_account(book,account_id) - 'owner' - 'ledgerId';
end $$;

create table ap_accounts.funding_account(dataset_id uuid primary key references ap_access.dataset, ledger_id uuid not null);
insert into ap_accounts.funding_account values(ap_access.default_dataset(),ap_ledger.open_account(ap_access.default_dataset(),'funding'));

create function ap_accounts.fund(book uuid, subject uuid, account_id uuid, origin uuid, value bigint, memo text, original uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare target jsonb; offset_id uuid;
begin
  perform ap_access.require_staff(book,subject,array['owner']);
  perform ap_accounts.lock_accounts(book,array[account_id]);
  target:=ap_accounts.get_account(book,account_id);
  if target is null or target->>'status'<>'active' then raise exception 'Account is unavailable' using errcode='PT404'; end if;
  select ledger_id into offset_id from ap_accounts.funding_account where dataset_id=book;
  if value<0 then
    return ap_ledger.post(book,'correction',origin,(target->>'ledgerId')::uuid,offset_id,-value,subject,memo,original);
  end if;
  return ap_ledger.post(book,case when original is null then 'seed' else 'correction' end,origin,offset_id,(target->>'ledgerId')::uuid,value,subject,memo,original);
end $$;

reset role;
grant usage on schema ap_accounts to ap_gateway,ap_cash,ap_qr,ap_integrations;
grant execute on function ap_accounts.onboard(uuid,uuid,text,text),ap_accounts.visible(uuid,uuid),
  ap_accounts.directory(uuid,uuid),ap_accounts.set_status(uuid,uuid,uuid,text),ap_accounts.fund(uuid,uuid,uuid,uuid,bigint,text,uuid) to ap_gateway;
grant execute on function ap_accounts.open_additional(uuid,uuid,text,uuid) to ap_gateway;
grant execute on function ap_accounts.get_account(uuid,uuid),ap_accounts.owned(uuid,uuid,uuid),ap_accounts.lock_accounts(uuid,uuid[])
  to ap_gateway,ap_cash,ap_qr,ap_integrations;
