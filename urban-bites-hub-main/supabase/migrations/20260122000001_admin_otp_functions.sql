-- Functions to replace the 'admin-verify' edge function logic with direct RPC calls

-- 1. Request OTP
CREATE OR REPLACE FUNCTION public.request_admin_otp(p_email TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_is_active BOOLEAN;
  v_otp TEXT;
BEGIN
  -- Disable RLS to prevent recursion
  PERFORM set_config('row_security','off',true);
  
  -- Check if email exists in whitelist and is active
  SELECT is_active INTO v_is_active
  FROM public.admin_whitelist
  WHERE email = p_email;

  IF v_is_active IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Email not found in whitelist');
  END IF;

  IF v_is_active = false THEN
    RETURN jsonb_build_object('success', false, 'message', 'Admin account is disabled');
  END IF;

  -- Generate 6-digit OTP
  v_otp := floor(random() * (999999 - 100000 + 1) + 100000)::text;

  -- Update whitelist with OTP
  UPDATE public.admin_whitelist
  SET 
    otp_code = v_otp,
    otp_expires_at = now() + INTERVAL '10 minutes'
  WHERE email = p_email;

  -- In a real production system, you would trigger an email here via a pg_net call or similar.
  -- For this MVP/Gap-fill, we return the OTP in the response for testing/demo purposes 
  -- (since we can't send real emails without API keys).
  
  RETURN jsonb_build_object(
    'success', true, 
    'message', 'OTP sent', 
    'code', v_otp -- EXPOSED FOR TESTING ONLY as per user request for "Gmail-style codes" simulation
  );
END;
$$;

-- 2. Verify OTP
CREATE OR REPLACE FUNCTION public.verify_admin_otp(p_email TEXT, p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_stored_otp TEXT;
  v_expires_at TIMESTAMPTZ;
BEGIN
  -- Disable RLS to prevent recursion
  PERFORM set_config('row_security','off',true);
  
  SELECT otp_code, otp_expires_at INTO v_stored_otp, v_expires_at
  FROM public.admin_whitelist
  WHERE email = p_email;

  IF v_stored_otp IS NULL OR v_expires_at IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'No OTP requested');
  END IF;

  IF now() > v_expires_at THEN
    RETURN jsonb_build_object('success', false, 'message', 'OTP expired');
  END IF;

  IF v_stored_otp != p_code THEN
    RETURN jsonb_build_object('success', false, 'message', 'Invalid OTP');
  END IF;

  -- Success: Clear OTP and update last login
  UPDATE public.admin_whitelist
  SET 
    otp_code = NULL,
    otp_expires_at = NULL,
    last_login_at = now()
  WHERE email = p_email;

  RETURN jsonb_build_object('success', true, 'verified', true);
END;
$$;

-- 3. Check Admin Status
CREATE OR REPLACE FUNCTION public.check_admin_status(p_email TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_is_active BOOLEAN;
  v_last_login TIMESTAMPTZ;
  v_needs_otp BOOLEAN;
BEGIN
  -- Disable RLS to prevent recursion
  PERFORM set_config('row_security','off',true);
  
  SELECT is_active, last_login_at INTO v_is_active, v_last_login
  FROM public.admin_whitelist
  WHERE email = p_email;

  IF v_is_active IS NULL THEN
     -- Not in whitelist
     RETURN jsonb_build_object('eligible', false, 'verified', false);
  END IF;

  IF v_is_active = false THEN
     RETURN jsonb_build_object('eligible', true, 'allowed', false);
  END IF;

  -- Check if session is fresh (e.g., < 24 hours)
  IF v_last_login IS NOT NULL AND v_last_login > (now() - INTERVAL '24 hours') THEN
    v_needs_otp := false;
  ELSE
    v_needs_otp := true;
  END IF;

  RETURN jsonb_build_object(
    'eligible', true, 
    'allowed', true, 
    'verified', NOT v_needs_otp, 
    'needsOtp', v_needs_otp
  );
END;
$$;
