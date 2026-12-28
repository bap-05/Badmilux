# Đăng ký và đăng nhập bằng email

## Phạm vi

- Đăng ký tài khoản khách bằng email, mật khẩu và OTP 6 số qua Mailtrap Sandbox.
- Đăng nhập bằng email và mật khẩu sau khi xác minh; phiên lưu trong database, cookie HttpOnly, thời hạn 7 ngày. Đăng xuất thu hồi phiên.
- API: `POST /api/v1/auth/register`, `POST /api/v1/auth/verify-registration`, `POST /api/v1/auth/resend-registration`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`.

## Trước khi kiểm thử

Migration `0012_email_verification` thêm ba cột vào `nguoi_dung`, đánh dấu các tài khoản hiện có đã xác minh và giữ mặc định chưa xác minh cho tài khoản mới. Việc đánh dấu này là chuyển đổi dữ liệu theo yêu cầu, không chứng minh chủ tài khoản đã xác nhận email. Đây là thay đổi database dùng chung: sao lưu, thống nhất với nhóm và tạm dừng thao tác ghi/đăng ký trong khi chạy migration để tài khoản mới không bị đánh dấu nhầm. Backend phải có vai trò `KHACH` trong bảng `vai_tro`. Không chạy seed demo để thêm vai trò vào database dùng chung vì seed còn thêm dữ liệu khác.

Sau khi đã thống nhất và sao lưu, từ thư mục `backend` chạy `.\.venv\Scripts\python.exe -m alembic upgrade head`. Cần `OTP_SECRET` ngẫu nhiên tối thiểu 32 byte dạng hex và cấu hình Mailtrap trong `.env`. Sandbox giữ thư kiểm thử; không gửi tới hộp thư khách thật.

Khởi động lại backend và frontend. Tạo tài khoản bằng email, mở Mailtrap lấy mã xác minh, nhập mã rồi đăng nhập bằng email và mật khẩu. Nếu tạo tài khoản thành công mà gửi email thất bại, trên trang đăng ký có thể chuyển sang trang xác minh và yêu cầu lại mã sau 60 giây.

## Giới hạn

Quên mật khẩu dùng OTP một lần qua Mailtrap Sandbox, đặt mật khẩu mới và thu hồi các phiên cũ. Chưa có tích hợp Google/Facebook, xác thực tài khoản vào dependency của COD hoặc đồng bộ trạng thái phiên frontend sau khi cookie hết hạn. Những phần dữ liệu cửa hàng khác vẫn dùng mock. Cookie cần `AUTH_COOKIE_SECURE=true` khi chạy HTTPS; cần cấu hình origin/cookie thích hợp và bổ sung giới hạn yêu cầu, giám sát, CSRF, kiểm thử MySQL và rà soát bảo mật trước khi triển khai thực tế. Không coi luồng này là sẵn sàng production.
