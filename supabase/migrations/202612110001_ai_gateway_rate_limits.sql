create table if not exists public.ai_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  window_key text not null check (window_key in ('minute', 'day')),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0),
  primary key (user_id, window_key)
);

alter table public.ai_rate_limits enable row level security;
revoke all privileges on table public.ai_rate_limits from public, anon, authenticated;

create or replace function public.consume_ai_rate_limit(
  p_user_id uuid,
  p_window_key text,
  p_window_seconds integer,
  p_limit integer
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_started_at timestamptz;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'forbidden';
  end if;
  if p_user_id is null
    or p_window_key is null
    or p_window_key not in ('minute', 'day')
    or p_window_seconds is null
    or p_window_seconds not in (60, 86400)
    or p_limit is null
    or p_limit < 1
    or p_limit > 1000 then
    raise exception 'invalid rate limit parameters';
  end if;

  insert into public.ai_rate_limits (user_id, window_key, window_started_at, request_count)
  values (p_user_id, p_window_key, now(), 1)
  on conflict (user_id, window_key) do update
  set
    window_started_at = case
      when public.ai_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds) then now()
      else public.ai_rate_limits.window_started_at
    end,
    request_count = case
      when public.ai_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds) then 1
      else public.ai_rate_limits.request_count + 1
    end
  returning request_count, window_started_at into v_count, v_started_at;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_ai_rate_limit(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_rate_limit(uuid, text, integer, integer) to service_role;
