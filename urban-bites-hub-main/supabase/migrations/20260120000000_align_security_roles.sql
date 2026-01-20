-- Migration to align roles and RLS with Phase 0 and Phase 1 security specs
-- Created: 2026-01-20

-- ==============================================================================
-- STEP 1: PRE-CLEANUP & DATA MIGRATION
-- ==============================================================================

-- Temporarily disable RLS on user_roles to allow migration
ALTER TABLE public.user_roles DISABLE ROW LEVEL SECURITY;

-- Drop dependent functions and policies to avoid dependency errors
DROP FUNCTION IF EXISTS public.get_user_role(uuid) CASCADE;
DROP FUNCTION IF EXISTS public.has_role(uuid, app_role) CASCADE;
DROP FUNCTION IF EXISTS public.has_role(uuid, public.app_role) CASCADE;
-- Also drop dependent trigger functions that use app_role
DROP FUNCTION IF EXISTS public.enforce_order_status() CASCADE;
DROP FUNCTION IF EXISTS public.create_order_with_items(uuid, uuid, text, text, numeric, numeric, text, text, numeric, numeric, numeric, uuid, jsonb) CASCADE;


-- Sync status flags in restaurants/delivery_partners based on old roles before we lose them
UPDATE public.restaurants 
SET is_approved = false 
WHERE owner_id IN (SELECT user_id FROM public.user_roles WHERE role::text = 'restaurant_pending');

UPDATE public.restaurants 
SET is_active = false 
WHERE owner_id IN (SELECT user_id FROM public.user_roles WHERE role::text = 'restaurant_suspended');

UPDATE public.delivery_partners 
SET is_approved = false 
WHERE user_id IN (SELECT user_id FROM public.user_roles WHERE role::text = 'delivery_pending');

UPDATE public.delivery_partners 
SET is_active = false 
WHERE user_id IN (SELECT user_id FROM public.user_roles WHERE role::text = 'delivery_suspended');

-- ==============================================================================
-- STEP 2: UPDATE ROLE ENUM
-- ==============================================================================

-- Rename old type to allow creation of new one
ALTER TYPE public.app_role RENAME TO app_role_old;

-- Create new strict role enum (Phase 0.1)
CREATE TYPE public.app_role AS ENUM (
    'guest',
    'customer',
    'restaurant_owner',
    'delivery_partner',
    'admin'
);

-- ==============================================================================
-- STEP 3: UPDATE USER_ROLES TABLE
-- ==============================================================================

-- Add restaurant_id column (Phase 0.1)
ALTER TABLE public.user_roles 
ADD COLUMN IF NOT EXISTS restaurant_id UUID REFERENCES public.restaurants(id);

-- Update role column to use new enum with mapping
ALTER TABLE public.user_roles 
ALTER COLUMN role TYPE public.app_role 
USING (
    CASE role::text
        WHEN 'customer' THEN 'customer'::public.app_role
        WHEN 'restaurant_pending' THEN 'restaurant_owner'::public.app_role
        WHEN 'restaurant_active' THEN 'restaurant_owner'::public.app_role
        WHEN 'restaurant_suspended' THEN 'restaurant_owner'::public.app_role
        WHEN 'delivery_pending' THEN 'delivery_partner'::public.app_role
        WHEN 'delivery_active' THEN 'delivery_partner'::public.app_role
        WHEN 'delivery_suspended' THEN 'delivery_partner'::public.app_role
        WHEN 'admin' THEN 'admin'::public.app_role
        ELSE 'customer'::public.app_role -- Default fallback
    END
);

-- Drop old enum type
DROP TYPE public.app_role_old;

-- Enforce "One active role per user" (Phase 0.1)
-- Drop old constraint (user_id, role) and add new one (user_id)
ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_user_id_role_key;
ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_key UNIQUE (user_id);

-- Enable RLS again
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- STEP 4: RECREATE HELPER FUNCTIONS
-- ==============================================================================

-- Recreate has_role with new enum
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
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

-- Recreate get_user_role with new enum and simple priority
CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.user_roles
  WHERE user_id = _user_id
  -- Priority: admin > owner > partner > customer > guest
  ORDER BY 
    CASE role
      WHEN 'admin' THEN 1
      WHEN 'restaurant_owner' THEN 2
      WHEN 'delivery_partner' THEN 3
      WHEN 'customer' THEN 4
      WHEN 'guest' THEN 5
      ELSE 100
    END
  LIMIT 1
$$;

-- ==============================================================================
-- STEP 5: UPDATE RLS POLICIES (PHASE 1.3 & 0.1)
-- ==============================================================================

