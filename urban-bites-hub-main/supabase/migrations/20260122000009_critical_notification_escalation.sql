-- Migration: Critical Notification Escalation
-- Creates a queue for critical notifications (Email/SMS) and updates the trigger function.

-- 1. Create Notification Queue Table
CREATE TABLE IF NOT EXISTS public.notification_queue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'whatsapp')),
    recipient TEXT NOT NULL,
    subject TEXT,
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
    retry_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at TIMESTAMPTZ
);

-- Index for fast polling
CREATE INDEX IF NOT EXISTS idx_notification_queue_status ON public.notification_queue(status) WHERE status = 'pending';

-- 2. Update Notification Trigger to Enqueue Critical Messages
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
  v_customer_email TEXT;
  v_customer_phone TEXT;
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

  -- Get Customer Contact Details (from profiles)
  SELECT email, phone INTO v_customer_email, v_customer_phone
  FROM public.profiles
  WHERE user_id = v_customer_id;

  -- 1. Status Change Notifications
  IF OLD.status != NEW.status THEN
    
    -- REJECTED (CRITICAL)
    IF NEW.status = 'rejected' THEN
      -- In-App Notification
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
      
      -- Enqueue Email
      IF v_customer_email IS NOT NULL THEN
        INSERT INTO public.notification_queue (user_id, channel, recipient, subject, body)
        VALUES (
          v_customer_id,
          'email',
          v_customer_email,
          'Urgent: Order Rejected',
          'Your order #' || v_order_number || ' from ' || v_restaurant_name || ' was rejected. Reason: ' || COALESCE(NEW.rejection_reason, 'Unavailable') || '. Any payment made will be refunded.'
        );
      END IF;

    -- CANCELLED (CRITICAL)
    ELSIF NEW.status = 'cancelled' THEN
      -- In-App Notification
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
      
      -- Enqueue Email
      IF v_customer_email IS NOT NULL THEN
        INSERT INTO public.notification_queue (user_id, channel, recipient, subject, body)
        VALUES (
          v_customer_id,
          'email',
          v_customer_email,
          'Order Cancelled',
          'Your order #' || v_order_number || ' has been cancelled. Please check the app for details.'
        );
      END IF;
      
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
