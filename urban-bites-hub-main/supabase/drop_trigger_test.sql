-- DIAGNOSTIC & FIX: DROP TRIGGER & CHECK FUNCTION
-- Usage: Run in Supabase SQL Editor

-- 1. Check what the function actually contains RIGHT NOW
-- This will show you if the "Empty Function" fix actually applied.
SELECT 
    proname, 
    prosrc 
FROM pg_proc 
WHERE proname = 'handle_new_user';


-- 2. THE ULTIMATE TEST: DROP THE TRIGGER
-- If this runs successfully, the trigger is GONE.
-- If signup STILL fails after this, the issue is 100% NOT in the database logic.
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;


-- [STOP HERE and TEST SIGNUP]
-- If it works now, we know the trigger was the blocker.
-- If it fails, check Supabase Logs -> Database Logs for the REAL error.
