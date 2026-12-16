# computer-accessories-ecommerce
E-commerce website for computer accessories (TechGear): ASP.NET Core Web API + EF Core + SQL Server, frontend HTML/CSS/JS thuần.

## Cài đặt cơ sở dữ liệu

Database duy nhất là `EcommerceDB` (khớp `CODE/EcommerceAPI/appsettings.json`). Chỉnh `Server=` trong `DefaultConnection` cho đúng máy của bạn.

Chạy lần lượt trong SSMS (hoặc `sqlcmd -S <server> -E -I -i <file>`; bắt buộc có `-I` vì migration 002 tạo filtered index):

1. `DATABASE/01_schema.sql` – tạo database và toàn bộ bảng (đã khớp `Models/*.cs` và migration 000–005)
2. `DATABASE/02_users.sql` – tài khoản mẫu (`admin@techgear.vn` / `Admin@123`, member `nguyenvana@gmail.com` / `123456`)
3. `DATABASE/03_products.sql` – 6 danh mục + 24 sản phẩm mẫu
4. `DATABASE/04_orders.sql` – bảo đảm `orders`, `order_items` tồn tại
5. `DATABASE/migrations/000_create_users.sql` → `001_product_status.sql` → `002_shopping_cart.sql` → `003_user_profile_status.sql` → `004_order_payment.sql` → `005_coupons.sql`

Tất cả script chạy lại nhiều lần được (idempotent). Trên DB đã có dữ liệu, `01_schema.sql` tự nâng cấp `cart_items` kiểu cũ (`cart_item_id`, `user_id NOT NULL`) và `coupons` kiểu cũ (`min_order`, `expiry_date`).

**Cảnh báo `03_products.sql`:** mặc định chỉ thêm danh mục/sản phẩm còn thiếu (so khớp theo tên) và không đụng tới đơn hàng, giỏ hàng. Nếu đặt `@ResetCatalog = 1` ở đầu file, script sẽ XÓA toàn bộ `cart_items`, `order_items`, `products`, `categories` rồi seed lại – chỉ dùng cho DB demo.

## Chạy ứng dụng

- API: `cd CODE/EcommerceAPI && dotnet run` (mặc định `http://localhost:5262`)
- Frontend: mở `CODE/frontend` bằng một static server bất kỳ, ví dụ `python -m http.server 8000`, rồi vào `http://localhost:8000/index.html`

## Ghi chú về hình ảnh

Ảnh trong `CODE/EcommerceAPI/wwwroot/images/products` và `images/categories` là ảnh minh họa tự sinh (xem `generate_images.ps1`), chưa phải ảnh sản phẩm thật vì chưa có nguồn ảnh được phép sử dụng. Khi có ảnh thật, chỉ cần thay file và giữ nguyên tên file. Ảnh danh mục được lấy từ cột `image_url` của bảng `categories` qua `GET /api/categories`; `STANDARD_CATEGORIES_FALLBACK` trong `js/main.js` chỉ dùng khi API lỗi.
