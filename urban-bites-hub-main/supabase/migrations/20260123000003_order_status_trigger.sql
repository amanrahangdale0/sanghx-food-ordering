-- MIGRATION 20260123000003_order_status_trigger.sql
-- PURPOSE: Create triggers that depend on logic functions defined in 20260123000000_role_helper_functions.sql

/* Order status enforcement trigger */
DROP TRIGGER IF EXISTS enforce_order_status_trigger ON public.orders;

CREATE TRIGGER enforce_order_status_trigger
    BEFORE UPDATE ON public.orders
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_order_status();

/* Delivery location security trigger */
DROP TRIGGER IF EXISTS enforce_delivery_location_security_trigger ON public.delivery_partners;

CREATE TRIGGER enforce_delivery_location_security_trigger
    BEFORE UPDATE ON public.delivery_partners
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_delivery_location_security();
