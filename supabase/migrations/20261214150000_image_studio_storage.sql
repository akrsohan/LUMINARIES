-- Private storage for images generated in Image Studio.
-- Apply this migration once to the production project.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('generated-images', 'generated-images', false, 10485760, array['image/png']::text[])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

alter table public.uploaded_files
  drop constraint if exists uploaded_files_bucket_check;
alter table public.uploaded_files
  add constraint uploaded_files_bucket_check
  check (bucket = any (array['documents'::text, 'avatars'::text, 'generated-images'::text]));

create policy "generated_images_insert_own"
on storage.objects for insert to authenticated
with check (bucket_id = 'generated-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "generated_images_select_own"
on storage.objects for select to authenticated
using (bucket_id = 'generated-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "generated_images_update_own"
on storage.objects for update to authenticated
using (bucket_id = 'generated-images' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'generated-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "generated_images_delete_own"
on storage.objects for delete to authenticated
using (bucket_id = 'generated-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
