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
  -- NOTE: When this trigger runs, it runs with the privileges of the function creator (SECURITY DEFINER).
  -- We removed the auth.uid() check because it can fail during some signup flows.
  
  -- Create default customer role
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'customer');
  
  -- Create empty profile
  INSERT INTO public.profiles (user_id, full_name, phone, email, is_profile_complete)
  VALUES (
      NEW.id, 
      COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
      COALESCE(NEW.phone, NEW.raw_user_meta_data ->> 'phone', ''),
      NEW.email,
      false
  );
  
  RETURN NEW;
END;
$$;
