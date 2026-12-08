set role ap_future;

create function ap_future.quote(input jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare amount bigint:=ap_access.amount(input->>'amount'); months integer:=(input->>'months')::integer; interest bigint;
begin
  if amount not between 100000 and 100000000 or months is null or months not in (3,6,12,24) then
    raise exception 'Choose ₫100,000–₫100,000,000 and a 3, 6, 12, or 24 month term' using errcode='22023';
  end if;
  interest:=amount*960*months/120000;
  return jsonb_build_object('principal',amount::text,'months',months,'rate',9.6,'interest',interest::text,
    'total',(amount+interest)::text,'installment',((amount+interest)/months)::text,
    'lastInstallment',((amount+interest)/months+(amount+interest)%months)::text);
end $$;

create function ap_future.pay_installment(book uuid, on_day date, target uuid, installment_number integer)
returns void language plpgsql set search_path='' as $$
declare obligation ap_future.installment; title text;
begin
  select i.* into obligation from ap_future.installment i join ap_future.loan l on l.id=i.loan_id
    where l.scenario_id=book and l.id=target and i.number=installment_number and i.paid_on is null;
  if not found then raise exception 'That installment is unavailable' using errcode='PT404'; end if;
  select l.title into title from ap_future.loan l where l.id=target;
  perform ap_future.record(book,on_day,'installment_paid',title||' • installment '||installment_number,
    obligation.amount,-obligation.amount);
  update ap_future.installment set paid_on=on_day where loan_id=target and number=installment_number;
end $$;

create function ap_future.advance(book uuid, number_of_days integer) returns void
language plpgsql set search_path='' as $$
declare
  scenario ap_future.scenario;
  on_day date;
  deposit ap_future.term;
  item ap_future.schedule;
  obligation record;
  earned bigint;
  transfer bigint;
begin
  select * into scenario from ap_future.scenario where id=book;
  if number_of_days is null or number_of_days not between 1 and 90
    or scenario.today+number_of_days>scenario.started_on+1826 then
    raise exception 'Advance 1 to 90 days within five years of the scenario start' using errcode='22023';
  end if;

  for step in 1..number_of_days loop
    on_day:=scenario.today+step;
    for deposit in select * from ap_future.term where scenario_id=book and status='active' and matures_on=on_day order by id loop
      perform ap_future.record(book,on_day,'term_matured',deposit.title,deposit.principal+deposit.interest,
        deposit.principal+deposit.interest);
      update ap_future.term set status='matured' where id=deposit.id;
    end loop;

    -- Credits arrive before bills; bills settle before automated loan payments.
    for item in select * from ap_future.schedule where scenario_id=book and active and next_on=on_day
      order by (kind='bill'),id loop
      if item.kind='bill' then
        if (select wallet from ap_future.scenario where id=book)>=item.amount then
          perform ap_future.record(book,on_day,'bill_paid',item.title,item.amount,-item.amount);
        else
          perform ap_future.record(book,on_day,'bill_missed',item.title,item.amount);
        end if;
      else
        perform ap_future.record(book,on_day,item.kind,item.title,item.amount,item.amount);
        transfer:=item.amount*(case when item.kind='sale' then scenario.sale_percent else scenario.payday_percent end)/100;
        if transfer>0 then
          perform ap_future.record(book,on_day,case when item.kind='sale' then 'sale_reserve' else 'payday_saved' end,
            item.title,transfer,-transfer,transfer);
        end if;
      end if;
      update ap_future.schedule set
        active=item.cadence<>'once',
        next_on=case item.cadence when 'weekly' then on_day+7
          when 'monthly' then ap_future.month_day(on_day,1,item.anchor) else on_day end
      where id=item.id;
    end loop;

    for obligation in select i.loan_id,i.number,i.amount,i.missed_on,l.title,l.autopay
      from ap_future.installment i join ap_future.loan l on l.id=i.loan_id
      where l.scenario_id=book and i.paid_on is null and i.due_on<=on_day
        and (i.missed_on is null or l.autopay)
      order by i.due_on,i.loan_id,i.number loop
      if obligation.autopay and (select wallet from ap_future.scenario where id=book)>=obligation.amount then
        perform ap_future.pay_installment(book,on_day,obligation.loan_id,obligation.number);
      elsif obligation.missed_on is null then
        update ap_future.installment set missed_on=on_day where loan_id=obligation.loan_id and number=obligation.number;
        perform ap_future.record(book,on_day,'installment_due',obligation.title,obligation.amount);
      end if;
    end loop;

    if on_day=scenario.savings_due then
      earned:=(select savings from ap_future.scenario where id=book)*360/120000;
      if earned>0 then perform ap_future.record(book,on_day,'savings_interest','Monthly savings interest',earned,0,earned); end if;
      scenario.savings_due:=ap_future.month_day(on_day,1,extract(day from scenario.started_on)::integer);
    end if;
  end loop;
  update ap_future.scenario as stored set today=scenario.today+number_of_days,savings_due=scenario.savings_due where stored.id=book;
end $$;

create function ap_future.apply(book uuid, command text, input jsonb)
returns void language plpgsql set search_path='' as $$
declare
  scenario ap_future.scenario;
  target uuid;
  amount bigint;
  rounding bigint;
  duration integer;
  deposit ap_future.term;
  goal ap_future.goal;
  quote jsonb;
  installment_number integer;
  collection_date date;
  choice text;
  payday integer;
  reserve integer;
begin
  select * into scenario from ap_future.scenario where id=book;
  case command
    when 'savings' then
      amount:=ap_access.amount(input->>'amount');
      case input->>'direction'
        when 'deposit' then perform ap_future.record(book,scenario.today,'savings_deposit','Transfer to savings',amount,-amount,amount);
        when 'withdraw' then perform ap_future.record(book,scenario.today,'savings_withdraw','Transfer from savings',amount,amount,-amount);
        else raise exception 'Choose a savings transfer direction' using errcode='22023';
      end case;
    when 'goal_create' then
      collection_date:=(input->>'date')::date;
      if collection_date is null or collection_date<=scenario.today or collection_date>scenario.started_on+1826 then
        raise exception 'Choose a future goal date within the scenario' using errcode='22023';
      end if;
      if (select count(*) from ap_future.goal where scenario_id=book)>=12 then
        raise exception 'This scenario already has 12 goal pockets' using errcode='PT409';
      end if;
      insert into ap_future.goal(scenario_id,title,target,target_date)
      values(book,ap_future.label(input->>'title'),ap_access.amount(input->>'amount'),collection_date);
    when 'goal_transfer' then
      select * into goal from ap_future.goal where id=(input->>'id')::uuid and scenario_id=book;
      if not found then raise exception 'Goal pocket is unavailable' using errcode='PT404'; end if;
      amount:=ap_access.amount(input->>'amount');
      case input->>'direction'
        when 'deposit' then
          perform ap_future.record(book,scenario.today,'goal_saved',goal.title,amount,-amount);
          update ap_future.goal as pocket set saved=pocket.saved+amount where pocket.id=goal.id;
        when 'withdraw' then
          if goal.saved<amount then raise exception 'That goal has insufficient funds' using errcode='PT409'; end if;
          perform ap_future.record(book,scenario.today,'goal_released',goal.title,amount,amount);
          update ap_future.goal as pocket set saved=pocket.saved-amount where pocket.id=goal.id;
        else raise exception 'Choose a goal transfer direction' using errcode='22023';
      end case;
    when 'term_open' then
      amount:=ap_access.amount(input->>'amount');
      duration:=(input->>'days')::integer;
      if duration is null or duration not in (30,90,180) or scenario.today+duration>scenario.started_on+1826 then
        raise exception 'Choose a term that fits within the scenario' using errcode='22023';
      end if;
      if (select count(*) from ap_future.term where scenario_id=book)>=24 then
        raise exception 'This scenario already has 24 term deposits' using errcode='PT409';
      end if;
      choice:=ap_future.label(input->>'title');
      insert into ap_future.term(scenario_id,title,principal,interest,matures_on)
      values(book,choice,amount,amount*450*duration/3650000,scenario.today+duration);
      perform ap_future.record(book,scenario.today,'term_opened',choice,amount,-amount);
    when 'term_release' then
      select * into deposit from ap_future.term where id=(input->>'id')::uuid and scenario_id=book and status='active';
      if not found then raise exception 'This term deposit is unavailable' using errcode='PT404'; end if;
      perform ap_future.record(book,scenario.today,'term_closed_early',deposit.title,deposit.principal,deposit.principal);
      update ap_future.term set status='closed_early' where id=deposit.id;
    when 'schedule_add' then perform ap_future.add_schedule(book,scenario.today,input);
    when 'schedule_stop' then
      update ap_future.schedule set active=false where id=(input->>'id')::uuid and scenario_id=book and active;
      if not found then raise exception 'Calendar item is unavailable' using errcode='PT404'; end if;
    when 'rules' then
      payday:=(input->>'payday_percent')::integer;
      reserve:=(input->>'sale_percent')::integer;
      rounding:=(input->>'round_to')::integer;
      if payday is null or payday not between 0 and 100 or reserve is null or reserve not between 0 and 100
         or rounding is null or rounding not in (0,1000,5000,10000) then
        raise exception 'Use a percentage between 0 and 100 and an available rounding step' using errcode='22023';
      end if;
      update ap_future.scenario set payday_percent=payday,sale_percent=reserve,round_to=rounding where id=book;
    when 'purchase' then
      amount:=ap_access.amount(input->>'amount');
      choice:=ap_future.label(input->>'title');
      perform ap_future.record(book,scenario.today,'purchase',choice,amount,-amount);
      if scenario.round_to>0 then
        rounding:=(scenario.round_to-amount%scenario.round_to)%scenario.round_to;
        if rounding>0 and scenario.wallet-amount>=rounding then
          perform ap_future.record(book,scenario.today,'round_up',choice,rounding,-rounding,rounding);
        end if;
      end if;
    when 'loan_open' then
      if (select count(*) from ap_future.loan where scenario_id=book)>=12 then
        raise exception 'This scenario already has 12 loans' using errcode='PT409';
      end if;
      quote:=ap_future.quote(input);
      amount:=(quote->>'principal')::bigint;
      duration:=(quote->>'months')::integer;
      choice:=ap_future.label(input->>'title');
      if ap_future.month_day(scenario.today,duration,extract(day from scenario.today)::integer)>scenario.started_on+1826 then
        raise exception 'Choose a loan that ends within the scenario' using errcode='22023';
      end if;
      insert into ap_future.loan(scenario_id,title,principal,total,months,autopay)
      values(book,choice,amount,(quote->>'total')::bigint,duration,coalesce((input->>'autopay')::boolean,false)) returning id into target;
      insert into ap_future.installment(loan_id,number,due_on,amount)
      select target,n,ap_future.month_day(scenario.today,n,extract(day from scenario.today)::integer),
        (case when n=duration then quote->>'lastInstallment' else quote->>'installment' end)::bigint
      from generate_series(1,duration) as n;
      perform ap_future.record(book,scenario.today,'loan_received',choice,amount,amount);
    when 'loan_pay' then
      target:=(input->>'id')::uuid;
      select i.number into installment_number from ap_future.installment i join ap_future.loan l on l.id=i.loan_id
      where l.scenario_id=book and l.id=target and i.paid_on is null order by i.number limit 1;
      perform ap_future.pay_installment(book,scenario.today,target,installment_number);
    when 'loan_autopay' then
      update ap_future.loan set autopay=(input->>'enabled')::boolean where id=(input->>'id')::uuid and scenario_id=book;
      if not found then raise exception 'Loan is unavailable' using errcode='PT404'; end if;
    when 'advance' then perform ap_future.advance(book,(input->>'days')::integer);
    else raise exception 'Future Lab operation is unavailable' using errcode='PT404';
  end case;
end $$;

create function ap_future.snapshot(book uuid) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object(
    'id',s.id,'title',s.title,'preset',s.preset,'date',s.today,'start',s.started_on,
    'wallet',s.wallet::text,'savings',s.savings::text,'nextInterest',s.savings_due,
    'paydayPercent',s.payday_percent,'salePercent',s.sale_percent,'roundTo',s.round_to,
    'goals',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'title',g.title,'saved',g.saved::text,
      'target',g.target::text,'date',g.target_date) order by g.target_date,g.id) from ap_future.goal g where g.scenario_id=s.id),'[]'::jsonb),
    'terms',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'principal',t.principal::text,
      'interest',t.interest::text,'date',t.matures_on,'status',t.status) order by t.matures_on,t.id)
      from ap_future.term t where t.scenario_id=s.id),'[]'::jsonb),
    'schedule',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'kind',c.kind,
      'cadence',c.cadence,'amount',c.amount::text,'date',c.next_on) order by c.next_on,c.id)
      from ap_future.schedule c where c.scenario_id=s.id and c.active),'[]'::jsonb),
    'loans',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'title',l.title,'principal',l.principal::text,
      'total',l.total::text,'months',l.months,'autopay',l.autopay,
      'remaining',coalesce(sums.remaining,'0'),'installments',sums.items) order by l.id)
      from ap_future.loan l cross join lateral(
        select sum(i.amount) filter (where i.paid_on is null)::text as remaining,
          jsonb_agg(jsonb_build_object('number',i.number,'date',i.due_on,'amount',i.amount::text,
            'paid',i.paid_on,'late',i.missed_on) order by i.number) as items
        from ap_future.installment i where i.loan_id=l.id
      ) sums where l.scenario_id=s.id),'[]'::jsonb),
    'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.id::text,'date',e.happened_on,'kind',e.kind,
      'label',e.label,'amount',e.amount::text,'wallet',e.wallet_after::text,'savings',e.savings_after::text) order by e.id desc)
      from (select * from ap_future.event where scenario_id=s.id order by id desc limit 24) e),'[]'::jsonb)
  )
  from ap_future.scenario s where s.id=book
