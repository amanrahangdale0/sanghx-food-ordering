# Required Environment Variables for SANGHX

# 1. Frontend (Vite / Vercel)
# These MUST be set in your local .env file AND in Vercel Project Settings.
VITE_SUPABASE_URL="https://your-project-ref.supabase.co"
VITE_SUPABASE_ANON_KEY="your-public-anon-key"

# 2. Supabase Edge Functions
# These are managed via `npx supabase secrets set` or the Supabase Dashboard.
# DO NOT put these in your frontend .env file!
# - SUPABASE_URL
# - SUPABASE_ANON_KEY
# - SUPABASE_SERVICE_ROLE_KEY