-- 5.1 USER_ROLES
DROP POLICY IF EXISTS "Users can view their own roles" ON public.user_roles;
CREATE POLICY "Users can view their own roles"
ON public.user_roles FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can view all roles" ON public.user_roles;
CREATE POLICY "Admins can view all roles"
ON public.user_roles FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;
CREATE POLICY "Admins can manage roles"
ON public.user_roles FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- 5.2 ORDERS
DROP POLICY IF EXISTS "Customers can view their own orders" ON public.orders;
CREATE POLICY "Customers can view their own orders"
ON public.orders FOR SELECT
TO authenticated
USING (
  customer_id = auth.uid() 
  AND public.has_role(auth.uid(), 'customer')
);

DROP POLICY IF EXISTS "Restaurant owners can view their orders" ON public.orders;
CREATE POLICY "Restaurant owners can view their orders"
ON public.orders FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'restaurant_owner')
  AND restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Restaurant owners can update their orders" ON public.orders;
CREATE POLICY "Restaurant owners can update their orders"
ON public.orders FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'restaurant_owner')
  AND restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Delivery partners can view assigned orders" ON public.orders;
CREATE POLICY "Delivery partners can view assigned orders"
ON public.orders FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'delivery_partner')
  AND delivery_partner_id IN (
      SELECT id FROM public.delivery_partners WHERE user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Delivery partners can update assigned orders" ON public.orders;
CREATE POLICY "Delivery partners can update assigned orders"
ON public.orders FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'delivery_partner')
  AND delivery_partner_id IN (
      SELECT id FROM public.delivery_partners WHERE user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Admins have full access to orders" ON public.orders;
CREATE POLICY "Admins have full access to orders"
ON public.orders FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));


-- 5.3 MENU_ITEMS
DROP POLICY IF EXISTS "Public can view available menu items" ON public.menu_items;
CREATE POLICY "Public can view available menu items"
ON public.menu_items FOR SELECT
USING (is_available = true);

DROP POLICY IF EXISTS "Restaurant owners can insert their menu items" ON public.menu_items;
CREATE POLICY "Restaurant owners can insert their menu items"
ON public.menu_items FOR INSERT
TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'restaurant_owner')
  AND restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Restaurant owners can update their menu items" ON public.menu_items;
CREATE POLICY "Restaurant owners can update their menu items"
ON public.menu_items FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'restaurant_owner')
  AND restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Restaurant owners can delete their menu items" ON public.menu_items;
CREATE POLICY "Restaurant owners can delete their menu items"
ON public.menu_items FOR DELETE
TO authenticated
USING (
  public.has_role(auth.uid(), 'restaurant_owner')
  AND restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Admins have full access to menu items" ON public.menu_items;
CREATE POLICY "Admins have full access to menu items"
ON public.menu_items FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));


-- 5.4 MENU_CATEGORIES
DROP POLICY IF EXISTS "Public can view menu categories of approved restaurants" ON public.menu_categories;
CREATE POLICY "Public can view menu categories of approved restaurants"
ON public.menu_categories FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.restaurants r 
        WHERE r.id = restaurant_id AND r.is_approved = true
    )
);

DROP POLICY IF EXISTS "Restaurant owners can manage their categories" ON public.menu_categories;
CREATE POLICY "Restaurant owners can manage their categories"
ON public.menu_categories FOR ALL
TO authenticated
USING (
  public.has_role(auth.uid(), 'restaurant_owner')
  AND restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Admins have full access to menu categories" ON public.menu_categories;
CREATE POLICY "Admins have full access to menu categories"
ON public.menu_categories FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));


-- 5.5 NOTIFICATIONS
DROP POLICY IF EXISTS "Users can view their own notifications" ON public.notifications;
CREATE POLICY "Users can view their own notifications"
ON public.notifications FOR SELECT
TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins and service role can create notifications" ON public.notifications;
CREATE POLICY "Admins and service role can create notifications"
ON public.notifications FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));


-- 5.6 RESTAURANTS
DROP POLICY IF EXISTS "Public can view approved restaurants" ON public.restaurants;
CREATE POLICY "Public can view approved restaurants"
ON public.restaurants FOR SELECT
USING (is_approved = true AND is_active = true);

DROP POLICY IF EXISTS "Owners can view their own restaurant" ON public.restaurants;
CREATE POLICY "Owners can view their own restaurant"
ON public.restaurants FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'restaurant_owner')
  AND owner_id = auth.uid()
);

DROP POLICY IF EXISTS "Owners can update their own restaurant" ON public.restaurants;
CREATE POLICY "Owners can update their own restaurant"
ON public.restaurants FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'restaurant_owner')
  AND owner_id = auth.uid()
);