$$;

reset role;
grant create, usage on schema public to ap_future;
set role ap_future;

create function public.ap_bank_future(command text, input jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  subject uuid:=ap_access.actor();
  book uuid:=(input->>'scenario_id')::uuid;
  request_id uuid:=(input->>'request_id')::uuid;
  payload jsonb:=input-'scenario_id'-'request_id';
  previous ap_future.request;
begin
  if command='list' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'preset',s.preset,
      'date',s.today,'wallet',s.wallet::text,'savings',s.savings::text) order by s.created_at desc)
      from ap_future.scenario s where s.owner_id=subject),'[]'::jsonb);
  end if;
  if command='quote' then return ap_future.quote(payload); end if;
  if command='create' then
    book:=ap_future.create_scenario(subject,request_id,payload);
    return ap_future.snapshot(book);
  end if;
  if command='get' then
    if exists(select 1 from ap_future.scenario s where s.id=book and s.owner_id=subject) then
      return ap_future.snapshot(book);
    end if;
    raise exception 'Scenario is unavailable' using errcode='PT404';
  end if;

  perform 1 from ap_future.scenario s where s.id=book and s.owner_id=subject for update;
  if not found then raise exception 'Scenario is unavailable' using errcode='PT404'; end if;
  if request_id is null then raise exception 'A request ID is required' using errcode='22023'; end if;
  select * into previous from ap_future.request r where r.scenario_id=book and r.id=request_id;
  if found then
    if previous.command=command and previous.payload=payload then return ap_future.snapshot(book); end if;
    raise exception 'That request ID was already used for a different change' using errcode='PT409';
  end if;
  perform ap_future.apply(book,command,payload);
  insert into ap_future.request(scenario_id,id,command,payload) values(book,request_id,command,payload);
  return ap_future.snapshot(book);
end $$;
revoke all on function public.ap_bank_future(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.ap_bank_future(text,jsonb) to authenticated;
reset role;
revoke create on schema public from ap_future;

grant create on schema public to ap_gateway;
set role ap_gateway;
create or replace function public.ap_bank_health() returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('service','AP Bank','version','0.3.0','mode','simulation')
$$;
reset role;
revoke create on schema public from ap_gateway;
notify pgrst,'reload schema';
