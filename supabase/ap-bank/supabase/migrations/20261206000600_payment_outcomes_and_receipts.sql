set role ap_qr;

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

create or replace function ap_qr.payer_status(book uuid, subject uuid, reference uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'payment', case when bool_or(a.status='posted') then ap_qr.payment_json(book,reference)
      else ap_qr.payment_json(book,reference)-'journalId' end,
    'attempts', coalesce(jsonb_agg(jsonb_build_object(
      'id',a.id,
      'status',case when p.status='completed' and a.status='approved' then 'declined' else a.status end,
      'reason',case when p.status='completed' and a.status='approved' then 'Payment was completed by another attempt' else a.reason end,
      'expiresAt',a.expires_at) order by a.approved_at desc,a.id desc) filter(where a.id is not null),'[]'::jsonb)
  )
  from ap_qr.payment p
  left join ap_qr.attempt a on a.payment_id=p.id and a.approved_by=subject
  where p.dataset_id=book and p.id=reference
  group by p.id
$$;

create function ap_qr.receipt_recipient(book uuid, reference uuid, posted_id uuid) returns text
language sql stable security definer set search_path='' as $$
  select ap_accounts.get_account(book,p.recipient)->>'name'
  from ap_qr.payment p
  where p.dataset_id=book and p.id=reference and p.status='completed' and p.journal_id=posted_id
$$;
revoke all on function ap_qr.receipt_recipient(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function ap_qr.receipt_recipient(uuid,uuid,uuid) to ap_gateway;

reset role;
grant create on schema public to ap_gateway;
set role ap_gateway;

-- The existing receipt command already proves account ownership and journal membership.
create function public.ap_bank_receipt(account_id uuid, reference uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  receipt jsonb;
  recipient text;
begin
  receipt:=public.ap_bank('receipt',jsonb_build_object('account_id',account_id,'reference',reference));
  if receipt->>'kind'='payment' then
    recipient:=ap_qr.receipt_recipient(ap_access.default_dataset(),(receipt->>'reference')::uuid,reference);
    if recipient is not null then
      return receipt||jsonb_build_object('recipient',recipient);
    end if;
  end if;
  return receipt;
end $$;

revoke all on function public.ap_bank_receipt(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.ap_bank_receipt(uuid,uuid) to authenticated;

create or replace function public.ap_bank_health() returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('service','AP Bank','version','0.2.1','mode','simulation')
$$;

reset role;
revoke create on schema public from ap_gateway;
notify pgrst,'reload schema';
