-- MIGRATION 20260123000001_role_based_rls.sql
-- PURPOSE: Apply Role-Based Row Level Security policies (dependent on role helper functions)
-- This runs AFTER 20260123000000_role_helper_functions.sql

-- Policies for user_roles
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

-- Policies for profiles
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
CREATE POLICY "Admins can view all profiles"
ON public.profiles FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Policies for restaurants
DROP POLICY IF EXISTS "Admins can manage all restaurants" ON public.restaurants;
CREATE POLICY "Admins can manage all restaurants"
ON public.restaurants FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Policies for delivery_partners
DROP POLICY IF EXISTS "Admins can manage all delivery partners" ON public.delivery_partners;
CREATE POLICY "Admins can manage all delivery partners"
ON public.delivery_partners FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Policies for orders
DROP POLICY IF EXISTS "Admins can manage all orders" ON public.orders;
CREATE POLICY "Admins can manage all orders"
ON public.orders FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Policies for order_items
-- Note: This policy includes admin check via has_role, so it must be here.
-- It also handles customer/restaurant/delivery logic, which is safe to define here.
DROP POLICY IF EXISTS "Order items follow order access" ON public.order_items;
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

-- Policies for admin_actions
DROP POLICY IF EXISTS "Admins can view all admin actions" ON public.admin_actions;
CREATE POLICY "Admins can view all admin actions"
ON public.admin_actions FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can create admin actions" ON public.admin_actions;
CREATE POLICY "Admins can create admin actions"
ON public.admin_actions FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Policies for system_errors and metrics_events
DROP POLICY IF EXISTS "Admins can view system errors" ON public.system_errors;
CREATE POLICY "Admins can view system errors"
ON public.system_errors FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can view metrics events" ON public.metrics_events;
CREATE POLICY "Admins can view metrics events"
ON public.metrics_events FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Policies for cities and admin_whitelist
DROP POLICY IF EXISTS "Admins can manage cities" ON public.cities;
CREATE POLICY "Admins can manage cities"
ON public.cities FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can manage admin whitelist" ON public.admin_whitelist;
CREATE POLICY "Admins can manage admin whitelist"
ON public.admin_whitelist FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
