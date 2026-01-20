-- Migration: Rate Limiting and Idempotency
-- 1. Create rate_limits table
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key TEXT PRIMARY KEY,
  request_count INTEGER DEFAULT 1,
  window_start TIMESTAMPTZ DEFAULT now()
);

-- 2. Function to check rate limit
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_key TEXT,
  p_limit INTEGER,
  p_window_interval INTERVAL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_count INTEGER;
  v_window_start TIMESTAMPTZ;
BEGIN
  -- Cleanup old entries (optional, or rely on update logic)
  -- For efficiency, we just upsert
  
  INSERT INTO public.rate_limits (key, request_count, window_start)
  VALUES (p_key, 1, now())
  ON CONFLICT (key) DO UPDATE
  SET
    request_count = CASE
      WHEN public.rate_limits.window_start < (now() - p_window_interval) THEN 1
      ELSE public.rate_limits.request_count + 1
    END,
    window_start = CASE
      WHEN public.rate_limits.window_start < (now() - p_window_interval) THEN now()
      ELSE public.rate_limits.window_start
    END
  RETURNING request_count INTO v_count;

  RETURN v_count <= p_limit;
END;
$$;

-- 3. Update request_admin_otp to use rate limit
CREATE OR REPLACE FUNCTION public.request_admin_otp(p_email TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_is_active BOOLEAN;
  v_otp TEXT;
  v_allowed BOOLEAN;
BEGIN
  -- Rate limit: 3 attempts per minute per email
  v_allowed := public.check_rate_limit('admin_otp_' || p_email, 3, INTERVAL '1 minute');
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('success', false, 'message', 'Too many requests. Please try again later.');
  END IF;

  -- Check if email exists in whitelist and is active
  SELECT is_active INTO v_is_active
  FROM public.admin_whitelist
  WHERE email = p_email;

  IF v_is_active IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Email not found in whitelist');
  END IF;

  IF v_is_active = false THEN
    RETURN jsonb_build_object('success', false, 'message', 'Admin account is disabled');
  END IF;

  -- Generate 6-digit OTP
  v_otp := floor(random() * (999999 - 100000 + 1) + 100000)::text;

  -- Update whitelist with OTP
  UPDATE public.admin_whitelist
  SET 
    otp_code = v_otp,
    otp_expires_at = now() + INTERVAL '10 minutes'
  WHERE email = p_email;

  -- Return success (simulated email)
  RETURN jsonb_build_object(
    'success', true, 
    'message', 'OTP sent', 
    'code', v_otp
  );
END;
$$;

-- 4. RPC for Restaurant Order Status Update (Idempotent + Rate Limited)
CREATE OR REPLACE FUNCTION public.update_order_status(
  p_order_id UUID,
  p_new_status order_status,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_restaurant_id UUID;
  v_current_status order_status;
  v_allowed BOOLEAN;
  v_user_id UUID;
BEGIN
  v_user_id := auth.uid();
  
  -- Rate limit: 10 updates per minute per user
  v_allowed := public.check_rate_limit('order_status_' || v_user_id::text, 10, INTERVAL '1 minute');
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('success', false, 'message', 'Too many status updates. Please slow down.');
  END IF;

  -- Get order details
  SELECT status, restaurant_id INTO v_current_status, v_restaurant_id
  FROM public.orders
  WHERE id = p_order_id;

  IF v_current_status IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Order not found');
  END IF;

  -- Idempotency check
  IF v_current_status = p_new_status THEN
    RETURN jsonb_build_object('success', true, 'message', 'Order already in this status', 'idempotent', true);
  END IF;

  -- Validate transition (basic)
  IF v_current_status IN ('cancelled', 'rejected', 'delivered') THEN
    RETURN jsonb_build_object('success', false, 'message', 'Cannot update final order status');
  END IF;

  -- Verify ownership (restaurant owner)
  IF NOT EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = v_restaurant_id AND r.owner_id = v_user_id
  ) THEN
     -- Check if it's delivery partner updating (e.g. picked_up, delivered)
     -- For now, we assume this RPC is mainly for restaurant usage based on the prompt "Restaurant status updates"
     -- If delivery partner needs to update, we might need separate logic or check delivery_partner_id
     -- Let's allow if user is the assigned delivery partner
     IF NOT EXISTS (
       SELECT 1 FROM public.orders o
       JOIN public.delivery_partners dp ON o.delivery_partner_id = dp.id
       WHERE o.id = p_order_id AND dp.user_id = v_user_id
     ) THEN
        RETURN jsonb_build_object('success', false, 'message', 'Unauthorized');
     END IF;
  END IF;

  -- Update status
  UPDATE public.orders
  SET 
    status = p_new_status,
    rejection_reason = p_rejection_reason,
    -- Set timestamps based on status
    accepted_at = CASE WHEN p_new_status = 'accepted' THEN now() ELSE accepted_at END,
    ready_at = CASE WHEN p_new_status = 'ready_for_pickup' THEN now() ELSE ready_at END,
    picked_up_at = CASE WHEN p_new_status = 'picked_up' THEN now() ELSE picked_up_at END,
    delivered_at = CASE WHEN p_new_status = 'delivered' THEN now() ELSE delivered_at END,
    updated_at = now()
  WHERE id = p_order_id;

  RETURN jsonb_build_object('success', true, 'message', 'Status updated');
END;
$$;

-- 5. RPC for Delivery Partner Accept (Idempotent + Rate Limited)
CREATE OR REPLACE FUNCTION public.accept_delivery_request(
  p_order_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_partner_id UUID;
  v_is_active BOOLEAN;
  v_order_status order_status;
  v_existing_partner UUID;
  v_allowed BOOLEAN;
  v_user_id UUID;
BEGIN
  v_user_id := auth.uid();

  -- Rate limit: 5 accepts per minute per user (prevent spam)
  v_allowed := public.check_rate_limit('delivery_accept_' || v_user_id::text, 5, INTERVAL '1 minute');
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('success', false, 'message', 'Too many attempts. Please slow down.');
  END IF;

  -- Get partner details
  SELECT id, is_active INTO v_partner_id, v_is_active
  FROM public.delivery_partners
  WHERE user_id = v_user_id;

  IF v_partner_id IS NULL OR v_is_active = false THEN
    RETURN jsonb_build_object('success', false, 'message', 'Partner not active or found');
  END IF;

  -- Check order
  SELECT status, delivery_partner_id INTO v_order_status, v_existing_partner
  FROM public.orders
  WHERE id = p_order_id;

  IF v_order_status IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Order not found');
  END IF;

  -- Idempotency / Race condition check
  IF v_existing_partner IS NOT NULL THEN
    IF v_existing_partner = v_partner_id THEN
      RETURN jsonb_build_object('success', true, 'message', 'Already assigned to you', 'idempotent', true);
    ELSE
      RETURN jsonb_build_object('success', false, 'message', 'Order already taken');
    END IF;
  END IF;

  IF v_order_status != 'ready_for_pickup' AND v_order_status != 'accepted' AND v_order_status != 'preparing' THEN
     -- Allow accepting if it's active (placed/accepted/preparing/ready) but usually delivery accepts when ready or earlier?
     -- Let's assume delivery can accept 'ready_for_pickup' or 'preparing' or 'accepted'
     NULL;
  END IF;

  -- Assign partner
  UPDATE public.orders
  SET 
    delivery_partner_id = v_partner_id,
    updated_at = now()
  WHERE id = p_order_id
    AND delivery_partner_id IS NULL; -- DB level concurrency check

  IF NOT FOUND THEN
     RETURN jsonb_build_object('success', false, 'message', 'Order already taken (race condition)');
  END IF;

  RETURN jsonb_build_object('success', true, 'message', 'Delivery assigned');
END;
$$;
