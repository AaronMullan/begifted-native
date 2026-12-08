-- The app shows photos through signed URLs, and createSignedUrl runs as the
-- signed-in user, so it needs a SELECT policy on the object. Scoped to the
-- uploader's own folder: photos are never shared, so no one else needs read.
-- Anonymous access is unaffected and ends when the buckets are made private.
drop policy if exists "Users can read own photos" on storage.objects;
create policy "Users can read own photos"
on storage.objects for select
to authenticated
using (
  bucket_id in ('avatars', 'recipient-photos')
  and (select auth.jwt() ->> 'sub') = (storage.foldername(name))[1]
);
