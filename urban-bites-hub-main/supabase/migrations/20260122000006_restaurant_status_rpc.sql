-- Migration: Restaurant Status RPC with Rate Limiting

CREATE OR REPLACE FUNCTION public.update_restaurant_status(
  p_restaurant_id UUID,
  p_is_open BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_owner_id UUID;
  v_allowed BOOLEAN;
BEGIN
  -- Rate limit: 10 per minute
  v_allowed := public.check_rate_limit('restaurant_status_' || auth.uid()::text, 10, INTERVAL '1 minute');
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('success', false, 'message', 'Too many status updates. Please slow down.');
  END IF;

  -- Verify ownership
  SELECT owner_id INTO v_owner_id
  FROM public.restaurants
  WHERE id = p_restaurant_id;

  IF v_owner_id <> auth.uid() AND NOT public.has_role(auth.uid(), 'admin') THEN
    RETURN jsonb_build_object('success', false, 'message', 'Unauthorized');
  END IF;

  UPDATE public.restaurants
  SET is_open = p_is_open, updated_at = now()
  WHERE id = p_restaurant_id;

  RETURN jsonb_build_object('success', true, 'message', 'Restaurant status updated');
END;
$$;
