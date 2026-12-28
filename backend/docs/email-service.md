# Dịch vụ email Badmilux

Dịch vụ `app.services.email` gửi email qua Mailtrap Email Sandbox, đọc cấu hình `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM` từ `backend/.env`. Sandbox giữ thư để kiểm thử; không chuyển thư đến người nhận thật. Không đưa thông tin đăng nhập lên Git.

```python
from decimal import Decimal
from app.services.email import OrderEmailDetails, send_order_notification, send_otp_email

# Chức năng xác thực tự tạo, lưu và xác minh OTP.
send_otp_email("khach@example.com", "123456", expiry_minutes=5)

# Chức năng đơn hàng cung cấp dữ liệu sau khi đã xử lý trạng thái.
send_order_notification(
    "khach@example.com",
    OrderEmailDetails("DH001", "Nguyễn An", "Đã xác nhận", Decimal("1250000")),
)
```

Hàm gửi đồng bộ và có thể phát sinh `EmailDeliveryError` khi cấu hình hoặc kết nối lỗi; nơi gọi cần xử lý lỗi. Trong endpoint async, chạy trong thread hoặc worker để tránh chặn event loop. Không ghi OTP, mật khẩu SMTP hoặc nội dung lỗi SMTP vào log. Chức năng này chưa tạo hoặc xác thực OTP, chưa tự gửi khi đơn hàng thay đổi và chưa có cơ chế gửi lại hay hàng đợi. Để gửi thật cần thiết kế cấu hình Email Sending và xác minh tên miền; hiện dịch vụ chỉ cho phép Sandbox.
