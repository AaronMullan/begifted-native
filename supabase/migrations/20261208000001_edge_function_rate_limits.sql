-- Per-user call log for the edge functions that spend LLM tokens. Only the
-- service role reads or writes it (RLS on, no policies); rows older than the
-- longest window are pruned by record_edge_function_call itself.
CREATE TABLE IF NOT EXISTS public.edge_function_calls (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  function_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS edge_function_calls_user_fn_created_idx
  ON public.edge_function_calls (user_id, function_name, created_at DESC);

ALTER TABLE public.edge_function_calls ENABLE ROW LEVEL SECURITY;

-- Records one call and reports whether it is within both limits. The advisory
-- lock serializes calls per user and function, so a parallel burst can't all
-- count the same pre-burst total and pass together. A call over either limit
-- is not recorded, so a user who backs off is let through once the window
-- clears instead of being held out by their own rejected retries.
CREATE OR REPLACE FUNCTION public.record_edge_function_call(
  p_user_id uuid,
  p_function_name text,
  p_hour_limit integer,
  p_day_limit integer
)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = ''
AS $function$
DECLARE
  v_hour_count integer;
  v_day_count integer;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext(p_user_id::text || ':' || p_function_name)
  );

  DELETE FROM public.edge_function_calls
  WHERE user_id = p_user_id
    AND function_name = p_function_name
    AND created_at < now() - interval '1 day';

  SELECT
    count(*) FILTER (WHERE created_at >= now() - interval '1 hour'),
    count(*)
  INTO v_hour_count, v_day_count
  FROM public.edge_function_calls
  WHERE user_id = p_user_id
    AND function_name = p_function_name;

  IF v_hour_count >= p_hour_limit OR v_day_count >= p_day_limit THEN
    RETURN false;
  END IF;

  INSERT INTO public.edge_function_calls (user_id, function_name)
  VALUES (p_user_id, p_function_name);
  RETURN true;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.record_edge_function_call(uuid, text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_edge_function_call(uuid, text, integer, integer)
  TO service_role;
