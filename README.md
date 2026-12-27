# Badmilux

Badmilux là website bán dụng cụ cầu lông. React và FastAPI chạy trên máy bằng Docker. MySQL trên Aiven là database dùng chung của nhóm, với schema `badmilux_shop`.

## Chạy dự án bằng Docker

1. Mở Docker Desktop. Từ thư mục gốc của repo, tạo tệp cấu hình nếu chưa có.

   ```powershell
   if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
   if (!(Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
   New-Item -ItemType Directory -Force backend/certs | Out-Null
   ```

2. Trong Aiven Console, mở dịch vụ MySQL của nhóm và vào **Overview → Connection information**. Lấy host, port, tên người dùng, mật khẩu được cấp và tải chứng chỉ CA. Lưu CA thành `backend/certs/aiven-ca.pem`. [Hướng dẫn lấy thông tin kết nối Aiven](https://aiven.io/docs/products/mysql/howto/connect-from-mysql-workbench)
3. Trong `backend/.env`, thay `AIVEN_USER`, `AIVEN_PASSWORD`, `AIVEN_HOST` và `AIVEN_PORT` trong `DATABASE_URL`. Giữ tên schema `badmilux_shop` và các tham số TLS. Mã hóa ký tự đặc biệt trong tên người dùng hoặc mật khẩu theo URL, ví dụ `@` thành `%40`. Nếu đã có cấu hình Aiven trong `backend/.env.aiven` từ bản trước, chuyển các giá trị đó sang `backend/.env`.
4. Build và chạy.

   ```powershell
   docker compose up -d --build
   Invoke-RestMethod http://localhost:8000/api/v1/health/db
   ```

   Mở [giao diện](http://localhost:5173) hoặc [tài liệu FastAPI](http://localhost:8000/docs). API kiểm tra kết nối sẽ trả `status: ok`. Để dừng ứng dụng, chạy `docker compose down`.

Dữ liệu có sẵn trên Aiven. Khi cần cập nhật schema dùng chung, người phụ trách database áp dụng migration Alembic. Các biến `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET` trong `backend/.env` dành cho tính năng upload ảnh. Có thể để trống khi chạy web và xem ảnh từ URL đã lưu.

## Xem dữ liệu bằng DBeaver hoặc MySQL Workbench

Cài một trong hai công cụ nếu cần xem bảng hoặc chạy SQL. Cả hai kết nối trực tiếp tới Aiven và có thể dùng ngay cả khi Docker đang tắt. Dùng host, port, tài khoản MySQL và chứng chỉ CA ở trên. Khi nhập mật khẩu vào ô của ứng dụng, dùng mật khẩu gốc.

| Công cụ | Cấu hình kết nối |
| --- | --- |
| DBeaver | Chọn **Database → New Database Connection → MySQL**. Điền host, port, username, password và database `badmilux_shop`. Trong phần **SSL**, bật SSL, chọn chứng chỉ CA, bật xác minh chứng chỉ và tên máy chủ. Bấm **Test Connection** rồi **Finish**. [Tài liệu SSL của DBeaver](https://dbeaver.com/docs/dbeaver/SSL-Configuration/) |
| MySQL Workbench | Bấm **+** cạnh **Database Connections**. Điền host, port, username, password và **Default Schema** là `badmilux_shop`. Vào tab **SSL**, chọn **Require and Verify Identity** và chỉ đến tệp CA. Bấm **Test Connection** rồi **OK**. [Hướng dẫn Workbench của Aiven](https://aiven.io/docs/products/mysql/howto/connect-from-mysql-workbench) |

Thử đọc dữ liệu bằng SQL.

```sql
SELECT DATABASE();
SELECT id, ten_san_pham, luot_xem
FROM badmilux_shop.san_pham
LIMIT 10;
```

Nếu tài khoản có quyền ghi, các thay đổi đã commit trong DBeaver hoặc MySQL Workbench sẽ được ghi trực tiếp lên Aiven và ảnh hưởng tới dữ liệu chung của nhóm.
