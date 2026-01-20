-- THIS MIGRATION WAS MOVED
-- See reorganized migrations in supabase/migrations/0001..0006
-- Admin whitelist safety: prevent disabling the last active admin email
CREATE OR REPLACE FUNCTION public.prevent_disabling_last_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  remaining_active INTEGER;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.is_active = true AND NEW.is_active = false THEN
    SELECT COUNT(*)
    INTO remaining_active
    FROM public.admin_whitelist
    WHERE is_active = true
      AND email <> OLD.email;

    IF remaining_active = 0 THEN
      RAISE EXCEPTION 'Cannot disable the last active admin email';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_last_admin_disable ON public.admin_whitelist;
CREATE TRIGGER prevent_last_admin_disable
BEFORE UPDATE ON public.admin_whitelist
FOR EACH ROW
EXECUTE FUNCTION public.prevent_disabling_last_admin();

-- Log admin whitelist changes into admin_actions
CREATE OR REPLACE FUNCTION public.log_admin_whitelist_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  current_admin_id UUID;
  action_text TEXT;
  change_details JSONB;
BEGIN
  current_admin_id := auth.uid();

  IF current_admin_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    action_text := 'admin_whitelist_insert';
    change_details := jsonb_build_object(
      'op', 'insert',
      'email', NEW.email,
      'is_active', NEW.is_active
    );
  ELSIF TG_OP = 'UPDATE' THEN
    action_text := 'admin_whitelist_update';
    change_details := jsonb_build_object(
      'op', 'update',
      'email', NEW.email,
      'is_active_old', OLD.is_active,
      'is_active_new', NEW.is_active
    );
  ELSIF TG_OP = 'DELETE' THEN
    action_text := 'admin_whitelist_delete';
    change_details := jsonb_build_object(
      'op', 'delete',
      'email', OLD.email,
      'is_active', OLD.is_active
    );
  END IF;

  BEGIN
    INSERT INTO public.admin_actions (admin_id, action_type, target_type, target_id, details)
    VALUES (
      current_admin_id,
      action_text,
      'admin_whitelist',
      gen_random_uuid(),
      change_details
    );
  EXCEPTION
    WHEN OTHERS THEN
      RAISE NOTICE 'Failed to log admin whitelist change: %', SQLERRM;
  END;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS log_admin_whitelist_change_trigger ON public.admin_whitelist;
CREATE TRIGGER log_admin_whitelist_change_trigger
AFTER INSERT OR UPDATE OR DELETE ON public.admin_whitelist
FOR EACH ROW
EXECUTE FUNCTION public.log_admin_whitelist_change();

-- Metrics hardening: log delivery and rejection events from orders into metrics_events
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
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS log_order_metrics_trigger ON public.orders;
CREATE TRIGGER log_order_metrics_trigger
AFTER UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.log_order_metrics();

-- Helpful indexes for metrics_events
CREATE INDEX IF NOT EXISTS idx_metrics_events_event_type_created_at
  ON public.metrics_events (event_type, created_at DESC);

