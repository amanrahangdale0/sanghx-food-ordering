Role & access model (important)
--------------------------------
- Anonymous users: read-only access to public/approved data only.
- Authenticated users: access limited to their own rows via RLS policies.
- Admin users: access goes through SECURITY DEFINER helpers that disable RLS and enforce role checks server-side.
- Service-role: used **only** inside Edge Functions/CI pipelines; never exposed to clients.

Edge Function security model
----------------------------
- Edge Functions authenticate requests via JWTs/headers and call the database with least privilege.
- Service-role key is used **only** inside trusted server logic for system operations.
- Clients must not call the database directly for privileged actions; they invoke Edge Functions instead.

Service-role blast radius warning
---------------------------------
⚠️ **WARNING:** `SUPABASE_SERVICE_ROLE_KEY` bypasses all RLS. Never expose it to:
- client-side code
- browser environment variables
- public CI logs

Threat model highlights
-----------------------
- Data isolation is enforced by RLS; helper functions disable RLS only for system/admin paths.
- Triggers/functions do not depend on auth context and disable RLS internally to avoid recursion.
- Admin abuse prevention: admin access is mediated by `has_role`/`get_user_role` SECURITY DEFINER helpers with RLS off; admin actions are logged in `admin_actions` (policy-restricted).

Recovery stance
---------------
- Migrations are forward-only; fixes are applied via new migrations, never manual hot edits.
