begin;

select plan(14);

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
