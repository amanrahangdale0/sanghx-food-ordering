# Complete Deployment Guide: Urban Bites Hub on Vercel + Supabase
## Step-by-Step Instructions with All Details

---

## TABLE OF CONTENTS
1. [Part 1: Create Supabase Project & Get API Keys](#part-1-create-supabase-project--get-api-keys)
2. [Part 2: Get Resend API Key (for Email)](#part-2-get-resend-api-key-for-emails)
3. [Part 3: Deploy to Supabase](#part-3-deploy-to-supabase)
4. [Part 4: Create Vercel Project](#part-4-create-vercel-project)
5. [Part 5: Configure Environment Variables in Vercel](#part-5-configure-environment-variables-in-vercel)
6. [Part 6: Deploy to Vercel](#part-6-deploy-to-vercel)
7. [Part 7: Test Your Application](#part-7-test-your-application)

---

# PART 1: CREATE SUPABASE PROJECT & GET API KEYS

## Step 1.1: Create a Supabase Account
1. Go to **https://app.supabase.com**
2. Click **"Sign Up"**
3. Sign up using:
   - Email address
   - Google account
   - GitHub account
4. Verify your email if needed

## Step 1.2: Create a New Supabase Project
1. After login, click **"New Project"** (or **"+"** button)
2. Fill in the form:
   - **Project Name**: `urban-bites-hub` (or your preferred name)
   - **Database Password**: Create a strong password (save this somewhere safe!)
   - **Region**: Choose closest to your users (e.g., US East)
   - **Pricing Plan**: Choose "Free" to start
3. Click **"Create New Project"**
4. **Wait 2-5 minutes** for the database to be created

## Step 1.3: Get Your Supabase API Keys
Once your project is ready, find your API keys:

### How to Get VITE_SUPABASE_URL:
1. In Supabase dashboard, click **Settings** (gear icon) in left sidebar
2. Click **"API"** under settings
3. Look for **Project URL** at the top
4. Copy it - it looks like: `https://xxxxxx.supabase.co`
5. **Save this as**: `VITE_SUPABASE_URL`

### How to Get VITE_SUPABASE_ANON_KEY:
1. In the same **Settings → API** page
2. Under **"Project API keys"** section, find the row labeled **"anon"**
3. Copy the long key (starts with `eyJ...`)
4. **Save this as**: `VITE_SUPABASE_ANON_KEY`

### How to Get SUPABASE_SERVICE_ROLE_KEY (for Edge Functions only):
1. In the same **Settings → API** page
2. Look for the **"service_role"** key (below the anon key)
3. Click to reveal it
4. Copy the long key
5. **This key is VERY SENSITIVE** - only use in Supabase functions, NEVER in frontend code
6. **Save this as**: `SUPABASE_SERVICE_ROLE_KEY`

---

# PART 2: GET RESEND API KEY (FOR EMAILS)

## Step 2.1: Create Resend Account
1. Go to **https://resend.com**
2. Click **"Get Started"** or **"Sign Up"**
3. Sign up with your email
4. Verify your email

## Step 2.2: Get Resend API Key
1. In Resend dashboard, click **"API Keys"** in left sidebar
2. Click **"Create API Key"** button
3. Name it: `Urban Bites Hub` (optional)
4. Copy the key (looks like: `re_xxxxxxxxxxxxx`)
5. **Save this as**: `RESEND_API_KEY`

---

# PART 3: DEPLOY TO SUPABASE

## Step 3.1: Install Supabase CLI (Required)
Open **Windows PowerShell** and run:

```powershell
npm install -g supabase
```

Wait for it to finish.

## Step 3.2: Login to Supabase CLI
In PowerShell, run:

```powershell
supabase login
```

This will:
1. Open your browser
2. Ask for permission
3. Click **"Authorize"**
4. Return to PowerShell (it will show "Logged in successfully")

## Step 3.3: Navigate to Your Project Folder
In PowerShell, run:

```powershell
cd "C:\Users\amanr\Documents\Codes\Project-food-startup-main\urban-bites-hub-main-111\urban-bites-hub-main"
```

## Step 3.4: Get Your Project Reference
1. Go back to Supabase dashboard
2. Click **Settings** (gear icon)
3. Look for **"Project Ref"** at the top
4. Copy it (looks like: `abcdefghijklmnop`)
5. **Remember this - you'll use it below**

## Step 3.5: Link Your Project
In PowerShell, run (replace `<project-ref>` with your actual project ref):

```powershell
supabase link --project-ref <project-ref>
```

Example:
```powershell
supabase link --project-ref abcdefghijklmnop
```

## Step 3.6: Apply Database Migrations
In PowerShell, run:

```powershell
supabase db push
```

This will:
1. Read all migration files from `supabase/migrations/` folder
2. Apply them to your Supabase database
3. Show you progress

**Wait for it to complete** (may take 1-2 minutes)

## Step 3.7: Deploy Edge Functions
Edge Functions are small server programs. Deploy them one by one:

### Deploy create-order function:
```powershell
supabase functions deploy create-order --project-ref <project-ref>
```

### Deploy admin-approve function:
```powershell
supabase functions deploy admin-approve --project-ref <project-ref>
```

### Deploy admin-intervention function:
```powershell
supabase functions deploy admin-intervention --project-ref <project-ref>
```

### Deploy delivery-jobs function:
```powershell
supabase functions deploy delivery-jobs --project-ref <project-ref>
```

## Step 3.8: Set Environment Variables in Supabase Functions
1. Go to Supabase dashboard
2. Click **Functions** in left sidebar
3. For each function (create-order, admin-approve, etc.):
   - Click the function name
   - Click **"Settings"** tab
   - Add these secrets:

| Key | Value | Where to Get |
|-----|-------|--------------|
| SUPABASE_URL | `https://<project-ref>.supabase.co` | Your Project URL from Step 1.3 |
| SUPABASE_ANON_KEY | Your anon key | From Step 1.3 |
| SUPABASE_SERVICE_ROLE_KEY | Your service role key | From Step 1.3 |
| RESEND_API_KEY | Your Resend key | From Step 2.2 |
| DAILY_ORDER_LIMIT_PER_USER | `5` | (Or your preferred number) |

---

# PART 4: CREATE VERCEL PROJECT

## Step 4.1: Create Vercel Account
1. Go to **https://vercel.com**
2. Click **"Sign Up"**
3. Choose sign-up method:
   - GitHub (recommended - easier deployment)
   - Email
   - GitLab

## Step 4.2: Connect Your GitHub Repository
1. After signing up, click **"New Project"** button
2. Click **"Import Git Repository"**
3. Find and select your repository:
   - Look for: `urban-bites-hub-main` (or your repo name)
   - Click it to import

## Step 4.3: Configure Project
In the configuration screen:
1. **Framework**: Leave as **"Other"** (Vite is auto-detected)
2. **Build Command**: Should show `npm run build`
3. **Output Directory**: Should show `dist`
4. **Environment Variables**: We'll add these next (don't add yet)
5. Click **"Deploy"** to create the project

**Wait for initial deploy to complete** (it may fail due to missing env vars - that's okay)

---

# PART 5: CONFIGURE ENVIRONMENT VARIABLES IN VERCEL

## Step 5.1: Go to Vercel Project Settings
1. In Vercel dashboard, click your project
2. Click **"Settings"** tab (top right)
3. Click **"Environment Variables"** in left sidebar

## Step 5.2: Add Environment Variables
For each variable below, click **"Add New"** and fill in:

### Variable 1: VITE_SUPABASE_URL
- **Name**: `VITE_SUPABASE_URL`
- **Value**: Your Supabase URL (from Step 1.3)
  - Example: `https://abcdefghijklmnop.supabase.co`
- **Environment**: Check `Production`, `Preview`, and `Development`
- Click **"Add"**

### Variable 2: VITE_SUPABASE_ANON_KEY
- **Name**: `VITE_SUPABASE_ANON_KEY`
- **Value**: Your anon key (from Step 1.3)
- **Environment**: Check `Production`, `Preview`, and `Development`
- Click **"Add"**

### Variable 3: VITE_GOOGLE_MAPS_API_KEY (Optional)
If you use Google Maps:
- **Name**: `VITE_GOOGLE_MAPS_API_KEY`
- **Value**: Your Google Maps API key
- **Environment**: Check `Production`, `Preview`, and `Development`
- Click **"Add"**

**Important**: Do NOT add `SUPABASE_SERVICE_ROLE_KEY` in Vercel (it's only for backend)

## Step 5.3: Redeploy with New Environment Variables
1. In Vercel dashboard, click **"Deployments"** tab
2. Find the most recent failed deployment
3. Click the **"..."** menu
4. Click **"Redeploy"**
5. Leave settings as default
6. Click **"Redeploy"**

**Wait for deployment to finish** (5-10 minutes)

---

# PART 6: DEPLOY TO VERCEL

## Option A: Automatic Deploy (Recommended)
Once your GitHub is connected to Vercel:
1. Any push to your `main` branch auto-deploys
2. Pull requests create preview deployments
3. No manual action needed

## Option B: Manual Deploy
1. Go to Vercel dashboard
2. Click your project
3. Click **"Deployments"** tab
4. Click **"Redeploy"** on any previous deployment
5. Vercel will pull latest code and rebuild

---

# PART 7: TEST YOUR APPLICATION

## Step 7.1: Access Your Application
1. Go to Vercel dashboard
2. Click your project
3. Look for your deployment URL (looks like: `https://urban-bites-hub.vercel.app`)
4. Click the link or copy and paste in browser

## Step 7.2: Run Basic Tests

### Test 1: Page Loads
- Does the home page load?
- No red errors in browser console?
- ✅ If yes → GOOD

### Test 2: Sign Up / Register
1. Click **"Sign Up"** or go to `/auth`
2. Enter email and password
3. Submit
4. Check email for verification link
5. Verify and complete profile
6. ✅ If successful → GOOD

### Test 3: Browse Restaurants
1. Go to home page
2. See restaurant list?
3. Can click on a restaurant?
4. ✅ If yes → GOOD

### Test 4: Place an Order
1. Go to a restaurant
2. Add items to cart
3. Click checkout
4. Complete order
5. Check your Supabase database:
   - Go to Supabase dashboard
   - Click **"SQL Editor"**
   - Run: `SELECT * FROM orders ORDER BY created_at DESC LIMIT 1;`
   - Do you see your order?
   - ✅ If yes → GOOD

### Test 5: Check Admin Functions (Optional)
1. Sign in as admin user
2. Try admin approval flow
3. Check Supabase function logs:
   - Supabase dashboard → **Functions** → Click function
   - Click **"Logs"** tab
   - Any errors?
   - ✅ If no errors → GOOD

---

# TROUBLESHOOTING GUIDE

## Problem: "Cannot connect to Supabase" / Network Error
**Solution**:
1. Check Vercel environment variables are set correctly
2. Verify `VITE_SUPABASE_URL` format: should be `https://xxx.supabase.co`
3. Verify `VITE_SUPABASE_ANON_KEY` is complete (long string)
4. Redeploy in Vercel after fixing

## Problem: "Authentication failed" / Cannot sign up
**Solution**:
1. Check that email provider is enabled in Supabase
2. Go to Supabase dashboard → Authentication (left sidebar)
3. Click **"Providers"**
4. Make sure **"Email"** is enabled
5. Redo the deploy process

## Problem: Emails not sending (Admin approval)
**Solution**:
1. Check `RESEND_API_KEY` is set in Supabase function settings
2. Verify key is correct from Resend dashboard
3. Check function logs in Supabase for errors
4. Resend may have domain restrictions - check Resend dashboard

## Problem: Database errors in console
**Solution**:
1. Go to Supabase dashboard
2. Click **"SQL Editor"**
3. Check if tables exist
4. If migrations didn't apply, run: `supabase db push` again

## Problem: "Edge Function not found" error
**Solution**:
1. Check all functions deployed correctly
2. Run: `supabase functions list --project-ref <project-ref>`
3. You should see: create-order, admin-approve, admin-intervention, delivery-jobs
4. If missing, redeploy them

---

# QUICK REFERENCE: ALL ENVIRONMENT VARIABLES

| Variable Name | Where Used | Where to Get It |
|---------------|-----------|-----------------|
| VITE_SUPABASE_URL | Frontend | Supabase → Settings → API → Project URL |
| VITE_SUPABASE_ANON_KEY | Frontend | Supabase → Settings → API → anon key |
| VITE_GOOGLE_MAPS_API_KEY | Frontend (maps) | Google Cloud Console |
| SUPABASE_SERVICE_ROLE_KEY | Edge Functions only | Supabase → Settings → API → service_role key |
| RESEND_API_KEY | Edge Functions | Resend.com → API Keys |

---

# FINAL CHECKLIST

- [ ] Supabase project created
- [ ] API keys copied and saved
- [ ] Resend account created and API key copied
- [ ] Supabase CLI installed and logged in
- [ ] Database migrations applied
- [ ] Edge Functions deployed
- [ ] Edge Function environment variables set
- [ ] Vercel project created
- [ ] Environment variables added to Vercel
- [ ] Application deployed and accessible
- [ ] Basic tests passed
- [ ] Emails working (if using Resend)

---

# NEED HELP?

If something doesn't work:
1. Check the **Troubleshooting Guide** above
2. Check Supabase logs: Dashboard → Functions → Click function → Logs
3. Check browser console: Right-click → Inspect → Console tab
4. Check Vercel logs: Dashboard → Deployments → Click deployment → Logs
5. Re-read the step that failed and try again

**Good luck! 🚀**
