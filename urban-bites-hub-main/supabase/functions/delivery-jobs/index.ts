import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type DeliveryJobsAction = 'list' | 'accept';

interface DeliveryJobsRequest {
  action: DeliveryJobsAction;
  orderId?: string;
}

type SupabaseLikeClient = {
  from(table: string): {
    insert(values: unknown): Promise<unknown>;
  };
};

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
    console.error('Failed to log system error from delivery-jobs:', error);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({
        code: 'METHOD_NOT_ALLOWED',
        message: 'Only POST is allowed',
        retryable: false,
      }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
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
      console.error('delivery-jobs auth error:', userError);
      await logSystemError(serviceClient, {
        source: 'edge:delivery-jobs',
        code: 'UNAUTHORIZED',
        message: 'Failed to authenticate user',
        context: { reason: userError?.message ?? null },
      });

      return new Response(
        JSON.stringify({
          code: 'UNAUTHORIZED',
          message: 'Unauthorized',
          retryable: false,
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const body = (await req.json()) as DeliveryJobsRequest;
    if (!body || !body.action) {
      const code = 'VALIDATION_ERROR';
      const message = 'Missing action field';
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const { data: userRole, error: roleError } = await serviceClient.rpc('get_user_role', {
      _user_id: user.id,
    });

    if (roleError || !userRole || userRole !== 'delivery_active') {
      console.error('delivery-jobs role check failed or non-delivery user:', roleError, userRole);
      await logSystemError(serviceClient, {
        source: 'edge:delivery-jobs',
        userId: user.id,
        code: 'FORBIDDEN_ROLE',
        message: 'Only active delivery partners can access delivery jobs',
        context: {
          roleError: roleError?.message ?? null,
          userRole,
        },
      });

      return new Response(
        JSON.stringify({
          code: 'FORBIDDEN_ROLE',
          message: 'Only active delivery partners can access delivery jobs',
          retryable: false,
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const { data: partner, error: partnerError } = await serviceClient
      .from('delivery_partners')
      .select('id, is_approved, is_active, available')
      .eq('user_id', user.id)
      .maybeSingle();

    if (partnerError || !partner) {
      console.error('delivery-jobs partner lookup failed:', partnerError);
      await logSystemError(serviceClient, {
        source: 'edge:delivery-jobs',
        userId: user.id,
        code: 'PARTNER_NOT_FOUND',
        message: 'Delivery partner record not found',
        context: { error: partnerError?.message ?? null },
      });

      return new Response(
        JSON.stringify({
          code: 'PARTNER_NOT_FOUND',
          message: 'Delivery partner profile not found',
          retryable: false,
        }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (!partner.is_approved || !partner.is_active) {
      const code = 'PARTNER_INACTIVE';
      const message = 'Delivery partner is not active';
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (!partner.available) {
      const code = 'PARTNER_OFFLINE';
      const message = 'You are currently offline. Go online to receive jobs.';
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (body.action === 'list') {
      const { data: orders, error: ordersError } = await serviceClient
        .from('orders')
        .select(
          'id, order_number, status, delivery_address, restaurant_id, subtotal, delivery_fee, total_amount, placed_at, restaurant:restaurants(name)',
        )
        .eq('status', 'accepted')
        .is('delivery_partner_id', null)
        .order('placed_at', { ascending: true });

      if (ordersError) {
        console.error('delivery-jobs list error:', ordersError);
        await logSystemError(serviceClient, {
          source: 'edge:delivery-jobs',
          userId: user.id,
          code: 'LIST_JOBS_FAILED',
          message: 'Failed to list available delivery jobs',
          context: { error: ordersError.message ?? null },
        });

        return new Response(
          JSON.stringify({
            code: 'LIST_JOBS_FAILED',
            message: 'Failed to fetch available orders',
            retryable: true,
          }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          jobs: orders ?? [],
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (body.action === 'accept') {
      if (!body.orderId) {
        const code = 'VALIDATION_ERROR';
        const message = 'orderId is required for accept action';
        return new Response(
          JSON.stringify({ code, message, retryable: false }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { data: updatedOrder, error: updateError } = await serviceClient
        .from('orders')
        .update({
          delivery_partner_id: partner.id,
        })
        .eq('id', body.orderId)
        .is('delivery_partner_id', null)
        .eq('status', 'accepted')
        .select('id, order_number, status, restaurant_id, customer_id, delivery_partner_id')
        .maybeSingle();

      if (updateError) {
        console.error('delivery-jobs accept update error:', updateError);
        await logSystemError(serviceClient, {
          source: 'edge:delivery-jobs',
          userId: user.id,
          orderId: body.orderId,
          code: 'ACCEPT_JOB_FAILED',
          message: 'Failed to assign delivery partner to order',
          context: { error: updateError.message ?? null },
        });

        return new Response(
          JSON.stringify({
            code: 'ACCEPT_JOB_FAILED',
            message: 'Failed to accept order',
            retryable: true,
          }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (!updatedOrder) {
        return new Response(
          JSON.stringify({
            code: 'JOB_ALREADY_TAKEN',
            message: 'This order is no longer available',
            retryable: false,
          }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      try {
        await serviceClient.from('delivery_assignments').insert({
          order_id: updatedOrder.id,
          delivery_partner_id: partner.id,
          assigned_by: user.id,
          status: 'accepted',
          accepted_at: new Date().toISOString(),
        });
      } catch (assignmentError) {
        console.error('Failed to insert delivery assignment:', assignmentError);
        await logSystemError(serviceClient, {
          source: 'edge:delivery-jobs',
          userId: user.id,
          orderId: updatedOrder.id,
          code: 'ASSIGNMENT_INSERT_FAILED',
          message: 'Failed to record delivery assignment',
          context: { error: String(assignmentError) },
        });
      }

      return new Response(
        JSON.stringify({
          success: true,
          order: updatedOrder,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const code = 'VALIDATION_ERROR';
    const message = 'Unsupported action';
    return new Response(
      JSON.stringify({ code, message, retryable: false }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (error) {
    console.error('Unexpected error in delivery-jobs:', error);

    try {
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
      const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
      const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

      await logSystemError(serviceClient, {
        source: 'edge:delivery-jobs',
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
        context: { error: String(error) },
      });
    } catch (logError) {
      console.error('Failed to log unexpected error for delivery-jobs:', logError);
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

