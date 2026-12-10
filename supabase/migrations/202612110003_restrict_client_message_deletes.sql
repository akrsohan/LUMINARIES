-- Keep assistant history immutable to client sessions; trusted service_role operations bypass RLS.
drop policy if exists "messages_delete_own" on public.messages;
create policy "messages_delete_user_only" on public.messages
  for delete to authenticated
  using (user_id = (select auth.uid()) and role = 'user');
