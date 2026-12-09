-- Run as the project administrator after the intended operator has signed up and verified email.
-- Replace the placeholder with the AP Bank user ID shown on that person's Support page.
do $$
declare intended_user uuid := '<verified-ap-bank-user-id>'::uuid;
begin
  if not exists (select 1 from auth.users where id=intended_user and email_confirmed_at is not null) then
    raise exception 'Use the ID of an existing, verified Auth user';
  end if;
  insert into ap_access.staff(dataset_id,user_id,role,enabled)
    values(ap_access.default_dataset(),intended_user,'owner',true)
    on conflict(dataset_id,user_id) do update set role='owner',enabled=true;
  perform ap_records.audit(ap_access.default_dataset(),intended_user,'security.bootstrap_owner',intended_user,
    jsonb_build_object('source','project administrator'));
end $$;
