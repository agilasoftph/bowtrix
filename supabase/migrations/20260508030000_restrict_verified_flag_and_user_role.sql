/*
  # Only system admins can set listing verification or user roles

  ## Problem
  The owner INSERT/UPDATE policies on stores, ranges, clubs, coaches and
  tournaments do not constrain columns, so a listing owner could set
  `verified = true` on their own listing and get the Verified badge.
  The profiles INSERT/UPDATE policies likewise let a user write their own
  `user_role`, including `system_admin`.

  ## Fix
  BEFORE INSERT OR UPDATE triggers keep these columns under system-admin
  control for API callers (`anon` / `authenticated`):
    - verified: forced to false on insert and kept at its old value on update
    - user_role: forced to 'member' on insert and kept at its old value on update
  unless the caller's own profile has user_role = 'system_admin'.
  Server-side roles (postgres, service_role) are not affected.
*/

CREATE OR REPLACE FUNCTION public.caller_is_system_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT current_user NOT IN ('anon', 'authenticated')
    OR coalesce(
      (SELECT p.user_role = 'system_admin' FROM public.profiles p WHERE p.id = auth.uid()),
      false
    );
$$;

REVOKE EXECUTE ON FUNCTION public.caller_is_system_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.caller_is_system_admin() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_verified_admin_only()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF public.caller_is_system_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.verified := false;
  ELSE
    NEW.verified := OLD.verified;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_user_role_admin_only()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF public.caller_is_system_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.user_role := 'member';
  ELSE
    NEW.user_role := OLD.user_role;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_verified_admin_only() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.enforce_user_role_admin_only() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enforce_verified_admin_only() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.enforce_user_role_admin_only() TO anon, authenticated, service_role;

DROP TRIGGER IF EXISTS enforce_verified_admin_only ON public.stores;
CREATE TRIGGER enforce_verified_admin_only
  BEFORE INSERT OR UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verified_admin_only();

DROP TRIGGER IF EXISTS enforce_verified_admin_only ON public.ranges;
CREATE TRIGGER enforce_verified_admin_only
  BEFORE INSERT OR UPDATE ON public.ranges
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verified_admin_only();

DROP TRIGGER IF EXISTS enforce_verified_admin_only ON public.clubs;
CREATE TRIGGER enforce_verified_admin_only
  BEFORE INSERT OR UPDATE ON public.clubs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verified_admin_only();

DROP TRIGGER IF EXISTS enforce_verified_admin_only ON public.coaches;
CREATE TRIGGER enforce_verified_admin_only
  BEFORE INSERT OR UPDATE ON public.coaches
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verified_admin_only();

DROP TRIGGER IF EXISTS enforce_verified_admin_only ON public.tournaments;
CREATE TRIGGER enforce_verified_admin_only
  BEFORE INSERT OR UPDATE ON public.tournaments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verified_admin_only();

DROP TRIGGER IF EXISTS enforce_user_role_admin_only ON public.profiles;
CREATE TRIGGER enforce_user_role_admin_only
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_user_role_admin_only();
