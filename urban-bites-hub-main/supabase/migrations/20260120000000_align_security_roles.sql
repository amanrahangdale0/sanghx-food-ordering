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

-- Create new detailed role enum (Phase 0.1)
CREATE TYPE public.app_role AS ENUM (
    'guest',
    'customer',
    'restaurant_pending',
    'restaurant_active',
    'restaurant_suspended',
    'delivery_pending',
    'delivery_active',
    'delivery_suspended',
    'admin'
);

-- ==============================================================================
-- STEP 3: UPDATE USER_ROLES TABLE
-- ==============================================================================

-- Add restaurant_id column (Phase 0.1)
ALTER TABLE public.user_roles 
ADD COLUMN IF NOT EXISTS restaurant_id UUID REFERENCES public.restaurants(id);

-- Update role column to use new enum with explicit default handling
-- Step 1: Drop default temporarily 
ALTER TABLE public.user_roles 
ALTER COLUMN role DROP DEFAULT; 

-- Step 2: Change column type with explicit mapping 
ALTER TABLE public.user_roles 
ALTER COLUMN role TYPE public.app_role 
USING ( 
    CASE role::text 
        WHEN 'customer' THEN 'customer'::public.app_role 
        WHEN 'restaurant_pending' THEN 'restaurant_pending'::public.app_role 
        WHEN 'restaurant_active' THEN 'restaurant_active'::public.app_role 
        WHEN 'restaurant_suspended' THEN 'restaurant_suspended'::public.app_role 
        WHEN 'delivery_pending' THEN 'delivery_pending'::public.app_role 
        WHEN 'delivery_active' THEN 'delivery_active'::public.app_role 
        WHEN 'delivery_suspended' THEN 'delivery_suspended'::public.app_role 
        WHEN 'admin' THEN 'admin'::public.app_role 
        ELSE 'customer'::public.app_role 
    END 
); 

-- Step 3: Restore default (choose what makes sense for your app) 
ALTER TABLE public.user_roles 
ALTER COLUMN role SET DEFAULT 'customer'::public.app_role; 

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
  -- Priority: admin > active > pending > customer > guest
  ORDER BY 
    CASE role
      WHEN 'admin' THEN 1
      WHEN 'restaurant_active' THEN 2
      WHEN 'restaurant_pending' THEN 3
      WHEN 'restaurant_suspended' THEN 4
      WHEN 'delivery_active' THEN 5
      WHEN 'delivery_pending' THEN 6
      WHEN 'delivery_suspended' THEN 7
      WHEN 'customer' THEN 8
      WHEN 'guest' THEN 9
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
  public.has_role(auth.uid(), 'restaurant_active')
  AND restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Restaurant owners can update their orders" ON public.orders;
CREATE POLICY "Restaurant owners can update their orders"
ON public.orders FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'restaurant_active')
  AND restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Delivery partners can view assigned orders" ON public.orders;
CREATE POLICY "Delivery partners can view assigned orders"
ON public.orders FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'delivery_active')
  AND delivery_partner_id IN (
      SELECT id FROM public.delivery_partners WHERE user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Delivery partners can update assigned orders" ON public.orders;
CREATE POLICY "Delivery partners can update assigned orders"
ON public.orders FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'delivery_active')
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
  public.has_role(auth.uid(), 'restaurant_active')
  AND restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Restaurant owners can update their menu items" ON public.menu_items;
CREATE POLICY "Restaurant owners can update their menu items"
ON public.menu_items FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'restaurant_active')
  AND restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Restaurant owners can delete their menu items" ON public.menu_items;
CREATE POLICY "Restaurant owners can delete their menu items"
ON public.menu_items FOR DELETE
TO authenticated
USING (
  public.has_role(auth.uid(), 'restaurant_active')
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
  public.has_role(auth.uid(), 'restaurant_active')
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
