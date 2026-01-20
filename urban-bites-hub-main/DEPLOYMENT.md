Deployment flow (staging → prod)
--------------------------------
- Apply migrations to a fresh staging database; run smoke tests (signup, admin browse, RLS denial for non-owners, order lifecycle, trigger timestamp updates).
- Promote the exact migration set to production; no ad-hoc SQL.
- Verify Edge Functions with service-role key only inside the server environment.

Migration rollback strategy
---------------------------
- Migrations are forward-only.
- If a migration fails:
  - Fix the migration script.
  - Re-run on staging.
  - Apply the corrected migration to production.
- Avoid manual SQL edits in production to keep drift out.

Pre-deploy checklist
--------------------
- CI green, including secret scans (see `scripts/ci-guards.sh`).
- No `.env` files tracked in git.
- No `SUPABASE_SERVICE_ROLE_KEY` present in client code.
- Staging parity confirmed (schema + extensions + RLS).
