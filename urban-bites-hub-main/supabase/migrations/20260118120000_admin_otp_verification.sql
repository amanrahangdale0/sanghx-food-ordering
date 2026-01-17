CREATE TABLE IF NOT EXISTS public.admin_verification_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  email TEXT NOT NULL,
  code TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_verification_codes ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_admin_verification_codes_user_used_expires
  ON public.admin_verification_codes (admin_user_id, used, expires_at DESC);

CREATE OR REPLACE FUNCTION public.is_admin_eligible(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    public.has_role(_user_id, 'admin')
    AND EXISTS (
      SELECT 1
      FROM auth.users u
      JOIN public.admin_whitelist w
        ON lower(w.email) = lower(u.email)
      WHERE u.id = _user_id
        AND w.is_active = true
    );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_verified(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    public.is_admin_eligible(_user_id)
    AND EXISTS (
      SELECT 1
      FROM public.admin_verification_codes c
      WHERE c.admin_user_id = _user_id
        AND c.used = true
        AND c.expires_at > now()
    );
$$;

INSERT INTO public.admin_whitelist (email, is_active)
VALUES 
  ('hello@sanghx.in', true),
  ('samyaksangode0@gmail.com', true),
  ('rohitakare89@gmail.com', true),
  ('dipakdhurve9975@gmail.com', true),
  ('amanrahangdale56@gmail.com', true)
ON CONFLICT (email) DO UPDATE
SET 
  is_active = EXCLUDED.is_active,
  updated_at = now();

