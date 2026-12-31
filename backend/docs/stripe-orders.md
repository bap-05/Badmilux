# Stripe Checkout cho đơn hàng Badmilux

Khi khách chọn thẻ, checkout giỏ hàng, mua ngay và Racket Studio đều tạo đơn trong database của ứng dụng. Số tiền lấy từ đơn hàng, tính bằng VND. Stripe Sandbox xử lý giao dịch thử. Một webhook thành công sẽ ghi trạng thái đã thanh toán vào database này và đơn có thể xuất hiện trong báo cáo doanh thu.

## Chạy cùng frontend và MySQL của dự án

Trong `backend/.env`, cấu hình `STRIPE_TEST_ENABLED=true`, `STRIPE_SHOP_ENABLED=true`, khóa `STRIPE_SECRET_KEY` của sandbox, `STRIPE_WEBHOOK_SECRET` và `FRONTEND_URL` (mặc định `http://localhost:5173`). Trong quản trị, mở **Thanh toán** và công bố Stripe. Frontend cần chạy ở chế độ API.

Khi chạy FastAPI tại cổng 8000, mở PowerShell trong thư mục `backend` và duy trì tiến trình sau trong lúc thử thanh toán.

```powershell
.\.stripe-test\tools\stripe.exe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,refund.created,refund.updated,refund.failed --forward-to http://127.0.0.1:8000/api/v1/payments/stripe/webhook
```

Dùng signing secret do listener cung cấp trong cấu hình webhook của backend. Sau khi quay về trang chi tiết đơn, khách thấy trạng thái từ database và có thể tiếp tục thanh toán đơn đang chờ.

## API cho frontend

- `POST /api/v1/payments/stripe/orders/{order_id}/checkout`: yêu cầu đăng nhập và đơn thuộc tài khoản đó. Đơn phải ở trạng thái `CHO_THANH_TOAN`; backend lấy tổng tiền VND từ database, không nhận giá từ client. Trả `payment_id`, `checkout_url`, `test_mode: true`.
- `GET /api/v1/payments/stripe/orders/{order_id}`: kiểm tra quyền sở hữu rồi trả trạng thái thanh toán, trạng thái đơn, số tiền và tiền tệ. Frontend không được suy ra thanh toán thành công chỉ từ URL chuyển hướng.
- `POST /api/v1/payments/stripe/webhook`: chỉ dành cho Stripe gửi sự kiện có chữ ký hợp lệ. Backend đối chiếu phiên, đơn, thanh toán, số tiền, VND và `livemode=false`.

Khi Stripe báo đã thanh toán, backend cập nhật `thanh_toan`, `don_hang`, `lich_su_trang_thai`, `su_kien_thanh_toan` trong cùng giao dịch. Sự kiện lặp không cập nhật lại. Nếu đơn đã ở trạng thái khác, sự kiện được ghi `CAN_DOI_SOAT` thay vì tự đổi trạng thái đơn. Thanh toán đã thất bại hoặc hết hạn nhận sự kiện thành công muộn cũng cần đối soát thủ công. Nếu một phiên tạo dở quá 23 giờ chưa được liên kết, cần đối soát thủ công trước khi tạo tiếp.

## Tạo database thử cục bộ

Máy hiện có dịch vụ MySQL80. Mở `backend/.env.stripe-order-test` (file cục bộ đã được Git bỏ qua), điền `MYSQL_TEST_USER` và `MYSQL_TEST_PASSWORD` của tài khoản MySQL cục bộ có quyền tạo database. `MYSQL_TEST_DATABASE` mặc định là `badmilux_stripe_test`; `MYSQL_TEST_PORT` mặc định 3306. Giữ hai khóa test được tạo sẵn. Không gửi file hay mật khẩu vào chat hoặc commit. Nếu mật khẩu chứa ký tự đặc biệt, nhập theo cú pháp dotenv, có thể đặt giá trị trong dấu nháy phù hợp.

Từ `backend`, chạy lần lượt:

```powershell
.\.venv\Scripts\python.exe scripts\stripe_order_test.py init
.\.venv\Scripts\python.exe scripts\stripe_order_test.py migrate
.\.venv\Scripts\python.exe scripts\stripe_order_test.py seed
.\.venv\Scripts\python.exe scripts\stripe_order_test.py serve
```

Lệnh `init` chỉ tạo database mới ở MySQL cục bộ và từ chối thay đổi nếu database đã tồn tại. Nếu báo database đã tồn tại, dừng lại và kiểm tra; không dùng database có dữ liệu cần giữ để chạy migration hay dữ liệu thử.

Lệnh `seed` sử dụng `TEST_ACCOUNT_PASSWORD` trong file cấu hình test nếu có; nếu chưa có, lệnh sẽ yêu cầu nhập mật khẩu tài khoản test hai lần mà không hiển thị. Sau đó lệnh in email và ID đơn giả. Không chia sẻ file cấu hình vì có chứa mật khẩu. Nó chỉ tạo một tài khoản và một đơn tổng hợp, không có dòng sản phẩm hay tồn kho. Server thử chạy tại `http://127.0.0.1:8010`. Trình chạy cố định MySQL ở `127.0.0.1`, yêu cầu tên database kết thúc bằng `_test`, sử dụng JWT/OTP test riêng và không thay `backend/.env` hay cấu hình Aiven.

Trong terminal khác, dùng Stripe CLI chuyển tiếp tới webhook của server thử:

```powershell
.\.stripe-test\tools\stripe.exe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired --forward-to http://127.0.0.1:8010/api/v1/payments/stripe/webhook
```

CLI phải dùng cùng sandbox và signing secret như `STRIPE_WEBHOOK_SECRET` trong `backend/.env`. Không chia sẻ secret. Nếu dùng đồng thời backend chính và backend test, nên mở trình duyệt ở hồ sơ riêng: cookie được chia sẻ giữa các cổng trên cùng host.

Mở `http://127.0.0.1:8010/docs`, dùng API `/auth/login` để đăng nhập với tài khoản test, sau đó gọi API checkout bằng ID đơn test. Mở `checkout_url`, dùng thẻ thử của Stripe và kiểm tra GET status. Không dùng URL chuyển hướng như bằng chứng thanh toán.
