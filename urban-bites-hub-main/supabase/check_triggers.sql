-- DIAGNOSTIC: List all active triggers on auth.users
-- Run this to see if there are hidden/duplicate triggers causing the failure.

SELECT 
    trigger_name,
    action_timing,
    event_manipulation,
    action_statement
FROM information_schema.triggers
WHERE event_object_schema = 'auth'
  AND event_object_table = 'users';
