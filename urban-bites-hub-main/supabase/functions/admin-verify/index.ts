import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { Resend } from 'https://esm.sh/resend@2.0.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type AdminVerifyAction = 'status' | 'start' | 'verify';

interface AdminVerifyRequest {
  action?: AdminVerifyAction;
  code?: string;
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

async function logAdminAction(
  client: SupabaseClient,
  params: {
    adminId: string;
    actionType: string;
    targetType: string;
    targetId: string;
    details?: Record<string, unknown>;
  },
) {
  try {
    await client.from('admin_actions').insert({
      admin_id: params.adminId,
      action_type: params.actionType,
      target_type: params.targetType,
      target_id: params.targetId,
      details: params.details ?? null,
    });
  } catch (error) {
    console.error('Failed to log admin action:', error);
  }
}

async function sendOtpEmail(email: string, code: string): Promise<boolean> {
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  if (!resendApiKey) {
    console.warn('RESEND_API_KEY not configured, skipping admin OTP email');
    return false;
  }

  const resend = new Resend(resendApiKey);

  const subject = 'SANGHX Admin Verification Code';

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="background: linear-gradient(135deg, #0f172a 0%, #1f2937 100%); padding: 24px; border-radius: 12px 12px 0 0; text-align: center;">
        <h1 style="color: white; margin: 0; font-size: 24px;">Admin Verification</h1>
      </div>
      <div style="background: #f9fafb; padding: 24px; border-radius: 0 0 12px 12px;">
        <p style="font-size: 16px; color: #111827; margin-bottom: 16px;">Your SANGHX admin verification code is:</p>
        <p style="font-size: 32px; font-weight: 700; letter-spacing: 0.2em; text-align: center; color: #111827; margin: 16px 0;">${code}</p>
        <p style="font-size: 14px; color: #4b5563; margin-bottom: 8px;">This code expires in 10 minutes.</p>
        <p style="font-size: 12px; color: #6b7280; margin-top: 24px;">
          If you did not attempt to log in as an admin, please contact the SANGHX team immediately.
        </p>
      </div>
    </div>
  `;

  try {
    const { error } = await resend.emails.send({
      from: 'SANGHX Admin <security@sanghx.in>',
      to: [email],
      subject,
      html,
    });

    if (error) {
      console.error('Failed to send admin OTP email:', error);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Error sending admin OTP email:', error);
    return false;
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
      await logSystemError(serviceClient, {
        source: 'edge:admin-verify',
        code: 'UNAUTHORIZED',
        message: 'Failed to authenticate admin user',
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

    let body: AdminVerifyRequest | null = null;
    try {
      body = await req.json();
    } catch {
      body = null;
    }

    const action: AdminVerifyAction = body?.action ?? 'status';

    if (action === 'status') {
      const { data: eligibleData, error: eligibleError } = await userClient.rpc('is_admin_eligible', {
        _user_id: user.id,
      });

      const { data: verifiedData, error: verifiedError } = await userClient.rpc('is_admin_verified', {
        _user_id: user.id,
      });

      const isEligible = !eligibleError && !!eligibleData;
      const isVerified = !verifiedError && !!verifiedData;

      if (eligibleError) {
        await logSystemError(serviceClient, {
          source: 'edge:admin-verify',
          userId: user.id,
          code: 'ADMIN_ELIGIBILITY_ERROR',
          message: 'Failed to evaluate admin eligibility',
          context: { error: eligibleError.message ?? null },
        });
      }

      if (verifiedError) {
        await logSystemError(serviceClient, {
          source: 'edge:admin-verify',
          userId: user.id,
          code: 'ADMIN_VERIFIED_ERROR',
          message: 'Failed to evaluate admin verification status',
          context: { error: verifiedError.message ?? null },
        });
      }

      if (!isEligible) {
        await logAdminAction(serviceClient, {
          adminId: user.id,
          actionType: 'admin_access_denied',
          targetType: 'auth',
          targetId: user.id,
          details: {
            email: user.email ?? null,
            success: false,
            reason: 'not_eligible',
            timestamp: new Date().toISOString(),
          },
        });
      }

      const responseBody = {
        eligible: isEligible,
        verified: isVerified,
        allowed: isVerified,
        needsOtp: isEligible && !isVerified,
      };

      return new Response(JSON.stringify(responseBody), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'start') {
      const { data: eligible, error: eligibleError } = await userClient.rpc('is_admin_eligible', {
        _user_id: user.id,
      });

      if (eligibleError || !eligible) {
        await logAdminAction(serviceClient, {
          adminId: user.id,
          actionType: 'admin_access_denied',
          targetType: 'auth',
          targetId: user.id,
          details: {
            email: user.email ?? null,
            success: false,
            reason: 'not_eligible',
            timestamp: new Date().toISOString(),
          },
        });

        return new Response(
          JSON.stringify({
            code: 'FORBIDDEN_ADMIN',
            message: 'You are not authorized to access the admin panel.',
            retryable: false,
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      // Centralized Rate Limit Check
      const { data: allowed, error: rateLimitError } = await serviceClient.rpc('check_rate_limit', {
        p_key: `admin_otp_request_${user.id}`,
        p_limit: 3,
        p_window_interval: '5 minutes'
      });

      if (rateLimitError) {
         await logSystemError(serviceClient, {
          source: 'edge:admin-verify',
          userId: user.id,
          code: 'RATE_LIMIT_CHECK_FAILED',
          message: 'Failed to check rate limit',
          context: { error: rateLimitError.message ?? null },
        });
        // Fail safe: allow if check fails? or block?
        // Better to block to fail secure, but might be annoying.
        // Let's block for now as it's a security feature.
         return new Response(
          JSON.stringify({
            code: 'SYSTEM_ERROR',
            message: 'Unable to process request. Please try again.',
            retryable: true,
          }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      if (!allowed) {
        await logAdminAction(serviceClient, {
          adminId: user.id,
          actionType: 'admin_otp_sent',
          targetType: 'auth',
          targetId: user.id,
          details: {
            email: user.email ?? null,
            success: false,
            reason: 'rate_limited',
            timestamp: new Date().toISOString(),
          },
        });

        return new Response(
          JSON.stringify({
            code: 'ADMIN_OTP_RATE_LIMITED',
            message: 'Too many verification attempts. Please wait a few minutes before trying again.',
            retryable: true,
          }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const array = new Uint32Array(1);
      crypto.getRandomValues(array);
      const numericCode = (array[0] % 900000) + 100000;
      const code = String(numericCode);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

      const { data: inserted, error: insertError } = await serviceClient
        .from('admin_verification_codes')
        .insert({
          admin_user_id: user.id,
          email: user.email,
          code,
          expires_at: expiresAt,
        })
        .select('id')
        .maybeSingle();

      if (insertError || !inserted) {
        await logSystemError(serviceClient, {
          source: 'edge:admin-verify',
          userId: user.id,
          code: 'ADMIN_OTP_INSERT_FAILED',
          message: 'Failed to create admin verification code',
          context: { error: insertError?.message ?? null },
        });

        return new Response(
          JSON.stringify({
            code: 'ADMIN_OTP_ERROR',
            message: 'Unable to generate verification code. Please try again.',
            retryable: true,
          }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      await serviceClient
        .from('admin_verification_codes')
        .update({ used: true })
        .eq('admin_user_id', user.id)
        .neq('id', inserted.id);

      if (user.email) {
        const sent = await sendOtpEmail(user.email, code);
        if (!sent) {
          await logSystemError(serviceClient, {
            source: 'edge:admin-verify',
            userId: user.id,
            code: 'ADMIN_OTP_SEND_FAILED',
            message: 'Failed to send admin OTP email (Resend)',
            context: { email: user.email },
          });

          return new Response(
            JSON.stringify({
              code: 'EMAIL_SEND_FAILED',
              message: 'Failed to send verification email. Please contact support.',
              retryable: true,
            }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }
      }

      await logAdminAction(serviceClient, {
        adminId: user.id,
        actionType: 'admin_login_attempt',
        targetType: 'auth',
        targetId: user.id,
        details: {
          email: user.email ?? null,
          success: true,
          timestamp: new Date().toISOString(),
        },
      });

      await logAdminAction(serviceClient, {
        adminId: user.id,
        actionType: 'admin_otp_sent',
        targetType: 'auth',
        targetId: user.id,
        details: {
          email: user.email ?? null,
          success: true,
          expires_at: expiresAt,
          timestamp: new Date().toISOString(),
        },
      });

      return new Response(
        JSON.stringify({
          code: 'ADMIN_OTP_SENT',
          message: 'Verification code sent to your admin email.',
          retryable: false,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (action === 'verify') {
      const rawCode = (body?.code ?? '').trim();

      if (!rawCode) {
        return new Response(
          JSON.stringify({
            code: 'ADMIN_OTP_REQUIRED',
            message: 'Verification code is required.',
            retryable: false,
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const nowIso = new Date().toISOString();

      const { data: match, error: matchError } = await serviceClient
        .from('admin_verification_codes')
        .select('id')
        .eq('admin_user_id', user.id)
        .eq('code', rawCode)
        .eq('used', false)
        .gt('expires_at', nowIso)
        .maybeSingle();

      if (matchError || !match) {
        await logAdminAction(serviceClient, {
          adminId: user.id,
          actionType: 'admin_otp_failed',
          targetType: 'auth',
          targetId: user.id,
          details: {
            email: user.email ?? null,
            success: false,
            timestamp: new Date().toISOString(),
          },
        });

        return new Response(
          JSON.stringify({
            code: 'ADMIN_OTP_INVALID',
            message: 'Invalid or expired verification code.',
            retryable: false,
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const { error: updateError } = await serviceClient
        .from('admin_verification_codes')
        .update({ used: true })
        .eq('id', match.id);

      if (updateError) {
        await logSystemError(serviceClient, {
          source: 'edge:admin-verify',
          userId: user.id,
          code: 'ADMIN_OTP_UPDATE_FAILED',
          message: 'Failed to mark admin verification code as used',
          context: { error: updateError.message ?? null },
        });

        return new Response(
          JSON.stringify({
            code: 'ADMIN_OTP_ERROR',
            message: 'Unable to verify code at this time. Please try again.',
            retryable: true,
          }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      await logAdminAction(serviceClient, {
        adminId: user.id,
        actionType: 'admin_otp_verified',
        targetType: 'auth',
        targetId: user.id,
        details: {
          email: user.email ?? null,
          success: true,
          timestamp: new Date().toISOString(),
        },
      });

      return new Response(
        JSON.stringify({
          success: true,
          verified: true,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({
        code: 'INVALID_ACTION',
        message: 'Invalid admin verification action',
        retryable: false,
      }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (error) {
    console.error('Unhandled error in admin-verify function:', error);
    return new Response(
      JSON.stringify({
        code: 'INTERNAL_ERROR',
        message: 'Unexpected error during admin verification.',
        retryable: true,
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
