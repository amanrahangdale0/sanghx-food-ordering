-- Security Fix: Add INSERT policy for notifications table
-- Only admins should be able to create notifications (via server-side/service role)
-- This blocks client-side insert attempts from non-admin users

CREATE POLICY "Only admins can create notifications"
ON public.notifications FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Add structured fields and dedup constraint for notifications
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS event_type TEXT,
  ADD COLUMN IF NOT EXISTS entity_id UUID;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_unique_event UNIQUE (user_id, event_type, entity_id);

-- Centralized system error logging table
CREATE TABLE IF NOT EXISTS public.system_errors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  error_code TEXT NOT NULL,
  error_message TEXT NOT NULL,
  context JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.system_errors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view system errors"
ON public.system_errors FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Security Fix: Improve restaurant-images storage policies
-- Restrict uploads to restaurant owners only (based on folder structure)
-- Drop existing overly permissive policies and create folder-based ones

DROP POLICY IF EXISTS "Authenticated users can upload restaurant images" ON storage.objects;
DROP POLICY IF EXISTS "Restaurant owners can delete their images" ON storage.objects;
DROP POLICY IF EXISTS "Restaurant owners can update their images" ON storage.objects;

-- Restaurant owners can upload images to their restaurant folder
CREATE POLICY "Restaurant owners can upload their images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'restaurant-images' AND
  EXISTS (
    SELECT 1 FROM public.restaurants
    WHERE owner_id = auth.uid()
    AND id::text = (storage.foldername(name))[1]
  )
);

-- Restaurant owners can update images in their restaurant folder
CREATE POLICY "Restaurant owners can update their images"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'restaurant-images' AND
  EXISTS (
    SELECT 1 FROM public.restaurants
    WHERE owner_id = auth.uid()
    AND id::text = (storage.foldername(name))[1]
  )
);

-- Restaurant owners can delete images from their restaurant folder
CREATE POLICY "Restaurant owners can delete their images"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'restaurant-images' AND
  EXISTS (
    SELECT 1 FROM public.restaurants
    WHERE owner_id = auth.uid()
    AND id::text = (storage.foldername(name))[1]
  )
);

-- Security Fix: Add database constraints for input validation
-- These provide server-side validation that cannot be bypassed

-- Profile constraints
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_phone_length CHECK (phone IS NULL OR length(phone) BETWEEN 10 AND 15),
  ADD CONSTRAINT profiles_full_name_length CHECK (full_name IS NULL OR length(full_name) BETWEEN 1 AND 100);

-- Restaurant constraints
ALTER TABLE public.restaurants
  ADD CONSTRAINT restaurants_name_length CHECK (length(name) BETWEEN 2 AND 100),
  ADD CONSTRAINT restaurants_phone_format CHECK (phone ~ '^[+0-9]{10,15}$');

-- Delivery partner constraints
ALTER TABLE public.delivery_partners
  ADD CONSTRAINT delivery_partners_vehicle_number_length CHECK (length(vehicle_number) BETWEEN 3 AND 20);

-- ============================================
-- PHASE 16: ROLE EXTENSIONS AND RLS HARDENING
-- ============================================

-- Extend roles with suspended states
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'restaurant_suspended';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'delivery_suspended';

-- Refresh get_user_role ordering to include suspended roles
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

-- Harden orders RLS with role-aware checks
DROP POLICY IF EXISTS "Customers can create orders" ON public.orders;
CREATE POLICY "Customers can create orders"
ON public.orders FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = customer_id
  AND public.get_user_role(auth.uid()) = 'customer'
);

