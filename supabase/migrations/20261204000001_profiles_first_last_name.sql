-- First and last name as their own columns. full_name stays, always kept equal
-- to first + last, because readers in both repos (header, admin playground,
-- gift generation) use it.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS first_name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_name text;

-- The rule used wherever only a single name string exists: everything before
-- the first whitespace is the first name. Wrong for two-word first names, which
-- is why new writes send the parts separately.
CREATE OR REPLACE FUNCTION public.split_full_name(full_name text, OUT first_name text, OUT last_name text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT
    NULLIF(substring(btrim(full_name) FROM '^\S+'), ''),
    NULLIF(btrim(regexp_replace(btrim(full_name), '^\S+', '')), '');
$function$;

-- Email signup sends first_name/last_name in the auth metadata. App versions
-- from before the split send only full_name; for an email signup that is the
-- name the user typed, so it is split. Social sign-ins are not split: Google's
-- token carries only a combined name, and the app writes the provider's own
-- given/family names once it has a session.
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_first text := NULLIF(btrim(new.raw_user_meta_data->>'first_name'), '');
  v_last text := NULLIF(btrim(new.raw_user_meta_data->>'last_name'), '');
  v_full text := COALESCE(
    NULLIF(new.raw_user_meta_data->>'full_name', ''),
    NULLIF(new.raw_user_meta_data->>'name', '')
  );
BEGIN
  IF v_first IS NOT NULL OR v_last IS NOT NULL THEN
    v_full := NULLIF(concat_ws(' ', v_first, v_last), '');
  ELSIF v_full IS NOT NULL
    AND COALESCE(new.raw_app_meta_data->>'provider', 'email') = 'email' THEN
    SELECT s.first_name, s.last_name INTO v_first, v_last
    FROM public.split_full_name(v_full) s;
  END IF;

  INSERT INTO public.profiles (id, full_name, first_name, last_name, avatar_url)
  VALUES (new.id, v_full, v_first, v_last, new.raw_user_meta_data->>'avatar_url');
  RETURN new;
END;
$function$;

-- Keeps the three columns in step whichever side a writer changes. App versions
-- from before the split edit full_name alone, so the parts are re-derived from
-- it; a write that changes only the parts rebuilds full_name.
CREATE OR REPLACE FUNCTION public.sync_profile_name_parts()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF NEW.full_name IS DISTINCT FROM OLD.full_name
    AND NEW.first_name IS NOT DISTINCT FROM OLD.first_name
    AND NEW.last_name IS NOT DISTINCT FROM OLD.last_name THEN
    SELECT s.first_name, s.last_name INTO NEW.first_name, NEW.last_name
    FROM public.split_full_name(NEW.full_name) s;
  ELSIF NEW.full_name IS NOT DISTINCT FROM OLD.full_name
    AND (NEW.first_name IS DISTINCT FROM OLD.first_name
      OR NEW.last_name IS DISTINCT FROM OLD.last_name) THEN
    NEW.full_name := NULLIF(concat_ws(' ', NEW.first_name, NEW.last_name), '');
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS sync_profile_name_parts ON public.profiles;
CREATE TRIGGER sync_profile_name_parts
  BEFORE UPDATE OF full_name, first_name, last_name ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_name_parts();

-- The UPDATE OF list and the WHEN guard decide whether a change reaches
-- Customer.io at all; a column absent from either never re-identifies.
DROP TRIGGER IF EXISTS customerio_sync_on_profile_update ON public.profiles;

CREATE TRIGGER customerio_sync_on_profile_update
  AFTER UPDATE OF
    full_name,
    first_name,
    last_name,
    trial_status,
    trial_start_date,
    trial_end_date,
    account_status,
    early_activated_at,
    qualified_trial_user_at,
    subscription_status,
    subscription_plan,
    subscription_end_date,
    marketing_email_status,
    lifecycle_email_status
  ON public.profiles
  FOR EACH ROW
  WHEN (
    OLD.full_name IS DISTINCT FROM NEW.full_name OR
    OLD.first_name IS DISTINCT FROM NEW.first_name OR
    OLD.last_name IS DISTINCT FROM NEW.last_name OR
    OLD.trial_status IS DISTINCT FROM NEW.trial_status OR
    OLD.trial_start_date IS DISTINCT FROM NEW.trial_start_date OR
    OLD.trial_end_date IS DISTINCT FROM NEW.trial_end_date OR
    OLD.account_status IS DISTINCT FROM NEW.account_status OR
    OLD.early_activated_at IS DISTINCT FROM NEW.early_activated_at OR
    OLD.qualified_trial_user_at IS DISTINCT FROM NEW.qualified_trial_user_at OR
    OLD.subscription_status IS DISTINCT FROM NEW.subscription_status OR
    OLD.subscription_plan IS DISTINCT FROM NEW.subscription_plan OR
    OLD.subscription_end_date IS DISTINCT FROM NEW.subscription_end_date OR
    OLD.marketing_email_status IS DISTINCT FROM NEW.marketing_email_status OR
    OLD.lifecycle_email_status IS DISTINCT FROM NEW.lifecycle_email_status
  )
  EXECUTE FUNCTION public.notify_customerio_sync();

-- Existing names: no account has the parts stored anywhere else, so split.
-- The sync trigger rebuilds full_name from the parts, which for the stored
-- names (no leading, trailing or repeated whitespace) is the same string.
-- Runs after the trigger above so each backfilled profile re-identifies with
-- its new last_name.
UPDATE public.profiles p
SET (first_name, last_name) = (
  SELECT s.first_name, s.last_name FROM public.split_full_name(p.full_name) s
)
WHERE p.first_name IS NULL
  AND p.last_name IS NULL
  AND NULLIF(btrim(p.full_name), '') IS NOT NULL;
