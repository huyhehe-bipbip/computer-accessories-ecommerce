# Chạy TechGear trên Windows

Nếu máy đã chạy được API và truy vấn được sản phẩm từ `EcommerceDB`, bắt đầu ở [bước 3](#chay-api). Nếu cài trên máy mới, làm từ bước 1. Việc cập nhật tài liệu không yêu cầu chạy lại SQL.

## 1. Chuẩn bị môi trường

Cài Git, **.NET 10 SDK**, SQL Server Database Engine, SQL Server Management Studio (SSMS) và Python 3. SSMS là công cụ quản lý. Máy vẫn cần kết nối được tới một SQL Server đang hoạt động. Cần mạng để khôi phục các gói NuGet lần đầu.

Mở PowerShell và kiểm tra các chương trình.

```powershell
git --version
dotnet --list-sdks
py --version
```

Danh sách SDK cần có phiên bản `10.0.x`. Nếu máy nhận `python` thay cho `py`, dùng `python` cho các lệnh Python bên dưới.

Nếu chưa có mã nguồn, chạy hai lệnh sau trong thư mục muốn lưu dự án.

```powershell
git clone https://github.com/huyhehe-bipbip/computer-accessories-ecommerce.git
Set-Location .\computer-accessories-ecommerce
```

Nếu đã có mã nguồn, mở thư mục chứa `CODE`, `DATABASE` và `README.md`. Từ đây, mỗi cửa sổ PowerShell mới đều bắt đầu tại thư mục này.

## 2. Tạo EcommerceDB trên máy mới

Trong SSMS, kết nối với SQL Server và ghi lại **Server name**. Tài khoản cài đặt cần quyền tạo database và bảng. Các script chỉ định trực tiếp tên `EcommerceDB`. Nếu server đã có database cùng tên, hãy sao lưu và kiểm tra dữ liệu trước khi chạy script nâng cấp.

**Giữ `@ResetCatalog = 0` trong 03_products.sql.** Đặt giá trị 1 sẽ xóa dữ liệu trong `cart_items`, `order_items`, `products` và `categories`. Ngay cả ở giá trị 0, script vẫn đồng bộ đường dẫn ảnh của các sản phẩm mẫu trùng tên.

Mở từng file trong SSMS, nhấn **F5** và đọc tab **Messages** trước khi chạy file tiếp theo. Dừng tại file đầu tiên báo lỗi. Nếu dùng `sqlcmd`, bật `-I` để hỗ trợ các chỉ mục có điều kiện.

| Thứ tự | Script | Mục đích |
| --- | --- | --- |
| 1 | [01_schema.sql](DATABASE/01_schema.sql) | Tạo EcommerceDB và 7 bảng. |
| 2 | [02_users.sql](DATABASE/02_users.sql) | Thêm tài khoản mẫu chưa có. |
| 3 | [03_products.sql](DATABASE/03_products.sql) | Nạp danh mục, sản phẩm và đường dẫn ảnh. |
| 4 | [04_orders.sql](DATABASE/04_orders.sql) | Bảo đảm hai bảng đơn hàng và chi tiết tồn tại. |
| 5 | [000_create_users.sql](DATABASE/migrations/000_create_users.sql) | Kiểm tra và tạo bảng người dùng nếu thiếu. |
| 6 | [001_product_status.sql](DATABASE/migrations/001_product_status.sql) | Bổ sung trạng thái sản phẩm. |
| 7 | [002_shopping_cart.sql](DATABASE/migrations/002_shopping_cart.sql) | Cấu hình chủ giỏ và chỉ mục duy nhất. |
| 8 | [003_user_profile_status.sql](DATABASE/migrations/003_user_profile_status.sql) | Bổ sung hồ sơ và trạng thái tài khoản. |
| 9 | [004_order_payment.sql](DATABASE/migrations/004_order_payment.sql) | Bổ sung khách hàng, thanh toán và giảm giá cho đơn. |
| 10 | [005_coupons.sql](DATABASE/migrations/005_coupons.sql) | Kiểm tra cấu trúc mã giảm giá. |

Trong SSMS, mở **New Query** và chạy truy vấn chỉ đọc sau.

```sql
USE EcommerceDB;
GO
SELECT
    (SELECT COUNT(*) FROM dbo.categories) AS categories,
    (SELECT COUNT(*) FROM dbo.products) AS products,
    (SELECT COUNT(*) FROM dbo.users WHERE role = N'Admin') AS admins,
    (SELECT COUNT(*) FROM dbo.users WHERE role = N'Member') AS members,
    (SELECT COUNT(*) FROM dbo.orders) AS orders;
```

Trên database mới, bộ mẫu tạo **6 danh mục, 27 sản phẩm, 1 Admin và 3 Member**. Script 04 không tạo lịch sử mua hàng. Dashboard có thể hiện 0 đơn cho tới khi có đơn đầu tiên. Số lượng trên máy đã có dữ liệu có thể khác.

<a id="chay-api"></a>
## 3. Chạy API

Trong PowerShell thứ nhất, vào thư mục API.

```powershell
Set-Location .\CODE\EcommerceAPI
```

Nếu kết nối hiện tại hoạt động, bỏ qua bước đặt biến môi trường. Nếu cần đổi server, thay `.\SQLEXPRESS` bằng đúng **Server name** trong SSMS. Ví dụ sau dành cho Windows Authentication trên máy phát triển và chỉ có hiệu lực trong cửa sổ hiện tại.

```powershell
$env:ConnectionStrings__DefaultConnection = 'Server=.\SQLEXPRESS;Database=EcommerceDB;Trusted_Connection=True;TrustServerCertificate=True'
```

Với instance mặc định trên máy, có thể dùng `Server=localhost`. Với LocalDB, dùng `Server=(localdb)\MSSQLLocalDB` nếu đó là nơi đã tạo database. Không đưa chuỗi kết nối cá nhân, mật khẩu hoặc khóa ký JWT vào commit.

```powershell
dotnet restore
dotnet run --launch-profile http
```

Giữ cửa sổ này mở. Khi thấy `Now listening on: http://localhost:5262`, mở [API sản phẩm](http://localhost:5262/api/products). Nếu trình duyệt trả về mảng JSON thì API đọc được bảng sản phẩm. Có thể xem [Swagger](http://localhost:5262/swagger) ở môi trường Development.

## 4. Chạy giao diện

Mở PowerShell thứ hai từ thư mục gốc. Chỉ phục vụ thư mục frontend để tránh công khai các file cấu hình của API.

```powershell
Set-Location .\CODE\frontend
py -m http.server 5500 --bind 127.0.0.1
```

Mở [trang chủ](http://localhost:5500/index.html). Cấu hình CORS trong [Program.cs](CODE/EcommerceAPI/Program.cs) cho phép `http://localhost:5500` và `http://127.0.0.1:5500`. Dùng cùng một địa chỉ cho trang đăng nhập và Admin để trình duyệt đọc đúng phiên. Không mở file HTML bằng cách nhấp đúp.

<a id="tai-khoan-mau"></a>
## 5. Đăng nhập và xem dữ liệu

Các tài khoản dưới đây lấy từ [02_users.sql](DATABASE/02_users.sql), chỉ dùng cho bản demo cục bộ. Script không đặt lại mật khẩu của email đã tồn tại.

| Vai trò | Email | Mật khẩu mẫu | Mở sau khi đăng nhập |
| --- | --- | --- | --- |
| Admin | `admin@techgear.vn` | `Admin@123` | [Dashboard](http://localhost:5500/admin.html) |
| Member | `nguyenvana@gmail.com` | `123456` | [My Orders](http://localhost:5500/orders.html) |

1. Mở [Account](http://localhost:5500/account.html) và đăng nhập Admin. Mở Dashboard trong cùng cửa sổ. Trang tự sử dụng JWT của phiên đăng nhập.
2. Mở một cửa sổ ẩn danh để mua hàng dưới vai trò Guest. Chọn sản phẩm, thêm vào giỏ và đặt đơn COD bằng dữ liệu giả. Ghi lại mã đơn và số điện thoại đã nhập.
3. Mở [Track Order](http://localhost:5500/ordertracking.html) ở cửa sổ Guest. Nhập phần số của mã đơn, ví dụ `12` cho `TG-12`, cùng số điện thoại 10 chữ số bắt đầu bằng 0.
4. Quay về Dashboard và nhấn **Làm mới**. Trong mục **Đơn hàng**, có thể tìm bằng `TG-12` hoặc `12` nếu đó là đơn vừa tạo.

Nếu chọn QR, chỉ sử dụng luồng mô phỏng của ứng dụng. Không chuyển tiền thật. Mã tạo theo đơn ở trang xác nhận và ảnh chuyển khoản tĩnh trong Admin có chức năng riêng.

## 6. Xử lý lỗi thường gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| PowerShell báo `not a git repository` | Chuyển tới thư mục đã clone. Chạy `git rev-parse --show-toplevel` để xác nhận vị trí. |
| Không tìm thấy project khi chạy .NET | Kiểm tra `Get-Location` và `Test-Path .\EcommerceAPI.csproj` trong cửa sổ API. |
| API không mở được EcommerceDB | Đối chiếu tên instance trong SSMS, tên database và quyền truy cập. Đặt lại biến kết nối rồi khởi động lại API. |
| API trả JSON nhưng web báo lỗi kết nối | Kiểm tra giao diện dùng HTTP cổng 5500 và API chạy cổng 5262. Mở lại đúng URL thay vì cổng 8000. |
| Cổng đã được dùng | Chạy `Get-NetTCPConnection -LocalPort 5262,5500 -State Listen` để xác định dịch vụ. Nếu là cửa sổ cũ của dự án, dừng bằng Ctrl + C trước khi chạy lại. |
| Chỉ có 3 sản phẩm | Kiểm tra database mà API đang kết nối. Nếu muốn bổ sung bộ mẫu, sao lưu rồi xem lại bước 2 trước khi chạy script 03. |
| Trang Admin chuyển về trang đăng nhập hoặc trang chủ | Kiểm tra vai trò Admin, trạng thái tài khoản, thời hạn phiên và hostname. Đăng nhập lại trên cùng địa chỉ. |
| Giao diện hoặc biểu đồ chưa cập nhật | Nhấn Ctrl + F5. Biểu đồ chi tiết dùng Chart.js từ CDN. Khi mất mạng, đọc bảng báo cáo và kiểm tra kết nối tới CDN. |

Để dừng ứng dụng, nhấn **Ctrl + C** lần lượt ở hai cửa sổ. Lần chạy sau, nếu database vẫn hoạt động, bắt đầu từ bước 3.

[Quay lại README](README.md) · [Xem ERD](DATABASE/ERD.svg)
