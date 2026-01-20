-- THIS MIGRATION WAS MOVED
-- The original migration has been reorganized. Use the new ordered migrations below instead of this file:
--   supabase/migrations/0001_base.sql
--   supabase/migrations/0002_core_tables.sql
--   supabase/migrations/0003_alter_tables.sql
--   supabase/migrations/0004_rls.sql
--   supabase/migrations/0005_functions.sql
--   supabase/migrations/0006_triggers_and_seed.sql

-- NOTE: Do not run this file. The content was migrated into the numbered files listed above.
-- ============================================
-- PHASE 1: CORE TYPES AND ENUMS
-- ============================================

-- User roles enum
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

-- Order status enum
CREATE TYPE public.order_status AS ENUM ('placed', 'accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'on_the_way', 'delivered', 'cancelled', 'rejected');

-- ============================================
-- PHASE 2: USER ROLES TABLE (SECURITY CRITICAL)
-- ============================================

CREATE TABLE public.user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    role app_role NOT NULL DEFAULT 'customer',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security definer function to check roles (prevents RLS recursion)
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

-- Get user's primary role
CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.user_roles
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

-- RLS policies for user_roles
CREATE POLICY "Users can view their own roles"
ON public.user_roles FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all roles"
ON public.user_roles FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can manage roles"
ON public.user_roles FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ============================================
-- PHASE 3: PROFILES TABLE
-- ============================================

CREATE TABLE public.profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    avatar_url TEXT,
    is_profile_complete BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own profile"
ON public.profiles FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all profiles"
ON public.profiles FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ============================================
-- PHASE 4: CUSTOMER ADDRESSES
-- ============================================

CREATE TABLE public.customer_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    address_line TEXT NOT NULL,
    landmark TEXT,
    city TEXT NOT NULL DEFAULT 'Default City',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    is_default BOOLEAN DEFAULT false,
    alternate_phone TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own addresses"
ON public.customer_addresses FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- ============================================
-- PHASE 5: RESTAURANTS TABLE
-- ============================================

CREATE TABLE public.restaurants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    address TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT 'Default City',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    phone TEXT NOT NULL,
    logo_url TEXT,
    banner_url TEXT,
    fssai_license_url TEXT,
    is_approved BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    is_open BOOLEAN DEFAULT true,
    rating DECIMAL(2,1) DEFAULT 0,
    total_reviews INTEGER DEFAULT 0,
    avg_delivery_time INTEGER DEFAULT 30,
    min_order_amount DECIMAL(10,2) DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;

-- Anyone can view approved restaurants
CREATE POLICY "Anyone can view approved restaurants"
ON public.restaurants FOR SELECT
TO authenticated
USING (is_approved = true AND is_active = true);

-- Owners can view their own restaurant
CREATE POLICY "Owners can view their own restaurant"
ON public.restaurants FOR SELECT
TO authenticated
USING (auth.uid() = owner_id);

-- Owners can update their own restaurant
CREATE POLICY "Owners can update their own restaurant"
ON public.restaurants FOR UPDATE
TO authenticated
USING (auth.uid() = owner_id);

-- Users can register a restaurant
CREATE POLICY "Users can register restaurant"
ON public.restaurants FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = owner_id);

-- Admins can manage all restaurants
CREATE POLICY "Admins can manage all restaurants"
ON public.restaurants FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ============================================
-- PHASE 6: MENU CATEGORIES
-- ============================================

CREATE TABLE public.menu_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE NOT NULL,
    name TEXT NOT NULL,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view menu categories of approved restaurants"
ON public.menu_categories FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.restaurants r 
        WHERE r.id = restaurant_id AND r.is_approved = true
    )
);

CREATE POLICY "Restaurant owners can manage their categories"
ON public.menu_categories FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.restaurants r 
        WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
    )
);

-- ============================================
-- PHASE 7: MENU ITEMS
-- ============================================

CREATE TABLE public.menu_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE NOT NULL,
    category_id UUID REFERENCES public.menu_categories(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    description TEXT,
    price DECIMAL(10,2) NOT NULL,
    image_url TEXT,
    is_veg BOOLEAN DEFAULT true,
    is_available BOOLEAN DEFAULT true,
    is_featured BOOLEAN DEFAULT false,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view menu items of approved restaurants"
ON public.menu_items FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.restaurants r 
        WHERE r.id = restaurant_id AND r.is_approved = true
    )
);

CREATE POLICY "Restaurant owners can manage their menu items"
ON public.menu_items FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.restaurants r 
        WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
    )
);

-- ============================================
-- PHASE 8: DELIVERY PARTNERS
-- ============================================

CREATE TABLE public.delivery_partners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
    vehicle_type TEXT NOT NULL,
    vehicle_number TEXT NOT NULL,
    id_proof_url TEXT,
    is_approved BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    is_online BOOLEAN DEFAULT false,
    current_latitude DECIMAL(10, 8),
    current_longitude DECIMAL(11, 8),
    last_location_update TIMESTAMPTZ,
    total_deliveries INTEGER DEFAULT 0,
    rating DECIMAL(2,1) DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.delivery_partners ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Partners can view their own data"
