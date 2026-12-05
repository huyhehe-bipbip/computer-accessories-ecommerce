# Báo cáo kiểm thử — Vòng 1 (Round 1)
- **Ngày kiểm thử:** 05/12/2026
- **Nhánh / Commit đối chiếu:** `main` (`b72ef9f` — trước khi merge PR #7 và các phần code login liên quan)
- **Người thực hiện:** Nguyen Xuan Hung
- **Môi trường test:** Local / Dev

## 1. Tổng quan kết quả
- **Tổng số test case:** 6
- **Pass:** 3 | **Fail:** 0 | **Pending / Blocked:** 3

## 2. Chi tiết test case

| ID | Chức năng / Luồng | Đầu vào / Điều kiện | Kết quả mong đợi | Kết quả thực tế | Trạng thái | Ghi chú / Bug liên quan |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-01 | Đăng ký / Đăng nhập tài khoản | Tài khoản hợp lệ, sai mật khẩu | Đăng nhập thành công; báo lỗi khi sai mật khẩu | Chưa kiểm thử được do các file/code liên quan đến login đang chờ merge | Pending / Blocked | Chờ merge toàn bộ phần code liên quan đến login |
| TC-02 | Xác thực & phân quyền (Auth / Admin) | Truy cập luồng yêu cầu xác thực / quyền admin | Chặn hoặc phân quyền đúng theo vai trò | Chưa kiểm thử được do phần login/auth chưa được merge | Pending / Blocked | Phụ thuộc code login/phân quyền đang chờ merge |
| TC-03 | Xem danh sách & chi tiết sản phẩm | Khách vãng lai mở trang danh sách / chi tiết sản phẩm | Hiển thị sản phẩm và thông tin chi tiết chính xác | Khách vãng lai xem danh sách và chi tiết sản phẩm bình thường | Pass | Hoạt động ổn định trên luồng khách vãng lai |
| TC-04 | Đặt hàng & nhập thông tin khách vãng lai | Khách vãng lai thêm sản phẩm, nhập địa chỉ và đặt hàng | Lưu thông tin địa chỉ và tạo đơn hàng thành công | Các thao tác cơ bản của khách vãng lai như đặt hàng, nhập địa chỉ hoạt động | Pass | Mới kiểm thử các thao tác cơ bản của khách vãng lai |
| TC-05 | Kết nối Frontend - Backend | Gọi API giữa frontend và backend trong môi trường test | Kết nối thông suốt, phản hồi dữ liệu đúng | Frontend và backend kết nối với nhau thành công | Pass | Kết nối thành công, không có lỗi |
| TC-06 | Quản lý phía Admin | Truy cập và thao tác trang quản trị admin | Vào được trang admin và quản lý dữ liệu đúng | Chưa vào được giao diện admin do phần login chưa merge | Pending / Blocked | Chờ merge code login để vào được giao diện admin |

## 3. Ghi chú & phạm vi kiểm thử Round 1
- Bản code hiện tại chủ yếu phục vụ các thao tác cơ bản của khách vãng lai (xem sản phẩm, nhập địa chỉ, đặt hàng) và kết nối frontend–backend đã thông suốt.
- Toàn bộ phần login, các file liên quan đến login và việc truy cập giao diện admin hiện đang chờ merge nên tạm xếp vào trạng thái `Pending / Blocked` để kiểm thử lại ở các vòng tiếp theo.
