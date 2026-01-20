-- MIGRATION 0006_triggers_and_seed.sql
-- PURPOSE: activation triggers and initial seed data

/* Triggers: updated_at */
DROP TRIGGER IF EXISTS update_profiles_updated_at ON public.profiles;
CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_restaurants_updated_at ON public.restaurants;
CREATE TRIGGER update_restaurants_updated_at
    BEFORE UPDATE ON public.restaurants
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_menu_items_updated_at ON public.menu_items;
CREATE TRIGGER update_menu_items_updated_at
    BEFORE UPDATE ON public.menu_items
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_delivery_partners_updated_at ON public.delivery_partners;
CREATE TRIGGER update_delivery_partners_updated_at
    BEFORE UPDATE ON public.delivery_partners
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_orders_updated_at ON public.orders;
CREATE TRIGGER update_orders_updated_at
    BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

/* Auth signup trigger: auto-assign customer role and profile */
/* MOVED TO 20260123000002_auth_user_trigger.sql to avoid dependency issues */

/* Order status enforcement trigger */
/* MOVED TO 20260123000003_order_status_trigger.sql to avoid dependency issues */

/* Delivery location security trigger */
/* MOVED TO 20260123000003_order_status_trigger.sql to avoid dependency issues */

/* Seed default city and admin whitelist */
DO $$
DECLARE
  default_city_id UUID;
BEGIN
  SELECT id INTO default_city_id
  FROM public.cities
  ORDER BY created_at
  LIMIT 1;

  IF default_city_id IS NULL THEN
    INSERT INTO public.cities (id, name, is_active, service_radius_km)
    VALUES (gen_random_uuid(), 'Default City', true, 15)
    RETURNING id INTO default_city_id;
  END IF;

  UPDATE public.restaurants
  SET city_id = default_city_id
  WHERE city_id IS NULL;

  UPDATE public.orders
  SET city_id = default_city_id
  WHERE city_id IS NULL;
END;
$$;

/* Admin whitelist seeds (upserts) */
INSERT INTO public.admin_whitelist (email, is_active)
VALUES 
  ('hello@sanghx.in', true),
  ('samyaksangode0@gmail.com', true),
  ('rohitakare89@gmail.com', true),
  ('dipakdhurve9975@gmail.com', true),
  ('amanrahangdale56@gmail.com', true)
ON CONFLICT (email) DO UPDATE
SET 
  is_active = EXCLUDED.is_active,
  updated_at = now();

-- End of 0006_triggers_and_seed.sql
