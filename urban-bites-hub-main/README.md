
This is Sangh-X Made and Manage By Aman

## Project info

**URL**: 

## How can I edit this code?

There are several ways of editing your application.



**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Urban Bites Hub — Project Overview & Deployment Guide

This repository contains a Vite + React frontend and Supabase backend (Postgres + Deno Edge Functions). This README explains the architecture, how to run and deploy the app (Vercel + Supabase), environment variable mapping, the CI/CD workflow, database migrations, security notes, pros/cons, and troubleshooting steps.

Keep this file as your single source of truth when preparing staging/production deployments.

Contents
- Project summary
- Architecture (frontend, backend, DB, functions)
- Environment variables (exact names + where to set them)
- Local development: run & test
- Database migrations and ordering
- Deploying to Supabase (DB + Edge Functions)
- Deploying the frontend to Vercel
- GitHub Actions CI explanation
- Security checklist & best practices
- Pros, cons, and known issues
- Troubleshooting and FAQs

--------------------------------------------------------------------------------

Project summary
---------------

- Name: Urban Bites Hub (repo: `sangh-x`)
- Frontend: Vite + React + TypeScript + Tailwind + shadcn UI components
- Backend: Supabase Postgres (migrations under `supabase/migrations/`) + Deno-based Edge Functions (`supabase/functions/`)
- Purpose: Food ordering platform with profiles, restaurants, delivery partners, orders, admin workflows and order tracking.

Architecture (high level)
-------------------------

- Client (browser)
	- `src/` contains the React app. It builds to `dist/` using `npm run build`.
	- Uses `import.meta.env.VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to initialize the Supabase JS client.

- Backend (Supabase)
	- Postgres DB with RLS (Row Level Security), migrations in `supabase/migrations/` (ordered 0001..0006)
	- Edge Functions in `supabase/functions/` (Deno). They run server-side and may use `SUPABASE_SERVICE_ROLE_KEY` and other server-only secrets.

- CI/CD
	- GitHub Actions workflow builds the frontend and can optionally deploy migrations / functions using the Supabase CLI. CI uses GitHub Secrets for sensitive values.

Environment variables (where to set them)
--------------------------------------

Below is an annotated mapping of the variables you likely see in `.env.example`. For each variable I list: purpose, where it should be set (local `.env`, Vercel, Supabase, GitHub Actions), and whether it is client-exposed.

- VITE_SUPABASE_URL
	- Purpose: Supabase project URL (used by client). Example: `https://xyz.supabase.co`
	- Where: Vercel (Project -> Environment Variables) for build & runtime; local `.env` for dev
	- Client-exposed: Yes (VITE_ prefix means bundled into client)

- VITE_SUPABASE_ANON_KEY (a.k.a. anon/public key)
	- Purpose: Public/anon key for client usage
	- Where: Vercel (VITE_ prefix), local `.env`
	- Client-exposed: Yes
	- Note: This is the same as "anon key" or "publishable key" in Supabase dashboard

- SUPABASE_ANON_KEY
	- Purpose: Same as publishable - sometimes used server-side conveniences
	- Where: Vercel or Supabase function envs
	- Client-exposed: typically yes but prefer VITE_ prefix for client

- SUPABASE_SERVICE_ROLE_KEY
	- Purpose: Full-privilege service role key — DO NOT expose to clients
	- Where: Supabase project secrets (Dashboard) for Edge Functions, GitHub Secrets for CI; or Vercel server-only envs if running server code on Vercel
	- Client-exposed: NO (never use VITE_ prefix)

- RESEND_API_KEY
	- Purpose: Resend (email) API key (server-side email sending)
	- Where: Supabase function envs or Vercel server envs (server-only)
	- Client-exposed: NO

- DAILY_ORDER_LIMIT_PER_USER (or other numeric config)
	- Purpose: App config used by functions
	- Where: Supabase function envs or Vercel envs depending where logic runs
	- Client-exposed: Depends. If used only by server, keep server-only.

- OTHER_SERVICE_KEYS (Stripe, Google Maps, Twilio, SENTRY_DSN, etc.)
	- Follow the same rules: Payment & sensitive APIs are server-only; maps or public SDK keys may be client-visible if intended.

Where to store secrets safely
- Local dev: use `.env` or `.env.local` (gitignored). Keep `.env.example` committed only.
- Vercel: Project Settings → Environment Variables. Add names exactly (use VITE_ prefix for client-exposed vars).
- Supabase Edge Functions: Set secrets in the Supabase Dashboard under Functions → Environment variables / Secrets, or pass via Supabase CLI during deploy.
- GitHub Actions: Put secrets into repository Settings → Secrets and reference in your workflow.

Local development (quickstart)
----------------------------

1. Install dependencies and run dev server:

```powershell
cd path/to/urban-bites-hub-main
npm install
npm run dev
```

2. Provide a local `.env` (copy `.env.example` → `.env`) and fill values. Example minimal values:

```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=__server_only__
RESEND_API_KEY=__server_only__
```

