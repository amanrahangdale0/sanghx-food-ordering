-- Admin Reject Restaurant (Idempotent + Rate Limited)
CREATE OR REPLACE FUNCTION public.admin_reject_restaurant(
  p_restaurant_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_admin_id UUID;
  v_allowed BOOLEAN;
  v_owner_id UUID;
  v_current_status BOOLEAN;
BEGIN
  v_admin_id := auth.uid();
  
  -- Rate limit
  v_allowed := public.check_rate_limit('admin_reject_' || v_admin_id::text, 10, INTERVAL '1 minute');
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('success', false, 'message', 'Too many reject requests. Please slow down.');
  END IF;

  -- Check admin permission
  IF NOT EXISTS (SELECT 1 FROM public.admin_whitelist WHERE email = (SELECT email FROM auth.users WHERE id = v_admin_id) AND is_active = true) THEN
     RETURN jsonb_build_object('success', false, 'message', 'Unauthorized: Admin access required');
  END IF;

  -- Get restaurant details
  SELECT is_approved, owner_id INTO v_current_status, v_owner_id
  FROM public.restaurants
  WHERE id = p_restaurant_id;

  -- Idempotency check: if already not approved, we can still proceed to ensure role is pending, 
  -- but maybe we don't need to log it if nothing changed? 
  -- However, rejection might be "re-rejecting" to update reason or ensure state. 
  -- Let's just proceed but return a specific message if it was already false.

  -- Update restaurant
  UPDATE public.restaurants
  SET is_approved = false, is_active = false, updated_at = now()
  WHERE id = p_restaurant_id;

  -- Update owner role back to pending
  UPDATE public.user_roles
  SET role = 'restaurant_pending'
  WHERE user_id = v_owner_id;
  
  -- Log action is handled by the caller (Edge Function) or we can do it here?
  -- The Edge Function logs to admin_actions. We can duplicate or rely on EF.
  -- Let's rely on EF for the comprehensive log (with reason), but we could log a simple db event if needed.
  
  RETURN jsonb_build_object('success', true, 'message', 'Restaurant rejected successfully');
END;
$$;

-- Admin Reject Partner (Idempotent + Rate Limited)
CREATE OR REPLACE FUNCTION public.admin_reject_partner(
  p_partner_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_admin_id UUID;
  v_allowed BOOLEAN;
  v_user_id UUID;
BEGIN
  v_admin_id := auth.uid();
  
  -- Rate limit
  v_allowed := public.check_rate_limit('admin_reject_' || v_admin_id::text, 10, INTERVAL '1 minute');
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('success', false, 'message', 'Too many reject requests. Please slow down.');
  END IF;

  -- Check admin permission
  IF NOT EXISTS (SELECT 1 FROM public.admin_whitelist WHERE email = (SELECT email FROM auth.users WHERE id = v_admin_id) AND is_active = true) THEN
     RETURN jsonb_build_object('success', false, 'message', 'Unauthorized: Admin access required');
  END IF;

  SELECT user_id INTO v_user_id
  FROM public.delivery_partners
  WHERE id = p_partner_id;

  -- Update partner
  UPDATE public.delivery_partners
  SET is_approved = false, is_active = false, updated_at = now()
  WHERE id = p_partner_id;

  -- Update role
  UPDATE public.user_roles
  SET role = 'delivery_pending'
  WHERE user_id = v_user_id;

  RETURN jsonb_build_object('success', true, 'message', 'Partner rejected successfully');
END;
$$;
