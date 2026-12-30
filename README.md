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

## Quản lý sản phẩm

Khi chạy FastAPI trực tiếp từ thư mục `backend`, có thể dùng cùng tệp `.env` như Docker. Nếu đường dẫn `/run/certs/aiven-ca.pem` chưa được gắn, ứng dụng sẽ tìm chứng chỉ tại `backend/certs/aiven-ca.pem` và giữ nguyên cấu hình xác minh TLS.

Đặt `JWT_SECRET` trong `backend/.env` bằng khóa ngẫu nhiên riêng của môi trường, dài ít nhất 32 ký tự. Đăng nhập bằng tài khoản quản trị hoặc quản lý và mở [Sản phẩm](http://localhost:5173/admin/san-pham). API dùng phiên đăng nhập của Badmilux và các bảng có sẵn đến migration `0013_racket_options`.

1. Tạo sản phẩm và chọn danh mục, thương hiệu từ MySQL. Sản phẩm mới ở trạng thái **Tạm ẩn**.
2. Thêm biến thể, SKU và giá. Có thể thêm tối đa 4 ảnh HTTPS cho mỗi biến thể. Để tải tệp, cấu hình Cloudinary trong biểu mẫu biến thể.
3. Vào **Kho hàng** để nhập số lượng. Khi các biến thể hoạt động có tổng cộng ít nhất 2 đơn vị khả dụng sau khi trừ hàng giữ cho đơn, chọn **Chỉnh sửa → Đang bán**.
4. Dùng **Tạm ẩn** cho sản phẩm còn tồn kho hoặc đã có lịch sử giao dịch. Danh sách không nhập dữ liệu demo cũ từ trình duyệt.

Các API nằm dưới `/api/v1/admin/products`. Xem [FastAPI](http://localhost:8000/docs) để kiểm tra tham số. Trạng thái hiển thị nằm ở `san_pham.trang_thai`. Với sản phẩm chưa công khai, thao tác xuất bản gần nhất trong `lich_su_quan_tri` phân biệt bản nháp và sản phẩm tạm ẩn. Mỗi điều chỉnh kho ghi vào `lich_su_kho` cùng giao dịch với thay đổi số tồn.

### Danh mục và thương hiệu

- [Danh mục](http://localhost:5173/admin/danh-muc) và [Thương hiệu](http://localhost:5173/admin/thuong-hieu) dùng các API `/api/v1/admin/categories` và `/api/v1/admin/brands`. Thao tác thêm, sửa, ẩn, hiện và xóa được lưu vào MySQL. Chỉ có thể xóa khi không còn sản phẩm liên kết hoặc danh mục con.
- Ẩn danh mục cha sẽ ẩn cả cây con khỏi cửa hàng và danh sách lựa chọn khi thêm sản phẩm. Hiện lại danh mục cha vẫn giữ các mục đã ẩn riêng. Ẩn thương hiệu giữ nguyên tồn kho và liên kết sản phẩm.
- Logo thương hiệu có thể dùng URL HTTPS hoặc tệp PNG, JPG, WebP tối đa 5 MB. Tệp được chuyển thành WebP và tải lên Cloudinary khi lưu bằng cấu hình trong `backend/.env`. Gỡ logo chỉ bỏ liên kết trong MySQL.

Chạy `python -m pytest -q tests/test_admin_products.py` từ `backend` với MySQL cục bộ đã chạy migration và tên schema kết thúc bằng `_test`. Không dùng Aiven chung để chạy kiểm thử.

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
