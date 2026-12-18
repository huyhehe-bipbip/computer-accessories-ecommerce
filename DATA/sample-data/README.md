# TechGear · Dữ liệu mẫu

Các tệp JSON dùng để xem dữ liệu ban đầu của cửa hàng. Ứng dụng đọc dữ liệu từ SQL Server. Việc thêm hoặc sửa các tệp này không làm thay đổi website.

| Tệp | Nội dung | Nguồn |
| --- | --- | --- |
| [categories.json](categories.json) | 6 danh mục, mô tả và đường dẫn ảnh | [03_products.sql](../../DATABASE/03_products.sql), biến bảng `@cat` |
| [products.json](products.json) | 27 sản phẩm, giá Guest và Member, tồn kho, danh mục và ảnh | [03_products.sql](../../DATABASE/03_products.sql), biến bảng `@seed` |
| [users.json](users.json) | 1 Admin và 3 Member với tên và email giả lập | Phân bố vai trò theo [02_users.sql](../../DATABASE/02_users.sql) |

## Đọc dữ liệu sản phẩm

Ghép hai tệp sản phẩm và danh mục theo `category_name`. Ví dụ, **Bàn phím cơ Keychron K2** thuộc nhóm **Keyboards**. Giá khách là 1.850.000 đồng, giá thành viên là 1.650.000 đồng, chênh lệch 200.000 đồng.

- `guest_price` và `member_price` tính bằng đồng Việt Nam.
- `stock_quantity` là số lượng lúc tạo mới. Số lượng thực tế có thể thay đổi sau khi đặt hàng.
- `days_ago` là số ngày lùi lại từ lúc chạy script để tạo ngày đăng sản phẩm.
- `image_url` là đường dẫn tính từ thư mục [wwwroot](../../CODE/EcommerceAPI/wwwroot) của API.

| Danh mục | Số sản phẩm |
| --- | ---: |
| Keyboards | 5 |
| Gaming Mice | 5 |
| Headsets | 5 |
| Monitors | 4 |
| Controllers | 4 |
| Accessories | 4 |
| **Tổng** | **27** |

## Chạy dự án

Để khởi tạo cơ sở dữ liệu, làm theo [SETUP.md](../../SETUP.md). Các hồ sơ trong `users.json` chỉ minh họa vai trò và không dùng để đăng nhập. Tệp không chứa mật khẩu, mã băm, số điện thoại hay địa chỉ cá nhân.
