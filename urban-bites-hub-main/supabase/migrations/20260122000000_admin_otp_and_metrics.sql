-- Migration to add Admin OTP columns and Metrics support
-- Created: 2026-01-22

-- ==============================================================================
-- STEP 1: ADMIN WHITELIST ENHANCEMENTS (OTP)
-- ==============================================================================

ALTER TABLE public.admin_whitelist
ADD COLUMN IF NOT EXISTS otp_code TEXT,
ADD COLUMN IF NOT EXISTS otp_expires_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

-- ==============================================================================
-- STEP 2: ORDER REJECTION REASONS
-- ==============================================================================

ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

-- ==============================================================================
-- STEP 3: MENU ITEM METRICS (POPULARITY)
-- ==============================================================================

ALTER TABLE public.menu_items
ADD COLUMN IF NOT EXISTS popular_score INTEGER DEFAULT 0;

-- Optional: Create a view for popular items if needed later, but column is enough for now.

-- ==============================================================================
-- STEP 4: ORDER TIMEOUT & AUTO-CANCEL SUPPORT
-- ==============================================================================
-- We might need a function to auto-cancel orders.
-- For now, we just ensure we have the necessary timestamps.
-- orders table already has created_at and updated_at.

-- Function to cancel stale orders (can be called via cron or edge function)
CREATE OR REPLACE FUNCTION public.cancel_stale_orders()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Cancel orders placed > 15 mins ago that are still 'placed' (Restaurant didn't accept)
  UPDATE public.orders
  SET 
    status = 'cancelled',
    rejection_reason = 'Auto-cancelled: Restaurant did not accept in time',
    updated_at = now()
  WHERE 
    status = 'placed' 
    AND created_at < (now() - INTERVAL '15 minutes');

  -- Cancel orders ready_for_pickup > 60 mins ago (Delivery didn't pick up)
  UPDATE public.orders
  SET 
    status = 'cancelled',
    rejection_reason = 'Auto-cancelled: Delivery partner did not pick up in time',
    updated_at = now()
  WHERE 
    status = 'ready_for_pickup' 
    AND updated_at < (now() - INTERVAL '60 minutes');
END;
$$;
