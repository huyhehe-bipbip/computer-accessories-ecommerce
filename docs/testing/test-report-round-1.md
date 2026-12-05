# Báo cáo kiểm thử — Vòng 1 (Round 1)
- **Ngày kiểm thử:** 28/11/2026
- **Nhánh / Commit đối chiếu:** `main` (`b72ef9f` — trước khi xử lý PR #7 và các bản fix tiếp theo)
- **Người thực hiện:** Nguyen Xuan Hung
- **Môi trường test:** Local / Dev

## 1. Tổng quan kết quả
- **Tổng số test case:** 6
- **Pass:** 2 | **Fail:** 2 | **Blocked:** 2

## 2. Chi tiết test case

| ID | Chức năng / Luồng | Đầu vào / Điều kiện | Kết quả mong đợi | Kết quả thực tế | Trạng thái | Ghi chú / Bug liên quan |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-01 | Đăng ký / Đăng nhập tài khoản | Tài khoản hợp lệ, sai mật khẩu | Đăng nhập thành công; báo lỗi khi sai mật khẩu | *(Điền kết quả thực tế)* | Pass | Hoạt động đúng ở bản hiện tại |
| TC-02 | Xác thực & phân quyền (Auth / Admin) | User thường gọi endpoint quản trị / token hết hạn | Trả 401/403, chặn truy cập trái phép | *(Điền kết quả thực tế)* | Fail | BUG-01: Chưa chặn đủ hoặc lỗi sau revert trước đó |
| TC-03 | Xem danh sách & chi tiết sản phẩm | Truy cập trang chủ / danh sách linh kiện | Hiển thị sản phẩm và dữ liệu API chính xác | *(Điền kết quả thực tế)* | Pass | Hiển thị bình thường |
| TC-04 | Giỏ hàng & đặt hàng (Cart / Order) | Thêm sản phẩm, cập nhật số lượng, tạo đơn | Lưu đúng giỏ hàng và đơn hàng vào DB | *(Điền kết quả thực tế)* | Blocked | BUG-02: Chờ merge PR #7 / hoàn thiện luồng phía member |
| TC-05 | Kết nối Frontend - Backend & CORS | Gọi API từ domain frontend sang backend | Không lỗi CORS, mã trạng thái HTTP hợp lệ | *(Điền kết quả thực tế)* | Fail | BUG-03: Bị chặn CORS hoặc sai base URL ở môi trường test |
| TC-06 | Quản lý sản phẩm / đơn hàng phía Admin | Admin thêm/sửa/xóa dữ liệu | Cập nhật DB thành công và phản hồi đúng | *(Điền kết quả thực tế)* | Blocked | Phụ thuộc xử lý BUG-01 và cập nhật code mới |

## 3. Danh sách lỗi ghi nhận ở Round 1
- **BUG-01:** *(Mô tả ngắn gọn lỗi auth/admin, bước tái hiện, log/response thực tế)*
- **BUG-02:** *(Mô tả phần giỏ hàng/đơn hàng đang thiếu hoặc chờ gộp từ PR #7)*
- **BUG-03:** *(Mô tả lỗi CORS hoặc kết nối API giữa frontend và backend)*
