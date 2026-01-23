# Urban Bites Hub - Project Guide & Architecture

## 1. Project Overview
Urban Bites Hub is a multi-role food delivery platform connecting Customers, Restaurants, Delivery Partners, and Admins. It is built with **React (Vite)**, **Supabase** (Auth, Database, Realtime, Edge Functions), and **Tailwind CSS**.

## 2. Data Structure & Flow

### Core Tables
*   **`profiles`**: Stores user details (name, phone, email). Linked to `auth.users`.
*   **`restaurants`**: Restaurant details, owner_id, status (pending/approved/active).
*   **`menu_items`**: Food items linked to restaurants.
*   **`orders`**: Central transaction table. Links Customer, Restaurant, and Delivery Partner.
*   **`notifications`**: Stores system alerts for users.
*   **`admin_actions`** & **`system_errors`**: Audit logs for admin activities and system failures.

### Data Flow
1.  **Auth**: User signs up -> `handle_new_user` trigger creates `profile` and assigns `customer` role.
2.  **Ordering**:
    *   Customer creates Order (Status: `pending`).
    *   Restaurant receives Realtime update.
    *   Restaurant Accepts -> Status: `preparing`.
    *   Delivery Partner Assigned -> Status: `picked_up`.
    *   Delivered -> Status: `delivered`.
3.  **Money**: Order value is split (Commission vs Payout) - *Logic in Finance Panel*.

## 3. OTP & Verification System

### Admin Verification
*   **Mechanism**: Custom Email OTP via **Resend**.
*   **Flow**:
    1.  Admin logs in.
    2.  Frontend triggers `admin-verify` Edge Function (`action: 'start'`).
    3.  Edge Function generates code, stores in DB (hashed or temp), and sends email via `Resend`.
    4.  Admin enters code -> Edge Function verifies (`action: 'verify'`).
*   **Code Location**: `supabase/functions/admin-verify/index.ts`

### Customer/Partner Auth
*   **Mechanism**: Native Supabase Auth (Phone/Email).
*   **Flow**: Handled entirely by Supabase's built-in Auth GoTrue server.

## 4. Notification System

### Architecture
The notification system is **Event-Driven** using Database Triggers and Realtime Subscriptions.

### 1. Generating Notifications (Backend)
*   **Trigger**: `handle_order_status_notifications` (PL/pgSQL function).
*   **Event**: Watches the `orders` table for `UPDATE`.
*   **Logic**:
    *   If `status` changes (e.g., `pending` -> `accepted`), a new row is inserted into the `notifications` table.
    *   **Recipients**:
        *   Customer: Notified on Accept/Reject/Pickup/Delivery.
        *   Restaurant: Notified on New Order/Cancellation.
*   **File**: `supabase/migrations/20260122000002_notifications_trigger.sql`

### 2. Delivering Notifications (Frontend)
*   **Component**: `NotificationBell` (`src/components/ui/notifications.tsx`).
*   **Mechanism**:
    *   Fetches initial unread count.
    *   Subscribes to `notifications` table via `realtimeGuard` channel.
    *   Event: `postgres_changes` (INSERT) filter by `user_id`.
    *   On new event: Updates badge count and list.

## 5. Recent Changes (Migration 20260123000006+)
*   **Bulletproof Signup**: Improved trigger to handle missing metadata and ensure Profile creation never fails.
*   **Menu Approval**: New workflow where menu items must be approved by Admin.
*   **Restaurant Features**: Added `is_veg`, `featured`, and `type` (Restaurant vs Grocery) flags.

## 6. Troubleshooting
*   **Migration Errors**: If `duplicate key value` occurs in `schema_migrations`, use `supabase migration repair --status applied <version>`.
*   **Realtime Issues**: Check `ConnectionStatus` component and console logs for `realtimeGuard`.
