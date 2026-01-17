# Welcome to your Lovable project

## Project info

**URL**: https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and click on Share -> Publish.

## Can I connect a custom domain to my Lovable project?

Yes, you can!

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.

Read more here: [Setting up a custom domain](https://docs.lovable.dev/features/custom-domain#custom-domain)

## Deployment checklist (production readiness)

Before you publish this application to production, follow this checklist to ensure it's secure, reliable and operable:

- 1) Supabase project & schema
	- Create a Supabase project and apply the SQL migrations from `supabase/migrations/` so tables, indexes and RPCs (e.g. `create_order_with_items`, `get_user_role`) exist.

- 2) Edge Functions
	- Deploy the Deno-based Edge Functions under `supabase/functions/` using the Supabase CLI (`supabase functions deploy ...`).
	- Configure their environment variables in the Supabase dashboard (see `.env.example` for names).

- 3) Secrets & removal of sensitive files
	- This repo previously included a `.env` file. Do NOT commit secrets. Use the provided `.env.example` and add your real values into a local `.env` (which is ignored by git) or store them in your host provider's secret manager.
	- Rotate any keys that may have been exposed.

- 4) Environment variables (minimum)
	- Frontend (build-time): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
	- Edge Functions (server-side): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY` (optional), `DAILY_ORDER_LIMIT_PER_USER` (optional)

- 5) RLS & Security Policies
	- Verify Row-Level Security (RLS) policies on your Supabase tables. Ensure the client cannot access or modify privileged rows. Use RPCs and service role keys for privileged operations only.

- 6) CORS & allowed origins
	- Restrict CORS in Edge Functions to your production origins instead of using `*`.

- 7) External services
	- Configure any required third-party services (email provider, Google Maps API, payment gateway) and add their keys to your secret manager.

- 8) Build and host
	- Build the frontend (`npm run build`) and host on a static host (Vercel, Netlify, Cloudflare Pages, or S3+CDN). Set the Vite env vars in the hosting platform's secrets.

- 9) Monitoring and backups
	- Enable DB backups and set up application error monitoring (Sentry or similar) and alerting for production.

- 10) Testing
	- Run a smoke test for these flows: sign up/login, complete profile, create order (place order), admin approval flow, and order tracking.

If you want, I can:

- Remove any remaining committed secrets (already removed `.env`) and add a short README deploy runbook tailored to Vercel + Supabase.
- Create a small GitHub Actions workflow to build the frontend and optionally run supabase CLI deploy steps (you'll need to provide secrets in GitHub).

See `.env.example` for the minimal environment variables and the repo root for migration and function code.
