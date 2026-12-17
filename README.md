# TechGear · Cửa hàng phụ kiện máy tính

TechGear cho phép khách mua phụ kiện máy tính, áp dụng mã giảm giá và theo dõi đơn hàng. Quản trị viên dùng cùng hệ thống để quản lý hàng hóa, khách hàng, thanh toán và doanh số.

[Hướng dẫn cài đặt](SETUP.md) · [Sơ đồ cơ sở dữ liệu](DATABASE/ERD.svg) · [API theo dõi đơn hàng](DOCUMENTATION/api/BE04_order_tracking.md)

## Chạy nhanh trên máy đã có EcommerceDB

Nếu cài lần đầu hoặc vừa chuyển máy, xem [SETUP.md](SETUP.md) để tạo database và cấu hình kết nối. Nếu đã chạy được TechGear, mở hai cửa sổ PowerShell tại thư mục gốc của repository.

**Cửa sổ 1** chạy API tại cổng 5262.

```powershell
Set-Location .\CODE\EcommerceAPI
dotnet run --launch-profile http
```

**Cửa sổ 2** phục vụ giao diện tại cổng 5500.

```powershell
Set-Location .\CODE\frontend
py -m http.server 5500 --bind 127.0.0.1
```

Mở [cửa hàng](http://localhost:5500/index.html) hoặc [đăng nhập](http://localhost:5500/account.html) để vào [trang quản trị](http://localhost:5500/admin.html). Xem [tài khoản mẫu](SETUP.md#tai-khoan-mau) nếu dùng database mới.

## Chức năng theo vai trò

| Vai trò | Thao tác chính |
| --- | --- |
| Guest | Duyệt sản phẩm, tìm kiếm và lọc, dùng giỏ hàng theo phiên, đặt hàng và tra cứu bằng mã đơn cùng số điện thoại. |
| Member | Mua theo giá thành viên, cập nhật hồ sơ, xem lịch sử và theo dõi đơn trong My Orders. |
| Admin | Xem Dashboard, lọc báo cáo theo ngày, tuần, tháng, quản lý sản phẩm, danh mục, đơn hàng, khách hàng, mã giảm giá và QR. |

Khách có thể chọn COD hoặc thanh toán QR mô phỏng. QR trong luồng đặt hàng dùng để trình diễn. Không chuyển tiền thật.

### Đọc số liệu trên Dashboard

- **Giá trị đơn chưa hủy** cộng tổng tiền của các đơn có trạng thái khác `Cancelled`. Số này bao gồm đơn đang chờ xử lý.
- **Doanh thu đã hoàn thành** chỉ cộng các đơn có trạng thái giao hàng `Completed`. Trạng thái thanh toán `Paid` được lưu riêng.
- **Khách hàng** đếm tài khoản có vai trò `Member`. Số tài khoản đang hoạt động còn phụ thuộc vào `is_active`.

Vì vậy, nếu cả bốn đơn đều đang chờ xử lý thì giá trị đơn chưa hủy có thể lớn hơn 0 trong khi doanh thu đã hoàn thành vẫn bằng 0.

## Công nghệ và mã nguồn

| Thành phần | Công nghệ | Vị trí |
| --- | --- | --- |
| Giao diện | HTML, CSS, JavaScript, Chart.js | [CODE/frontend](CODE/frontend) |
| API | ASP.NET Core Web API trên .NET 10, xác thực JWT | [Controllers](CODE/EcommerceAPI/Controllers) và [Services](CODE/EcommerceAPI/Services) |
| Truy cập dữ liệu | Entity Framework Core, SQL Server | [AppDbContext.cs](CODE/EcommerceAPI/AppDbContext.cs) và [Models](CODE/EcommerceAPI/Models) |
| Khởi tạo và nâng cấp | T-SQL, dữ liệu mẫu và migration | [DATABASE](DATABASE) |
| Ảnh sản phẩm và danh mục | Tệp tĩnh do API phục vụ | [wwwroot/images](CODE/EcommerceAPI/wwwroot/images) |

## Sơ đồ cơ sở dữ liệu

![Sơ đồ 7 bảng trong EcommerceDB, gồm 6 khóa ngoại và liên kết mã giảm giá](DATABASE/ERD.svg)

[Mở ERD kích thước đầy đủ](DATABASE/ERD.svg) · [Xem định nghĩa bảng và ràng buộc](DATABASE/01_schema.sql)

- Mỗi dòng giỏ hàng thuộc một phiên Guest hoặc một Member. Hai chỉ mục duy nhất có điều kiện ngăn cùng chủ giỏ thêm hai dòng trùng sản phẩm.
- Đơn Guest có thể để trống `orders.user_id`. Giá tại thời điểm mua nằm trong `order_items.unit_price`.
- `orders.coupon_code` lưu mã áp dụng khi đặt hàng. Đường nét đứt trong sơ đồ biểu diễn liên kết theo giá trị mã. SQL Server không khai báo khóa ngoại cho cột này.
- Khi xóa đơn, SQL Server xóa các dòng chi tiết của đơn theo `ON DELETE CASCADE`. Khi xóa sản phẩm, quy tắc này áp dụng cho dòng giỏ hàng. Chi tiết đơn đã tham chiếu sản phẩm có thể ngăn thao tác xóa sản phẩm.

## Thành viên và đóng góp

Các liên kết dưới đây dẫn đến những pull request tiêu biểu đã được hợp nhất. Một chức năng có thể do nhiều thành viên cùng triển khai.

| Tài khoản GitHub | Phần việc tiêu biểu | Pull request |
| --- | --- | --- |
| [huyhehe-bipbip](https://github.com/huyhehe-bipbip) | API thống kê quản trị và cấu trúc script SQL | [#12](https://github.com/huyhehe-bipbip/computer-accessories-ecommerce/pull/12) |
| [giahuy4556a-web](https://github.com/giahuy4556a-web) | Mô hình dữ liệu, controller và kết nối EF Core | [#4](https://github.com/huyhehe-bipbip/computer-accessories-ecommerce/pull/4) |
| [TunZH](https://github.com/TunZH) | API sản phẩm và giỏ hàng, giao diện cửa hàng, quản lý thanh toán QR | [#9](https://github.com/huyhehe-bipbip/computer-accessories-ecommerce/pull/9), [#10](https://github.com/huyhehe-bipbip/computer-accessories-ecommerce/pull/10), [#16](https://github.com/huyhehe-bipbip/computer-accessories-ecommerce/pull/16), [#21](https://github.com/huyhehe-bipbip/computer-accessories-ecommerce/pull/21) |
| [ibozz](https://github.com/ibozz) | Checkout, kiểm tra tồn kho, mã giảm giá và xác nhận đơn | [#15](https://github.com/huyhehe-bipbip/computer-accessories-ecommerce/pull/15), [#18](https://github.com/huyhehe-bipbip/computer-accessories-ecommerce/pull/18) |
| [khangnhd8590-tech](https://github.com/khangnhd8590-tech) | Theo dõi đơn, tài khoản, phân quyền Admin, quản lý khách hàng, tìm đơn và giao diện Dashboard | [#14](https://github.com/huyhehe-bipbip/computer-accessories-ecommerce/pull/14), [#17](https://github.com/huyhehe-bipbip/computer-accessories-ecommerce/pull/17), [#19](https://github.com/huyhehe-bipbip/computer-accessories-ecommerce/pull/19), [#23](https://github.com/huyhehe-bipbip/computer-accessories-ecommerce/pull/23) |
