# Environment Variables Template

Copy this content to create your `.env` file (which is gitignored).

```bash
# ============================================
# SUPABASE CONFIGURATION
# ============================================
# These variables are CLIENT-EXPOSED (VITE_ prefix means bundled into browser)
# Set these in Vercel Project Settings → Environment Variables

# Supabase Project URL
# Get this from: Supabase Dashboard → Project Settings → API → Project URL
VITE_SUPABASE_URL=https://your-project-ref.supabase.co

# Supabase Anon/Public Key (CLIENT-SAFE)
# Get this from: Supabase Dashboard → Project Settings → API → Project API keys → anon/public
# This key is safe to expose in the browser - it's restricted by RLS policies
VITE_SUPABASE_ANON_KEY=your-anon-key-here

# ============================================
# SERVER-ONLY SECRETS (NEVER EXPOSE TO CLIENT)
# ============================================
# ⚠️ WARNING: These are NEVER used in client code
# Set these ONLY in:
#   - Supabase Dashboard → Project Settings → Secrets (for Edge Functions)
#   - GitHub Actions Secrets (for CI/CD)
#   - Vercel Server-only Environment Variables (if running server code on Vercel)

# Supabase Service Role Key (FULL DATABASE ACCESS - BYPASSES ALL RLS)
# ⚠️ CRITICAL: Never commit this or expose it to the browser
# Get this from: Supabase Dashboard → Project Settings → API → Project API keys → service_role
# Used ONLY by Edge Functions for privileged operations
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here

# ============================================
# OPTIONAL: THIRD-PARTY SERVICES
# ============================================

# Resend API Key (for sending emails from Edge Functions)
# Get this from: https://resend.com/api-keys
# Used by: supabase/functions/admin-approve
RESEND_API_KEY=re_your-resend-key-here

# Daily Order Limit (optional config for Edge Functions)
# Used by: supabase/functions/create-order
DAILY_ORDER_LIMIT_PER_USER=5

# ============================================
# LOCAL DEVELOPMENT SETUP
# ============================================
# 1. Copy this file to .env (gitignored)
# 2. Fill in your actual values
# 3. Never commit .env to Git
#
# For production:
# - Set VITE_ variables in Vercel
# - Set server-only secrets in Supabase Dashboard → Secrets
# ============================================
```

## Quick Setup

1. **Create `.env` file:**
   ```bash
   cp ENV_EXAMPLE.md .env
   # Then edit .env with your actual values
   ```

2. **Get Supabase Keys:**
   - Go to your Supabase project dashboard
   - Navigate to: Settings → API
   - Copy the Project URL → `VITE_SUPABASE_URL`
   - Copy the `anon` key → `VITE_SUPABASE_ANON_KEY`
   - Copy the `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (server-only!)

3. **For Vercel Deployment:**
   - Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to Vercel environment variables
   - Mark them as available for Production, Preview, and Development

4. **For Supabase Edge Functions:**
   - Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` in Supabase Dashboard → Functions → Secrets
