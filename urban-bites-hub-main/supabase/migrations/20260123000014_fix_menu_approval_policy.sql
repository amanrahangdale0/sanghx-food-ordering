-- Fix menu approval policies to use auth_role() instead of user_roles table
-- This fixes the issue caused by removing user_roles table in migration 09

-- Drop existing policies to be safe (if they exist from migration 06)
DROP POLICY IF EXISTS "Restaurants can insert pending items" ON public.menu_items;
DROP POLICY IF EXISTS "Restaurants can view own items" ON public.menu_items;
DROP POLICY IF EXISTS "Public can view approved items" ON public.menu_items;
DROP POLICY IF EXISTS "Admins can do everything on menu_items" ON public.menu_items;

-- Re-enable RLS
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;

-- 1. Restaurants can insert pending items
CREATE POLICY "Restaurants can insert pending items"
ON public.menu_items FOR INSERT
TO authenticated
WITH CHECK (
    -- User must own the restaurant
    EXISTS (
        SELECT 1 FROM public.restaurants r
        WHERE r.id = restaurant_id
        AND r.owner_id = auth.uid()
    )
    AND status = 'pending'
);

-- 2. Restaurants can view/update/delete their own items
-- Combined policy for simplicity for the restaurant owner
CREATE POLICY "Restaurants can manage own items"
ON public.menu_items FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.restaurants r
        WHERE r.id = restaurant_id
        AND r.owner_id = auth.uid()
    )
);

-- 3. Public can ONLY view approved items
CREATE POLICY "Public can view approved items"
ON public.menu_items FOR SELECT
TO anon, authenticated
USING (status = 'approved');

-- 4. Admins can do everything on menu_items
CREATE POLICY "Admins can do everything on menu_items"
ON public.menu_items FOR ALL
TO authenticated
USING (
    auth_role() = 'admin'
);
