create role ap_future nologin;
grant ap_future to current_user;
create schema ap_future authorization ap_future;
revoke all on schema ap_future from public, anon, authenticated, service_role;
alter default privileges for role ap_future revoke execute on functions from public;
grant usage on schema ap_access to ap_future;
grant execute on function ap_access.actor(), ap_access.amount(text) to ap_future;

set role ap_future;

create table ap_future.scenario (
  id uuid primary key,
  owner_id uuid not null,
  title text not null check (length(title) between 2 and 60),
  preset text not null check (preset in ('student','merchant','blank')),
  started_on date not null,
  today date not null check (today >= started_on and today <= started_on + 1826),
  savings_due date not null,
  wallet bigint not null default 0 check (wallet >= 0),
  savings bigint not null default 0 check (savings >= 0),
  payday_percent smallint not null default 0 check (payday_percent between 0 and 100),
  sale_percent smallint not null default 0 check (sale_percent between 0 and 100),
  round_to integer not null default 0 check (round_to in (0,1000,5000,10000)),
  creation jsonb not null,
  created_at timestamptz not null default clock_timestamp()
);
create index future_scenario_owner on ap_future.scenario(owner_id, created_at desc);

create table ap_future.event (
  id bigint generated always as identity primary key,
  scenario_id uuid not null references ap_future.scenario,
  happened_on date not null,
  kind text not null,
  label text not null,
  amount bigint not null check (amount >= 0),
  wallet_after bigint not null,
  savings_after bigint not null
);
create index future_event_recent on ap_future.event(scenario_id,id desc);

create table ap_future.goal (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references ap_future.scenario,
  title text not null check (length(title) between 2 and 60),
  target bigint not null check (target > 0),
  saved bigint not null default 0 check (saved >= 0),
  target_date date not null
);
create index future_goal_scenario on ap_future.goal(scenario_id);

create table ap_future.term (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references ap_future.scenario,
  title text not null check (length(title) between 2 and 60),
  principal bigint not null check (principal > 0),
  interest bigint not null check (interest >= 0),
  matures_on date not null,
  status text not null default 'active' check (status in ('active','matured','closed_early'))
);
create index future_term_due on ap_future.term(scenario_id,matures_on) where status='active';

create table ap_future.schedule (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references ap_future.scenario,
  title text not null check (length(title) between 2 and 60),
  kind text not null check (kind in ('income','sale','bill')),
  cadence text not null check (cadence in ('once','weekly','monthly')),
  amount bigint not null check (amount > 0),
  next_on date not null,
  anchor smallint not null check (anchor between 1 and 31),
  active boolean not null default true
);
create index future_schedule_due on ap_future.schedule(scenario_id,next_on) where active;

create table ap_future.loan (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references ap_future.scenario,
  title text not null check (length(title) between 2 and 60),
  principal bigint not null check (principal > 0),
  total bigint not null check (total >= principal),
  months smallint not null check (months in (3,6,12,24)),
  autopay boolean not null default false
);
create index future_loan_scenario on ap_future.loan(scenario_id);

create table ap_future.installment (
  loan_id uuid not null references ap_future.loan,
  number smallint not null check (number >= 1),
  due_on date not null,
  amount bigint not null check (amount > 0),
  paid_on date,
  missed_on date,
  primary key (loan_id,number)
);
create index future_unpaid_due on ap_future.installment(loan_id,due_on) where paid_on is null;

create table ap_future.request (
  scenario_id uuid not null references ap_future.scenario,
  id uuid not null,
  command text not null,
  payload jsonb not null,
  primary key (scenario_id,id)
);

-- All monetary changes and their timeline entries commit together.
create function ap_future.record(
  book uuid, on_day date, event_kind text, description text, value bigint,
  wallet_change bigint default 0, savings_change bigint default 0
) returns void language plpgsql set search_path='' as $$
declare balances ap_future.scenario;
begin
  update ap_future.scenario s set wallet=s.wallet+wallet_change, savings=s.savings+savings_change
  where s.id=book and s.wallet+wallet_change>=0 and s.savings+savings_change>=0
  returning * into balances;
  if not found then
    raise exception 'There are not enough simulated funds for that action' using errcode='PT409';
  end if;
  insert into ap_future.event(scenario_id,happened_on,kind,label,amount,wallet_after,savings_after)
  values(book,on_day,event_kind,description,value,balances.wallet,balances.savings);
end $$;

