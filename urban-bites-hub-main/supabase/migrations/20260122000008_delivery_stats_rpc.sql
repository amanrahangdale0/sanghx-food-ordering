-- Delivery Stats RPC
CREATE OR REPLACE FUNCTION get_delivery_stats(p_partner_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_today_earnings NUMERIC := 0;
  v_week_earnings NUMERIC := 0;
  v_total_earnings NUMERIC := 0;
  v_today_orders INTEGER := 0;
  v_week_orders INTEGER := 0;
  v_total_orders INTEGER := 0;
BEGIN
  -- Validate user is accessing their own stats or is admin
  IF auth.uid() IN (SELECT user_id FROM public.delivery_partners WHERE id = p_partner_id) OR public.has_role(auth.uid(), 'admin') THEN
    -- Proceed
  ELSE
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Today
  SELECT COALESCE(SUM(delivery_fee), 0), COUNT(*)
  INTO v_today_earnings, v_today_orders
  FROM public.orders
  WHERE delivery_partner_id = p_partner_id
    AND status = 'delivered'
    AND placed_at >= CURRENT_DATE;

  -- Week
  SELECT COALESCE(SUM(delivery_fee), 0), COUNT(*)
  INTO v_week_earnings, v_week_orders
  FROM public.orders
  WHERE delivery_partner_id = p_partner_id
    AND status = 'delivered'
    AND placed_at >= date_trunc('week', CURRENT_DATE);

  -- Total
  SELECT COALESCE(SUM(delivery_fee), 0), COUNT(*)
  INTO v_total_earnings, v_total_orders
  FROM public.orders
  WHERE delivery_partner_id = p_partner_id
    AND status = 'delivered';

  RETURN jsonb_build_object(
    'today_earnings', v_today_earnings,
    'today_orders', v_today_orders,
    'week_earnings', v_week_earnings,
    'week_orders', v_week_orders,
    'total_earnings', v_total_earnings,
    'total_orders', v_total_orders
  );
END;
$$;
