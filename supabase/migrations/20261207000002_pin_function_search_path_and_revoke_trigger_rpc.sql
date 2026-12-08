-- Pin search_path so a caller's role-level search_path can't redirect
-- unqualified names inside these functions. is_admin is SECURITY DEFINER and
-- the only one whose body reads a table unqualified, so it is rewritten with
-- public.profiles; the rest reference only pg_catalog built-ins (now()) or
-- already-qualified tables, which resolve with an empty search_path.
CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path = ''
AS $function$
  SELECT COALESCE(
    (SELECT is_admin FROM public.profiles WHERE id = auth.uid()),
    false
  );
$function$;

ALTER FUNCTION public.handle_updated_at() SET search_path = '';
ALTER FUNCTION public.update_updated_at_column() SET search_path = '';
ALTER FUNCTION public.ensure_user_preferences_for_profile() SET search_path = '';
ALTER FUNCTION public.gift_feedback_signal_for_action(text) SET search_path = '';
ALTER FUNCTION public.stamp_legal_acceptance_accepted_at() SET search_path = '';

-- These SECURITY DEFINER trigger functions are exposed as /rest/v1/rpc
-- endpoints. Postgres already refuses to run them outside a trigger, and
-- firing a trigger does not check EXECUTE on its function, so revoking only
-- closes the RPC surface. PUBLIC must be revoked too: the default grant to
-- PUBLIC would otherwise keep anon and authenticated able to execute.
-- claim_invite is deliberately absent — anon calls it before signup.
REVOKE EXECUTE ON FUNCTION public.check_activation_milestones() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_signed_up_event() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_customerio_sync() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.reset_onboarding_for_test_user() FROM PUBLIC, anon, authenticated;
