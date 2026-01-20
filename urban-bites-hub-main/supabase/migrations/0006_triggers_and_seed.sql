-- MIGRATION 0006_triggers_and_seed.sql
-- PURPOSE: activation triggers and initial seed data

/* Triggers: updated_at */
CREATE TRIGGER IF NOT EXISTS update_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER IF NOT EXISTS update_restaurants_updated_at
    BEFORE UPDATE ON public.restaurants
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER IF NOT EXISTS update_menu_items_updated_at
    BEFORE UPDATE ON public.menu_items
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER IF NOT EXISTS update_delivery_partners_updated_at
    BEFORE UPDATE ON public.delivery_partners
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER IF NOT EXISTS update_orders_updated_at
    BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

/* Auth signup trigger: auto-assign customer role and profile */
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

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
