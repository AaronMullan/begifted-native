-- Photos are served only through signed URLs (createSignedUrl, under the
-- "Users can read own photos" policy), so the buckets no longer need to be
-- public. Rows written before the app stored object paths still hold the full
-- public URL; reduce them to the bucket-relative path the client signs.
-- Only this project's own bucket URLs are rewritten: other remote URLs (an
-- OAuth avatar, a seeded placeholder) are left for the client to load as-is.
update public.recipients
set photo_url = regexp_replace(photo_url, '^https?://[^/]+/storage/v1/object/public/recipient-photos/', '')
where photo_url ~ '^https?://[^/]+/storage/v1/object/public/recipient-photos/';

update public.profiles
set avatar_url = regexp_replace(avatar_url, '^https?://[^/]+/storage/v1/object/public/avatars/', '')
where avatar_url ~ '^https?://[^/]+/storage/v1/object/public/avatars/';

update storage.buckets
set public = false
where id in ('avatars', 'recipient-photos');
