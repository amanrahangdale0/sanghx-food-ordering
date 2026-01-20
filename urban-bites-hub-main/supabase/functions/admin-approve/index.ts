import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { Resend } from 'https://esm.sh/resend@2.0.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ApprovalRequest {
  type: 'restaurant' | 'delivery_partner';
  targetId: string;
  userId: string;
  action: 'approve' | 'reject';
  reason?: string;
}

interface EmailData {
  email: string;
  name: string;
  type: 'restaurant' | 'delivery_partner';
  action: 'approve' | 'reject';
  reason?: string;
  entityName?: string;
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

async function sendNotificationEmail(data: EmailData): Promise<void> {
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  if (!resendApiKey) {
    console.warn('RESEND_API_KEY not configured, skipping email notification');
    return;
  }

  const resend = new Resend(resendApiKey);

  const typeLabel = data.type === 'restaurant' ? 'Restaurant Partner' : 'Delivery Partner';
  const isApproved = data.action === 'approve';

  const subject = isApproved
    ? `🎉 Congratulations! Your ${typeLabel} Application Has Been Approved`
    : `Update on Your ${typeLabel} Application`;

  const approvedHtml = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
        <h1 style="color: white; margin: 0; font-size: 28px;">🎉 Application Approved!</h1>
      </div>
      <div style="background: #f9fafb; padding: 30px; border-radius: 0 0 12px 12px;">
        <p style="font-size: 16px; color: #374151;">Hi ${data.name || 'there'},</p>
        <p style="font-size: 16px; color: #374151;">
          Great news! Your application to become a <strong>${typeLabel}</strong>${data.entityName ? ` for "${data.entityName}"` : ''} has been approved.
        </p>
        <p style="font-size: 16px; color: #374151;">
          You can now access your ${data.type === 'restaurant' ? 'restaurant dashboard to manage your menu and orders' : 'delivery dashboard to start accepting delivery requests'}.
        </p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${Deno.env.get('SUPABASE_URL')?.replace('.supabase.co', '.lovable.app') || '#'}" 
             style="background: #22c55e; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600; display: inline-block;">
            Go to Dashboard
          </a>
        </div>
        <p style="font-size: 14px; color: #6b7280;">Welcome to the team!</p>
      </div>
    </div>
  `;

  const rejectedHtml = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
        <h1 style="color: white; margin: 0; font-size: 28px;">Application Update</h1>
      </div>
      <div style="background: #f9fafb; padding: 30px; border-radius: 0 0 12px 12px;">
        <p style="font-size: 16px; color: #374151;">Hi ${data.name || 'there'},</p>
        <p style="font-size: 16px; color: #374151;">
          Thank you for your interest in becoming a <strong>${typeLabel}</strong>${data.entityName ? ` with "${data.entityName}"` : ''}.
        </p>
        <p style="font-size: 16px; color: #374151;">
          Unfortunately, we're unable to approve your application at this time.
        </p>
        ${data.reason ? `
        <div style="background: #fef3c7; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <p style="font-size: 14px; color: #92400e; margin: 0;"><strong>Reason:</strong> ${data.reason}</p>
        </div>
        ` : ''}
        <p style="font-size: 16px; color: #374151;">
          You're welcome to update your information and reapply. If you have any questions, please don't hesitate to reach out.
        </p>
        <p style="font-size: 14px; color: #6b7280; margin-top: 30px;">Best regards,<br>The Team</p>
      </div>
    </div>
  `;

  try {
    const { error } = await resend.emails.send({
      from: 'Notifications <onboarding@resend.dev>',
      to: [data.email],
      subject,
      html: isApproved ? approvedHtml : rejectedHtml,
    });

    if (error) {
      console.error('Failed to send notification email:', error);
    } else {
      console.log(`Notification email sent to ${data.email}`);
    }
  } catch (error) {
    console.error('Error sending notification email:', error);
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

    // Create Supabase client with user's token
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

    // User client to verify admin role
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } }
    });

    // Get the current user
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      console.error('Auth error:', userError);
      await logSystemError(serviceClient, {
        source: 'edge:admin-approve',
        code: 'UNAUTHORIZED',
        message: 'Failed to authenticate admin user',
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

    const { data: isVerified, error: verifyError } = await userClient.rpc('is_admin_verified', {
      _user_id: user.id,
    });

    if (verifyError || !isVerified) {
      console.error('Admin verification check error:', verifyError);
      await logSystemError(serviceClient, {
        source: 'edge:admin-approve',
        userId: user.id,
        code: 'FORBIDDEN_ADMIN',
        message: 'Forbidden: Verified admin access required',
        context: {
          verifyError: verifyError?.message ?? null,
          isVerified,
        },
      });
      return new Response(
        JSON.stringify({
          code: 'FORBIDDEN_ADMIN',
          message: 'Forbidden: Admin OTP verification required',
          retryable: false,
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Parse request body
    const body: ApprovalRequest = await req.json();
    const { type, targetId, userId, action, reason } = body;

    // Validate input
    if (!type || !targetId || !userId || !action) {
      const code = 'VALIDATION_ERROR';
      const message = 'Missing required fields: type, targetId, userId, action';
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!['restaurant', 'delivery_partner'].includes(type)) {
      const code = 'VALIDATION_ERROR';
      const message = 'Invalid type. Must be "restaurant" or "delivery_partner"';
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!['approve', 'reject'].includes(action)) {
      const code = 'VALIDATION_ERROR';
      const message = 'Invalid action. Must be "approve" or "reject"';
      return new Response(
        JSON.stringify({ code, message, retryable: false }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Admin ${user.id} performing ${action} on ${type} ${targetId} for user ${userId}`);

    // Rate limit all admin actions (approve/reject) to prevent abuse
    const { data: allowed, error: rateLimitError } = await serviceClient.rpc('check_rate_limit', {
      p_key: `admin_action_${user.id}`,
      p_limit: 10,
      p_window_interval: '1 minute'
    });

    if (rateLimitError) {
       console.error('Rate limit check error:', rateLimitError);
       // Fail safe: block
       return new Response(
        JSON.stringify({ code: 'SYSTEM_ERROR', message: 'Rate limit check failed', retryable: true }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!allowed) {
       return new Response(
        JSON.stringify({ code: 'RATE_LIMITED', message: 'Too many admin actions. Please slow down.', retryable: true }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Fetch user profile for email notification
    const { data: profile } = await serviceClient
      .from('profiles')
      .select('email, full_name')
      .eq('user_id', userId)
      .maybeSingle();

    let entityName: string | undefined;

    // Perform the approval/rejection using user client (for RPC rate limiting) or service client
    if (type === 'restaurant') {
      // Fetch restaurant name for email
      const { data: restaurant } = await serviceClient
        .from('restaurants')
        .select('name')
        .eq('id', targetId)
        .maybeSingle();
      
      entityName = restaurant?.name;

      if (action === 'approve') {
        // Use RPC for approval to ensure rate limiting and idempotency
        const { data: rpcData, error: rpcError } = await userClient.rpc('admin_approve_restaurant', {
          p_restaurant_id: targetId
        });

        if (rpcError) {
          console.error('Restaurant approval RPC error:', rpcError);
          const code = 'RESTAURANT_APPROVAL_FAILED';
          const message = rpcError.message || 'Failed to approve restaurant';
          await logSystemError(serviceClient, {
            source: 'edge:admin-approve',
            userId: user.id,
            code,
            message,
            context: { targetId, error: rpcError },
          });
          return new Response(
            JSON.stringify({ code, message, retryable: true }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        if (rpcData && !rpcData.success) {
           return new Response(
            JSON.stringify({ code: 'APPROVAL_DENIED', message: rpcData.message, retryable: false }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      } else {
        // Rejection
        // Use RPC for rejection to ensure rate limiting and consistency
        const { data: rpcData, error: rpcError } = await userClient.rpc('admin_reject_restaurant', {
          p_restaurant_id: targetId,
          p_reason: reason || null
        });

        if (rpcError) {
          console.error('Restaurant rejection RPC error:', rpcError);
          const code = 'RESTAURANT_REJECTION_FAILED';
          const message = rpcError.message || 'Failed to reject restaurant';
          await logSystemError(serviceClient, {
            source: 'edge:admin-approve',
            userId: user.id,
            code,
            message,
            context: { targetId, error: rpcError },
          });
          return new Response(
            JSON.stringify({ code, message, retryable: true }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        if (rpcData && !rpcData.success) {
           return new Response(
            JSON.stringify({ code: 'REJECTION_DENIED', message: rpcData.message, retryable: false }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }
    } else if (type === 'delivery_partner') {
       if (action === 'approve') {
        // Use RPC for approval
        const { data: rpcData, error: rpcError } = await userClient.rpc('admin_approve_partner', {
          p_partner_id: targetId
        });

        if (rpcError) {
          console.error('Partner approval RPC error:', rpcError);
          const code = 'PARTNER_APPROVAL_FAILED';
          const message = rpcError.message || 'Failed to approve partner';
          await logSystemError(serviceClient, {
            source: 'edge:admin-approve',
            userId: user.id,
            code,
            message,
            context: { targetId, error: rpcError },
          });
          return new Response(
            JSON.stringify({ code, message, retryable: true }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        if (rpcData && !rpcData.success) {
           return new Response(
            JSON.stringify({ code: 'APPROVAL_DENIED', message: rpcData.message, retryable: false }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      } else {
        // Rejection
        const { data: rpcData, error: rpcError } = await userClient.rpc('admin_reject_partner', {
          p_partner_id: targetId,
          p_reason: reason || null
        });

        if (rpcError) {
          console.error('Partner rejection RPC error:', rpcError);
          const code = 'PARTNER_REJECTION_FAILED';
          const message = rpcError.message || 'Failed to reject partner';
          await logSystemError(serviceClient, {
            source: 'edge:admin-approve',
            userId: user.id,
            code,
            message,
            context: { targetId, error: rpcError },
          });
          return new Response(
            JSON.stringify({ code, message, retryable: true }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        if (rpcData && !rpcData.success) {
           return new Response(
            JSON.stringify({ code: 'REJECTION_DENIED', message: rpcData.message, retryable: false }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }
    }

    // Log admin action for audit trail
    const { error: auditError } = await serviceClient
      .from('admin_actions')
      .insert({
        admin_id: user.id,
        action_type: action,
        target_type: type,
        target_id: targetId,
        details: {
          user_id: userId,
          reason: reason || null,
          timestamp: new Date().toISOString()
        }
      });

    if (auditError) {
      console.error('Audit log error:', auditError);
      // Don't fail the request if audit logging fails
    }

    // Create in-app notification
    const typeLabel = type === 'restaurant' ? 'Restaurant Partner' : 'Delivery Partner';
    const isApproved = action === 'approve';
    
    const notificationTitle = isApproved
      ? `🎉 Application Approved!`
      : `Application Update`;
    
    const notificationMessage = isApproved
      ? `Your ${typeLabel} application${entityName ? ` for "${entityName}"` : ''} has been approved. You can now access your dashboard.`
      : `Your ${typeLabel} application${entityName ? ` for "${entityName}"` : ''} was not approved.${reason ? ` Reason: ${reason}` : ''}`;

    const notificationEventType = `admin_${type}_${action}`;

    const { error: notificationError } = await serviceClient
      .from('notifications')
      .upsert(
        {
          user_id: userId,
          event_type: notificationEventType,
          entity_id: targetId,
          title: notificationTitle,
          message: notificationMessage,
          type: isApproved ? 'success' : 'warning',
          data: {
            action,
            entity_type: type,
            entity_id: targetId,
            entity_name: entityName || null,
            reason: reason || null,
          },
        },
        {
          onConflict: 'user_id,event_type,entity_id',
          ignoreDuplicates: true,
        },
      );

    if (notificationError) {
      console.error('In-app notification error:', notificationError);
      // Don't fail the request if notification creation fails
    } else {
      console.log(`In-app notification created for user ${userId}`);
    }

    // Send email notification (non-blocking)
    if (profile?.email) {
      sendNotificationEmail({
        email: profile.email,
        name: profile.full_name || '',
        type,
        action,
        reason,
        entityName,
      }).catch(err => console.error('Email notification error:', err));
    }

    console.log(`Successfully ${action}d ${type} ${targetId}`);

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: `${type === 'restaurant' ? 'Restaurant' : 'Delivery partner'} ${action}d successfully` 
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Unexpected error:', error);

    try {
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
      const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
      const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

      await logSystemError(serviceClient, {
        source: 'edge:admin-approve',
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
        context: {
          error: String(error),
        },
      });
    } catch (logError) {
      console.error('Failed to log unexpected error for admin-approve:', logError);
    }

    return new Response(
      JSON.stringify({
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
        retryable: true,
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
