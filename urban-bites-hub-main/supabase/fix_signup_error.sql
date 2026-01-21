-- FIX FOR "Database error saving new user" / "Unauthorized"
-- Run this in your Supabase SQL Editor to fix the signup flow.

-- This update removes the "auth.uid() IS NULL" check that was blocking signups.
-- The function is SECURITY DEFINER, so it is safe to run without that check for this specific trigger.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Insert profile (Safe Version with explicit columns)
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

  -- Insert default role (Safe Version with explicit columns)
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
