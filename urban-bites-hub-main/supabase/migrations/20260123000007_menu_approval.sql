-- Migration to add approval workflow to menu_items
-- Created: 2026-01-22

-- 1. Create enum for menu item status
DO $$ BEGIN
    CREATE TYPE public.menu_item_status AS ENUM ('pending', 'approved', 'rejected');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. Add status column to menu_items table
ALTER TABLE public.menu_items 
ADD COLUMN IF NOT EXISTS status public.menu_item_status DEFAULT 'pending';

-- 3. Update existing items to 'approved' (so current menu doesn't break)
UPDATE public.menu_items SET status = 'approved' WHERE status = 'pending';

-- 4. Create RLS policies for menu approval
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;

-- Restaurants can insert pending items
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

-- Restaurants can view their own items (regardless of status)
CREATE POLICY "Restaurants can view own items"
ON public.menu_items FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.restaurants r
        WHERE r.id = restaurant_id
        AND r.owner_id = auth.uid()
    )
);

-- Public can ONLY view approved items
CREATE POLICY "Public can view approved items"
ON public.menu_items FOR SELECT
TO anon, authenticated
USING (status = 'approved');

-- Admins can view/edit everything (assuming admin role check)
CREATE POLICY "Admins can do everything on menu_items"
ON public.menu_items FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = auth.uid()
        AND ur.role = 'admin'
    )
);
