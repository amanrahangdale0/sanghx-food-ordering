-- FINAL REBUILD: Secure Auth Flow
-- Run this ONLY if the "Drop Trigger" test passed (meaning Signup worked).
-- This script rebuilds the entire auth logic from scratch with correct permissions.

-- 1. CLEANUP (Just in case)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();

-- 2. CREATE FUNCTION (Bulletproof Version)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Insert profile with safe defaults
  INSERT INTO public.profiles (
    user_id,
    full_name,
    email,
    phone,
    is_profile_complete,
    created_at,
    updated_at
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email,
    COALESCE(NEW.phone, NEW.raw_user_meta_data->>'phone', ''),
    false,
    now(),
    now()
  );

  -- Insert user_role with explicit cast
  INSERT INTO public.user_roles (
    user_id,
    role,
    created_at
  )
  VALUES (
    NEW.id,
    'customer'::public.app_role,
    now()
  );

  RETURN NEW;
END;
$$;

-- 3. PERMISSIONS (Crucial Step often missed)
-- Ensure the auth system can actually execute this function
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO postgres;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO anon;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO dashboard_user;

-- 4. CREATE TRIGGER
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- 5. RE-ENABLE SECURITY
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- 6. ENSURE POLICIES EXIST
-- Profiles
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
ON public.profiles FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- User Roles
DROP POLICY IF EXISTS "System can insert user roles" ON public.user_roles;
CREATE POLICY "System can insert user roles"
ON public.user_roles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own role" ON public.user_roles;
CREATE POLICY "Users can view own role"
ON public.user_roles FOR SELECT
TO authenticated
USING (auth.uid() = user_id);
