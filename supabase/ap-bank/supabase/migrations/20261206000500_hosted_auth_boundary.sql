-- Hosted Auth is owned by Supabase. Delegate only the verification lookup to the deployment owner.
create function ap_access.is_verified_user(subject uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from auth.users where id=subject and email_confirmed_at is not null)
$$;
revoke all on function ap_access.is_verified_user(uuid) from public,anon,authenticated,service_role;
grant execute on function ap_access.is_verified_user(uuid) to ap_access;

set role ap_access;

create or replace function ap_access.actor() returns uuid
language plpgsql security definer set search_path='' as $$
declare subject uuid := coalesce(
  nullif(current_setting('request.jwt.claim.sub',true),''),
  nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'
)::uuid;
begin
  if subject is null or not ap_access.is_verified_user(subject) then
    raise exception 'A verified account is required' using errcode='42501';
  end if;
  return subject;
end $$;

create or replace function ap_access.set_staff(book uuid, subject uuid, target uuid, new_role text, active boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform ap_access.require_staff(book,subject,array['owner']);
  if target=subject or new_role not in ('operator','teller') or new_role is null or active is null or
     not ap_access.is_verified_user(target) or ap_access.staff_role(book,target)='owner' then
    raise exception 'Select a verified user for the teller or operator role' using errcode='22023';
  end if;
  insert into ap_access.staff(dataset_id,user_id,role,enabled) values(book,target,new_role,active)
    on conflict(dataset_id,user_id) do update set role=excluded.role,enabled=excluded.enabled;
  return jsonb_build_object('userId',target,'role',new_role,'enabled',active);
end $$;

reset role;
revoke select (id,email_confirmed_at) on auth.users from ap_access;
revoke execute on function auth.uid() from ap_access;
revoke usage on schema auth from ap_access;
notify pgrst,'reload schema';