DROP POLICY IF EXISTS "Users can register restaurant" ON public.restaurants;
CREATE POLICY "Users can register restaurant"
ON public.restaurants FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Admins can manage all restaurants" ON public.restaurants;
CREATE POLICY "Admins can manage all restaurants"
ON public.restaurants FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));


-- 5.7 DELIVERY PARTNERS
DROP POLICY IF EXISTS "Partners can view their own data" ON public.delivery_partners;
CREATE POLICY "Partners can view their own data"
ON public.delivery_partners FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Partners can update their own data" ON public.delivery_partners;
CREATE POLICY "Partners can update their own data"
ON public.delivery_partners FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'delivery_partner')
  AND auth.uid() = user_id
);

DROP POLICY IF EXISTS "Users can register as delivery partner" ON public.delivery_partners;
CREATE POLICY "Users can register as delivery partner"
ON public.delivery_partners FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can manage all delivery partners" ON public.delivery_partners;
CREATE POLICY "Admins can manage all delivery partners"
ON public.delivery_partners FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ==============================================================================
-- STEP 6: RECREATE LOGIC FUNCTIONS (PHASE 1.1 & 1.2)
-- ==============================================================================

-- 6.1 ENFORCE_ORDER_STATUS
-- Updated to use new roles, enforce Phase 1.2 rules, and emit notifications
CREATE OR REPLACE FUNCTION public.enforce_order_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_role public.app_role;
  actor_is_restaurant boolean;
  actor_is_delivery boolean;
  now_ts timestamptz := now();
  notification_title text;
  notification_msg text;
  recipient_id uuid;
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Rate limiting
  IF OLD.last_status_update_at IS NOT NULL
     AND now_ts - OLD.last_status_update_at < interval '3 seconds' THEN
    RAISE EXCEPTION 'Status updates are limited to once every 3 seconds';
  END IF;

  -- Get Role
  SELECT public.get_user_role(auth.uid()) INTO actor_role;

  -- Authorization Logic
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
      -- Restaurant Transitions
      IF NEW.status = 'rejected' THEN
        IF OLD.status IN ('delivered', 'cancelled', 'rejected') THEN
          RAISE EXCEPTION 'Cannot reject an order that is already %', OLD.status;
        END IF;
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
      -- Delivery Partner Transitions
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

  NEW.last_status_update_at := now_ts;

  -- Notification Logic (Phase 5)
  -- Determine message and recipient based on new status
  CASE NEW.status
    WHEN 'accepted' THEN
      notification_title := 'Order Accepted';
      notification_msg := 'The restaurant has accepted your order.';
      recipient_id := OLD.customer_id;
    WHEN 'rejected' THEN
      notification_title := 'Order Rejected';
      notification_msg := 'The restaurant cannot fulfill your order at this time.';
      recipient_id := OLD.customer_id;
    WHEN 'preparing' THEN
      notification_title := 'Preparing Order';
      notification_msg := 'Your food is now being prepared.';
      recipient_id := OLD.customer_id;
    WHEN 'ready_for_pickup' THEN
      notification_title := 'Ready for Pickup';
      notification_msg := 'Your order is ready to be picked up by the driver.';
      recipient_id := OLD.customer_id; 
      -- Note: Delivery partner is notified via assignment or polling "ready" orders
    WHEN 'picked_up' THEN
      notification_title := 'Order Picked Up';
      notification_msg := 'Your order is on the way.';
      recipient_id := OLD.customer_id;
    WHEN 'delivered' THEN
      notification_title := 'Order Delivered';
      notification_msg := 'Your order has been delivered. Enjoy!';
      recipient_id := OLD.customer_id;
    WHEN 'cancelled' THEN
      notification_title := 'Order Cancelled';
      notification_msg := 'Your order has been cancelled.';
      recipient_id := OLD.customer_id;
      -- Also notify restaurant if not the one who cancelled? 
      -- Keeping simple per spec: User gets notified.
    ELSE
      notification_title := NULL;
  END CASE;

  IF notification_title IS NOT NULL AND recipient_id IS NOT NULL THEN
    INSERT INTO public.notifications (
      user_id, title, message, type, event_type, entity_id, data
    ) VALUES (
      recipient_id,
      notification_title,
      notification_msg,
      CASE WHEN NEW.status = 'rejected' OR NEW.status = 'cancelled' THEN 'error' ELSE 'info' END,
      'order_status_update',
      NEW.id,
      jsonb_build_object('order_id', NEW.id, 'status', NEW.status)
    );
  END IF;

  RETURN NEW;
END;
$$;

