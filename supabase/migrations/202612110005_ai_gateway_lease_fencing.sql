-- Align generation leases with bounded Edge Function execution and fence stale workers.
-- The gateway caps each Supabase HTTP operation at 8 seconds and Gemini at 30 seconds.
-- Supabase worker wall-clock limits reach 400 seconds on paid plans; an 8-minute lease
-- leaves 80 seconds for shutdown before another generation may reclaim the row.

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

  -- An expired lease is no longer authorized to complete or fail. Rotate its
  -- state before granting a new token, so a late worker is fenced out.
  update public.ai_chat_requests
  set status = 'failed', lease_token = null, lease_expires_at = null,
      updated_at = clock_timestamp()
  where conversation_id = p_conversation_id and status = 'processing'
    and lease_expires_at <= clock_timestamp();

  select r.* into v_request
  from public.ai_chat_requests r
  where r.user_id = p_user_id and r.message_id = p_message_id
  for update;

  if found and v_request.status = 'completed' then
    return jsonb_build_object(
      'status', 'completed',
      'assistant_message_id', v_request.assistant_message_id
    );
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
          lease_expires_at = clock_timestamp() + interval '8 minutes',
          updated_at = clock_timestamp(), assistant_message_id = null
      where user_id = p_user_id and message_id = p_message_id;
    else
      insert into public.ai_chat_requests (
        user_id, conversation_id, message_id, status, lease_token, lease_expires_at
      ) values (
        p_user_id, p_conversation_id, p_message_id, 'processing', v_token,
        clock_timestamp() + interval '8 minutes'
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

  if not found then
    raise exception 'request not claimed';
  end if;
  if v_request.status = 'completed' then
    return v_request.assistant_message_id;
  end if;
  if v_request.status <> 'processing'
     or v_request.lease_token <> p_lease_token
     or v_request.lease_expires_at <= clock_timestamp() then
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
      updated_at = clock_timestamp()
  where user_id = p_user_id and message_id = p_message_id
    and status = 'processing' and lease_token = p_lease_token
    and lease_expires_at > clock_timestamp();
  return found;
end;
$$;

revoke all on function public.claim_ai_chat_generation(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.complete_ai_chat_generation(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.fail_ai_chat_generation(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_ai_chat_generation(uuid, uuid, uuid) to service_role;
grant execute on function public.complete_ai_chat_generation(uuid, uuid, uuid, text) to service_role;
grant execute on function public.fail_ai_chat_generation(uuid, uuid, uuid) to service_role;
