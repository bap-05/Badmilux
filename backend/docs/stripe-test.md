# Kiểm thử Stripe Checkout và webhook

Phần này chỉ dành cho Stripe test mode. Checkout tạo một đơn giả 100.000 VND, không đọc hoặc cập nhật đơn hàng, thanh toán, kho hay database Aiven. Webhook mặc định tắt và từ chối sự kiện live. Dữ liệu phiên và sự kiện thử được lưu trong `backend/.stripe-test/payments.sqlite3`, thư mục được Git bỏ qua.

## Chuẩn bị

1. Tạo tài khoản Stripe theo thông tin thật và bật chế độ kiểm thử. Chỉ sử dụng khóa bí mật bắt đầu bằng `sk_test_`; không gửi khóa vào chat hoặc commit.
2. Cài thư viện backend: trong `backend`, chạy `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`.
3. Cài [Stripe CLI](https://docs.stripe.com/stripe-cli) và chạy `.\.stripe-test\tools\stripe.exe login` để đăng nhập trong trình duyệt.
4. Trong `backend/.env`, thêm `STRIPE_TEST_ENABLED=true` và điền `STRIPE_SECRET_KEY` bằng khóa test. Không sửa file `.env.example` để chứa khóa.
5. Ở một cửa sổ terminal, chạy:
   ```powershell
   .\.stripe-test\tools\stripe.exe listen --forward-to http://127.0.0.1:8000/api/v1/stripe-test/webhook
   ```
   Sao chép signing secret bắt đầu bằng `whsec_` do CLI hiển thị vào `STRIPE_WEBHOOK_SECRET` trong `backend/.env`. Giữ cửa sổ này chạy; secret CLI có thể khác secret trong Dashboard.
6. Khởi động lại FastAPI từ thư mục `backend`:
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
   ```

## Chạy thử

Trong terminal khác, từ `backend`:

```powershell
.\.venv\Scripts\python.exe scripts\stripe_test_checkout.py
```

Mở địa chỉ Checkout được in ra. Chỉ sử dụng [thẻ thử của Stripe](https://docs.stripe.com/testing), ví dụ `4242 4242 4242 4242`, ngày hết hạn trong tương lai và mã CVC bất kỳ theo hướng dẫn Stripe. Không nhập thông tin thẻ thật hoặc chia sẻ URL phiên thanh toán.

Sau khi hoàn tất, webhook xác minh chữ ký và đối chiếu mã phiên, số tiền, tiền tệ và mã tham chiếu. Xem trạng thái bằng:

```powershell
.\.venv\Scripts\python.exe scripts\stripe_test_status.py
```

`pending` là chưa xác nhận đã trả; `paid` là Stripe báo đã thanh toán thành công ở test mode; `failed` và `expired` là thất bại hoặc hết hạn. Nếu trạng thái vẫn `pending`, kiểm tra cửa sổ Stripe CLI, địa chỉ webhook và signing secret. Không dùng `stripe trigger` để tạo phiên lạ: webhook chỉ chấp nhận phiên do script này tạo trong kho thử cục bộ.

Chạy kiểm thử tự động không cần tài khoản Stripe:

```powershell
.\.venv\Scripts\python.exe -m pytest tests\test_stripe_test.py -q
```

Giá trị 100.000 VND chỉ là dữ liệu mẫu; chưa phản ánh giá trong giỏ hàng và chưa xử lý thanh toán đơn hàng thật. Các phiên thử USD đã tạo trước đó vẫn được đối chiếu theo số tiền và tiền tệ ban đầu.

## Giới hạn

Chưa tích hợp thanh toán vào giỏ hàng, API đơn hàng, database Aiven hay frontend. Không có logic hoàn tiền, đối soát hoặc xử lý tồn kho. Trước khi dùng giao dịch thật, cần thiết kế giao dịch và idempotency với đơn hàng thực, phân quyền, xử lý webhook bền vững, thử đồng thời trên MySQL và rà soát bảo mật. Không đổi sang khóa live trong phần kiểm thử này.
