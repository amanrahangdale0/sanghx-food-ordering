-- SYSTEMATIC DEBUGGING SCRIPT (REVISED FOR PERMISSIONS)
-- Usage: Copy/Paste into Supabase SQL Editor

-- =================================================================
-- STEP 1: NUKE COMPLEXITY (DISABLE EVERYTHING)
-- =================================================================
-- 1. Disable RLS on your tables
ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles DISABLE ROW LEVEL SECURITY;

-- 2. "Disable" the Trigger Logic safely
-- (We cannot alter auth.users directly, so we make the function do nothing)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- TEMPORARILY DISABLED: Just let the user be created
  RETURN NEW;
END;
$$;

-- [STOP HERE]
-- Now go to your App and try to Sign Up.
-- If it WORKS: The issue is definitely in your RLS or Trigger Logic.
-- If it FAILS: The issue is external (Vercel, Supabase Config, Network).


-- =================================================================
-- STEP 3: RE-ENABLE & RESTORE (DEBUGGING)
-- =================================================================
-- Only run these AFTER Step 1 confirms signup works.

-- TEST A: Re-enable Profiles RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
-- [Test Signup Now]

-- TEST B: Re-enable User Roles RLS
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
-- [Test Signup Now]

-- TEST C: Restore the Real Logic (The "Bulletproof" Version)
-- This puts back the code that inserts profiles/roles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Insert profile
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

  -- Insert user_role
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
-- [Test Signup Now]
