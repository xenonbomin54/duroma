-- duroma: photos and screenshots the user attaches to a chat message.
-- The files live in the private Storage bucket chat-images, under <user id>/<file>;
-- messages.images keeps their paths. Run once in Supabase Dashboard → SQL Editor,
-- after 20261221000000_message_actions.sql.

alter table public.messages add column if not exists images text[]
  check (images is null or cardinality(images) <= 4);

-- Private bucket: 3 MB per file, pictures only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-images', 'chat-images', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Every user reads, adds and deletes only the files in their own folder.
drop policy if exists "own chat images read" on storage.objects;
create policy "own chat images read" on storage.objects
  for select to authenticated
  using (bucket_id = 'chat-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "own chat images add" on storage.objects;
create policy "own chat images add" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'chat-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "own chat images delete" on storage.objects;
create policy "own chat images delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'chat-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