3. Visit the dev server URL shown by Vite (usually http://localhost:5173).

Database migrations (what's in `supabase/migrations/`)
-------------------------------------------------

The repository uses an ordered migration series (0001..0006):

- `0001_base.sql` — extensions (pgcrypto), enums, helper functions
- `0002_core_tables.sql` — CREATE TABLE statements
- `0003_alter_tables.sql` — ALTERs, constraints (now guarded with DO blocks for idempotency)
- `0004_rls.sql` — enable RLS and create policies
- `0005_functions.sql` — SECURITY DEFINER functions / RPCs
- `0006_triggers_and_seed.sql` — triggers, seed data

Important: We replaced fragile `IF NOT EXISTS` DDL statements with DO blocks that query `pg_type` / `pg_constraint` for portability with Supabase SQL runner. Test these migrations against a staging project before production.

Applying migrations locally vs on Supabase
- Use the Supabase CLI (recommended) to push migrations to your Supabase project.
- Example (PowerShell):

```powershell
# login and set project
supabase login
supabase projects list
supabase db push --project-ref your-project-ref
```

Or use `supabase` CLI commands from CI to apply `supabase/migrations/` in order.

Deploying Edge Functions
------------------------

Edge Functions are under `supabase/functions/` and are Deno-based. They require server-only envs (e.g., `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`) when deployed.

From your machine (using Supabase CLI):

```powershell
supabase login
cd supabase/functions/create-order
supabase functions deploy create-order --project-ref your-project-ref
```

Then set function environment variables in the Supabase Dashboard (or use `supabase secrets` / `supabase link` if supported):

```powershell
supabase secrets set RESEND_API_KEY=sk_... --project-ref your-project-ref
```

Deploying frontend to Vercel (recommended)
----------------------------------------

1. Create a Vercel project and connect it to this GitHub repo.
2. In Vercel Project Settings → Environment Variables, add the client vars:
	 - `VITE_SUPABASE_URL` (Production, Preview, Development)
	 - `VITE_SUPABASE_ANON_KEY`
3. Add server-only envs if you host server logic on Vercel (not required if all server code runs inside Supabase):
	 - `SUPABASE_SERVICE_ROLE_KEY` (mark as "Secret" / server-only in Vercel)
	 - `RESEND_API_KEY`
4. Trigger a deployment by pushing to `main` (or connect to the desired branch).

PowerShell Vercel CLI (optional):

```powershell
npm i -g vercel
vercel login
vercel --prod
```

CI / GitHub Actions (what the workflow does)
-------------------------------------------

The repository includes a GitHub Actions workflow that:

- Installs Node and dependencies
- Builds the frontend (`npm run build`) and optionally runs tests
- Optionally installs the Supabase CLI (pinned version via repo secret) to deploy migrations/functions
- Uses GitHub Secrets for `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ACCESS_TOKEN`, and the supabase-cli version pin

Key notes on CI secrets:
- Add `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_ACCESS_TOKEN` to the repo's Secrets if CI will run DB migrations or deploy functions
- Keep the supabase CLI version pinned in a secret (or in the workflow file) to ensure reproducible installs

Security checklist (must do before production)
--------------------------------------------

1) Never commit `.env` with real secrets. Keep `.env` in `.gitignore`.
2) Store service keys (`SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, payment provider secrets) as server-only secrets in Supabase, Vercel, and GitHub Actions.
3) Verify Row-Level Security (RLS) policies for each table. Ensure only allowed roles can perform sensitive actions.
4) Protect admin routes with server-side checks (RPCs or SECURITY DEFINER functions) not client-side checks alone.
5) Limit CORS to production origins for Edge Functions.
6) Rotate keys if they were ever committed or leaked.

Pros, cons, and known issues
---------------------------

Pros
- Modern stack (Vite, React, TypeScript) for fast dev and small bundles
- Supabase provides integrated Postgres + Auth + Edge Functions reducing infra overhead
- Clear migration ordering (0001..0006) improves safety and repeatability

Cons / Risks
- Service role keys are powerful — accidental exposure can be catastrophic
- Supabase Edge Functions are Deno-based; local debugging/replication may differ from production behavior
- Some Postgres DDL variations require guarded DO-blocks (we already replaced a few) — test migrations on staging

Known issues to watch for
- If you previously committed a `.env`, rotate all keys and ensure no lingering secrets exist in Git history
- Some SQL statements that use `IF NOT EXISTS` may not be accepted by the Supabase SQL runner — we converted common patterns, but scan other migrations if you added custom SQL

Testing & verification checklist (staging)
-----------------------------------------

1) Create a fresh Supabase staging project
2) Set project-level secrets: `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, any third-party keys
3) Apply migrations (0001 → 0006) and confirm no SQL errors
4) Deploy Edge Functions and verify they can access secrets
5) Deploy the frontend with the Vite `VITE_` env vars
6) Smoke test flows: signup/login, create & view orders, admin approval, order tracking

Troubleshooting tips
--------------------

- Migration syntax error mentioning `IF NOT EXISTS` near `NOT`: replace unsupported constructs with DO blocks that query `pg_type` or `pg_constraint` (done for many statements already)
- Edge Functions logging: check Supabase Functions logs in the Dashboard to see runtime errors and missing envs
- CORS errors: ensure Edge Functions allow your frontend origin
- Client auth fails: ensure correct `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Vercel settings and that RLS policies permit the intended flows

Next steps I can take for you
----------------------------

- Annotate `supabase/.env.example` with exact guidance (server-only vs client), and update `README.md` accordingly (I already included the mapping here). I can edit `.env.example` now.
- Scan the `supabase/migrations/` directory for remaining fragile `IF NOT EXISTS` patterns and convert them to guarded DO-blocks (automated fixes).
- Add a small GitHub Actions workflow or tweak the existing one to run `supabase db push` and `supabase functions deploy` using repo secrets.

Contact / credits
-----------------

If you want, I can perform the env annotation and migration scan automatically. Tell me which of the "Next steps" you want me to do now and I'll apply the changes.

--------------------------------------------------------------------------------

Completion summary
------------------

This README replaces the previous generic template with project-specific guidance: architecture, environment mapping, local dev, migration ordering, detailed Vercel + Supabase deployment notes, CI explanation, and security checklist. Follow the staging checklist before production deploys. If you want, I will now annotate `.env.example` and scan migrations for more DDL compatibility fixes.

