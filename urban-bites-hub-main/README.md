# SANGHX - Food Delivery Platform

## 🚀 Project Overview
SANGHX is a neighborhood-first food delivery platform built by students to make ordering simple, fast, and reliable. It connects Customers, Restaurants, and Delivery Partners in a seamless ecosystem.

### Tech Stack
- **Frontend:** React + Vite + TypeScript + Tailwind CSS + Shadcn/UI
- **Backend:** Supabase (PostgreSQL, Auth, Edge Functions, Realtime, Storage)
- **Deployment:** Vercel (Frontend) + Supabase (Backend)

---

## 🛠️ Environment Setup

This project requires environment variables to connect to Supabase.

### 1. Create a `.env` file
Copy the example file and rename it to `.env`:
```bash
cp .env.example .env
```

### 2. Configure Variables
Open `.env` and fill in your Supabase credentials:

```properties
# Required for the app to load
VITE_SUPABASE_URL="https://your-project-ref.supabase.co"
VITE_SUPABASE_ANON_KEY="your_supabase_anon_key"

# Optional: Add your project ID if using specific scripts
VITE_SUPABASE_PROJECT_ID="your_project_id"
```

> **⚠️ CRITICAL:** If these variables are missing, the application will **crash with a blank screen** on launch.

---

## 📦 Deployment Guide

### 1. Supabase Backend
1. Create a new Supabase project.
2. Link your project: `npx supabase link --project-ref your-project-id`
3. Push database migrations: `npx supabase db push`
4. Deploy Edge Functions: `npx supabase functions deploy`

### 2. Vercel Frontend
1. Import the project into Vercel.
2. **Add Environment Variables in Vercel Settings:**
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Deploy.

---

## 🔄 Data Flow Architecture

1. **Customer** places an order via `Checkout.tsx`.
   - Record created in `orders` table.
   - `notifications` triggered via Database Triggers.
2. **Restaurant** receives the order in `RestaurantDashboard.tsx`.
   - Realtime subscription updates the UI.
   - Owner accepts/rejects. Status updates to `preparing`.
3. **Delivery Partner** sees the job in `DeliveryDashboard.tsx`.
   - Can only see orders marked `ready_for_pickup`.
   - Accepts job -> Status `out_for_delivery`.
4. **Admin** oversees all in `AdminDashboard.tsx`.
   - Can verify restaurants/drivers.
   - Protected by `check_admin_status` RPC.

---

## 🐛 Troubleshooting

### 🚨 Blank Screen on Load
- **Cause:** Missing `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY`.
- **Fix:** Check your `.env` file (local) or Vercel Environment Variables (production).
- **Check:** Open Browser Console (F12). If you see `Uncaught Error: Missing required Supabase environment variables`, this is the cause.

### ♾️ Infinite Loading Spinner
- **Cause:** Auth session check failing silently or network timeout.
- **Fix:** Check network connection to Supabase.

### 🚫 "Access Denied" or Redirect loop
- **Cause:** `user_roles` mismatch or RLS policy blocking access.
- **Fix:** Ensure your user has the correct role in the `user_roles` table.

---

## 🛡️ Security
- **RLS (Row Level Security):** Enabled on all tables. Users can only access their own data.
- **Admin Access:** strictly controlled via `admin` role and email whitelist.
- **Service Keys:** NEVER used in the frontend. Only used in secure Edge Functions.
