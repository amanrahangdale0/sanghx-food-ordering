-- MIGRATION 0004_rls.sql
-- PURPOSE: Enable Row Level Security and create policies for all tables

-- Enable RLS for each core table
ALTER TABLE IF EXISTS public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.delivery_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.admin_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.system_errors ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.metrics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.admin_whitelist ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.admin_verification_codes ENABLE ROW LEVEL SECURITY;

-- Policies for user_roles
DROP POLICY IF EXISTS "Users can view their own roles" ON public.user_roles;
CREATE POLICY "Users can view their own roles"
ON public.user_roles FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

/* Admin policies moved to 20260123000001_role_based_rls.sql */

-- Policies for profiles
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
ON public.profiles FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

/* Admin profile policy moved to 20260123000001_role_based_rls.sql */

-- Policies for customer_addresses
DROP POLICY IF EXISTS "Users can manage their own addresses" ON public.customer_addresses;
CREATE POLICY "Users can manage their own addresses"
ON public.customer_addresses FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Policies for restaurants (examples)
DROP POLICY IF EXISTS "Anyone can view approved restaurants" ON public.restaurants;
CREATE POLICY "Anyone can view approved restaurants"
ON public.restaurants FOR SELECT
TO authenticated
USING (is_approved = true AND is_active = true);

DROP POLICY IF EXISTS "Owners can view their own restaurant" ON public.restaurants;
CREATE POLICY "Owners can view their own restaurant"
ON public.restaurants FOR SELECT
TO authenticated
USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owners can update their own restaurant" ON public.restaurants;
CREATE POLICY "Owners can update their own restaurant"
ON public.restaurants FOR UPDATE
TO authenticated
USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can register restaurant" ON public.restaurants;
CREATE POLICY "Users can register restaurant"
ON public.restaurants FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = owner_id);

/* Admin restaurant policy moved to 20260123000001_role_based_rls.sql */

-- Policies for menu categories & items (examples)
DROP POLICY IF EXISTS "Anyone can view menu categories of approved restaurants" ON public.menu_categories;
CREATE POLICY "Anyone can view menu categories of approved restaurants"
ON public.menu_categories FOR SELECT
TO authenticated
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
    EXISTS (
        SELECT 1 FROM public.restaurants r 
        WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Anyone can view menu items of approved restaurants" ON public.menu_items;
CREATE POLICY "Anyone can view menu items of approved restaurants"
ON public.menu_items FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.restaurants r 
        WHERE r.id = restaurant_id AND r.is_approved = true
    )
);

DROP POLICY IF EXISTS "Restaurant owners can manage their menu items" ON public.menu_items;
CREATE POLICY "Restaurant owners can manage their menu items"
ON public.menu_items FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.restaurants r 
        WHERE r.id = restaurant_id AND r.owner_id = auth.uid()
    )
);

-- Policies for delivery_partners
DROP POLICY IF EXISTS "Partners can view their own data" ON public.delivery_partners;
CREATE POLICY "Partners can view their own data"
ON public.delivery_partners FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Partners can update their own data" ON public.delivery_partners;
CREATE POLICY "Partners can update their own data"
ON public.delivery_partners FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can register as delivery partner" ON public.delivery_partners;
CREATE POLICY "Users can register as delivery partner"
ON public.delivery_partners FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

/* Admin delivery partner policy moved to 20260123000001_role_based_rls.sql */

-- Policies for orders (examples)
DROP POLICY IF EXISTS "Customers can view their own orders" ON public.orders;
CREATE POLICY "Customers can view their own orders"
ON public.orders FOR SELECT
TO authenticated
USING (auth.uid() = customer_id);

DROP POLICY IF EXISTS "Customers can create orders" ON public.orders;
CREATE POLICY "Customers can create orders"
ON public.orders FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = customer_id);

/* Admin order policy moved to 20260123000001_role_based_rls.sql */

-- Policies for order_items
/* "Order items follow order access" moved to 20260123000001_role_based_rls.sql */

DROP POLICY IF EXISTS "Customers can add order items" ON public.order_items;
CREATE POLICY "Customers can add order items"
ON public.order_items FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.orders o 
        WHERE o.id = order_id AND o.customer_id = auth.uid()
    )
);

-- Policies for notifications
DROP POLICY IF EXISTS "Users can view their own notifications" ON public.notifications;
CREATE POLICY "Users can view their own notifications"
ON public.notifications FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own notifications" ON public.notifications;
CREATE POLICY "Users can update their own notifications"
ON public.notifications FOR UPDATE
TO authenticated
USING (auth.uid() = user_id);

-- Policies for admin_actions
/* Admin action policies moved to 20260123000001_role_based_rls.sql */

-- Policies for system_errors and metrics_events
/* Admin system error and metrics policies moved to 20260123000001_role_based_rls.sql */

-- Policies for cities and admin_whitelist
/* Admin cities and whitelist policies moved to 20260123000001_role_based_rls.sql */

-- End of 0004_rls.sql
