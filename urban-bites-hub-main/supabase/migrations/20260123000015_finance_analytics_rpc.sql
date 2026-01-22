-- Function to get finance stats
CREATE OR REPLACE FUNCTION get_finance_stats()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_stats JSONB;
BEGIN
  -- Disable RLS
  PERFORM set_config('row_security','off',true);
  
  SELECT jsonb_agg(
    jsonb_build_object(
      'restaurant_id', r.id,
      'restaurant_name', r.name,
      'total_orders', COUNT(o.id),
      'total_revenue', COALESCE(SUM(o.total_amount), 0),
      'commission', COALESCE(SUM(o.total_amount), 0) * 0.15, -- 15% commission
      'payout', COALESCE(SUM(o.total_amount), 0) * 0.85
    )
  )
  INTO v_stats
  FROM restaurants r
  LEFT JOIN orders o ON r.id = o.restaurant_id AND o.status = 'delivered'
  GROUP BY r.id, r.name;
  
  RETURN COALESCE(v_stats, '[]'::jsonb);
END;
$$;

-- Function to get analytics stats (orders by hour and restaurant share)
CREATE OR REPLACE FUNCTION get_analytics_stats()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_result JSONB;
BEGIN
  -- Disable RLS
  PERFORM set_config('row_security','off',true);
  
  SELECT jsonb_build_object(
    'orders_by_hour', (
      SELECT jsonb_agg(
        jsonb_build_object(
          'hour', EXTRACT(HOUR FROM placed_at),
          'count', COUNT(*)
        )
      )
      FROM orders
      WHERE status != 'cancelled' AND placed_at IS NOT NULL
      GROUP BY EXTRACT(HOUR FROM placed_at)
      ORDER BY EXTRACT(HOUR FROM placed_at)
    ),
    'restaurant_share', (
      SELECT jsonb_agg(
        jsonb_build_object(
          'name', r.name,
          'value', COUNT(o.id)
        )
      )
      FROM restaurants r
      JOIN orders o ON r.id = o.restaurant_id
      WHERE o.status != 'cancelled'
      GROUP BY r.name
    )
  )
  INTO v_result;
  
  RETURN v_result;
END;
$$;
