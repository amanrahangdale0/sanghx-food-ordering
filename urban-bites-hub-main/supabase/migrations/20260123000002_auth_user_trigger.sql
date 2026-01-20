-- MIGRATION 20260123000002_auth_user_trigger.sql
-- PURPOSE: Create the auth user created trigger (must run after function definition)
-- This runs AFTER 20260123000000_role_helper_functions.sql which defines handle_new_user()

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();
