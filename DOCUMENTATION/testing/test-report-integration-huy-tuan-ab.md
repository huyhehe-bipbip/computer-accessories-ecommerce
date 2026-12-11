# TECHGEAR - BACKEND INTEGRATION TEST REPORT

## 1. General information

- Date: 08/12/2026
- Integration owner: Nguyen Tran Gia Huy
- Contributor: Nguyen Ha Thai Tuan
- Branch: integration/huy-tuan-ab
- Backend: ASP.NET Core Web API
- Framework: .NET 10
- Database: SQL Server
- Test tool: PowerShell REST API

## 2. Integration scope

### Thai Tuan

- Product and category management
- Product search, filtering and sorting
- Product active status
- Guest shopping cart
- Member shopping cart
- Guest-to-Member cart synchronization
- Stock validation
- Cart isolation

### Gia Huy

- Registration and login
- JWT authentication
- Admin and Member authorization
- Member profile
- Customer management
- Coupon management and validation
- Admin order management
- Order status validation
- Stock restoration
- Payment status validation
- Admin-only bank transfer QR upload

## 3. Test results

| Test group | Result |
|---|---|
| Backend build | PASS |
| Product and category APIs | PASS |
| Guest shopping cart | PASS |
| Member shopping cart | PASS |
| Guest-to-Member cart merge | PASS |
| Product stock validation | PASS |
| Inactive product validation | PASS |
| Registration and login regression | PASS |
| Customer management regression | PASS |
| Coupon validation regression | PASS |
| Admin order management regression | PASS |
| Order cancellation and stock restoration | PASS |
| Duplicate stock restoration prevention | PASS |
| Authentication and authorization | 15 PASS / 0 FAIL |
| QR upload by Admin | PASS |
| QR update denied for Guest | PASS |
| QR update denied for Member | PASS |
| QR image retrieval | PASS |

## 4. Database migrations

Run schema.sql first on a fresh installation.

Then execute migrations in this order:

1. 000_create_users.sql
2. 001_product_status.sql
3. 002_shopping_cart.sql
4. 003_user_profile_status.sql
5. 004_order_payment.sql
6. 005_coupons.sql

### Database migration test results

- Existing database migration rerun 001-005: PASS.
- Row counts before and after migration: unchanged.
- Fresh database installation: PASS.
- Required tables: 7/7 PASS.
- Required column existence checks: PASS.
- Fresh database migration execution: 6/6 PASS.
- Fresh database migration rerun: 6/6 PASS.

Test database:
EcommerceDB_IntegrationTest_20261208_025310_b44d2e

The original schema.sql remains unchanged.

## 5. Integration compatibility fixes

Added inactive product validation to:

- CheckoutController.cs
- CouponsController.cs
- OrdersController.cs

Inactive products cannot be used for checkout,
coupon validation or new order creation.

Stock restoration remains available for cancelled
orders containing inactive products.

## 6. Security

- Admin-only APIs require the Admin role.
- Unauthenticated protected requests return HTTP 401.
- Member requests to Admin APIs return HTTP 403.
- Bank transfer QR updates require Admin authorization.
- Actual QR image files are excluded from Git.
- Passwords, JWT tokens and personal QR images
  must not be committed.

## 7. Remaining tasks

### Duy Khang

- Guest and Member order creation integration.
- Authoritative order pricing.
- Coupon application during order creation.
- Transaction and inventory handling.
- Complete COD and Bank Transfer order workflow.

### Xuan Hung

- Member order history.
- Member order details.
- Guest order tracking.
- Order status tracking.

### The Huy

- Admin dashboard.
- Revenue statistics.
- Reporting and statistics.

Bank Transfer end-to-end payment integration remains
pending. Positive payment confirmation and full
frontend integration are not covered by this report.

## 8. Database governance

- Gia Huy manages the shared database schema.
- Database changes require coordination.
- Each database change must have a SQL migration.
- Do not delete or rename shared database structures
  without approval.
- Apply required migrations before integration testing.
- Update the final schema.sql after all modules
  have been integrated.

## 9. Conclusion

The integrated product, category, shopping cart
and tested administrative backend functions passed
the current integration and regression tests.

The integration branch is ready for continued
development by other team members.

This report does not represent completion of
all TechGear project features.