-- Client sessions may create and edit only their own user messages.
-- Trusted server-side code (service_role) remains able to persist assistant replies.
drop policy if exists "messages_insert_own" on public.messages;
create policy "messages_insert_user_only" on public.messages
  for insert to authenticated
  with check (user_id = (select auth.uid()) and role = 'user');

drop policy if exists "messages_update_own" on public.messages;
create policy "messages_update_user_only" on public.messages
  for update to authenticated
  using (user_id = (select auth.uid()) and role = 'user')
  with check (user_id = (select auth.uid()) and role = 'user');
