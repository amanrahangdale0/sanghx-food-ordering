-- Add severity to system_errors
ALTER TABLE public.system_errors ADD COLUMN IF NOT EXISTS severity TEXT DEFAULT 'error';

-- Update log_order_metrics to include cancelled
CREATE OR REPLACE FUNCTION public.log_order_metrics()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  delivery_minutes NUMERIC;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'delivered' AND NEW.delivered_at IS NOT NULL AND NEW.placed_at IS NOT NULL THEN
      delivery_minutes :=
        EXTRACT(EPOCH FROM (NEW.delivered_at - NEW.placed_at)) / 60.0;
      BEGIN
        INSERT INTO public.metrics_events (event_type, user_id, order_id, value_numeric, metadata)
        VALUES (
          'order_delivered',
          NEW.customer_id,
          NEW.id,
          delivery_minutes,
          jsonb_build_object(
            'restaurant_id', NEW.restaurant_id,
            'city_id', NEW.city_id
          )
        );
      EXCEPTION
        WHEN OTHERS THEN
          RAISE NOTICE 'Failed to log order_delivered metric: %', SQLERRM;
      END;
    ELSIF NEW.status = 'rejected' THEN
      BEGIN
        INSERT INTO public.metrics_events (event_type, user_id, order_id, value_numeric, metadata)
        VALUES (
          'order_rejected',
          NEW.customer_id,
          NEW.id,
          1,
          jsonb_build_object(
            'restaurant_id', NEW.restaurant_id,
            'city_id', NEW.city_id
          )
        );
      EXCEPTION
        WHEN OTHERS THEN
          RAISE NOTICE 'Failed to log order_rejected metric: %', SQLERRM;
      END;
    ELSIF NEW.status = 'cancelled' THEN
      BEGIN
        INSERT INTO public.metrics_events (event_type, user_id, order_id, value_numeric, metadata)
        VALUES (
          'order_cancelled',
          NEW.customer_id,
          NEW.id,
          1,
          jsonb_build_object(
            'restaurant_id', NEW.restaurant_id,
            'city_id', NEW.city_id
          )
        );
      EXCEPTION
        WHEN OTHERS THEN
          RAISE NOTICE 'Failed to log order_cancelled metric: %', SQLERRM;
      END;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Create RPC for admin stats
CREATE OR REPLACE FUNCTION get_admin_stats()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_orders_today INTEGER;
  v_orders_week INTEGER;
  v_revenue_today NUMERIC;
  v_revenue_week NUMERIC;
  v_avg_delivery_time NUMERIC;
  v_cancellation_rate NUMERIC;
  v_error_count_today INTEGER;
  v_total_orders_week INTEGER;
  v_cancelled_orders_week INTEGER;
  v_daily_stats JSONB;
BEGIN
  -- Disable RLS to allow admin to see all data
  PERFORM set_config('row_security','off',true);
  -- Orders & Revenue today
  SELECT 
    COUNT(*),
    COALESCE(SUM(total_amount), 0)
  INTO v_orders_today, v_revenue_today
  FROM public.orders
  WHERE placed_at >= CURRENT_DATE AND status != 'cancelled' AND status != 'rejected';

  -- Orders & Revenue week
  SELECT 
    COUNT(*),
    COALESCE(SUM(total_amount), 0)
  INTO v_orders_week, v_revenue_week
  FROM public.orders
  WHERE placed_at >= (CURRENT_DATE - INTERVAL '7 days') AND status != 'cancelled' AND status != 'rejected';

  -- Daily stats for the last 7 days (for charts)
  SELECT jsonb_agg(daily)
  INTO v_daily_stats
  FROM (
    SELECT 
      to_char(date_trunc('day', d)::date, 'YYYY-MM-DD') as date,
      COUNT(o.id) as orders,
      COALESCE(SUM(o.total_amount), 0) as revenue
    FROM generate_series(
      CURRENT_DATE - INTERVAL '6 days', 
      CURRENT_DATE, 
      '1 day'::interval
    ) d
    LEFT JOIN public.orders o ON date_trunc('day', o.placed_at) = date_trunc('day', d) 
      AND o.status != 'cancelled' 
      AND o.status != 'rejected'
    GROUP BY 1
    ORDER BY 1
  ) daily;

  -- Avg delivery time (last 7 days)
  SELECT COALESCE(AVG(value_numeric), 0) INTO v_avg_delivery_time
  FROM public.metrics_events
  WHERE event_type = 'order_delivered'
    AND created_at >= (CURRENT_DATE - INTERVAL '7 days');

  -- Cancellation rate (last 7 days)
  SELECT COUNT(*) INTO v_total_orders_week
  FROM public.orders
  WHERE placed_at >= (CURRENT_DATE - INTERVAL '7 days');

  SELECT COUNT(*) INTO v_cancelled_orders_week
  FROM public.orders
  WHERE status IN ('cancelled', 'rejected')
    AND placed_at >= (CURRENT_DATE - INTERVAL '7 days');
  
  IF v_total_orders_week > 0 THEN
    v_cancellation_rate := (v_cancelled_orders_week::NUMERIC / v_total_orders_week::NUMERIC) * 100;
  ELSE
    v_cancellation_rate := 0;
  END IF;

  -- Error count today
  SELECT COUNT(*) INTO v_error_count_today
  FROM public.system_errors
  WHERE created_at >= CURRENT_DATE;

  RETURN jsonb_build_object(
    'orders_today', v_orders_today,
    'orders_week', v_orders_week,
    'revenue_today', v_revenue_today,
    'revenue_week', v_revenue_week,
    'daily_stats', v_daily_stats,
    'avg_delivery_time', ROUND(v_avg_delivery_time, 1),
    'cancellation_rate', ROUND(v_cancellation_rate, 1),
    'error_count_today', v_error_count_today
  );
END;
$$;
