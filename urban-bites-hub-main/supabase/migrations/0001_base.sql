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
/* MOVED TO 20260123000000_role_helper_functions.sql TO AVOID CIRCULAR DEPENDENCIES */

-- End of 0001_base.sql