ON public.delivery_partners FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Partners can update their own data"
ON public.delivery_partners FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can register as delivery partner"
ON public.delivery_partners FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can manage all delivery partners"
ON public.delivery_partners FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ============================================
-- PHASE 9: ORDERS TABLE
-- ============================================

CREATE TABLE public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number TEXT NOT NULL UNIQUE,
    idempotency_key UUID,
    customer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL NOT NULL,
    restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE SET NULL NOT NULL,
    delivery_partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
    status order_status NOT NULL DEFAULT 'placed',
    
    -- Delivery address snapshot
    delivery_address TEXT NOT NULL,
    delivery_latitude DECIMAL(10, 8),
    delivery_longitude DECIMAL(11, 8),
    delivery_landmark TEXT,
    customer_phone TEXT NOT NULL,
    
    -- Pricing
    subtotal DECIMAL(10,2) NOT NULL,
    delivery_fee DECIMAL(10,2) DEFAULT 0,
    total_amount DECIMAL(10,2) NOT NULL,
    
    -- Timing
    estimated_prep_time INTEGER,
    estimated_delivery_time INTEGER,
    placed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    accepted_at TIMESTAMPTZ,
    ready_at TIMESTAMPTZ,
    picked_up_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    
    -- Notes
    customer_notes TEXT,
    rejection_reason TEXT,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.orders
  ADD CONSTRAINT orders_idempotency_unique UNIQUE (customer_id, idempotency_key);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Customers can view their own orders
CREATE POLICY "Customers can view their own orders"
ON public.orders FOR SELECT
TO authenticated
USING (auth.uid() = customer_id);

-- Customers can create orders
CREATE POLICY "Customers can create orders"
ON public.orders FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = customer_id);

-- Restaurant owners can view their restaurant's orders
CREATE POLICY "Restaurant owners can view their orders"
ON public.orders FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.restaurants r 
        WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
    )
);

-- Restaurant owners can update their restaurant's orders
CREATE POLICY "Restaurant owners can update their orders"
ON public.orders FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.restaurants r 
        WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
    )
);

-- Delivery partners can view assigned orders
CREATE POLICY "Delivery partners can view assigned orders"
ON public.orders FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.delivery_partners dp 
        WHERE dp.id = delivery_partner_id AND dp.user_id = auth.uid()
    )
);

-- Delivery partners can update assigned orders
CREATE POLICY "Delivery partners can update assigned orders"
ON public.orders FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.delivery_partners dp 
        WHERE dp.id = delivery_partner_id AND dp.user_id = auth.uid()
    )
);

-- Admins can manage all orders
CREATE POLICY "Admins can manage all orders"
ON public.orders FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- ============================================
-- PHASE 10: ORDER ITEMS
-- ============================================

CREATE TABLE public.order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE NOT NULL,
    menu_item_id UUID REFERENCES public.menu_items(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    quantity INTEGER NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Order items follow order access"
ON public.order_items FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.orders o 
        WHERE o.id = order_id AND (
            o.customer_id = auth.uid() OR
            EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = o.restaurant_id AND r.owner_id = auth.uid()) OR
            EXISTS (SELECT 1 FROM public.delivery_partners dp WHERE dp.id = o.delivery_partner_id AND dp.user_id = auth.uid()) OR
            public.has_role(auth.uid(), 'admin')
        )
    )
);

CREATE POLICY "Customers can add order items"
ON public.order_items FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.orders o 
        WHERE o.id = order_id AND o.customer_id = auth.uid()
    )
);

-- ============================================
-- PHASE 11: NOTIFICATIONS
-- ============================================

CREATE TABLE public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'info',
    is_read BOOLEAN DEFAULT false,
    data JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notifications"
ON public.notifications FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
ON public.notifications FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

-- ============================================
-- PHASE 12: ADMIN ACTIONS LOG
-- ============================================

CREATE TABLE public.admin_actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id UUID REFERENCES auth.users(id) ON DELETE SET NULL NOT NULL,
    action_type TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id UUID NOT NULL,
    details JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view all admin actions"
ON public.admin_actions FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can create admin actions"
ON public.admin_actions FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ============================================
-- PHASE 13: TRIGGERS FOR UPDATED_AT
-- ============================================

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_restaurants_updated_at
    BEFORE UPDATE ON public.restaurants
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_menu_items_updated_at
    BEFORE UPDATE ON public.menu_items
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_delivery_partners_updated_at
    BEFORE UPDATE ON public.delivery_partners
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_orders_updated_at
    BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================
-- PHASE 14: AUTO-ASSIGN CUSTOMER ROLE ON SIGNUP
-- ============================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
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

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================
-- PHASE 15: ENABLE REALTIME FOR KEY TABLES
-- ============================================

ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_partners;
