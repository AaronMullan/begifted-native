-- gift_generation_runs has no foreign keys, so its rows outlive the account
-- they describe and the funnel counts survive deletions. What the rows may
-- keep about a deleted account is the counts only: nothing that ties a run to
-- a person or describes one. This migration puts that rule in the database,
-- for rows already stored when the profile is deleted and for rows that arrive
-- afterwards.

-- A reason or error is kept only when it is one of the pipeline's own codes.
-- Anything else is thrown text, which can quote an ID, a product or a person.
CREATE OR REPLACE FUNCTION public.scrub_generation_run_text(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE WHEN p IS NULL OR p ~ '^[a-z0-9_]+$' THEN p ELSE '[removed]' END;
$$;

-- Reduces a run's JSON detail (rejections, attempts, link_check) to numbers,
-- booleans and a fixed set of codes. Strings are dropped unless their key is
-- listed here, so a text field added to the telemetry later is removed by
-- default instead of kept by default: candidate names and URLs describe the
-- person the gifts were for, and a reason can carry the giver's own words
-- after its code ("giver_rule: <avoid-list entry>").
CREATE OR REPLACE FUNCTION public.scrub_generation_run_json(
  p jsonb,
  p_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
BEGIN
  CASE jsonb_typeof(p)
    WHEN 'object' THEN
      RETURN coalesce(
        (
          SELECT jsonb_object_agg(k, public.scrub_generation_run_json(v, k))
          FROM jsonb_each(p) AS t(k, v)
          WHERE jsonb_typeof(v) <> 'string'
            OR k IN (
              'stage', 'reason', 'source', 'service_tier', 'tier_fallback',
              'error'
            )
        ),
        '{}'::jsonb
      );
    WHEN 'array' THEN
      RETURN coalesce(
        (
          SELECT jsonb_agg(
            public.scrub_generation_run_json(e, p_key) ORDER BY ord
          )
          FROM jsonb_array_elements(p) WITH ORDINALITY AS t(e, ord)
        ),
        '[]'::jsonb
      );
    WHEN 'string' THEN
      RETURN CASE p_key
        WHEN 'reason' THEN to_jsonb(split_part(p #>> '{}', ':', 1))
        WHEN 'error' THEN
          to_jsonb(public.scrub_generation_run_text(p #>> '{}'))
        WHEN 'stage' THEN p
        WHEN 'source' THEN p
        WHEN 'service_tier' THEN p
        WHEN 'tier_fallback' THEN p
        ELSE 'null'::jsonb
      END;
    ELSE
      RETURN p;
  END CASE;
END;
$$;

-- Runs in the profile delete's own transaction, so an account cannot be gone
-- with its run rows still pointing at it, whichever path deleted the profile.
CREATE OR REPLACE FUNCTION public.anonymize_gift_generation_runs_of_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.gift_generation_runs
  SET
    user_id = NULL,
    recipient_id = NULL,
    occasion_id = NULL,
    status_reason = public.scrub_generation_run_text(status_reason),
    rejections = public.scrub_generation_run_json(rejections),
    attempts = public.scrub_generation_run_json(attempts),
    link_check = public.scrub_generation_run_json(link_check)
  WHERE user_id = OLD.id;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS anonymize_gift_generation_runs_on_profile_delete
  ON public.profiles;
CREATE TRIGGER anonymize_gift_generation_runs_on_profile_delete
  AFTER DELETE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.anonymize_gift_generation_runs_of_profile();

-- A run row is written when the generation finishes, which can be after the
-- account that started it was deleted. Such a row is stored already
-- anonymized. A row whose owner is alive always carries user_id, filled from
-- the recipient if the writer left it out, because user_id is the only way the
-- trigger above finds an account's rows.
CREATE OR REPLACE FUNCTION public.guard_gift_generation_run_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.user_id IS NULL AND NEW.recipient_id IS NOT NULL THEN
    NEW.user_id := (
      SELECT r.user_id FROM public.recipients r WHERE r.id = NEW.recipient_id
    );
  END IF;

  IF NEW.user_id IS NOT NULL THEN
    -- The row lock makes this insert and a concurrent profile delete take
    -- turns: either the delete waits and its trigger then sees this row, or
    -- this waits and finds the profile gone.
    PERFORM 1 FROM public.profiles p WHERE p.id = NEW.user_id FOR KEY SHARE;
    IF FOUND THEN
      RETURN NEW;
    END IF;
  END IF;

  NEW.user_id := NULL;
  NEW.recipient_id := NULL;
  NEW.occasion_id := NULL;
  NEW.status_reason := public.scrub_generation_run_text(NEW.status_reason);
  NEW.rejections := public.scrub_generation_run_json(NEW.rejections);
  NEW.attempts := public.scrub_generation_run_json(NEW.attempts);
  NEW.link_check := public.scrub_generation_run_json(NEW.link_check);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_gift_generation_run_owner
  ON public.gift_generation_runs;
CREATE TRIGGER guard_gift_generation_run_owner
  BEFORE INSERT ON public.gift_generation_runs
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_gift_generation_run_owner();

-- Firing a trigger does not check EXECUTE on its function, so this only closes
-- the /rest/v1/rpc surface.
REVOKE EXECUTE ON FUNCTION public.anonymize_gift_generation_runs_of_profile()
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_gift_generation_run_owner()
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.scrub_generation_run_text(text)
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.scrub_generation_run_json(jsonb, text)
  FROM PUBLIC, anon, authenticated;
