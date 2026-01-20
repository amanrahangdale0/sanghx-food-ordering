-- MIGRATION 0005_functions.sql
-- PURPOSE: logic functions (final versions only)

/* update_updated_at_column: sets updated_at on update */
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

/* handle_new_user: assign default role & profile on auth.sign_up */
/* MOVED TO 20260123000000_role_helper_functions.sql */

/* enforce_order_status: ensures valid status transitions */
/* MOVED TO 20260123000000_role_helper_functions.sql */

/* enforce_delivery_location_security: restrict location updates */
/* MOVED TO 20260123000000_role_helper_functions.sql */

/* is_admin_eligible & is_admin_verified (from admin otp migration) */
/* MOVED TO 20260123000000_role_helper_functions.sql */

-- End of 0005_functions.sql
