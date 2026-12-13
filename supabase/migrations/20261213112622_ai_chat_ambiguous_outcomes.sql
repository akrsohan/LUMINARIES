-- Persist ambiguous provider outcomes as a terminal state for ordinary retries.
-- Every claimed request is treated as possibly dispatched to the provider. A lease
-- expiry therefore cannot silently start another generation; the user must choose
-- an explicit retry for outcome_unknown. The upstream provider offers no exactly-once
-- guarantee, so this explicit retry may still duplicate provider work.
-- Gemini is bounded to 60s, below Supabase's 150s request idle timeout. Database
-- HTTP calls remain bounded to 8s and the fencing lease remains 3 minutes.

alter table public.ai_chat_requests
  add column provider_started_at timestamptz;

-- Existing processing rows may already have reached Gemini before this migration.
-- Conservatively treat them as dispatched; an expired one will become outcome_unknown.
update public.ai_chat_requests
set provider_started_at = coalesce(provider_started_at, updated_at, created_at)
where status in ('processing', 'completed');

alter table public.ai_chat_requests
  drop constraint ai_chat_requests_check,
  drop constraint ai_chat_requests_status_check;

alter table public.ai_chat_requests
  add constraint ai_chat_requests_status_check
    check (status in ('processing', 'completed', 'failed', 'outcome_unknown')),
  add constraint ai_chat_requests_state_check check (
    (status = 'processing'
      and lease_token is not null
      and lease_expires_at is not null
      and assistant_message_id is null
      and provider_started_at is not null)
    or (status = 'failed'
      and lease_token is null
      and lease_expires_at is null
      and assistant_message_id is null
      and provider_started_at is null)
    or (status = 'outcome_unknown'
      and lease_token is null
      and lease_expires_at is null
      and assistant_message_id is null
      and provider_started_at is not null)
    or (status = 'completed'
      and lease_token is null
      and lease_expires_at is null
      and assistant_message_id is not null
      and provider_started_at is not null)
  );

create or replace function public.claim_ai_chat_generation(
  p_user_id uuid,
  p_conversation_id uuid,
  p_message_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.ai_chat_requests%rowtype;
  v_token uuid := gen_random_uuid();
  v_active_expiry timestamptz;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'forbidden';
  end if;
  if p_user_id is null or p_conversation_id is null or p_message_id is null then
    raise exception 'invalid request';
  end if;
  if not exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id and c.user_id = p_user_id
  ) or not exists (
    select 1 from public.messages m
    where m.id = p_message_id and m.conversation_id = p_conversation_id
      and m.user_id = p_user_id and m.role = 'user'
  ) then
    return jsonb_build_object('status', 'not_found');
  end if;

  update public.ai_chat_requests
  set status = case when provider_started_at is null then 'failed' else 'outcome_unknown' end,
      lease_token = null, lease_expires_at = null, updated_at = clock_timestamp()
  where conversation_id = p_conversation_id and status = 'processing'
    and lease_expires_at <= clock_timestamp();

  select r.* into v_request
  from public.ai_chat_requests r
  where r.user_id = p_user_id and r.message_id = p_message_id
  for update;

  if found and v_request.status = 'completed' then
    return jsonb_build_object('status', 'completed', 'assistant_message_id', v_request.assistant_message_id);
  end if;
  if found and v_request.status = 'outcome_unknown' then
    return jsonb_build_object('status', 'outcome_unknown');
  end if;
  if found and v_request.status = 'processing'
     and v_request.lease_expires_at > clock_timestamp() then
    return jsonb_build_object(
      'status', 'in_progress',
      'retry_after_seconds',
      greatest(1, ceil(extract(epoch from (v_request.lease_expires_at - clock_timestamp())))::integer)
    );
  end if;

  begin
    if found then
      update public.ai_chat_requests
      set status = 'processing', lease_token = v_token,
          lease_expires_at = clock_timestamp() + interval '3 minutes',
          provider_started_at = clock_timestamp(), updated_at = clock_timestamp(),
          assistant_message_id = null
      where user_id = p_user_id and message_id = p_message_id;
    else
      insert into public.ai_chat_requests (
        user_id, conversation_id, message_id, status, lease_token, lease_expires_at,
        provider_started_at
      ) values (
        p_user_id, p_conversation_id, p_message_id, 'processing', v_token,
        clock_timestamp() + interval '3 minutes', clock_timestamp()
      );
    end if;
  exception when unique_violation then
    select max(r.lease_expires_at) into v_active_expiry
    from public.ai_chat_requests r
    where r.conversation_id = p_conversation_id and r.status = 'processing';
    return jsonb_build_object(
      'status', 'in_progress',
      'retry_after_seconds',
      greatest(1, ceil(extract(epoch from (v_active_expiry - clock_timestamp())))::integer)
    );
  end;

  return jsonb_build_object('status', 'claimed', 'lease_token', v_token);
end;
$$;

