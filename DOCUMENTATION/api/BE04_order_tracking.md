# BE04 - Order History & Tracking (Duy Khang)

Controller: `CODE/EcommerceAPI/Controllers/OrderTrackingController.cs`
Base route: `api/order-tracking`. Read-only: no endpoint changes orders or stock.

| # | Method | Route | Auth | Purpose |
|---|--------|-------|------|---------|
| 1 | GET | `/my-orders?status=&page=&page_size=` | Member (JWT) | Order history, newest first, paged |
| 2 | GET | `/my-orders/{id}` | Member (JWT) | Order detail with items and tracking |
| 3 | GET | `/my-orders/{id}/tracking` | Member (JWT) | Status timeline only |
| 4 | POST | `/guest/lookup` | Anonymous | Guest order detail |
| 5 | POST | `/guest/tracking` | Anonymous | Guest status timeline |

## Security rules
- Member endpoints filter by `orders.user_id` = JWT `NameIdentifier`. An order that does not exist and an order owned by someone else both return `404`.
- Guest lookup requires `order_id` AND `phone_number` (`^0[0-9]{9}$`) to match an order with `user_id IS NULL`. Member orders cannot be fetched this way.
- Every Guest failure returns the same `404` message. After 5 failures from one IP within 15 minutes the API returns `429`.
- Guest lookup uses POST so the phone number is not stored in URLs or logs.

## Guest request body
```json
{ "order_id": 12, "phone_number": "0901234567" }
```

## Tracking response
```json
{
  "order_id": 12,
  "order_status": "Shipping",
  "status_label": "Dang giao hang",
  "payment_status": "Pending",
  "created_at": "2026-12-01T10:00:00",
  "is_cancelled": false,
  "is_completed": false,
  "steps": [
    { "status": "Pending",    "label": "Cho xac nhan",   "is_completed": true,  "is_current": false },
    { "status": "Processing", "label": "Dang xu ly",     "is_completed": true,  "is_current": false },
    { "status": "Shipping",   "label": "Dang giao hang", "is_completed": false, "is_current": true  },
    { "status": "Completed",  "label": "Hoan thanh",     "is_completed": false, "is_current": false }
  ]
}
```
Cancelled orders return `is_cancelled: true` and no completed/current step.

## Limitation
There is no status-history table, so tracking is derived from the current `order_status` and `created_at`. Per-status timestamps would need a new table (agree with Gia Huy first).

## Manual test checklist
1. Member A logs in, `GET /my-orders` returns only A's orders.
2. Member A requests an order of Member B: `404`.
3. `GET /my-orders?status=cancelled` filters; `?status=abc` returns `400`.
4. Guest lookup with correct id + phone: `200`.
5. Guest lookup with wrong phone, or a Member order id: `404`; 6th failure: `429`.
6. Admin changes status via `PUT /api/orders/{id}/status`; tracking reflects it.
