-- Wording and order for the notes Home shows when no moment has an update,
-- so copy changes without an app update. NULL means the app's built-in set.
--
-- Shape: a JSON array in priority order, first eligible entry shown:
--   [{ "id": "photo", "title": "Put a face to a name.", "body": "Add a photo to someone's profile." }, ...]
-- `id` picks the eligibility rule and destination, which live in the app
-- (utils/home-fallback.ts). An entry with an id the app does not know is
-- skipped, and a rule left out of the array is not shown. The one exception
-- is "more_personal": it always applies and the app adds it last with its
-- built-in wording, so the area is never blank.
ALTER TABLE public.app_config
  ADD COLUMN IF NOT EXISTS home_messages jsonb;
