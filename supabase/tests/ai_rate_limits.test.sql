begin;

select plan(4);

insert into auth.users (id, aud, role, email, encrypted_password, created_at, updated_at)
values (
  '9c827a9c-5a23-47b3-9eb7-d2474a49f101',
  'authenticated',
  'authenticated',
  'ai-rate-limit-test@example.invalid',
  '',
  now(),
  now()
);

set local request.jwt.claim.role = 'service_role';
set local role service_role;

select throws_ok(
  $query$ select public.consume_ai_rate_limit(
    '9c827a9c-5a23-47b3-9eb7-d2474a49f101',
    null,
    60,
    10
  ) $query$,
  'P0001',
  'invalid rate limit parameters',
  'NULL window key is rejected'
);

select throws_ok(
  $query$ select public.consume_ai_rate_limit(
    '9c827a9c-5a23-47b3-9eb7-d2474a49f101',
    'minute',
    null,
    10
  ) $query$,
  'P0001',
  'invalid rate limit parameters',
  'NULL window duration is rejected'
);

select throws_ok(
  $query$ select public.consume_ai_rate_limit(
    '9c827a9c-5a23-47b3-9eb7-d2474a49f101',
    'minute',
    60,
    null
  ) $query$,
  'P0001',
  'invalid rate limit parameters',
  'NULL request limit is rejected'
);

select ok(
  public.consume_ai_rate_limit(
    '9c827a9c-5a23-47b3-9eb7-d2474a49f101',
    'minute',
    60,
    10
  ),
  'valid rate limit parameters are accepted'
);

select * from finish();
rollback;
