# QA Checklist & Test Scenarios

## 1. Security & Abuse Prevention

### Rate Limiting
- [ ] **OTP Resend**: Try to resend OTP > 3 times in 1 minute.
  - *Expected*: Error "Too many attempts. Please try again later."
- [ ] **Restaurant Status**: Toggle restaurant open/close > 10 times in 1 minute.
  - *Expected*: Error "Too many status updates."
- [ ] **Delivery Accept**: Try to claim > 10 orders in 1 minute (mock/script).
  - *Expected*: Error "Too many claim attempts."
- [ ] **Admin Approve**: Try to approve > 10 restaurants/partners in 1 minute.
  - *Expected*: Error "Too many approval requests."

### Delivery Partner Abuse
- [ ] **Rejection Penalty**:
  1. Login as Delivery Partner.
  2. Reject 3 orders consecutively.
  3. *Expected*: Toast "Cooldown Activated".
  4. *Expected*: User status changed to Offline.
  5. *Expected*: Cannot go online or claim orders for 30 minutes.
- [ ] **Auto-Offline (Inactivity)**:
  1. Login as Delivery Partner.
  2. Go Online.
  3. Do not move (or mock stale `last_location_update` in DB > 30 mins).
  4. Try to claim an order.
  5. *Expected*: Error "Your location is stale. Please go online again."
  6. *Expected*: User status changed to Offline.

### Idempotency
- [ ] **Admin Approval**:
  1. Open Admin Dashboard.
  2. Click "Approve" on a pending restaurant.
  3. Quickly click "Approve" again (or use 2 tabs).
  4. *Expected*: First succeeds, second returns "Already approved" (no error, but no double action).
- [ ] **Order Claim**:
  1. Two delivery partners see the same order.
  2. Both click "Accept" at the same time.
  3. *Expected*: Only one gets the order. The other gets "Order already assigned".

## 2. Critical Notifications

- [ ] **Order Rejection**:
  1. Place an order as Customer.
  2. Reject order as Restaurant Owner (with reason).
  3. *Check DB*: `SELECT * FROM notification_queue WHERE user_id = [customer_id]`.
  4. *Expected*: New entry with channel='email' and status='pending'.
- [ ] **Order Cancellation**:
  1. Place an order.
  2. Cancel order as Admin/System.
  3. *Check DB*: Entry in `notification_queue` for Customer.

## 3. Operational Visibility

### Admin Stats
- [ ] **Revenue Accuracy**:
  1. Check current Total Revenue.
  2. Place an order for $50.
  3. Mark as Delivered.
  4. *Expected*: Revenue increases by $50.
  5. Place another order for $30.
  6. Cancel it.
  7. *Expected*: Revenue does NOT increase.

### Delivery Stats
- [ ] **Earnings Transparency**:
  1. Check "Today's Earnings" on Delivery Dashboard.
  2. Complete a delivery with $5 fee.
  3. *Expected*: "Today's Earnings" increases by $5.
  4. *Expected*: "Weekly Earnings" increases by $5.

## 4. User Experience

### Dynamic Menu
- [ ] **Veg Filter**:
  1. Go to Restaurant page.
  2. Toggle "Veg Only".
  3. *Expected*: Non-veg items disappear.
- [ ] **Sorting**:
  1. Sort by "Price: Low to High".
  2. *Expected*: Cheapest items first.
