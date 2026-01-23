import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const DELIVERY_FEE = 40; // Fixed delivery fee - should match frontend

interface OrderItem {
  menuItemId: string;
  quantity: number;
  notes?: string;
}

interface CreateOrderRequest {
  restaurantId: string;
  items: OrderItem[];
  addressId: string;
  idempotencyKey: string;
  customerNotes?: string;
}

type SupabaseLikeClient = {
  from(table: string): {
    insert(values: unknown): Promise<unknown>;
  };
};

interface OrderNotificationInsert {
  user_id: string;
  event_type: string;
  entity_id: string;
  title: string;
  message: string;
  type: string;
  data: Record<string, unknown>;
}

async function logSystemError(
  client: SupabaseLikeClient,
  params: {
    source: string;
    code: string;
    message: string;
    userId?: string;
    orderId?: string;
    context?: Record<string, unknown>;
  },
) {
  try {
    await client.from('system_errors').insert({
      source: params.source,
      user_id: params.userId ?? null,
      order_id: params.orderId ?? null,
      error_code: params.code,
      error_message: params.message,
      context: params.context ?? null,
    });
  } catch (error) {
    console.error('Failed to log system error:', error);
  }
}

async function logMetricEvent(
  client: SupabaseLikeClient,
  params: {
    eventType: string;
    userId?: string;
    orderId?: string;
    valueNumeric?: number;
    metadata?: Record<string, unknown>;
  },
) {
  try {
    await client.from('metrics_events').insert({
      event_type: params.eventType,
      user_id: params.userId ?? null,
      order_id: params.orderId ?? null,
      value_numeric: params.valueNumeric ?? null,
      metadata: params.metadata ?? null,
    });
  } catch (error) {
    console.error('Failed to log metric event:', error);
  }
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Get the authorization header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      const code = 'MISSING_AUTH_HEADER';
      const message = 'Missing authorization header';
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Create Supabase clients
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

    // User client to get current user
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } }
    });

    // Get the current user
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      console.error('Auth error:', userError);
      await logSystemError(serviceClient, {
        source: 'edge:create-order',
        code: 'UNAUTHORIZED',
        message: 'Failed to authenticate user',
        context: {
          reason: userError?.message ?? null,
        },
      });
      return new Response(
        JSON.stringify({
          code: 'UNAUTHORIZED',
          message: 'Unauthorized',
          retryable: false,
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Enforce that only customer accounts can place orders
    const { data: userRole, error: roleError } = await serviceClient.rpc('get_user_role', {
      _user_id: user.id
    });

    if (roleError || !userRole || userRole !== 'customer') {
      console.error('Role check failed or non-customer attempting to create order:', roleError, userRole);
      await logSystemError(serviceClient, {
        source: 'edge:create-order',
        userId: user.id,
        code: 'FORBIDDEN_ROLE',
        message: 'Only customer accounts can place orders',
        context: {
          roleError: roleError?.message ?? null,
          userRole,
        },
      });
      return new Response(
        JSON.stringify({
          code: 'FORBIDDEN_ROLE',
          message: 'Only customer accounts can place orders',
          retryable: false,
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Parse request body
    const body: CreateOrderRequest = await req.json();
    const { restaurantId, items, addressId, customerNotes, idempotencyKey } = body;

    // Validate input
    if (!restaurantId || !items || !Array.isArray(items) || items.length === 0 || !addressId || !idempotencyKey) {
      const code = 'VALIDATION_ERROR';
      const message = 'Missing required fields: restaurantId, items, addressId, idempotencyKey';
      return new Response(
        JSON.stringify({
          code,
          message,
          retryable: false,
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate item structure
    for (const item of items) {
      if (!item.menuItemId || typeof item.quantity !== 'number' || item.quantity < 1) {
        const code = 'VALIDATION_ERROR';
        const message = 'Each item must have menuItemId and quantity >= 1';
        return new Response(
          JSON.stringify({
            code,
            message,
            retryable: false,
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    console.log(`Processing order for user ${user.id} from restaurant ${restaurantId}`);

    const dailyOrderLimitEnv = Deno.env.get('DAILY_ORDER_LIMIT_PER_USER');
    const dailyOrderLimit = dailyOrderLimitEnv ? Number(dailyOrderLimitEnv) : 5;

    // 1. Rate limiting: max active orders per customer
    const { count: activeOrdersCount, error: activeOrdersError } = await serviceClient
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('customer_id', user.id)
      .in('status', ['placed', 'accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'on_the_way']);

    if (activeOrdersError) {
      console.error('Active orders count error:', activeOrdersError);
    } else if ((activeOrdersCount || 0) >= 3) {
      const code = 'ORDER_LIMIT_EXCEEDED';
      const message = 'You already have active orders in progress';
      return new Response(
        JSON.stringify({
          code,
          message,
          retryable: false,
        }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 1b. Rate limiting: minimum delay between order attempts
    const { data: lastOrder, error: lastOrderError } = await serviceClient
      .from('orders')
      .select('created_at, status')
      .eq('customer_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!lastOrderError && lastOrder) {
      const lastCreatedAt = new Date(lastOrder.created_at);
      const secondsSinceLast = (Date.now() - lastCreatedAt.getTime()) / 1000;
      if (secondsSinceLast < 30) {
        const code = 'ORDER_TOO_FREQUENT';
        const message = 'Please wait a few seconds before placing another order';
        return new Response(
          JSON.stringify({
            code,
            message,
            retryable: true,
          }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 1c. Daily order limit per customer
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const { count: ordersTodayCount, error: ordersTodayError } = await serviceClient
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('customer_id', user.id)
      .gte('created_at', startOfToday.toISOString());

    if (ordersTodayError) {
      console.error('Daily orders count error:', ordersTodayError);
    } else if ((ordersTodayCount || 0) >= dailyOrderLimit) {
      const code = 'DAILY_ORDER_LIMIT_EXCEEDED';
      const message = 'You have reached the daily order limit for today';
      return new Response(
        JSON.stringify({
          code,
          message,
          retryable: false,
        }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 2. Verify restaurant exists and is approved
    const { data: restaurant, error: restaurantError } = await serviceClient
      .from('restaurants')
      .select('id, owner_id, name, is_approved, is_active, is_open, min_order_amount, city_id')
      .eq('id', restaurantId)
      .single();
    if (restaurantError || !restaurant) {
      console.error('Restaurant not found:', restaurantError);
      const code = 'RESTAURANT_NOT_FOUND';
      const message = 'Restaurant not found';
      await logSystemError(serviceClient, {
        source: 'edge:create-order',
        userId: user.id,
        code,
        message,
        context: {
          restaurantId,
          error: restaurantError?.message ?? null,
        },
      });
      return new Response(
        JSON.stringify({
          code,
          message,
          retryable: false,
        }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!restaurant.is_approved || !restaurant.is_active) {
      const code = 'RESTAURANT_INACTIVE';
      const message = 'Restaurant is not available';
      return new Response(
        JSON.stringify({
          code,
          message,
          retryable: false,
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!restaurant.is_open) {
      const code = 'RESTAURANT_CLOSED';
      const message = 'Restaurant is currently closed';
      return new Response(
        JSON.stringify({
          code,
          message,
          retryable: false,
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 3. Get the customer's address
    const { data: address, error: addressError } = await serviceClient
      .from('customer_addresses')
      .select('*')
      .eq('id', addressId)
      .eq('user_id', user.id)
      .single();
    if (addressError || !address) {
      console.error('Address not found:', addressError);
      const code = 'ADDRESS_NOT_FOUND';
      const message = 'Delivery address not found';
      await logSystemError(serviceClient, {
        source: 'edge:create-order',
        userId: user.id,
        code,
        message,
        context: {
          addressId,
          error: addressError?.message ?? null,
        },
      });
      return new Response(
        JSON.stringify({
          code,
          message,
          retryable: false,
        }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 4. Get user profile for phone number
    const { data: profile, error: profileError } = await serviceClient
      .from('profiles')
      .select('phone, full_name')
      .eq('user_id', user.id)
      .single();
    if (profileError || !profile || !profile.phone) {
      console.error('Profile not found:', profileError);
      const code = 'PROFILE_INCOMPLETE';
      const message = 'Customer profile incomplete. Please update your phone number.';
      await logSystemError(serviceClient, {
        source: 'edge:create-order',
        userId: user.id,
        code,
        message,
        context: {
          error: profileError?.message ?? null,
        },
      });
      return new Response(
        JSON.stringify({
          code,
          message,
          retryable: false,
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 5. Fetch actual menu item prices from database (SERVER-SIDE PRICE VALIDATION)
    const menuItemIds = items.map(item => item.menuItemId);
    
    const { data: menuItems, error: menuError } = await serviceClient
      .from('menu_items')
      .select('id, name, price, is_available, restaurant_id, is_veg')
      .in('id', menuItemIds)
      .eq('restaurant_id', restaurantId);
    if (menuError) {
      console.error('Menu items fetch error:', menuError);
      const code = 'MENU_FETCH_FAILED';
      const message = 'Failed to fetch menu items';
      await logSystemError(serviceClient, {
        source: 'edge:create-order',
        userId: user.id,
        code,
        message,
        context: {
          restaurantId,
          error: menuError.message ?? null,
        },
      });
      return new Response(
        JSON.stringify({
          code,
          message,
          retryable: true,
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const menuItemMap = new Map(menuItems?.map(item => [item.id, item]) || []);
    
    for (const item of items) {
      const menuItem = menuItemMap.get(item.menuItemId);
      if (!menuItem) {
        const code = 'MENU_ITEM_NOT_FOUND';
        const message = `Menu item not found: ${item.menuItemId}`;
        return new Response(
          JSON.stringify({
            code,
            message,
            retryable: false,
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      if (!menuItem.is_available) {
        const code = 'MENU_ITEM_UNAVAILABLE';
        const message = `Item "${menuItem.name}" is currently unavailable`;
        return new Response(
          JSON.stringify({
            code,
            message,
            retryable: false,
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    let subtotal = 0;
    const validatedOrderItems: Array<{
      menu_item_id: string;
      name: string;
      price: number;
      quantity: number;
      notes: string | null;
    }> = [];

    for (const item of items) {
      const menuItem = menuItemMap.get(item.menuItemId)!;
      const itemTotal = Number(menuItem.price) * item.quantity;
      subtotal += itemTotal;

      validatedOrderItems.push({
        menu_item_id: menuItem.id,
        name: menuItem.name,
        price: Number(menuItem.price),
        quantity: item.quantity,
        notes: item.notes || null
      });
    }

    // Calculate delivery fee and total
    const deliveryFee = DELIVERY_FEE;
    const totalAmount = subtotal + deliveryFee;

    console.log(`Order calculated - Subtotal: ${subtotal}, Delivery: ${deliveryFee}, Total: ${totalAmount}`);

    // Harden server-side validation: Check against expected total if provided
    if (expectedTotal !== undefined) {
      // Allow for small floating point differences (e.g., 0.1)
      if (Math.abs(totalAmount - expectedTotal) > 1.0) {
        const code = 'PRICE_MISMATCH';
        const message = `Order total mismatch. Expected: ${expectedTotal}, Calculated: ${totalAmount}. Prices may have changed.`;
        return new Response(
          JSON.stringify({
            code,
            message,
            retryable: false,
          }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 7. Check minimum order amount
    if (restaurant.min_order_amount && subtotal < Number(restaurant.min_order_amount)) {
      const code = 'MIN_ORDER_AMOUNT_NOT_MET';
      const message = `Minimum order amount is ₹${restaurant.min_order_amount}. Current subtotal: ₹${subtotal.toFixed(2)}`;
      return new Response(
        JSON.stringify({ 
          code,
          message,
          retryable: false,
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 8. Create the order and items in a single transaction via RPC (idempotent)
    const { data: createdOrder, error: createOrderError } = await serviceClient.rpc('create_order_with_items', {
      _customer_id: user.id,
      _restaurant_id: restaurantId,
      _delivery_address: address.address_line,
      _delivery_landmark: address.landmark,
      _delivery_latitude: address.latitude,
      _delivery_longitude: address.longitude,
      _customer_phone: profile.phone,
      _customer_notes: customerNotes || null,
      _subtotal: subtotal,
      _delivery_fee: deliveryFee,
      _total_amount: totalAmount,
      _idempotency_key: idempotencyKey,
      _items: validatedOrderItems.map(item => ({
        menu_item_id: item.menu_item_id,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        notes: item.notes,
      })),
    });

    if (createOrderError) {
      console.error('Order creation RPC error:', createOrderError);
      const code = 'ORDER_CREATION_FAILED';
      const message = 'Failed to create order';
      await logSystemError(serviceClient, {
        source: 'edge:create-order',
        userId: user.id,
        orderId: createdOrder?.id,
        code,
        message,
        context: {
          error: createOrderError.message ?? null,
        },
      });
      return new Response(
        JSON.stringify({
          code,
          message,
          retryable: true,
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Order created: ${createdOrder.id} (${createdOrder.order_number})`);

    logMetricEvent(serviceClient, {
      eventType: 'order_created',
      userId: user.id,
      orderId: createdOrder.id,
      valueNumeric: totalAmount,
      metadata: {
        restaurant_id: restaurantId,
        city_id: restaurant.city_id ?? null,
        subtotal,
        delivery_fee: deliveryFee,
        source: 'edge:create-order',
      },
    });

    try {
      const notifications: OrderNotificationInsert[] = [];

      notifications.push({
        user_id: user.id,
        event_type: 'order_placed',
        entity_id: createdOrder.id,
        title: 'Order placed successfully',
        message: `Your order ${createdOrder.order_number} has been placed.`,
        type: 'success',
        data: {
          order_id: createdOrder.id,
          order_number: createdOrder.order_number,
          restaurant_id: restaurantId,
          restaurant_name: restaurant.name ?? null,
          subtotal,
          delivery_fee: deliveryFee,
          total_amount: totalAmount,
          status: createdOrder.status,
        },
      });

      if (restaurant.owner_id) {
        notifications.push({
          user_id: restaurant.owner_id,
          event_type: 'restaurant_new_order',
          entity_id: createdOrder.id,
          title: 'New order received',
          message: `New order ${createdOrder.order_number} has been placed.`,
          type: 'info',
          data: {
            order_id: createdOrder.id,
            order_number: createdOrder.order_number,
            customer_id: user.id,
            restaurant_id: restaurantId,
            restaurant_name: restaurant.name ?? null,
            subtotal,
            delivery_fee: deliveryFee,
            total_amount: totalAmount,
            status: createdOrder.status,
          },
        });
      }

      if (notifications.length > 0) {
        const { error: notificationError } = await serviceClient
          .from('notifications')
          .upsert(notifications, {
            onConflict: 'user_id,event_type,entity_id',
            ignoreDuplicates: true,
          });

        if (notificationError) {
          console.error('Order notification creation error:', notificationError);
        } else {
          console.log(`Order notifications created for order ${createdOrder.id}`);
        }
      }
    } catch (notificationUnexpectedError) {
      console.error('Unexpected error while creating order notifications:', notificationUnexpectedError);
    }

    return new Response(
      JSON.stringify({ 
        success: true,
        order: {
          id: createdOrder.id,
          order_number: createdOrder.order_number,
          subtotal: subtotal,
          delivery_fee: deliveryFee,
          total_amount: totalAmount,
          status: createdOrder.status
        }
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Unexpected error in create-order:', error);
    return new Response(
      JSON.stringify({
        error: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
        details: error instanceof Error ? error.message : String(error),
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  }
});