DROP POLICY IF EXISTS "Restaurant owners can view their orders" ON public.orders;
CREATE POLICY "Restaurant owners can view their orders"
ON public.orders FOR SELECT
TO authenticated
USING (
  public.get_user_role(auth.uid()) = 'restaurant_active'
  AND EXISTS (
    SELECT 1 FROM public.restaurants r 
    WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Restaurant owners can update their orders" ON public.orders;
CREATE POLICY "Restaurant owners can update their orders"
ON public.orders FOR UPDATE
TO authenticated
USING (
  public.get_user_role(auth.uid()) = 'restaurant_active'
  AND EXISTS (
    SELECT 1 FROM public.restaurants r 
    WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Delivery partners can view assigned orders" ON public.orders;
CREATE POLICY "Delivery partners can view assigned orders"
ON public.orders FOR SELECT
TO authenticated
USING (
  public.get_user_role(auth.uid()) = 'delivery_active'
  AND EXISTS (
    SELECT 1 FROM public.delivery_partners dp 
    WHERE dp.id = delivery_partner_id AND dp.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Delivery partners can update assigned orders" ON public.orders;
CREATE POLICY "Delivery partners can update assigned orders"
ON public.orders FOR UPDATE
TO authenticated
USING (
  public.get_user_role(auth.uid()) = 'delivery_active'
  AND EXISTS (
    SELECT 1 FROM public.delivery_partners dp 
    WHERE dp.id = delivery_partner_id AND dp.user_id = auth.uid()
  )
);

-- Harden menu management: only active restaurants can modify menus
DROP POLICY IF EXISTS "Restaurant owners can manage their categories" ON public.menu_categories;
CREATE POLICY "Restaurant owners can manage their categories"
ON public.menu_categories FOR ALL
TO authenticated
USING (
  public.get_user_role(auth.uid()) = 'restaurant_active'
  AND EXISTS (
    SELECT 1 FROM public.restaurants r 
    WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Restaurant owners can manage their menu items" ON public.menu_items;
CREATE POLICY "Restaurant owners can manage their menu items"
ON public.menu_items FOR ALL
TO authenticated
USING (
  public.get_user_role(auth.uid()) = 'restaurant_active'
  AND EXISTS (
    SELECT 1 FROM public.restaurants r 
    WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
  )
);

-- Harden delivery partner updates: only active partners can update their data
DROP POLICY IF EXISTS "Partners can update their own data" ON public.delivery_partners;
CREATE POLICY "Partners can update their own data"
ON public.delivery_partners FOR UPDATE
TO authenticated
USING (
  public.get_user_role(auth.uid()) = 'delivery_active'
  AND auth.uid() = user_id
);

-- Allow customers to see assigned delivery partner (for live tracking)
CREATE POLICY "Customers can view assigned delivery partner"
ON public.delivery_partners FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.delivery_partner_id = delivery_partners.id
      AND o.customer_id = auth.uid()
  )
);

-- ============================================
-- PHASE 17: ORDER STATUS STATE MACHINE
-- ============================================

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
    RETURN NEW;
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

DROP TRIGGER IF EXISTS enforce_order_status_trigger ON public.orders;
CREATE TRIGGER enforce_order_status_trigger
BEFORE UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.enforce_order_status();

-- ============================================
-- PHASE 19: PERFORMANCE INDEXES
-- ============================================

-- Critical indexes for orders table
CREATE INDEX IF NOT EXISTS idx_orders_customer_status
  ON public.orders (customer_id, status);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status
  ON public.orders (restaurant_id, status);

CREATE INDEX IF NOT EXISTS idx_orders_delivery_partner_status
  ON public.orders (delivery_partner_id, status);

CREATE INDEX IF NOT EXISTS idx_orders_created_at_desc
  ON public.orders (created_at DESC);

-- Critical indexes for system_errors table
CREATE INDEX IF NOT EXISTS idx_system_errors_created_at_desc
  ON public.system_errors (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_system_errors_error_code
  ON public.system_errors (error_code);

-- Critical indexes for notifications table
CREATE INDEX IF NOT EXISTS idx_notifications_user_created_at_desc
  ON public.notifications (user_id, created_at DESC);

-- Critical indexes for delivery_partners table
CREATE INDEX IF NOT EXISTS idx_delivery_partners_user_id
  ON public.delivery_partners (user_id);

CREATE INDEX IF NOT EXISTS idx_delivery_partners_last_location_update
  ON public.delivery_partners (last_location_update);

-- ============================================
-- PHASE 20: OBSERVABILITY METRICS
-- ============================================

CREATE TABLE IF NOT EXISTS public.metrics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  value_numeric NUMERIC,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.metrics_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view metrics events"
ON public.metrics_events FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ============================================
-- PHASE 21: MULTI-CITY READINESS
-- ============================================

CREATE TABLE IF NOT EXISTS public.cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  service_radius_km NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.cities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage cities"
ON public.cities FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Link restaurants and orders to cities
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS city_id UUID REFERENCES public.cities(id);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS city_id UUID REFERENCES public.cities(id);

-- Seed a default city and backfill existing data to maintain behavior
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

-- ============================================
-- PHASE 22: ADMIN WHITELIST & VERIFICATION
-- ============================================

CREATE TABLE IF NOT EXISTS public.admin_whitelist (
  email TEXT PRIMARY KEY,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_whitelist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage admin whitelist"
ON public.admin_whitelist FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.is_admin_verified(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    public.has_role(_user_id, 'admin')
    AND EXISTS (
      SELECT 1
      FROM auth.users u
      JOIN public.admin_whitelist w
        ON lower(w.email) = lower(u.email)
      WHERE u.id = _user_id
        AND w.is_active = true
    );
$$;

-- ============================================
-- PHASE 19: PERFORMANCE INDEXES
-- ============================================

-- Critical indexes for orders table
CREATE INDEX IF NOT EXISTS idx_orders_customer_status
  ON public.orders (customer_id, status);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status
  ON public.orders (restaurant_id, status);

CREATE INDEX IF NOT EXISTS idx_orders_delivery_partner_status
  ON public.orders (delivery_partner_id, status);

CREATE INDEX IF NOT EXISTS idx_orders_created_at_desc
  ON public.orders (created_at DESC);

-- Critical indexes for system_errors table
CREATE INDEX IF NOT EXISTS idx_system_errors_created_at_desc
  ON public.system_errors (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_system_errors_error_code
  ON public.system_errors (error_code);

-- Critical indexes for notifications table
CREATE INDEX IF NOT EXISTS idx_notifications_user_created_at_desc
  ON public.notifications (user_id, created_at DESC);

-- Critical indexes for delivery_partners table
CREATE INDEX IF NOT EXISTS idx_delivery_partners_user_id
  ON public.delivery_partners (user_id);

CREATE INDEX IF NOT EXISTS idx_delivery_partners_last_location_update
  ON public.delivery_partners (last_location_update);

-- ============================================
-- PHASE 20: OBSERVABILITY METRICS
-- ============================================

CREATE TABLE IF NOT EXISTS public.metrics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  value_numeric NUMERIC,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.metrics_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view metrics events"
ON public.metrics_events FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ============================================
-- PHASE 21: MULTI-CITY READINESS
-- ============================================

CREATE TABLE IF NOT EXISTS public.cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  service_radius_km NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.cities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage cities"
ON public.cities FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Link restaurants and orders to cities
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS city_id UUID REFERENCES public.cities(id);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS city_id UUID REFERENCES public.cities(id);

-- Seed a default city and backfill existing data to maintain behavior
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

-- ============================================
-- PHASE 18: DELIVERY LOCATION SECURITY
-- ============================================

-- Rate limiting and safety checks for live location updates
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
    RETURN NEW;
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

  NEW.last_location_update := now_ts;
  NEW.location_updates_count_today := COALESCE(OLD.location_updates_count_today, 0) + 1;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_delivery_location_security_trigger ON public.delivery_partners;
CREATE TRIGGER enforce_delivery_location_security_trigger
BEFORE UPDATE ON public.delivery_partners
FOR EACH ROW
EXECUTE FUNCTION public.enforce_delivery_location_security();

-- Optional delivery assignments table with strict RLS
CREATE TABLE IF NOT EXISTS public.delivery_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  delivery_partner_id UUID NOT NULL REFERENCES public.delivery_partners(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'assigned',
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ
);

ALTER TABLE public.delivery_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Delivery partners can view their assignments"
ON public.delivery_assignments FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.delivery_partners dp
    WHERE dp.id = delivery_partner_id
      AND dp.user_id = auth.uid()
  )
);

CREATE POLICY "Customers can view assignments for their orders"
ON public.delivery_assignments FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_id
      AND o.customer_id = auth.uid()
  )
);

CREATE POLICY "Admins can manage all delivery assignments"
ON public.delivery_assignments FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ============================================
-- PHASE 19: IDEMPOTENT ORDER CREATION FUNCTION
-- ============================================

CREATE OR REPLACE FUNCTION public.create_order_with_items(
  _customer_id UUID,
  _restaurant_id UUID,
  _delivery_address TEXT,
  _delivery_landmark TEXT,
  _delivery_latitude DECIMAL(10, 8),
  _delivery_longitude DECIMAL(11, 8),
  _customer_phone TEXT,
  _customer_notes TEXT,
  _subtotal DECIMAL(10, 2),
  _delivery_fee DECIMAL(10, 2),
  _total_amount DECIMAL(10, 2),
  _idempotency_key UUID,
  _items JSONB
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing_order public.orders;
  new_order public.orders;
BEGIN
  IF _idempotency_key IS NOT NULL THEN
    SELECT *
    INTO existing_order
    FROM public.orders
    WHERE customer_id = _customer_id
      AND idempotency_key = _idempotency_key;

    IF existing_order.id IS NOT NULL THEN
      RETURN existing_order;
    END IF;
  END IF;

  INSERT INTO public.orders (
    customer_id,
    restaurant_id,
    delivery_address,
    delivery_landmark,
    delivery_latitude,
    delivery_longitude,
    customer_phone,
    customer_notes,
    subtotal,
    delivery_fee,
    total_amount,
    status,
    idempotency_key
  )
  VALUES (
    _customer_id,
    _restaurant_id,
    _delivery_address,
    _delivery_landmark,
    _delivery_latitude,
    _delivery_longitude,
    _customer_phone,
    _customer_notes,
    _subtotal,
    _delivery_fee,
    _total_amount,
    'placed',
    _idempotency_key
  )
  RETURNING * INTO new_order;

  INSERT INTO public.order_items (
    order_id,
    menu_item_id,
    name,
    price,
    quantity,
    notes
  )
  SELECT
    new_order.id,
    (item->>'menu_item_id')::uuid,
    item->>'name',
    (item->>'price')::numeric,
    (item->>'quantity')::integer,
    NULLIF(item->>'notes', '')
  FROM jsonb_array_elements(_items) AS item;

  RETURN new_order;
END;
$$;

-- Extend delivery partners with daily location update counters
ALTER TABLE public.delivery_partners
  ADD COLUMN IF NOT EXISTS location_updates_count_today INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS location_updates_last_date DATE;

-- Add last status update timestamp for rate limiting
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS last_status_update_at TIMESTAMPTZ;

-- Enforce minimum delay between status updates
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
  now_ts timestamptz := now();
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF OLD.last_status_update_at IS NOT NULL
     AND now_ts - OLD.last_status_update_at < interval '3 seconds' THEN
    RAISE EXCEPTION 'Status updates are limited to once every 3 seconds';
  END IF;

  SELECT public.get_user_role(auth.uid()) INTO actor_role;

  IF actor_role <> 'admin' THEN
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
      IF NEW.status = 'rejected' THEN
        IF OLD.status IN ('delivered', 'cancelled', 'rejected') THEN
          RAISE EXCEPTION 'Cannot reject an order that is already %', OLD.status;
        END IF;

        IF OLD.delivery_partner_id IS NOT NULL THEN
          UPDATE public.delivery_assignments
          SET status = 'cancelled'
          WHERE order_id = OLD.id
            AND status IN ('assigned', 'accepted');

          BEGIN
            INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
            SELECT dp.user_id,
                   'Order Rejected',
                   'The restaurant has rejected the order before pickup',
                   'error',
                   'order_rejected_by_restaurant',
                   OLD.id,
                   jsonb_build_object('order_id', OLD.id)
            FROM public.delivery_partners dp
            WHERE dp.id = OLD.delivery_partner_id
            ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;
          EXCEPTION
            WHEN others THEN
              NULL;
          END;
        END IF;

        BEGIN
          INSERT INTO public.admin_actions (admin_id, action_type, target_type, target_id, details)
          VALUES (
            auth.uid(),
            'order_rejected_by_restaurant',
            'order',
            OLD.id,
            jsonb_build_object(
              'system_generated', true,
              'previous_status', OLD.status,
              'restaurant_id', OLD.restaurant_id
            )
          );
        EXCEPTION
          WHEN others THEN
            NULL;
        END;
      ELSE
        IF NOT (
          (OLD.status = 'placed' AND NEW.status = 'accepted') OR
          (OLD.status = 'accepted' AND NEW.status = 'preparing') OR
          (OLD.status = 'preparing' AND NEW.status = 'ready_for_pickup')
        ) THEN
          RAISE EXCEPTION 'Invalid status transition for restaurant: % -> %', OLD.status, NEW.status;
        END IF;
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
  END IF;

  BEGIN
    IF NEW.status = 'accepted' THEN
      INSERT INTO public.metrics_events (event_type, user_id, order_id, value_numeric, metadata)
      VALUES (
        'order_accepted',
        auth.uid(),
        OLD.id,
        NULL,
        jsonb_build_object(
          'previous_status', OLD.status,
          'restaurant_id', OLD.restaurant_id
        )
      );

      INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
      VALUES (
        OLD.customer_id,
        'Order Accepted',
        'Your order has been accepted by the restaurant.',
        'success',
        'order_accepted',
        OLD.id,
        jsonb_build_object(
          'order_id', OLD.id,
          'restaurant_id', OLD.restaurant_id
        )
      )
      ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;

      INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
      SELECT
        dp.user_id,
        'New Delivery Job Available',
        'A new order is ready for delivery assignment.',
        'info',
        'delivery_job_available',
        OLD.id,
        jsonb_build_object(
          'order_id', OLD.id,
          'restaurant_id', OLD.restaurant_id,
          'delivery_address', OLD.delivery_address
        )
      FROM public.delivery_partners dp
      WHERE dp.is_active = true
        AND dp.available = true
      ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;
    ELSIF NEW.status = 'rejected' THEN
      INSERT INTO public.metrics_events (event_type, user_id, order_id, value_numeric, metadata)
      VALUES (
        'order_rejected',
        auth.uid(),
        OLD.id,
        NULL,
        jsonb_build_object(
          'previous_status', OLD.status,
          'restaurant_id', OLD.restaurant_id
        )
      );

      INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
      VALUES (
        OLD.customer_id,
        'Order Rejected',
        'Your order was rejected by the restaurant.',
        'error',
        'order_rejected',
        OLD.id,
        jsonb_build_object('order_id', OLD.id)
      )
      ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;

      INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
      SELECT
        ur.user_id,
        'Order Rejected',
        'An order was rejected by the restaurant.',
        'warning',
        'order_rejected_admin',
        OLD.id,
        jsonb_build_object(
          'order_id', OLD.id,
          'restaurant_id', OLD.restaurant_id
        )
      FROM public.user_roles ur
      WHERE ur.role = 'admin'
      ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;
    ELSIF NEW.status = 'preparing' THEN
      INSERT INTO public.metrics_events (event_type, user_id, order_id, value_numeric, metadata)
      VALUES (
        'order_preparing',
        auth.uid(),
        OLD.id,
        NULL,
        jsonb_build_object(
          'previous_status', OLD.status,
          'restaurant_id', OLD.restaurant_id
        )
      );
    ELSIF NEW.status = 'ready_for_pickup' THEN
      INSERT INTO public.metrics_events (event_type, user_id, order_id, value_numeric, metadata)
      VALUES (
        'order_ready_for_pickup',
        auth.uid(),
        OLD.id,
        NULL,
        jsonb_build_object(
          'previous_status', OLD.status,
          'restaurant_id', OLD.restaurant_id
        )
      );

      INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
      VALUES (
        OLD.customer_id,
        'Order Ready For Pickup',
        'Your order is ready for pickup.',
        'info',
        'order_ready_for_pickup',
        OLD.id,
        jsonb_build_object('order_id', OLD.id)
      )
      ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;

      IF NEW.delivery_partner_id IS NOT NULL THEN
        INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
        SELECT
          dp.user_id,
          'Order Ready For Pickup',
          'The order is ready for pickup at the restaurant.',
          'info',
          'order_ready_for_pickup_driver',
          OLD.id,
          jsonb_build_object(
            'order_id', OLD.id,
            'restaurant_id', OLD.restaurant_id
          )
        FROM public.delivery_partners dp
        WHERE dp.id = NEW.delivery_partner_id
        ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;
      END IF;
    ELSIF NEW.status = 'picked_up' THEN
      INSERT INTO public.metrics_events (event_type, user_id, order_id, value_numeric, metadata)
      VALUES (
        'order_picked_up',
        auth.uid(),
        OLD.id,
        NULL,
        jsonb_build_object(
          'previous_status', OLD.status,
          'restaurant_id', OLD.restaurant_id,
          'delivery_partner_id', OLD.delivery_partner_id
        )
      );

      INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
      VALUES (
        OLD.customer_id,
        'Order Picked Up',
        'Your order has been picked up by the delivery partner.',
        'info',
        'order_picked_up',
        OLD.id,
        jsonb_build_object('order_id', OLD.id)
      )
      ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;
    ELSIF NEW.status = 'delivered' THEN
      INSERT INTO public.metrics_events (event_type, user_id, order_id, value_numeric, metadata)
      VALUES (
        'order_delivered',
        auth.uid(),
        OLD.id,
        NULL,
        jsonb_build_object(
          'previous_status', OLD.status,
          'restaurant_id', OLD.restaurant_id,
          'delivery_partner_id', OLD.delivery_partner_id
        )
      );

      INSERT INTO public.metrics_events (event_type, user_id, order_id, value_numeric, metadata)
      VALUES (
        'delivery_time_seconds',
        auth.uid(),
        OLD.id,
        EXTRACT(EPOCH FROM (now_ts - COALESCE(OLD.placed_at, OLD.created_at))),
        jsonb_build_object(
          'restaurant_id', OLD.restaurant_id,
          'delivery_partner_id', OLD.delivery_partner_id
        )
      );

      INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
      VALUES (
        OLD.customer_id,
        'Order Delivered',
        'Your order has been delivered.',
        'success',
        'order_delivered',
        OLD.id,
        jsonb_build_object('order_id', OLD.id)
      )
      ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;

      INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
      SELECT
        ur.user_id,
        'Order Delivered',
        'An order has been delivered successfully.',
        'info',
        'order_delivered_admin',
        OLD.id,
        jsonb_build_object(
          'order_id', OLD.id,
          'restaurant_id', OLD.restaurant_id,
          'delivery_partner_id', OLD.delivery_partner_id
        )
      FROM public.user_roles ur
      WHERE ur.role = 'admin'
      ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;
    ELSIF NEW.status = 'cancelled' THEN
      INSERT INTO public.metrics_events (event_type, user_id, order_id, value_numeric, metadata)
      VALUES (
        'order_cancelled',
        auth.uid(),
        OLD.id,
        NULL,
        jsonb_build_object(
          'previous_status', OLD.status,
          'restaurant_id', OLD.restaurant_id,
          'delivery_partner_id', OLD.delivery_partner_id
        )
      );

      INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
      VALUES (
        OLD.customer_id,
        'Order Cancelled',
        'Your order has been cancelled.',
        'warning',
        'order_cancelled',
        OLD.id,
        jsonb_build_object('order_id', OLD.id)
      )
      ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;

      INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
      SELECT
        r.owner_id,
        'Order Cancelled',
        'An order for your restaurant has been cancelled.',
        'warning',
        'order_cancelled_restaurant',
        OLD.id,
        jsonb_build_object(
          'order_id', OLD.id,
          'restaurant_id', OLD.restaurant_id
        )
      FROM public.restaurants r
      WHERE r.id = OLD.restaurant_id
        AND r.owner_id IS NOT NULL
      ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;

      IF OLD.delivery_partner_id IS NOT NULL THEN
        INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
        SELECT
          dp.user_id,
          'Order Cancelled',
          'An order assigned to you has been cancelled.',
          'warning',
          'order_cancelled_driver',
          OLD.id,
          jsonb_build_object(
            'order_id', OLD.id,
            'restaurant_id', OLD.restaurant_id
          )
        FROM public.delivery_partners dp
        WHERE dp.id = OLD.delivery_partner_id
        ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;
      END IF;

      INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
      SELECT
        ur.user_id,
        'Order Cancelled',
        'An order has been cancelled.',
        'warning',
        'order_cancelled_admin',
        OLD.id,
        jsonb_build_object(
          'order_id', OLD.id,
          'restaurant_id', OLD.restaurant_id,
          'delivery_partner_id', OLD.delivery_partner_id
        )
      FROM public.user_roles ur
      WHERE ur.role = 'admin'
      ON CONFLICT (user_id, event_type, entity_id) DO NOTHING;
    END IF;
  EXCEPTION
    WHEN others THEN
      NULL;
  END;

  NEW.last_status_update_at := now_ts;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_order_status_trigger ON public.orders;
CREATE TRIGGER enforce_order_status_trigger
BEFORE UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.enforce_order_status();
