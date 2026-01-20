-- MIGRATION 0003_alter_tables.sql
-- PURPOSE: structural upgrades (ALTER / INDEX / CONSTRAINT statements)

/* Constraints */
/* Add profile constraints safely */
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_phone_length'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_phone_length CHECK (phone IS NULL OR length(phone) BETWEEN 10 AND 15);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_full_name_length'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_full_name_length CHECK (full_name IS NULL OR length(full_name) BETWEEN 1 AND 100);
  END IF;
END$$;

/* Add restaurant constraints safely */
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'restaurants_name_length'
  ) THEN
    ALTER TABLE public.restaurants
      ADD CONSTRAINT restaurants_name_length CHECK (length(name) BETWEEN 2 AND 100);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'restaurants_phone_format'
  ) THEN
    ALTER TABLE public.restaurants
      ADD CONSTRAINT restaurants_phone_format CHECK (phone ~ '^[+0-9]{10,15}$');
  END IF;
END$$;

/* Add delivery partner constraints safely */
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'delivery_partners_vehicle_number_length'
  ) THEN
    ALTER TABLE public.delivery_partners
      ADD CONSTRAINT delivery_partners_vehicle_number_length CHECK (length(vehicle_number) BETWEEN 3 AND 20);
  END IF;
END$$;

/* Columns additions */
ALTER TABLE IF EXISTS public.restaurants
  ADD COLUMN IF NOT EXISTS city_id UUID REFERENCES public.cities(id);

ALTER TABLE IF EXISTS public.orders
  ADD COLUMN IF NOT EXISTS city_id UUID REFERENCES public.cities(id);

ALTER TABLE IF EXISTS public.delivery_partners
  ADD COLUMN IF NOT EXISTS location_updates_count_today INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS location_updates_last_date DATE,
  ADD COLUMN IF NOT EXISTS available BOOLEAN DEFAULT true;

/* Indexes */
CREATE INDEX IF NOT EXISTS idx_orders_customer_status
  ON public.orders (customer_id, status);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status
  ON public.orders (restaurant_id, status);

CREATE INDEX IF NOT EXISTS idx_orders_delivery_partner_status
  ON public.orders (delivery_partner_id, status);

CREATE INDEX IF NOT EXISTS idx_orders_created_at_desc
  ON public.orders (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_system_errors_created_at_desc
  ON public.system_errors (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_system_errors_error_code
  ON public.system_errors (error_code);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created_at_desc
  ON public.notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_delivery_partners_user_id
  ON public.delivery_partners (user_id);

CREATE INDEX IF NOT EXISTS idx_delivery_partners_last_location_update
  ON public.delivery_partners (last_location_update);

/* admin_verification_codes index */
CREATE INDEX IF NOT EXISTS idx_admin_verification_codes_user_used_expires
  ON public.admin_verification_codes (admin_user_id, used, expires_at DESC);

-- End of 0003_alter_tables.sql