create or replace function public.mark_ai_chat_generation_unknown(
  p_user_id uuid,
  p_message_id uuid,
  p_lease_token uuid
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'forbidden';
  end if;
  if p_user_id is null or p_message_id is null or p_lease_token is null then
    raise exception 'invalid request';
  end if;
  update public.ai_chat_requests
  set status = 'outcome_unknown', lease_token = null, lease_expires_at = null,
      updated_at = clock_timestamp()
  where user_id = p_user_id and message_id = p_message_id
    and status = 'processing' and lease_token = p_lease_token
    and lease_expires_at > clock_timestamp()
    and provider_started_at is not null;
  return found;
end;
$$;

create or replace function public.retry_unknown_ai_chat_generation(
  p_user_id uuid,
  p_conversation_id uuid,
  p_message_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.ai_chat_requests%rowtype;
  v_token uuid := gen_random_uuid();
  v_active_expiry timestamptz;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'forbidden';
  end if;
  if p_user_id is null or p_conversation_id is null or p_message_id is null then
    raise exception 'invalid request';
  end if;
  if not exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id and c.user_id = p_user_id
  ) or not exists (
    select 1 from public.messages m
    where m.id = p_message_id and m.conversation_id = p_conversation_id
      and m.user_id = p_user_id and m.role = 'user'
  ) then
    return jsonb_build_object('status', 'not_found');
  end if;

  update public.ai_chat_requests
  set status = case when provider_started_at is null then 'failed' else 'outcome_unknown' end,
      lease_token = null, lease_expires_at = null, updated_at = clock_timestamp()
  where conversation_id = p_conversation_id and status = 'processing'
    and lease_expires_at <= clock_timestamp();

  select r.* into v_request
  from public.ai_chat_requests r
  where r.user_id = p_user_id and r.message_id = p_message_id
  for update;

  if not found then return jsonb_build_object('status', 'not_found'); end if;
  if v_request.status = 'completed' then
    return jsonb_build_object('status', 'completed', 'assistant_message_id', v_request.assistant_message_id);
  end if;
f;
  if v_request.status = 'processing' and v_request.lease_expires_at > clock_timestamp() then
    return jsonb_build_object(
      'status', 'in_progress',
      'retry_after_seconds',
      greatest(1, ceil(extract(epoch from (v_request.lease_expires_at - clock_timestamp())))::integer)
    );
  end if;
  if v_request.status <> 'outcome_unknown' then
    return jsonb_build_object('status', 'not_retryable');
  end if;

  begin
    update public.ai_chat_requests
    set status = 'processing', lease_token = v_token,
        lease_expires_at = clock_timestamp() + interval '3 minutes',
        provider_started_at = clock_timestamp(), updated_at = clock_timestamp()
    where user_id = p_user_id and message_id = p_message_id;
  exception when unique_violation then
    select max(r.lease_expires_at) into v_active_expiry
    from public.ai_chat_requests r
    where r.conversation_id = p_conversation_id and r.status = 'processing';
    return jsonb_build_object(
      'status', 'in_progress',
      'retry_after_seconds',
      greatest(1, ceil(extract(epoch from (v_active_expiry - clock_timestamp())))::integer)
    );
  end;
  return jsonb_build_object('status', 'claimed', 'lease_token', v_token);
end;
$$;

create or replace function public.complete_ai_chat_generation(
  p_user_id uuid,
  p_message_id uuid,
  p_lease_token uuid,
  p_answer text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.ai_chat_requests%rowtype;
  v_assistant_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'forbidden';
  end if;
  if p_user_id is null or p_message_id is null or p_lease_token is null
     or p_answer is null or char_length(p_answer) not between 1 and 100000 then
    raise exception 'invalid request';
  end if;
  select r.* into v_request
  from public.ai_chat_requests r
  where r.user_id = p_user_id and r.message_id = p_message_id
  for update;
  if not found then raise exception 'request not claimed'; end if;
  if v_request.status = 'completed' then return v_request.assistant_message_id; end if;
  if v_request.status <> 'processing'
     or v_request.lease_token <> p_lease_token
     or v_request.lease_expires_at <= clock_timestamp()
     or v_request.provider_started_at is null then
    raise exception 'claim is no longer active';
  end if;

  insert into public.messages (user_id, conversation_id, role, content)
  values (p_user_id, v_request.conversation_id, 'assistant', p_answer)
  returning id into v_assistant_id;

  update public.ai_chat_requests
  set status = 'completed', lease_token = null, lease_expires_at = null,
      assistant_message_id = v_assistant_id, updated_at = clock_timestamp()
  where user_id = p_user_id and message_id = p_message_id;
  update public.conversations
  set updated_at = clock_timestamp()
  where id = v_request.conversation_id and user_id = p_user_id;
  return v_assistant_id;
end;
$$;

create or replace function public.fail_ai_chat_generation(
  p_user_id uuid,
  p_message_id uuid,
  p_lease_token uuid
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'forbidden';
  end if;
  update public.ai_chat_requests
  set status = 'failed', lease_token = null, lease_expires_at = null,
      provider_started_at = null, updated_at = clock_timestamp()
  where user_id = p_user_id and message_id = p_message_id
    and status = 'processing' and lease_token = p_lease_token
    and lease_expires_at > clock_timestamp();
  return found;
end;
$$;

revoke all on function public.claim_ai_chat_generation(uuid,uuid,uuid) from public, anon, authenticated;
revoke all on function public.mark_ai_chat_generation_unknown(uuid,uuid,uuid) from public, anon, authenticated;
revoke all on function public.retry_unknown_ai_chat_generation(uuid,uuid,uuid) from public, anon, authenticated;
revoke all on function public.complete_ai_chat_generation(uuid,uuid,uuid,text) from public, anon, authenticated;
revoke all on function public.fail_ai_chat_generation(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.claim_ai_chat_generation(uuid,uuid,uuid) to service_role;
grant execute on function public.mark_ai_chat_generation_unknown(uuid,uuid,uuid) to service_role;
grant execute on function public.retry_unknown_ai_chat_generation(uuid,uuid,uuid) to service_role;
grant execute on function public.complete_ai_chat_generation(uuid,uuid,uuid,text) to service_role;
grant execute on function public.fail_ai_chat_generation(uuid,uuid,uuid) to service_role;
