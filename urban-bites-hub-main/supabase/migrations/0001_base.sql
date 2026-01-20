-- MIGRATION 0001_base.sql
-- PURPOSE: Foundation. Extensions, enums, and role helper functions (final versions)

/* 1) Extensions */
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

/* 2) Enums (defined once) */
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM (
      'customer',
      'restaurant_pending',
      'restaurant_active',
      'restaurant_suspended',
      'delivery_pending',
      'delivery_active',
      'delivery_suspended',
      'admin'
    );
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
    CREATE TYPE public.order_status AS ENUM (
      'placed',
      'accepted',
      'preparing',
      'ready_for_pickup',
      'picked_up',
      'on_the_way',
      'delivered',
      'cancelled',
      'rejected'
    );
  END IF;
END$$;

/* 3) Role helper functions (only once) */
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.user_roles
  WHERE user_id = _user_id
  ORDER BY 
    CASE role
      WHEN 'admin' THEN 1
      WHEN 'restaurant_active' THEN 2
      WHEN 'delivery_active' THEN 3
      WHEN 'restaurant_pending' THEN 4
      WHEN 'delivery_pending' THEN 5
      WHEN 'restaurant_suspended' THEN 6
      WHEN 'delivery_suspended' THEN 7
      ELSE 100
    END
  LIMIT 1
$$;

-- End of 0001_base.sql
