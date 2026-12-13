begin;

select plan(7);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select is((select count(*)::integer from supabase_migrations.schema_migrations where version = '20261213103149'), 1, 'restored production migration is tracked once by its original version');
select is((select count(*)::integer from supabase_migrations.schema_migrations where version = '20261213112622'), 1, 'new outcome migration is tracked once by its version');

do $$
declare
  v_user uuid := gen_random_uuid();
  v_conversation uuid := gen_random_uuid();
  v_message uuid := gen_random_uuid();
  v_claim jsonb;
  v_retry jsonb;
begin
  insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
  values (v_user, 'authenticated', 'authenticated', v_user::text || '@example.invalid', '', clock_timestamp(), '{}'::jsonb);
  insert into public.conversations (id, user_id, title, category)
  values (v_conversation, v_user, 'Lease expiry test', 'Chat');
  insert into public.messages (id, user_id, conversation_id, role, content)
  values (v_message, v_user, v_conversation, 'user', 'Test expired processing request');

  v_claim := public.claim_ai_chat_generation(v_user, v_conversation, v_message);
  if v_claim->>'status' <> 'claimed' then raise exception 'expected initial claim, got %', v_claim; end if;

  update public.ai_chat_requests
  set lease_expires_at = clock_timestamp() - interval '1 second'
  where user_id = v_user and message_id = v_message;

  v_claim := public.claim_ai_chat_generation(v_user, v_conversation, v_message);
  if v_claim->>'status' <> 'outcome_unknown' then raise exception 'expired provider attempt must be unknown, got %', v_claim; end if;
end;
$$;

select is(
  (select status from public.ai_chat_requests r join public.messages m on m.id = r.message_id where m.content = 'Test expired processing request' order by r.created_at desc limit 1),
  'outcome_unknown',
  'expired processing lease becomes an ambiguous terminal state'
);
select is(
  (select count(*)::integer from public.ai_chat_requests r join public.messages m on m.id = r.message_id where m.content = 'Test expired processing request' and r.lease_token is null and r.lease_expires_at is null),
  1,
  'expired lease is cleared and fenced'
);

do $$
declare
  v_request public.ai_chat_requests%rowtype;
  v_retry jsonb;
begin
  select r.* into v_request
  from public.ai_chat_requests r
  join public.messages m on m.id = r.message_id
  where m.content = 'Test expired processing request'
  order by r.created_at desc limit 1;
  v_retry := public.claim_ai_chat_generation(v_request.user_id, v_request.conversation_id, v_request.message_id);
  if v_retry->>'status' <> 'outcome_unknown' then raise exception 'ordinary replay must not claim provider work, got %', v_retry; end if;
end;
$$;

select is(
  (select status from public.ai_chat_requests r join public.messages m on m.id = r.message_id where m.content = 'Test expired processing request' order by r.created_at desc limit 1),
  'outcome_unknown',
  'ordinary retry does not start a duplicate provider generation'
);

do $$
declare
  v_request public.ai_chat_requests%rowtype;
  v_retry jsonb;
begin
  select r.* into v_request
  from public.ai_chat_requests r
  join public.messages m on m.id = r.message_id
  where m.content = 'Test expired processing request'
  order by r.created_at desc limit 1;
  v_retry := public.retry_unknown_ai_chat_generation(v_request.user_id, v_request.conversation_id, v_request.message_id);
  if v_retry->>'status' <> 'claimed' then raise exception 'explicit retry should obtain a new claim, got %', v_retry; end if;
end;
$$;

select ok(
  (select status = 'processing' and provider_started_at is not null
   from public.ai_chat_requests r join public.messages m on m.id = r.message_id
   where m.content = 'Test expired processing request' order by r.created_at desc limit 1),
  'confirmed explicit retry receives a fresh generation claim'
);

select ok(
  has_function_privilege('service_role', 'public.retry_unknown_ai_chat_generation(uuid,uuid,uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.retry_unknown_ai_chat_generation(uuid,uuid,uuid)', 'EXECUTE'),
  'only the service role can explicitly retry an ambiguous provider outcome'
);

select * from finish();
rollback;
