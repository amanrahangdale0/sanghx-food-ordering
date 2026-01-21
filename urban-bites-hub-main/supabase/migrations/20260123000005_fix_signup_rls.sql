-- MIGRATION 20260123000005_fix_signup_rls.sql
-- PURPOSE: Add missing INSERT policy for user_roles to allow signup to proceed if RLS is checked
-- even though handle_new_user is SECURITY DEFINER, this ensures no policy violations if client tries to insert
-- or if logic changes.

-- Policy for user_roles
DROP POLICY IF EXISTS "System can insert user roles" ON public.user_roles;
CREATE POLICY "System can insert user roles"
ON public.user_roles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);
