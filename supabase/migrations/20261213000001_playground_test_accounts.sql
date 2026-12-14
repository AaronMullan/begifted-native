-- The Prompt Playground sends recipient profiles to any provider (OpenAI,
-- Anthropic, Google). Users' AI consent names OpenAI only, so the playground
-- is limited to team accounts (is_admin) and accounts flagged here as test
-- accounts. The flag is server-managed: a user must not be able to opt their
-- own profile into the playground.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_test_account boolean NOT NULL DEFAULT false;

UPDATE public.profiles p
SET is_test_account = true
FROM auth.users u
WHERE u.id = p.id
  AND u.email IN ('appreview@bgftd.com', 'safety-eval@evals.bgftd.com');

CREATE OR REPLACE FUNCTION public.guard_profile_privileged_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.is_admin
      OR NEW.is_test_account
      OR NEW.account_status IS NOT NULL
      OR NEW.trial_status IS NOT NULL
      OR NEW.trial_start_date IS NOT NULL
      OR NEW.trial_end_date IS NOT NULL
      OR NEW.stripe_customer_id IS NOT NULL
      OR NEW.stripe_subscription_id IS NOT NULL
      OR NEW.stripe_price_id IS NOT NULL
      OR NEW.subscription_status IS NOT NULL
      OR NEW.subscription_plan IS NOT NULL
      OR NEW.subscription_start_date IS NOT NULL
      OR NEW.subscription_end_date IS NOT NULL
      OR NEW.early_activated_at IS NOT NULL
      OR NEW.qualified_trial_user_at IS NOT NULL
    THEN
      RAISE EXCEPTION 'profile column is server-managed'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.is_admin IS DISTINCT FROM OLD.is_admin
    OR NEW.is_test_account IS DISTINCT FROM OLD.is_test_account
    OR NEW.account_status IS DISTINCT FROM OLD.account_status
    OR NEW.trial_status IS DISTINCT FROM OLD.trial_status
    OR NEW.trial_start_date IS DISTINCT FROM OLD.trial_start_date
    OR NEW.trial_end_date IS DISTINCT FROM OLD.trial_end_date
    OR NEW.stripe_customer_id IS DISTINCT FROM OLD.stripe_customer_id
    OR NEW.stripe_subscription_id IS DISTINCT FROM OLD.stripe_subscription_id
    OR NEW.stripe_price_id IS DISTINCT FROM OLD.stripe_price_id
    OR NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
    OR NEW.subscription_plan IS DISTINCT FROM OLD.subscription_plan
    OR NEW.subscription_start_date IS DISTINCT FROM OLD.subscription_start_date
    OR NEW.subscription_end_date IS DISTINCT FROM OLD.subscription_end_date
    OR NEW.early_activated_at IS DISTINCT FROM OLD.early_activated_at
    OR NEW.qualified_trial_user_at IS DISTINCT FROM OLD.qualified_trial_user_at
  THEN
    RAISE EXCEPTION 'profile column is server-managed'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

-- The playground's giver picker is this function's only caller, so it lists
-- only the profiles the playground may run on. The server-side run paths
-- enforce the same rule independently.
CREATE OR REPLACE FUNCTION public.admin_list_profiles()
RETURNS TABLE (
  id uuid,
  full_name text,
  username text,
  email text
) AS $$
  SELECT p.id, p.full_name, p.username, u.email::text
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE public.is_admin()
    AND (p.is_admin OR p.is_test_account)
  ORDER BY lower(coalesce(p.full_name, u.email::text)) ASC;
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public;

REVOKE ALL ON FUNCTION public.admin_list_profiles() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_profiles() TO authenticated;
