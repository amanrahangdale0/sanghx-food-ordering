-- Function to allow delivery partners to claim an available order
CREATE OR REPLACE FUNCTION public.claim_order(_order_id UUID)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _delivery_partner_id UUID;
  _order public.orders;
BEGIN
  -- 1. Check if user is authenticated
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- 2. Check if user is a delivery partner
  SELECT id INTO _delivery_partner_id
  FROM public.delivery_partners
  WHERE user_id = auth.uid()
    AND is_approved = true
    AND is_active = true;

  IF _delivery_partner_id IS NULL THEN
    RAISE EXCEPTION 'Only active delivery partners can claim orders';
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
    RAISE EXCEPTION 'Order is already assigned to a delivery partner';
  END IF;

  -- 4. Assign the order
  UPDATE public.orders
  SET 
    delivery_partner_id = _delivery_partner_id,
    updated_at = now()
  WHERE id = _order_id
  RETURNING * INTO _order;

  RETURN _order;
END;
$$;
