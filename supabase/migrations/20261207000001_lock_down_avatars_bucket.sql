-- Avatars are written only by the upload-avatar and delete-account edge
-- functions, which use the service role and bypass RLS. No client role needs
-- any storage.objects policy on this bucket. Public URLs keep working without
-- a SELECT policy because the bucket is public; dropping SELECT also stops
-- anonymous listing of the bucket.
drop policy if exists "Anyone can upload an avatar." on storage.objects;
drop policy if exists "Anyone can update their own avatar." on storage.objects;
drop policy if exists "Avatar images are publicly accessible." on storage.objects;

-- Mirrors MAX_BYTES and the content-type allowlist in upload-avatar, and the
-- recipient-photos bucket.
update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'avatars';
