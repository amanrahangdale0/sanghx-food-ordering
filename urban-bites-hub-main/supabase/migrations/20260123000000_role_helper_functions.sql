-- MIGRATION 20260123000000_role_helper_functions.sql
-- PURPOSE: Move role-related logic functions to a later migration to avoid circular dependencies with table creation.
-- This file runs after all core tables (like user_roles) are created.

/* 1) Role helper functions (moved from 0001_base.sql) */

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

/* 2) Logic functions (moved from 0005_functions.sql) */

/* handle_new_user: assign default role & profile on auth.sign_up */
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- NOTE: When this trigger runs, it runs with the privileges of the function creator (SECURITY DEFINER).
  -- However, auth.uid() might be null if the user is being created via server-side admin API or initial signup flow.
  -- We should NOT check auth.uid() here because this is a trigger on auth.users insert.
  
  -- Create default customer role
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'customer');
  
  -- Create empty profile
  INSERT INTO public.profiles (user_id, full_name, phone, email, is_profile_complete)
  VALUES (
      NEW.id, 
      COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
      COALESCE(NEW.phone, NEW.raw_user_meta_data ->> 'phone', ''),
      NEW.email,
      false
  );
  
  RETURN NEW;
END;
$$;

/* enforce_order_status: ensures valid status transitions */
CREATE OR REPLACE FUNCTION public.enforce_order_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_role app_role;
  actor_is_restaurant boolean;
  actor_is_delivery boolean;
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT public.get_user_role(auth.uid()) INTO actor_role;

  IF actor_role = 'admin' THEN
    RETURN NEW;
  END IF;

  actor_is_restaurant := EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = OLD.restaurant_id
      AND r.owner_id = auth.uid()
  );

  actor_is_delivery := EXISTS (
    SELECT 1 FROM public.delivery_partners dp
    WHERE dp.id = OLD.delivery_partner_id
      AND dp.user_id = auth.uid()
  );

  IF actor_is_restaurant THEN
    IF NOT (
      (OLD.status = 'placed' AND NEW.status = 'accepted') OR
      (OLD.status = 'accepted' AND NEW.status = 'preparing') OR
      (OLD.status = 'preparing' AND NEW.status = 'ready_for_pickup')
    ) THEN
      RAISE EXCEPTION 'Invalid status transition for restaurant: % -> %', OLD.status, NEW.status;
    END IF;
  ELSIF actor_is_delivery THEN
    IF NOT (
      (OLD.status = 'ready_for_pickup' AND NEW.status = 'picked_up') OR
      (OLD.status = 'picked_up' AND NEW.status = 'delivered')
    ) THEN
      RAISE EXCEPTION 'Invalid status transition for delivery partner: % -> %', OLD.status, NEW.status;
    END IF;
  ELSE
    RAISE EXCEPTION 'Only assigned restaurant or delivery partner can update order status';
  END IF;

  RETURN NEW;
END;
$$;

/* enforce_delivery_location_security: restrict location updates */
CREATE OR REPLACE FUNCTION public.enforce_delivery_location_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  now_ts timestamptz := now();
  today date := current_date;
  has_active_order boolean;
BEGIN
  IF NEW.current_latitude IS NOT DISTINCT FROM OLD.current_latitude
     AND NEW.current_longitude IS NOT DISTINCT FROM OLD.current_longitude THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF public.get_user_role(auth.uid()) <> 'delivery_active' THEN
    RAISE EXCEPTION 'Only active delivery partners can update location';
  END IF;

  IF OLD.last_location_update IS NOT NULL
     AND now_ts - OLD.last_location_update < interval '5 seconds' THEN
    RAISE EXCEPTION 'Location updates are limited to once every 5 seconds';
  END IF;

  IF OLD.location_updates_last_date IS NULL
     OR OLD.location_updates_last_date <> today THEN
    NEW.location_updates_last_date := today;
    NEW.location_updates_count_today := 0;
  END IF;

  IF COALESCE(OLD.location_updates_count_today, 0) >= 10000 THEN
    RAISE EXCEPTION 'Daily location update limit exceeded';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.delivery_partner_id = OLD.id
      AND o.status IN ('ready_for_pickup', 'picked_up')
  ) INTO has_active_order;

  IF NOT has_active_order THEN
    RAISE EXCEPTION 'Location updates are only allowed while an order is in progress';
  END IF;

  RETURN NEW;
END;
$$;

/* is_admin_eligible & is_admin_verified (from admin otp migration) */
CREATE OR REPLACE FUNCTION public.is_admin_eligible(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  current_uid UUID;
BEGIN
  current_uid := auth.uid();

  IF current_uid IS NULL OR current_uid <> _user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM auth.users u
    JOIN public.admin_whitelist w
      ON lower(w.email) = lower(u.email)
    WHERE u.id = _user_id
      AND w.is_active = true
  ) AND public.has_role(_user_id, 'admin');
END;
$$;

CREATE OR REPLACE FUNCTION public.is_admin_verified(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  current_uid UUID;
BEGIN
  current_uid := auth.uid();

  IF current_uid IS NULL OR current_uid <> _user_id THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  RETURN public.is_admin_eligible(_user_id)
    AND EXISTS (
      SELECT 1
      FROM public.admin_verification_codes c
      WHERE c.admin_user_id = _user_id
        AND c.used = true
        AND c.expires_at > now()
    );
END;
$$;
