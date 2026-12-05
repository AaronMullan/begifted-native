-- Existing names: no account has the parts stored anywhere else, so split at
-- the first space. Each update fires customerio_sync_on_profile_update, so this
-- must run only once customerio-sync reads first_name/last_name; otherwise the
-- re-identify sends no last_name and pg_net never retries it.
-- The sync trigger rebuilds full_name from the parts, which for the stored
-- names (no leading, trailing or repeated whitespace) is the same string.
UPDATE public.profiles p
SET (first_name, last_name) = (
  SELECT s.first_name, s.last_name FROM public.split_full_name(p.full_name) s
)
WHERE p.first_name IS NULL
  AND p.last_name IS NULL
  AND NULLIF(btrim(p.full_name), '') IS NOT NULL;
