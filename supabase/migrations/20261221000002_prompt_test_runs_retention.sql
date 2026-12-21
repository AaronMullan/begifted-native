-- Playground test runs are kept for 90 days. A run stores the full prompt, the
-- conversation and the model's answer, so it can quote a real person's details.

-- Runs created before the floor are held: they predate the rule and stay until
-- there is a decision on historical records. Only runs created on or after it
-- age out. Lowering or removing the floor is what releases the held rows.
CREATE OR REPLACE FUNCTION public.purge_expired_prompt_test_runs()
RETURNS integer
LANGUAGE sql
SET search_path = ''
AS $$
  WITH deleted AS (
    DELETE FROM public.prompt_test_runs
    WHERE created_at >= timestamptz '2026-12-21 00:00:00+00'
      AND created_at < now() - interval '90 days'
    RETURNING 1
  )
  SELECT count(*)::integer FROM deleted;
$$;

-- Functions in public are callable through the API by default; this one deletes
-- rows, so only the job's owner may run it.
REVOKE ALL ON FUNCTION public.purge_expired_prompt_test_runs() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.purge_expired_prompt_test_runs() FROM anon, authenticated;

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

-- Scheduling under a name replaces any job already using it, so this is safe to
-- re-run. 09:17 UTC is the middle of the night in US time zones.
SELECT cron.schedule(
  'purge-expired-prompt-test-runs',
  '17 9 * * *',
  $$SELECT public.purge_expired_prompt_test_runs()$$
);
