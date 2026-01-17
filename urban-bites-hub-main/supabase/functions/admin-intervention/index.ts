import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type AdminInterventionAction =
  | 'force_cancel'
  | 'reassign_delivery'
  | 'suspend_restaurant'
  | 'suspend_delivery_partner';

interface AdminInterventionRequest {
  action: AdminInterventionAction;
  orderId?: string;
  newDeliveryPartnerId?: string;
  targetId?: string;
  userId?: string;
  reason?: string;
}

async function logSystemError(
  client: SupabaseClient,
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      const code = 'MISSING_AUTH_HEADER';
      const message = 'Missing authorization header';
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();

    if (userError || !user) {
      const code = 'UNAUTHORIZED';
      const message = 'Unauthorized';
      await logSystemError(serviceClient, {
        source: 'edge:admin-intervention',
        code,
        message,
        context: { reason: userError?.message ?? null },
      });
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const { data: isVerified, error: verifyError } = await serviceClient.rpc('is_admin_verified', {
      _user_id: user.id,
    });

    if (verifyError || !isVerified) {
      const code = 'FORBIDDEN_ADMIN';
      const message = 'Forbidden: Verified admin access required';
      await logSystemError(serviceClient, {
        source: 'edge:admin-intervention',
        userId: user.id,
        code,
        message,
        context: {
          verifyError: verifyError?.message ?? null,
          isVerified,
        },
      });
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const body: AdminInterventionRequest = await req.json();
    const { action, orderId, newDeliveryPartnerId, targetId, userId, reason } = body;

    if (!action) {
      const code = 'VALIDATION_ERROR';
      const message = 'Missing required field: action';
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (!['force_cancel', 'reassign_delivery', 'suspend_restaurant', 'suspend_delivery_partner'].includes(action)) {
      const code = 'VALIDATION_ERROR';
      const message = 'Invalid action';
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (action === 'force_cancel' || action === 'reassign_delivery') {
      if (!orderId) {
        const code = 'VALIDATION_ERROR';
        const message = 'Missing required field: orderId';
        return new Response(
          JSON.stringify({ code, message, retryable: false }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
    }

    if (action === 'reassign_delivery' && !newDeliveryPartnerId) {
      const code = 'VALIDATION_ERROR';
      const message = 'Missing required field: newDeliveryPartnerId';
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if ((action === 'suspend_restaurant' || action === 'suspend_delivery_partner') && (!targetId || !userId)) {
      const code = 'VALIDATION_ERROR';
      const message = 'Missing required fields: targetId, userId';
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (action === 'force_cancel') {
      const { data: order, error: orderError } = await serviceClient
        .from('orders')
        .select('id, status')
        .eq('id', orderId)
        .maybeSingle();

      if (orderError || !order) {
        const code = 'ORDER_NOT_FOUND';
        const message = 'Order not found';
        await logSystemError(serviceClient, {
          source: 'edge:admin-intervention',
          userId: user.id,
          orderId: orderId,
          code,
          message,
          context: { error: orderError?.message ?? null },
        });
        return new Response(
          JSON.stringify({ code, message, retryable: false }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (order.status === 'cancelled' || order.status === 'delivered' || order.status === 'rejected') {
        const code = 'ORDER_ALREADY_COMPLETED';
        const message = 'Order is already in a terminal state';
        return new Response(
          JSON.stringify({ code, message, retryable: false }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { data: updated, error: updateError } = await userClient
        .from('orders')
        .update({ status: 'cancelled' })
        .eq('id', orderId)
        .select('id')
        .maybeSingle();

      if (updateError || !updated) {
        const code = 'ORDER_CANCEL_FAILED';
        const message = 'Failed to cancel order';
        await logSystemError(serviceClient, {
          source: 'edge:admin-intervention',
          userId: user.id,
          orderId: orderId,
          code,
          message,
          context: { error: updateError?.message ?? null },
        });
        return new Response(
          JSON.stringify({ code, message, retryable: true }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { error: auditError } = await serviceClient.from('admin_actions').insert({
        admin_id: user.id,
        action_type: 'force_cancel',
        target_type: 'order',
        target_id: orderId,
        details: {
          reason: reason ?? null,
          timestamp: new Date().toISOString(),
        },
      });

      if (auditError) {
        console.error('Audit log error (force_cancel):', auditError);
      }

      return new Response(
        JSON.stringify({
          success: true,
          message: 'Order cancelled successfully',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (action === 'reassign_delivery') {
      const { data: order, error: orderError } = await serviceClient
        .from('orders')
        .select('id, delivery_partner_id, status')
        .eq('id', orderId)
        .maybeSingle();

      if (orderError || !order) {
        const code = 'ORDER_NOT_FOUND';
        const message = 'Order not found';
        await logSystemError(serviceClient, {
          source: 'edge:admin-intervention',
          userId: user.id,
          orderId: orderId,
          code,
          message,
          context: { error: orderError?.message ?? null },
        });
        return new Response(
          JSON.stringify({ code, message, retryable: false }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { data: partner, error: partnerError } = await serviceClient
        .from('delivery_partners')
        .select('id, is_active, is_approved')
        .eq('id', newDeliveryPartnerId)
        .maybeSingle();

      if (partnerError || !partner) {
        const code = 'PARTNER_NOT_FOUND';
        const message = 'Delivery partner not found';
        await logSystemError(serviceClient, {
          source: 'edge:admin-intervention',
          userId: user.id,
          code,
          message,
          context: { error: partnerError?.message ?? null },
        });
        return new Response(
          JSON.stringify({ code, message, retryable: false }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (!partner.is_active || !partner.is_approved) {
        const code = 'PARTNER_NOT_AVAILABLE';
        const message = 'Delivery partner is not active';
        return new Response(
          JSON.stringify({ code, message, retryable: false }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { error: cancelAssignmentsError } = await serviceClient
        .from('delivery_assignments')
        .update({ status: 'cancelled' })
        .eq('order_id', orderId)
        .in('status', ['assigned', 'accepted']);

      if (cancelAssignmentsError) {
        console.error('Failed to cancel existing assignments:', cancelAssignmentsError);
      }

      const { error: insertAssignmentError } = await serviceClient.from('delivery_assignments').insert({
        order_id: orderId,
        delivery_partner_id: newDeliveryPartnerId,
        assigned_by: user.id,
        status: 'assigned',
      });

      if (insertAssignmentError) {
        console.error('Failed to insert new assignment:', insertAssignmentError);
        await logSystemError(serviceClient, {
          source: 'edge:admin-intervention',
          userId: user.id,
          orderId: orderId,
          code: 'ASSIGNMENT_INSERT_FAILED',
          message: 'Failed to record reassigned delivery assignment',
          context: { error: insertAssignmentError.message ?? null },
        });
      }

      const { error: orderUpdateError } = await serviceClient
        .from('orders')
        .update({ delivery_partner_id: newDeliveryPartnerId })
        .eq('id', orderId);

      if (orderUpdateError) {
        const code = 'ORDER_UPDATE_FAILED';
        const message = 'Failed to update order assignment';
        await logSystemError(serviceClient, {
          source: 'edge:admin-intervention',
          userId: user.id,
          orderId: orderId,
          code,
          message,
          context: { error: orderUpdateError.message ?? null },
        });
        return new Response(
          JSON.stringify({ code, message, retryable: true }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { error: auditError } = await serviceClient.from('admin_actions').insert({
        admin_id: user.id,
        action_type: 'reassign_delivery',
        target_type: 'order',
        target_id: orderId,
        details: {
          previous_delivery_partner_id: order.delivery_partner_id ?? null,
          new_delivery_partner_id: newDeliveryPartnerId,
          reason: reason ?? null,
          timestamp: new Date().toISOString(),
        },
      });

      if (auditError) {
        console.error('Audit log error (reassign_delivery):', auditError);
      }

      return new Response(
        JSON.stringify({
          success: true,
          message: 'Order reassigned successfully',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (action === 'suspend_restaurant') {
      const { error: restaurantError } = await serviceClient
        .from('restaurants')
        .update({ is_active: false })
        .eq('id', targetId);

      if (restaurantError) {
        const code = 'RESTAURANT_SUSPEND_FAILED';
        const message = 'Failed to suspend restaurant';
        await logSystemError(serviceClient, {
          source: 'edge:admin-intervention',
          userId: user.id,
          code,
          message,
          context: { error: restaurantError.message ?? null, targetId },
        });
        return new Response(
          JSON.stringify({ code, message, retryable: true }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { error: roleUpdateError } = await serviceClient
        .from('user_roles')
        .update({ role: 'restaurant_suspended' })
        .eq('user_id', userId);

      if (roleUpdateError) {
        const code = 'ROLE_UPDATE_FAILED';
        const message = 'Failed to update user role';
        await logSystemError(serviceClient, {
          source: 'edge:admin-intervention',
          userId: user.id,
          code,
          message,
          context: {
            targetUserId: userId,
            role: 'restaurant_suspended',
            error: roleUpdateError.message ?? null,
          },
        });
        return new Response(
          JSON.stringify({ code, message, retryable: true }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { error: auditError } = await serviceClient.from('admin_actions').insert({
        admin_id: user.id,
        action_type: 'suspend_restaurant',
        target_type: 'restaurant',
        target_id: targetId,
        details: {
          user_id: userId,
          reason: reason ?? null,
          timestamp: new Date().toISOString(),
        },
      });

      if (auditError) {
        console.error('Audit log error (suspend_restaurant):', auditError);
      }

      return new Response(
        JSON.stringify({
          success: true,
          message: 'Restaurant suspended successfully',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (action === 'suspend_delivery_partner') {
      const { error: partnerError } = await serviceClient
        .from('delivery_partners')
        .update({ is_active: false, is_online: false })
        .eq('id', targetId);

      if (partnerError) {
        const code = 'DELIVERY_PARTNER_SUSPEND_FAILED';
        const message = 'Failed to suspend delivery partner';
        await logSystemError(serviceClient, {
          source: 'edge:admin-intervention',
          userId: user.id,
          code,
          message,
          context: { error: partnerError.message ?? null, targetId },
        });
        return new Response(
          JSON.stringify({ code, message, retryable: true }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { error: roleUpdateError } = await serviceClient
        .from('user_roles')
        .update({ role: 'delivery_suspended' })
        .eq('user_id', userId);

      if (roleUpdateError) {
        const code = 'ROLE_UPDATE_FAILED';
        const message = 'Failed to update user role';
        await logSystemError(serviceClient, {
          source: 'edge:admin-intervention',
          userId: user.id,
          code,
          message,
          context: {
            targetUserId: userId,
            role: 'delivery_suspended',
            error: roleUpdateError.message ?? null,
          },
        });
        return new Response(
          JSON.stringify({ code, message, retryable: true }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { error: auditError } = await serviceClient.from('admin_actions').insert({
        admin_id: user.id,
        action_type: 'suspend_delivery_partner',
        target_type: 'delivery_partner',
        target_id: targetId,
        details: {
          user_id: userId,
          reason: reason ?? null,
          timestamp: new Date().toISOString(),
        },
      });

      if (auditError) {
        console.error('Audit log error (suspend_delivery_partner):', auditError);
      }

      return new Response(
        JSON.stringify({
          success: true,
          message: 'Delivery partner suspended successfully',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const code = 'UNSUPPORTED_ACTION';
    const message = 'Unsupported action';
    return new Response(
      JSON.stringify({ code, message, retryable: false }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (error) {
    console.error('Unexpected error in admin-intervention:', error);

    try {
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
      const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
      const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

      await logSystemError(serviceClient, {
        source: 'edge:admin-intervention',
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
        context: { error: String(error) },
      });
    } catch (logError) {
      console.error('Failed to log unexpected error for admin-intervention:', logError);
    }

    return new Response(
      JSON.stringify({
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
        retryable: true,
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
