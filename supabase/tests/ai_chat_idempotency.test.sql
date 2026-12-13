begin;

select plan(26);

insert into auth.users (id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('8d927a9c-5a23-47b3-9eb7-d2474a49f101', 'authenticated', 'authenticated', 'ai-test-owner@example.invalid', '', now(), now()),
  ('8d927a9c-5a23-47b3-9eb7-d2474a49f102', 'authenticated', 'authenticated', 'ai-test-other@example.invalid', '', now(), now());

insert into public.conversations (id, user_id, title, category)
values
  ('8d927a9c-5a23-47b3-9eb7-d2474a49f201', '8d927a9c-5a23-47b3-9eb7-d2474a49f101', 'Owner chat', 'Chat'),
  ('8d927a9c-5a23-47b3-9eb7-d2474a49f202', '8d927a9c-5a23-47b3-9eb7-d2474a49f102', 'Other chat', 'Chat');

insert into public.messages (id, conversation_id, user_id, role, content)
values
  ('8d927a9c-5a23-47b3-9eb7-d2474a49f301', '8d927a9c-5a23-47b3-9eb7-d2474a49f201', '8d927a9c-5a23-47b3-9eb7-d2474a49f101', 'user', 'first'),
  ('8d927a9c-5a23-47b3-9eb7-d2474a49f302', '8d927a9c-5a23-47b3-9eb7-d2474a49f201', '8d927a9c-5a23-47b3-9eb7-d2474a49f101', 'user', 'second'),
  ('8d927a9c-5a23-47b3-9eb7-d2474a49f303', '8d927a9c-5a23-47b3-9eb7-d2474a49f202', '8d927a9c-5a23-47b3-9eb7-d2474a49f102', 'user', 'other');

set local request.jwt.claim.role = 'service_role';
set local role service_role;

select is(
  public.claim_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f201',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f301'
  )->>'status',
  'claimed',
  'first request obtains the conversation claim'
);

select is(
  public.claim_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f201',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f301'
  )->>'status',
  'in_progress',
  'same message replay does not start another generation'
);

select ok(
  (select lease_expires_at > clock_timestamp() + interval '2 minutes'
     and lease_expires_at <= clock_timestamp() + interval '3 minutes'
   from public.ai_chat_requests
   where message_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f301'),
  'active request uses the documented three-minute lease'
);

select is(
  public.claim_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f201',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f302'
  )->>'status',
  'in_progress',
  'a different message cannot overlap in the same conversation'
);

select is(
  public.claim_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f202',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f303'
  )->>'status',
  'not_found',
  'cross-user ownership mismatch is rejected'
);

select is(
  public.claim_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f102',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f202',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f303'
  )->>'status',
  'claimed',
  'an active generation does not block a different conversation'
);

select ok(
  public.fail_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f102',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f303',
    (select lease_token from public.ai_chat_requests where message_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f303')
  ),
  'separate conversation claim can be released independently'
);

select ok(
  public.fail_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f301',
    (select lease_token from public.ai_chat_requests where message_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f301')
  ),
  'failed generation releases its claim for retry'
);

select is(
  public.claim_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f201',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f301'
  )->>'status',
  'claimed',
  'failed generation can safely be claimed again'
);

select ok(
  public.complete_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f301',
    (select lease_token from public.ai_chat_requests where message_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f301'),
    'saved reply'
  ) is not null,
  'completion atomically persists one assistant message'
);

select is(
  public.claim_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f201',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f301'
  )->>'status',
  'completed',
  'completed replay returns saved state without generation'
);

select is(
  public.claim_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f201',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f301'
  )->>'assistant_message_id',
  (select assistant_message_id::text from public.ai_chat_requests where message_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f301'),
  'completed replay returns the same assistant message id'
);

select is(
  (select count(*)::integer from public.messages
   where conversation_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f201' and role = 'assistant'),
  1,
  'retries never create duplicate assistant rows'
);

select is(
  public.claim_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f201',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f302'
  )->>'status',
  'claimed',
  'a new message can be claimed after the previous reply completes'
);

select set_config(
  'luminaries.test_stale_lease',
  (select lease_token::text from public.ai_chat_requests
   where message_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f302'),
  true
);

update public.ai_chat_requests
set lease_expires_at = clock_timestamp() - interval '1 second'
where message_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f302';

select throws_ok(
  $query$ select public.complete_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f302',
    current_setting('luminaries.test_stale_lease')::uuid,
    'stale response'
  ) $query$,
  'P0001',
  'claim is no longer active',
  'an expired worker cannot persist a response'
);

select is(
  public.claim_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f201',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f302'
  )->>'status',
  'outcome_unknown',
  'expired provider claim becomes unknown instead of starting another generation'
);

select ok(
  (select status = 'outcome_unknown'
      and lease_token is null
      and lease_expires_at is null
      and provider_started_at is not null
   from public.ai_chat_requests where message_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f302'),
  'expired ambiguous lease is cleared while retaining provider-attempt history'
);

select is(
  public.fail_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f302',
    current_setting('luminaries.test_stale_lease')::uuid
  ),
  false,
  'stale worker cannot fail the replacement claim'
);

select is(
  public.retry_unknown_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f201',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f302'
  )->>'status',
  'claimed',
  'explicit ambiguous-outcome retry obtains a fresh lease'
);

select ok(
  current_setting('luminaries.test_stale_lease')::uuid <>
    (select lease_token from public.ai_chat_requests
     where message_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f302'),
  'explicit retry rotates the lease token'
);

select ok(
  public.complete_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f302',
    (select lease_token from public.ai_chat_requests where message_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f302'),
    'replacement reply'
  ) is not null,
  'replacement lease can complete successfully'
);

select is(
  public.claim_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f201',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f302'
  )->>'status',
  'completed',
  'replay after replacement completion returns completed state'
);

select is(
  public.claim_ai_chat_generation(
    '8d927a9c-5a23-47b3-9eb7-d2474a49f101',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f201',
    '8d927a9c-5a23-47b3-9eb7-d2474a49f302'
  )->>'assistant_message_id',
  (select assistant_message_id::text from public.ai_chat_requests
   where message_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f302'),
  'replay returns the replacement assistant message id'
);

select is(
  (select count(*)::integer from public.messages
   where conversation_id = '8d927a9c-5a23-47b3-9eb7-d2474a49f201' and role = 'assistant'),
  2,
  'stale completion and retry persist only one assistant per completed request'
);

select ok(
  not has_function_privilege('authenticated', 'public.claim_ai_chat_generation(uuid,uuid,uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.complete_ai_chat_generation(uuid,uuid,uuid,text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.fail_ai_chat_generation(uuid,uuid,uuid)', 'EXECUTE'),
  'authenticated users cannot call privileged request RPCs'
);

select ok(
  has_function_privilege('service_role', 'public.claim_ai_chat_generation(uuid,uuid,uuid)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.complete_ai_chat_generation(uuid,uuid,uuid,text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.fail_ai_chat_generation(uuid,uuid,uuid)', 'EXECUTE'),
  'service role can execute request RPCs'
);

select * from finish();
rollback;
