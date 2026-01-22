-- Move role from user_roles table to profiles table
-- Add role column to profiles
ALTER TABLE public.profiles 
ADD COLUMN role app_role NOT NULL DEFAULT 'customer';

-- Copy existing roles if any (assuming one-to-one mapping)
DO $$
BEGIN
    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'user_roles') THEN
        UPDATE public.profiles p
        SET role = ur.role
        FROM public.user_roles ur
        WHERE p.user_id = ur.user_id;
    END IF;
END $$;

-- Drop policies that depend on user_roles DIRECTLY (bypassing has_role)
-- These must be dropped because they reference the table we are about to drop.
DROP POLICY IF EXISTS "Admins can view all system errors" ON public.system_errors;
DROP POLICY IF EXISTS "Admins can do everything on menu_items" ON public.menu_items;

-- Update helper functions to use profiles table instead of user_roles
-- This removes the dependency of these functions on user_roles table,
-- allowing us to drop the table without breaking other policies that use has_role.

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles
  WHERE user_id = _user_id
$$;

-- Update handle_new_user function to stop using user_roles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role app_role := 'customer';
BEGIN
  -- Admin Allowlist Logic
  IF NEW.email IN ('admin@urbanbites.com', 'superadmin@gmail.com') THEN
    v_role := 'admin';
  END IF;

  -- Insert profile with safe defaults and role
  INSERT INTO public.profiles (
    user_id,
    full_name,
    email,
    phone,
    is_profile_complete,
    role,
    created_at,
    updated_at
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email,
    COALESCE(NEW.phone, NEW.raw_user_meta_data->>'phone', ''),
    false,
    v_role,
    now(),
    now()
  );

  RETURN NEW;
END;
$$;

-- Drop user_roles table
DROP TABLE IF EXISTS public.user_roles;

-- Create helper function to check role (useful for RLS shorthand)
CREATE OR REPLACE FUNCTION public.auth_role()
RETURNS app_role AS $$
DECLARE
  v_role app_role;
BEGIN
  SELECT role INTO v_role
  FROM public.profiles
  WHERE user_id = auth.uid();
  
  RETURN v_role;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Recreate system_errors policy using auth_role() (or has_role)
CREATE POLICY "Admins can view all system errors"
    ON public.system_errors
    FOR SELECT
    TO authenticated
    USING (auth_role() = 'admin');

-- Note: "Admins can do everything on menu_items" will be recreated in migration 14