create function ap_future.label(value text) returns text
language plpgsql immutable set search_path='' as $$
begin
  if coalesce(length(trim(value)),0) not between 2 and 60 then
    raise exception 'Enter a name between 2 and 60 characters' using errcode='22023';
  end if;
  return trim(value);
end $$;

-- Preserve the desired day when a monthly payment lands in a shorter month.
create function ap_future.month_day(base date, months integer, anchor integer) returns date
language sql immutable set search_path='' as $$
  select target::date+least(anchor,extract(day from target+interval '1 month - 1 day')::integer)-1
  from (select date_trunc('month',base::timestamp)+make_interval(months=>months) as target) target_month
$$;

create function ap_future.add_schedule(book uuid, on_day date, input jsonb) returns void
language plpgsql set search_path='' as $$
declare
  scheduled date:=(input->>'date')::date;
  kind text:=input->>'kind';
  cadence text:=input->>'cadence';
begin
  if scheduled is null or scheduled<=on_day or scheduled>on_day+730
    or kind is null or kind not in ('income','sale','bill')
    or cadence is null or cadence not in ('once','weekly','monthly') then
    raise exception 'Choose a cash-flow type, frequency, and future date' using errcode='22023';
  end if;
  if (select count(*) from ap_future.schedule where scenario_id=book and active)>=24 then
    raise exception 'This scenario already has 24 active calendar items' using errcode='PT409';
  end if;
  insert into ap_future.schedule(scenario_id,title,kind,cadence,amount,next_on,anchor)
  values(book,ap_future.label(input->>'title'),kind,cadence,ap_access.amount(input->>'amount'),
    scheduled,extract(day from scheduled)::smallint);
end $$;

create function ap_future.create_scenario(subject uuid, key uuid, input jsonb) returns uuid
language plpgsql set search_path='' as $$
declare
  start_date date:=coalesce((input->>'date')::date,(statement_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date);
  amount bigint:=case when input->>'amount'='0' then 0 else ap_access.amount(input->>'amount') end;
  chosen_preset text:=input->>'preset';
  existing ap_future.scenario;
begin
  if key is null then raise exception 'A request ID is required' using errcode='22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(subject::text, 1703));
  select * into existing from ap_future.scenario where id=key;
  if found then
    if existing.owner_id=subject and existing.creation=input then return key; end if;
    raise exception 'This scenario reference is unavailable' using errcode='PT409';
  end if;
  if start_date not between date '2000-01-01' and date '2090-12-31'
    or chosen_preset is null or chosen_preset not in ('blank','student','merchant') then
    raise exception 'Choose a scenario template and a valid start date' using errcode='22023';
  end if;
  if (select count(*) from ap_future.scenario where owner_id=subject)>=8 then
    raise exception 'You can keep up to eight scenarios' using errcode='PT409';
  end if;
  insert into ap_future.scenario(id,owner_id,title,preset,started_on,today,savings_due,creation)
  values(key,subject,ap_future.label(input->>'title'),chosen_preset,start_date,start_date,
    ap_future.month_day(start_date,1,extract(day from start_date)::integer),input);
  perform ap_future.record(key,start_date,'opening','Starting wallet',amount,amount);
  case chosen_preset
    when 'student' then
      perform ap_future.add_schedule(key,start_date,
        jsonb_build_object('title','Part-time payday','kind','income','cadence','monthly','amount','3500000','date',start_date+7));
      perform ap_future.add_schedule(key,start_date,
        jsonb_build_object('title','Room rent','kind','bill','cadence','monthly','amount','1800000','date',start_date+12));
      insert into ap_future.goal(scenario_id,title,target,target_date) values(key,'Laptop',12000000,start_date+180);
    when 'merchant' then
      perform ap_future.add_schedule(key,start_date,
        jsonb_build_object('title','Weekly sales','kind','sale','cadence','weekly','amount','2800000','date',start_date+7));
      perform ap_future.add_schedule(key,start_date,
        jsonb_build_object('title','Supplies','kind','bill','cadence','weekly','amount','1600000','date',start_date+9));
      insert into ap_future.goal(scenario_id,title,target,target_date) values(key,'Equipment upgrade',15000000,start_date+180);
    else null;
  end case;
  return key;
end $$;

reset role;

do $$
declare item record;
begin
  for item in select tablename from pg_catalog.pg_tables where schemaname='ap_future' loop
    execute format('alter table ap_future.%I enable row level security',item.tablename);
    execute format('revoke all on table ap_future.%I from public, anon, authenticated, service_role',item.tablename);
  end loop;
end $$;
