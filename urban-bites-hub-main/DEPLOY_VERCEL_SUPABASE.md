# Deploy Runbook — Vercel + Supabase

This runbook describes a safe, repeatable process to deploy the frontend to Vercel and the backend (database migrations + Edge Functions) to Supabase.

Follow these steps carefully. Treat all service role keys and API secrets as sensitive — never commit them to git.

---

## Prerequisites

- Git repo with project code (this repo)
- Node.js (LTS recommended) and npm installed
- Vercel account (https://vercel.com)
- Supabase account & project (https://app.supabase.com)
- Supabase CLI installed locally (optional for manual deploys): https://supabase.com/docs/guides/cli

Notes: the project uses Vite + React (TypeScript). The frontend is built with `npm run build` and outputs to `dist/`.

---

## 1) Prepare Supabase project and apply DB migrations

1. Create a Supabase project in the Supabase dashboard.
   - Keep the Project Ref / URL and the Service Role Key (from Project Settings → API) available. The service role key is extremely sensitive.

2. Link the repo to your Supabase project (optional - CLI):

```powershell
# log in (opens browser)
supabase login

# link local repo to project (replace <project_ref>)
supabase link --project-ref <project_ref>
```

3. Apply migrations (CLI may vary by version). Two common flows:

```powershell
# If using “db push” style:
supabase db push --project-ref <project_ref>

# Or run migrations folder commands depending on CLI version:
supabase migrations apply --project-ref <project_ref>
```

4. Verify schema objects exist (tables, indexes, functions / RPCs). Critical RPCs the frontend and functions expect: `create_order_with_items`, `get_user_role` (see `supabase/migrations/` and `supabase/functions/` code for references).

Important: do NOT seed production with test users unless intended. Use a staging project for testing.

---

## 2) Deploy Supabase Edge Functions

Edge functions are in `supabase/functions/` (Deno). The project includes several functions such as `create-order`, `admin-approve`, `admin-intervention`, and `delivery-jobs`.

1. Build & deploy each function with the Supabase CLI (replace `<project_ref>`):

```powershell
supabase functions deploy create-order --project-ref <project_ref>
supabase functions deploy admin-approve --project-ref <project_ref>
supabase functions deploy admin-intervention --project-ref <project_ref>
supabase functions deploy delivery-jobs --project-ref <project_ref>
```

2. Set function environment variables in the Supabase dashboard (Project → Functions → <function> → Settings or via CLI). Required names (see `.env.example`):

- SUPABASE_URL = https://<project-ref>.supabase.co
- SUPABASE_ANON_KEY = <anon/public key>
- SUPABASE_SERVICE_ROLE_KEY = <service role key>  (server-only)
- RESEND_API_KEY = <resend_api_key> (optional; used by admin-approve)
- DAILY_ORDER_LIMIT_PER_USER = 5 (or your desired numeric limit)

Notes:
- Only functions and the Supabase dashboard should have access to the service role key. Never expose it to the browser.
- For security, restrict function invocation origins and use authentication where appropriate.

---

## 3) Prepare the frontend for Vercel

1. Local build test (recommended):

```powershell
npm ci
npm run build
npm run preview   # optional to preview the production build
```

2. Vercel project settings
   - Create a new Vercel project and connect to this repository.
   - In Vercel → Project Settings → Environment Variables add these variables (use values from your Supabase project):

     - Name: VITE_SUPABASE_URL
       Value: https://<project-ref>.supabase.co
       Environment: Production (and Preview, Development as appropriate)

     - Name: VITE_SUPABASE_PUBLISHABLE_KEY
       Value: <anon/public key>
       Environment: Production (and Preview)

     - (Optional) VITE_GOOGLE_MAPS_API_KEY — if you enable maps

   - Build & Output settings:
     - Framework Preset: Other
     - Build Command: npm run build
     - Output Directory: dist

3. Deploy on Vercel. Vercel will run `npm run build` and publish the `dist/` folder.

Security note: do not set SUPABASE_SERVICE_ROLE_KEY in Vercel (browser-facing host). Service keys must only be in server-side environments (Supabase function settings or backend-only CI jobs).

---

## 4) Set CORS and restrict origins

- The repository’s Edge Functions sometimes use permissive CORS headers (`Access-Control-Allow-Origin: '*'`). For production set the allowed origin header to your frontend domain only (for example `https://www.yourdomain.com`).

Example (secure header):

```text
Access-Control-Allow-Origin: https://your-vercel-domain.vercel.app
```

---

## 5) Row-Level Security (RLS) & policies

- Confirm RLS policies on tables used by the client (profiles, orders, restaurants, menu_items, notifications). Ensure the anon/public role is restricted.
- Use RPCs and Supabase Edge Functions to perform privileged actions using the service role key.

---

## 6) Smoke tests to run after deploy

1. Site loads without console errors.
2. Sign up / Login flow (Supabase auth) — web flow and email confirm if enabled.
3. Update profile (CompleteProfile page) — ensure `is_profile_complete` behavior works.
4. Place an order (checkout):
   - Create an order end-to-end. The frontend will call the Edge Function `create-order`. Verify the DB entries in `orders`, `order_items`, and `notifications` tables.
5. Admin approval email flow (admin-approve): if RESEND_API_KEY is configured, test that admin approve emails are delivered.
6. Edge Functions logs — check function logs in Supabase dashboard for errors.

Curl example to test `create-order` (replace token and function URL):

```powershell
# This is an example. Prefer Postman or a proper test harness.
Invoke-RestMethod -Method Post -Uri "https://<project-ref>.functions.supabase.co/create-order" -Headers @{
  Authorization = "Bearer <user_jwt_or_anon_token>"
  "Content-Type" = "application/json"
} -Body (ConvertTo-Json @{
  restaurantId = "..."
  items = @(@{ menuItemId = "..."; quantity = 1 })
  addressId = "..."
  idempotencyKey = [guid]::NewGuid().ToString()
})
```

---

## 7) Backups, logging, monitoring

- Enable Supabase daily backups and point-in-time recovery as needed.
- Add Sentry (or similar) to both frontend and Edge Functions for runtime error tracking.
- Configure alerts for high error rates and failed migrations.

---

## 8) Rollback & Post-deploy maintenance

- If a release fails, rollback to previous Vercel deployment (Vercel keeps history).
- For DB migration rollbacks, be careful: prefer backward-compatible migrations. If needed, restore DB from backup.

---

## 9) Optional: CI for automatic deploys (high-level)

- Create GitHub Actions that run `npm ci`, `npm run build`, run tests/lint, and deploy to Vercel (via Vercel integration) on merges to `main`.
- For Supabase migrations and functions, you can add CI steps that call `supabase` CLI commands to apply migrations and deploy functions — store `SUPABASE_SERVICE_ROLE_KEY` as an encrypted GitHub Secret and use it only in protected runs.

Example GitHub Actions notes:
- Use `webfactory/ssh-agent` or Vercel/GitHub integration to trigger Vercel builds.
- Use `supabase/cli-action` or install supabase CLI in the runner for migrations/functions deploys.

---

## 10) Troubleshooting tips

- If frontend shows network errors: verify VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are set correctly in Vercel.
- If Edge Functions return 401/403: check the Authorization header passed from the frontend, and verify function environment variables (SUPABASE_* keys).
- If orders fail: inspect the RPC `create_order_with_items` exists and functions' logs for detailed errors.

---

If you'd like, I can now:
- Add a GitHub Actions workflow to this repo that builds the frontend and runs migration steps (you'll provide secrets), or
- Create a short `scripts/deploy.sh` (for local use) that runs the supabase CLI commands and reminds you to set envs.

Tell me which one you want next and I'll add it.
