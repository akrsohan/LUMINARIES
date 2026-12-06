-- Fail closed if this initial migration's assumptions change before application.
-- It never alters an existing target table, bucket, or Storage policy.
do $$
begin
  if to_regclass('public.profiles') is not null
    or to_regclass('public.conversations') is not null
    or to_regclass('public.messages') is not null
    or to_regclass('public.library_items') is not null
    or to_regclass('public.uploaded_files') is not null
    or to_regclass('public.user_preferences') is not null
    or to_regclass('public.ai_usage_logs') is not null then
    raise exception 'Target application tables already exist; review and reconcile before applying this initial migration';
  end if;

  if exists (select 1 from storage.buckets where id in ('documents', 'avatars')) then
    raise exception 'A target Storage bucket already exists; review its settings before applying this migration';
  end if;

  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects') then
    raise exception 'Storage object policies already exist; review their interaction before applying this migration';
  end if;
end;
$$;

create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New Chat' check (char_length(title) between 1 and 200),
  category text not null default 'Chat' check (char_length(category) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);
create index conversations_user_updated_idx on public.conversations (user_id, updated_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 100000),
  created_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, conversation_id) references public.conversations(user_id, id) on delete cascade
);
create index messages_conversation_created_idx on public.messages (conversation_id, created_at);
create index messages_user_created_idx on public.messages (user_id, created_at desc);

create table public.uploaded_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket text not null default 'documents' check (bucket in ('documents', 'avatars')),
  object_path text not null,
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  created_at timestamptz not null default now(),
  check (split_part(object_path, '/', 1) = user_id::text),
  unique (bucket, object_path),
  unique (user_id, id)
);
create index uploaded_files_user_created_idx on public.uploaded_files (user_id, created_at desc);

create table public.library_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  category text not null default 'Saved Documents & Notes' check (char_length(category) between 1 and 80),
  content text not null,
  source_message_id uuid,
  uploaded_file_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, source_message_id) references public.messages(user_id, id) on delete set null (source_message_id),
  foreign key (user_id, uploaded_file_id) references public.uploaded_files(user_id, id) on delete set null (uploaded_file_id)
);
create index library_items_user_category_updated_idx on public.library_items (user_id, category, updated_at desc);

create table public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'light' check (theme in ('light', 'dark')),
  locale text not null default 'en' check (locale in ('en', 'bn', 'es', 'fr', 'ar')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task text not null check (char_length(task) between 1 and 100),
  provider text,
  model text,
  status text not null check (char_length(status) between 1 and 40),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  created_at timestamptz not null default now()
);
create index ai_usage_logs_user_created_idx on public.ai_usage_logs (user_id, created_at desc);

create function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger conversations_set_updated_at before update on public.conversations for each row execute function public.set_updated_at();
create trigger library_items_set_updated_at before update on public.library_items for each row execute function public.set_updated_at();
create trigger user_preferences_set_updated_at before update on public.user_preferences for each row execute function public.set_updated_at();

create function public.initialize_user_data() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
    values (new.id, coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'User'));
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.initialize_user_data();

-- Preserve existing Auth accounts without overwriting any profile or preference rows.
insert into public.profiles (id, display_name)
select u.id, coalesce(nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''), nullif(split_part(coalesce(u.email, ''), '@', 1), ''), 'User')
from auth.users as u
on conflict (id) do nothing;

insert into public.user_preferences (user_id)
select u.id from auth.users as u
on conflict (user_id) do nothing;

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.library_items enable row level security;
alter table public.uploaded_files enable row level security;
alter table public.user_preferences enable row level security;
alter table public.ai_usage_logs enable row level security;

create policy "profiles_select_own" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "profiles_delete_own" on public.profiles for delete to authenticated using (id = (select auth.uid()));

create policy "conversations_select_own" on public.conversations for select to authenticated using (user_id = (select auth.uid()));
create policy "conversations_insert_own" on public.conversations for insert to authenticated with check (user_id = (select auth.uid()));
create policy "conversations_update_own" on public.conversations for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "conversations_delete_own" on public.conversations for delete to authenticated using (user_id = (select auth.uid()));

create policy "messages_select_own" on public.messages for select to authenticated using (user_id = (select auth.uid()));
create policy "messages_insert_own" on public.messages for insert to authenticated with check (user_id = (select auth.uid()));
create policy "messages_update_own" on public.messages for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "messages_delete_own" on public.messages for delete to authenticated using (user_id = (select auth.uid()));

create policy "library_items_select_own" on public.library_items for select to authenticated using (user_id = (select auth.uid()));
create policy "library_items_insert_own" on public.library_items for insert to authenticated with check (user_id = (select auth.uid()));
create policy "library_items_update_own" on public.library_items for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "library_items_delete_own" on public.library_items for delete to authenticated using (user_id = (select auth.uid()));

create policy "uploaded_files_select_own" on public.uploaded_files for select to authenticated using (user_id = (select auth.uid()));
create policy "uploaded_files_insert_own" on public.uploaded_files for insert to authenticated with check (user_id = (select auth.uid()));
create policy "uploaded_files_update_own" on public.uploaded_files for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "uploaded_files_delete_own" on public.uploaded_files for delete to authenticated using (user_id = (select auth.uid()));

create policy "user_preferences_select_own" on public.user_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy "user_preferences_insert_own" on public.user_preferences for insert to authenticated with check (user_id = (select auth.uid()));
create policy "user_preferences_update_own" on public.user_preferences for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "user_preferences_delete_own" on public.user_preferences for delete to authenticated using (user_id = (select auth.uid()));

create policy "ai_usage_logs_select_own" on public.ai_usage_logs for select to authenticated using (user_id = (select auth.uid()));
-- Usage logs are written only by trusted server-side code; no client write policy is granted.

-- Remove project-default API grants, including TRUNCATE; then grant only the client operations needed.
revoke all privileges on table public.profiles, public.conversations, public.messages,
  public.library_items, public.uploaded_files, public.user_preferences, public.ai_usage_logs
  from public, anon, authenticated;
grant select, insert, update, delete on table public.profiles, public.conversations,
  public.messages, public.library_items, public.uploaded_files, public.user_preferences to authenticated;
grant select on table public.ai_usage_logs to authenticated;

-- Trigger helpers are not callable as API RPC functions.
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.initialize_user_data() from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('documents', 'documents', false, 52428800, array['application/pdf','text/plain','text/csv','application/json']),
  ('avatars', 'avatars', false, 5242880, array['image/jpeg','image/png','image/webp','image/gif']);

create policy "documents_select_own" on storage.objects for select to authenticated using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "documents_insert_own" on storage.objects for insert to authenticated with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "documents_update_own" on storage.objects for update to authenticated using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "documents_delete_own" on storage.objects for delete to authenticated using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars_select_own" on storage.objects for select to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars_insert_own" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars_update_own" on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars_delete_own" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
