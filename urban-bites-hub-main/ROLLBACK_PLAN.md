# Rollback Plan & Emergency Procedures

## 1. Pre-Deployment Backup
Before applying any new migrations, ensure a full database backup is taken.
```bash
supabase db dump -f backup_$(date +%Y%m%d).sql
```

## 2. Rollback Steps (Per Feature)

### Critical Notifications (Migration 20260122000009)
If the notification trigger is causing issues (e.g., failing transactions due to queue insert errors):
1. **Disable the Trigger**:
   ```sql
   DROP TRIGGER IF EXISTS on_order_status_change_notification ON public.orders;
   ```
2. **Revert Function**:
   Run the previous version of `handle_order_status_notifications` (from Migration 20260122000002).

### Delivery Abuse Prevention (Migration 20260122000005)
If legitimate drivers are being blocked:
1. **Reset Driver Status**:
   ```sql
   UPDATE public.delivery_partners 
   SET consecutive_rejections = 0, penalty_until = NULL, is_online = true 
   WHERE id = [partner_uuid];
   ```
2. **Disable Penalty Logic**:
   Update `reject_delivery_request` function to remove the penalty block (lines 134-147 in migration file).

### Rate Limiting (Migration 20260122000004)
If valid users are getting blocked:
1. **Clear Rate Limits**:
   ```sql
   TRUNCATE TABLE public.rate_limits;
   ```
2. **Emergency Disable**:
   Update `check_rate_limit` function to always return `true`.
   ```sql
   CREATE OR REPLACE FUNCTION public.check_rate_limit(key_name TEXT, limit_count INTEGER, window_interval INTERVAL)
   RETURNS BOOLEAN LANGUAGE plpgsql AS $$ BEGIN RETURN true; END; $$;
   ```

## 3. Emergency Disable Switches

### Disable All Notification Triggers
```sql
ALTER TABLE public.orders DISABLE TRIGGER on_order_status_change_notification;
```

### Disable Rate Limiting Globally
```sql
UPDATE public.system_config SET value = 'false' WHERE key = 'enable_rate_limiting'; 
-- (Requires implementing system_config check in check_rate_limit, currently manual override via function replace is faster)
```

### Reset All Delivery Penalties
```sql
UPDATE public.delivery_partners SET penalty_until = NULL, consecutive_rejections = 0;
```