-- 6.2 CREATE_ORDER_WITH_ITEMS (RPC)
-- Updated to calculate totals, validate items, lock inventory, and be idempotent (Phase 1.1)
CREATE OR REPLACE FUNCTION public.create_order_with_items(
  _restaurant_id UUID,
  _delivery_address TEXT,
  _delivery_landmark TEXT,
  _delivery_latitude DECIMAL(10, 8),
  _delivery_longitude DECIMAL(11, 8),
  _customer_phone TEXT,
  _customer_notes TEXT,
  _delivery_fee DECIMAL(10, 2),
  _idempotency_key UUID,
  _items JSONB
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _customer_id UUID;
  _subtotal DECIMAL(10, 2) := 0;
  _total_amount DECIMAL(10, 2);
  item_record RECORD;
  item_total DECIMAL(10, 2);
  new_order public.orders;
  existing_order public.orders;
BEGIN
  _customer_id := auth.uid();
  
  -- 1. Idempotency Check
  IF _idempotency_key IS NOT NULL THEN
    SELECT * INTO existing_order FROM public.orders 
    WHERE customer_id = _customer_id AND idempotency_key = _idempotency_key;
    IF existing_order.id IS NOT NULL THEN
      RETURN existing_order;
    END IF;
  END IF;

  -- 2. Validate Items & Calculate Subtotal
  FOR item_record IN SELECT * FROM jsonb_array_elements(_items) AS x(item)
  LOOP
     -- Fetch item from DB to get price and availability
     DECLARE
       db_item public.menu_items%ROWTYPE;
       qty INTEGER;
     BEGIN
       qty := (item_record.item->>'quantity')::INTEGER;
       
       -- Lock Inventory: Use FOR SHARE to prevent updates/deletes while order is processing
       SELECT * INTO db_item 
       FROM public.menu_items 
       WHERE id = (item_record.item->>'menu_item_id')::UUID
       FOR SHARE;

       IF db_item.id IS NULL THEN
         RAISE EXCEPTION 'Menu item not found';
       END IF;
       IF db_item.restaurant_id <> _restaurant_id THEN
         RAISE EXCEPTION 'Menu item % does not belong to this restaurant', db_item.name;
       END IF;
       IF NOT db_item.is_available THEN
         RAISE EXCEPTION 'Menu item % is not available', db_item.name;
       END IF;

       _subtotal := _subtotal + (db_item.price * qty);
     END;
  END LOOP;

  -- 3. Calculate Total
  _total_amount := _subtotal + _delivery_fee;

  -- 4. Insert Order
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

  -- 5. Insert Order Items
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
    m.name,
    m.price,
    (item->>'quantity')::integer,
    NULLIF(item->>'notes', '')
  FROM jsonb_array_elements(_items) AS item
  JOIN public.menu_items m ON m.id = (item->>'menu_item_id')::uuid;

  -- 6. Emit Notification (Order Placed)
  INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
  VALUES (
    _customer_id,
    'Order Placed',
    'Your order has been placed successfully.',
    'success',
    'order_placed',
    new_order.id,
    jsonb_build_object('order_id', new_order.id, 'restaurant_id', _restaurant_id)
  );

  -- Notify Restaurant Owner
  INSERT INTO public.notifications (user_id, title, message, type, event_type, entity_id, data)
  SELECT 
    owner_id,
    'New Order Received',
    'You have received a new order.',
    'info',
    'new_order_restaurant',
    new_order.id,
    jsonb_build_object('order_id', new_order.id)
  FROM public.restaurants
  WHERE id = _restaurant_id;

  RETURN new_order;
END;
$$;

-- ==============================================================================
-- STEP 7: ADMIN WHITELIST (PHASE 4)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.admin_whitelist (
  email TEXT PRIMARY KEY,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_whitelist ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage admin whitelist" ON public.admin_whitelist;
CREATE POLICY "Admins can manage admin whitelist"
ON public.admin_whitelist FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Seed Admin Emails
INSERT INTO public.admin_whitelist (email)
VALUES 
    ('hello@sanghx.in'),
    ('samyaksangode0@gmail.com'),
    ('rohitakare89@gmail.com'),
    ('dipakdhurve9975@gmail.com'),
    ('amanrahangdale56@gmail.com')
ON CONFLICT (email) DO NOTHING;


-- ==============================================================================
-- STEP 8: USER SIGNUP LOGIC (PHASE 0.1 & 4)
-- ==============================================================================

-- Recreate handle_new_user to assign admin role if in whitelist
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  assigned_role public.app_role;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Check if user is in admin whitelist
  IF EXISTS (SELECT 1 FROM public.admin_whitelist WHERE lower(email) = lower(NEW.email) AND is_active = true) THEN
    assigned_role := 'admin';
  ELSE
    assigned_role := 'customer';
  END IF;

  -- Create role entry
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, assigned_role);
  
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


