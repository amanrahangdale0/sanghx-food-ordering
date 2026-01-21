-- MIGRATION: Bulletproof signup trigger and RLS policies
-- Created manually to fix "Database error saving new user"
-- This handles:
-- 1. NOT NULL constraints on profiles (user_id, phone, full_name)
-- 2. Enum casting for user_roles
-- 3. RLS policies for INSERT on both tables

-- 1. The Trigger Function
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Insert profile
  -- CRITICAL: We must include 'user_id' and 'phone' because they are NOT NULL in the schema.
  -- We use COALESCE to provide safe defaults (empty strings) if metadata is missing.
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
    COALESCE(NEW.phone, NEW.raw_user_meta_data->>'phone', ''), -- Handle NOT NULL phone
    false,
    now(),
    now()
  );

  -- Insert user_role
  -- CRITICAL: Explicitly cast the role string to the enum type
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

-- 2. RLS Policies (Ensure they exist for INSERT)

-- Profiles: Allow users to insert their own profile
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

-- User Roles: Allow system (acting as user during signup) to insert role
DROP POLICY IF EXISTS "System can insert user roles" ON public.user_roles;
CREATE POLICY "System can insert user roles"
ON public.user_roles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);
