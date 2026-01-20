-- Create a function to handle order status notifications
CREATE OR REPLACE FUNCTION public.handle_order_status_notifications()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_customer_id UUID;
  v_restaurant_name TEXT;
  v_order_number TEXT;
  v_restaurant_owner_id UUID;
BEGIN
  -- Only proceed if status changed
  IF OLD.status = NEW.status AND OLD.delivery_partner_id IS NOT DISTINCT FROM NEW.delivery_partner_id THEN
    RETURN NEW;
  END IF;

  v_customer_id := NEW.customer_id;
  v_order_number := NEW.order_number;
  
  -- Get restaurant details
  SELECT name, owner_id INTO v_restaurant_name, v_restaurant_owner_id
  FROM public.restaurants
  WHERE id = NEW.restaurant_id;

  -- 1. Status Change Notifications
  IF OLD.status != NEW.status THEN
    
    -- REJECTED
    IF NEW.status = 'rejected' THEN
      INSERT INTO public.notifications (user_id, title, message, type, data, event_type, entity_id)
      VALUES (
        v_customer_id, 
        'Order Rejected', 
        'Your order from ' || v_restaurant_name || ' was rejected. Reason: ' || COALESCE(NEW.rejection_reason, 'Unavailable'),
        'error',
        jsonb_build_object('order_id', NEW.id, 'order_number', v_order_number, 'status', 'rejected'),
        'order_rejected',
        NEW.id
      );
      -- TODO: Trigger Email/SMS here (e.g. via pg_net or inserting to email_queue)
    
    -- CANCELLED
    ELSIF NEW.status = 'cancelled' THEN
      INSERT INTO public.notifications (user_id, title, message, type, data, event_type, entity_id)
      VALUES (
        v_customer_id, 
        'Order Cancelled', 
        'Your order #' || v_order_number || ' has been cancelled.',
        'error',
        jsonb_build_object('order_id', NEW.id, 'order_number', v_order_number, 'status', 'cancelled'),
        'order_cancelled',
        NEW.id
      );
      
      -- Notify Restaurant Owner if cancelled
      IF v_restaurant_owner_id IS NOT NULL THEN
         INSERT INTO public.notifications (user_id, title, message, type, data, event_type, entity_id)
         VALUES (
           v_restaurant_owner_id, 
           'Order Cancelled', 
           'Order #' || v_order_number || ' was cancelled.',
           'warning',
           jsonb_build_object('order_id', NEW.id, 'order_number', v_order_number, 'status', 'cancelled'),
           'order_cancelled',
           NEW.id
         );
      END IF;

    -- ACCEPTED
    ELSIF NEW.status = 'accepted' THEN
      INSERT INTO public.notifications (user_id, title, message, type, data, event_type, entity_id)
      VALUES (
        v_customer_id, 
        'Order Accepted', 
        v_restaurant_name || ' has accepted your order.',
        'success',
        jsonb_build_object('order_id', NEW.id, 'order_number', v_order_number, 'status', 'accepted'),
        'order_accepted',
        NEW.id
      );

    -- PREPARING
    ELSIF NEW.status = 'preparing' THEN
      -- Optional: might be too noisy if sent right after accepted
      NULL; 

    -- PICKED UP
    ELSIF NEW.status = 'picked_up' THEN
      INSERT INTO public.notifications (user_id, title, message, type, data, event_type, entity_id)
      VALUES (
        v_customer_id, 
        'Order Picked Up', 
        'Your order is on the way!',
        'info',
        jsonb_build_object('order_id', NEW.id, 'order_number', v_order_number, 'status', 'picked_up'),
        'order_picked_up',
        NEW.id
      );

    -- DELIVERED
    ELSIF NEW.status = 'delivered' THEN
      INSERT INTO public.notifications (user_id, title, message, type, data, event_type, entity_id)
      VALUES (
        v_customer_id, 
        'Order Delivered', 
        'Enjoy your meal from ' || v_restaurant_name || '!',
        'success',
        jsonb_build_object('order_id', NEW.id, 'order_number', v_order_number, 'status', 'delivered'),
        'order_delivered',
        NEW.id
      );
    END IF;
  END IF;

  -- 2. Delivery Partner Assignment Change
  IF OLD.delivery_partner_id IS DISTINCT FROM NEW.delivery_partner_id AND NEW.delivery_partner_id IS NOT NULL THEN
    -- Notify Customer
    INSERT INTO public.notifications (user_id, title, message, type, data, event_type, entity_id)
    VALUES (
      v_customer_id, 
      'Delivery Partner Assigned', 
      'A delivery partner has been assigned to your order.',
      'info',
      jsonb_build_object('order_id', NEW.id, 'order_number', v_order_number, 'status', NEW.status),
      'delivery_assigned',
      NEW.id
    );
  END IF;

  RETURN NEW;
END;
$$;

-- Create the trigger
DROP TRIGGER IF EXISTS on_order_status_change_notification ON public.orders;
CREATE TRIGGER on_order_status_change_notification
  AFTER UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_order_status_notifications();
