-- Migration: Admin Approval and Delivery Abuse Prevention

-- 1. Add columns to delivery_partners for abuse prevention
ALTER TABLE public.delivery_partners
ADD COLUMN IF NOT EXISTS consecutive_rejections INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS penalty_until TIMESTAMPTZ;

-- 2. Admin Approve Restaurant (Idempotent + Rate Limited)
CREATE OR REPLACE FUNCTION public.admin_approve_restaurant(
  p_restaurant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_admin_id UUID;
  v_allowed BOOLEAN;
  v_already_approved BOOLEAN;
  v_owner_id UUID;
BEGIN
  v_admin_id := auth.uid();
  
  -- Rate limit: 10 approvals per minute
  v_allowed := public.check_rate_limit('admin_approve_' || v_admin_id::text, 10, INTERVAL '1 minute');
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('success', false, 'message', 'Too many approval requests. Please slow down.');
  END IF;

  -- Check admin permission
  IF NOT EXISTS (SELECT 1 FROM public.admin_whitelist WHERE email = (SELECT email FROM auth.users WHERE id = v_admin_id) AND is_active = true) THEN
     RETURN jsonb_build_object('success', false, 'message', 'Unauthorized: Admin access required');
  END IF;

  -- Get restaurant details
  SELECT is_approved, owner_id INTO v_already_approved, v_owner_id
  FROM public.restaurants
  WHERE id = p_restaurant_id;

  IF v_already_approved THEN
    RETURN jsonb_build_object('success', true, 'message', 'Restaurant already approved', 'idempotent', true);
  END IF;

  -- Approve restaurant
  UPDATE public.restaurants
  SET is_approved = true, is_active = true, updated_at = now()
  WHERE id = p_restaurant_id;

  -- Update owner role
  UPDATE public.user_roles
  SET role = 'restaurant_owner', restaurant_id = p_restaurant_id
  WHERE user_id = v_owner_id;
  
  RETURN jsonb_build_object('success', true, 'message', 'Restaurant approved successfully');
END;
$$;

-- 3. Admin Approve Partner (Idempotent + Rate Limited)
CREATE OR REPLACE FUNCTION public.admin_approve_partner(
  p_partner_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_admin_id UUID;
  v_allowed BOOLEAN;
  v_already_approved BOOLEAN;
  v_user_id UUID;
BEGIN
  v_admin_id := auth.uid();
  
  -- Rate limit
  v_allowed := public.check_rate_limit('admin_approve_' || v_admin_id::text, 10, INTERVAL '1 minute');
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('success', false, 'message', 'Too many approval requests.');
  END IF;

  -- Check admin permission
  IF NOT EXISTS (SELECT 1 FROM public.admin_whitelist WHERE email = (SELECT email FROM auth.users WHERE id = v_admin_id) AND is_active = true) THEN
     RETURN jsonb_build_object('success', false, 'message', 'Unauthorized');
  END IF;

  SELECT is_approved, user_id INTO v_already_approved, v_user_id
  FROM public.delivery_partners
  WHERE id = p_partner_id;

  IF v_already_approved THEN
    RETURN jsonb_build_object('success', true, 'message', 'Partner already approved', 'idempotent', true);
  END IF;

  UPDATE public.delivery_partners
  SET is_approved = true, is_active = true, updated_at = now()
  WHERE id = p_partner_id;

  UPDATE public.user_roles
  SET role = 'delivery_partner'
  WHERE user_id = v_user_id;

  RETURN jsonb_build_object('success', true, 'message', 'Partner approved successfully');
END;
$$;

-- 4. Reject Delivery Request (Abuse Prevention)
CREATE OR REPLACE FUNCTION public.reject_delivery_request(
  p_order_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_partner_id UUID;
  v_user_id UUID;
  v_consecutive_rejections INTEGER;
BEGIN
  v_user_id := auth.uid();
  
  -- Get partner
  SELECT id, consecutive_rejections INTO v_partner_id, v_consecutive_rejections
  FROM public.delivery_partners
  WHERE user_id = v_user_id;

  IF v_partner_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Not a delivery partner');
  END IF;

  -- Increment rejection count
  v_consecutive_rejections := COALESCE(v_consecutive_rejections, 0) + 1;

  -- Apply penalty if limit reached (e.g., 3 rejections)
  IF v_consecutive_rejections >= 3 THEN
    UPDATE public.delivery_partners
    SET 
      consecutive_rejections = 0,
      penalty_until = now() + INTERVAL '30 minutes',
      is_online = false
    WHERE id = v_partner_id;
    
    RETURN jsonb_build_object('success', true, 'message', 'Request rejected. You have been placed on a 30-minute cooldown due to multiple rejections.', 'cooldown', true);
  ELSE
    UPDATE public.delivery_partners
    SET consecutive_rejections = v_consecutive_rejections
    WHERE id = v_partner_id;
  END IF;
  
  RETURN jsonb_build_object('success', true, 'message', 'Request rejected', 'rejections', v_consecutive_rejections);
END;
$$;

-- 5. Update claim_order (Replace existing with Rate Limit + Penalty Check + Idempotency + Inactivity Check)
CREATE OR REPLACE FUNCTION public.claim_order(_order_id UUID)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _delivery_partner_id UUID;
  _order public.orders;
  v_allowed BOOLEAN;
  v_penalty_until TIMESTAMPTZ;
  v_is_online BOOLEAN;
  v_last_location_update TIMESTAMPTZ;
BEGIN
  -- 1. Check if user is authenticated
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Rate limit: 10 claims per minute
  v_allowed := public.check_rate_limit('claim_order_' || auth.uid()::text, 10, INTERVAL '1 minute');
  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Too many claim attempts. Please slow down.';
  END IF;

  -- 2. Check if user is a delivery partner
  SELECT id, penalty_until, is_online, last_location_update 
  INTO _delivery_partner_id, v_penalty_until, v_is_online, v_last_location_update
  FROM public.delivery_partners
  WHERE user_id = auth.uid()
    AND is_approved = true
    AND is_active = true;

  IF _delivery_partner_id IS NULL THEN
    RAISE EXCEPTION 'Only active delivery partners can claim orders';
  END IF;

  -- Check if online
  IF v_is_online IS NOT TRUE THEN
     RAISE EXCEPTION 'You must be online to claim orders';
  END IF;

  -- Check inactivity (auto-offline)
  IF v_last_location_update < (now() - INTERVAL '30 minutes') THEN
     UPDATE public.delivery_partners SET is_online = false WHERE id = _delivery_partner_id;
     RAISE EXCEPTION 'Your location is stale. Please go online again.';
  END IF;

  -- Check penalty
  IF v_penalty_until IS NOT NULL AND v_penalty_until > now() THEN
    RAISE EXCEPTION 'You are on a cooldown until %', v_penalty_until;
  END IF;

  -- 3. Lock and check the order
  SELECT * INTO _order
  FROM public.orders
  WHERE id = _order_id
  FOR UPDATE;

  IF _order.id IS NULL THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF _order.status <> 'ready_for_pickup' THEN
    RAISE EXCEPTION 'Order is not ready for pickup (Status: %)', _order.status;
  END IF;

  IF _order.delivery_partner_id IS NOT NULL THEN
    -- Idempotency: if I already claimed it, return it
    IF _order.delivery_partner_id = _delivery_partner_id THEN
       RETURN _order;
    ELSE
       RAISE EXCEPTION 'Order is already assigned to a delivery partner';
    END IF;
  END IF;

  -- 4. Assign the order
  UPDATE public.orders
  SET 
    delivery_partner_id = _delivery_partner_id,
    updated_at = now()
  WHERE id = _order_id
  RETURNING * INTO _order;

  -- Reset consecutive rejections
  UPDATE public.delivery_partners
  SET consecutive_rejections = 0
  WHERE id = _delivery_partner_id;

  RETURN _order;
END;
$$;
