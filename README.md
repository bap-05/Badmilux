# Badmilux — Elevate Your Game

Badmilux là dự án website thương mại điện tử chuyên về dụng cụ cầu lông. Tên thương hiệu kết hợp giữa **Badminton** và **Luxury**, với thông điệp “Nâng tầm cuộc chơi”.

## Trạng thái dự án

- **Frontend:** React, TypeScript và Vite. Khi đặt `VITE_API_BASE_URL`, trang chủ, danh mục, tìm kiếm, chi tiết sản phẩm và danh sách thương hiệu trong Admin đọc dữ liệu từ API. Giỏ, tài khoản, đơn hàng và các thao tác quản trị vẫn dùng giao diện demo.
- **Backend:** FastAPI có API kiểm tra tình trạng, danh mục, chi tiết sản phẩm và lượt xem. Alembic quản lý schema MySQL từ catalog đến tài khoản, giỏ, đơn, thanh toán, khuyến mãi và hội thoại.
- **Tài khoản và thanh toán:** Chưa có xác thực, OAuth, gửi email/OTP hoặc thanh toán thật. Khi chạy Vite để phát triển, giao diện có dữ liệu thử; bản build chưa kết nối dịch vụ sẽ báo tài khoản chưa sẵn sàng.

Chi tiết về giao diện và dữ liệu phát triển có tại [README Frontend](frontend/README.md).

## Cấu trúc thư mục

```text
Badmilux/
├── frontend/       # Giao diện React/Vite
├── backend/        # Khung ứng dụng FastAPI
├── database/       # Tài nguyên cơ sở dữ liệu
├── docs/           # Tài liệu dự án
└── docker-compose.yml
```

## Chạy giao diện

Yêu cầu Node.js 22 và npm. Từ thư mục gốc dự án, chạy:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Mở địa chỉ Vite hiển thị trong terminal, thường là [http://localhost:5173](http://localhost:5173). Giao diện hiện chạy độc lập, không cần khởi động Backend hoặc MySQL.

Để kiểm tra giao diện:

```powershell
npm run lint
npm run build
npm run test:e2e
```

Kiểm thử trình duyệt dùng Google Chrome đã cài trên máy. Tài khoản và mã kiểm thử cục bộ được hướng dẫn trong [README Frontend](frontend/README.md); không dùng thông tin cá nhân hay mật khẩu thật.

## Chạy Backend tùy chọn

Yêu cầu Python 3.13 và MySQL 8 nếu muốn kiểm tra kết nối cơ sở dữ liệu. Từ thư mục gốc, sao chép tệp cấu hình:

```powershell
Copy-Item backend/.env.example backend/.env
```

Chỉnh `backend/.env` để `DATABASE_URL` khớp với MySQL của bạn. Tên cơ sở dữ liệu và người dùng `smashmate` trong tệp ví dụ là cấu hình kỹ thuật hiện có; chúng không thay đổi tên thương hiệu Badmilux. Có thể đặt `APP_NAME=Badmilux API` trong tệp cấu hình cục bộ. Không đưa tệp `.env` thật lên Git.

Trong PowerShell, từ thư mục gốc:

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Tài liệu API: [http://localhost:8000/docs](http://localhost:8000/docs). Kiểm tra ứng dụng tại `GET /api/v1/health` và kết nối cơ sở dữ liệu tại `GET /api/v1/health/db`. Lệnh thử kết nối:

```powershell
Invoke-RestMethod http://localhost:8000/api/v1/health/db
```

Backend đọc `.env` từ thư mục làm việc, vì vậy hãy chạy lệnh Uvicorn trong `backend/`.

## Chạy React và FastAPI trong Docker với MySQL Aiven

Từ thư mục gốc, sao chép cấu hình khi chưa có các tệp đích.

```powershell
Copy-Item backend/.env.aiven.example backend/.env.aiven
Copy-Item frontend/.env.example frontend/.env
New-Item -ItemType Directory -Force backend/certs | Out-Null
```

Trong Aiven, vào **MySQL service → Overview → Connection information**. Điền host, port và tài khoản MySQL được nhóm cấp vào `DATABASE_URL` trong `backend/.env.aiven`. Dự án dùng schema `badmilux_shop`. Nếu tên người dùng hoặc mật khẩu có ký tự đặc biệt, hãy mã hóa các ký tự đó cho URL, ví dụ `@` thành `%40`. Lưu chứng chỉ CA của Aiven tại `backend/certs/aiven-ca.pem`. Compose gắn CA ở chế độ chỉ đọc và PyMySQL xác minh chứng chỉ cùng tên máy chủ.

```powershell
docker compose --env-file .env.example -f docker-compose.yml -f docker-compose.aiven.yml up -d --build backend frontend
Invoke-RestMethod http://localhost:8000/api/v1/health/db
```

Mở [web local](http://localhost:5173). Lệnh trên dùng `backend/.env.aiven` cho FastAPI và chạy hai dịch vụ `backend`, `frontend`. Tệp `.env.example` ở thư mục gốc cung cấp giá trị mẫu cho lúc Compose đọc cấu hình MySQL local. Nếu nhóm cần nâng schema Aiven dùng chung, người phụ trách database chạy migration một lần.

```powershell
docker compose --env-file .env.example -f docker-compose.yml -f docker-compose.aiven.yml exec backend alembic upgrade head
```

Migration `0007_danh_sach_yeu_thich` lưu sản phẩm yêu thích theo từng cặp người dùng và biến thể. URL ảnh đại diện dùng cột `nguoi_dung.anh_dai_dien` đã có sẵn.

Các tệp mẫu để trống `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET` cho phần upload ảnh sau này. Web đọc ảnh bằng URL CDN công khai ngay khi kết nối được database. Nếu làm API upload, lưu giá trị thật trong `backend/.env.aiven` hoặc `backend/.env` theo cách đang chạy. Chỉ chia sẻ thông tin đăng nhập qua kênh riêng của nhóm.

## Chạy bằng Docker Compose với MySQL local

Cần Docker Desktop và Docker Compose. Từ thư mục gốc, tạo các tệp cấu hình nếu chưa có:

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Chỉnh thông tin database và mật khẩu trong `.env` và `backend/.env` cho khớp nhau. Trong `backend/.env`, đổi host của `DATABASE_URL` từ `localhost` thành `mysql`, là tên dịch vụ trong Compose. `VITE_API_BASE_URL` trong `frontend/.env` là địa chỉ trình duyệt truy cập được, thường dùng `http://localhost:8000/api/v1`.

```powershell
docker compose up -d --wait mysql
docker compose build backend
docker compose run --rm backend alembic upgrade head
docker compose run --rm backend python -m app.db.seed_catalog /seed/catalog.json
docker compose run --rm backend python -m app.db.seed_demo /seed/demo.json
docker compose run --rm backend python -m app.db.seed_home /seed/home.json
docker compose up -d --build backend frontend
```

Seed catalog dùng dữ liệu kho mẫu cùng các SKU và lượng tồn minh họa. Chạy lại theo đường dẫn và mã SKU sẽ giữ giá, tồn, lượt xem và bộ ảnh đã có. Với sản phẩm cũ chưa có ảnh hoặc thiếu thông số SKU, seed bổ sung phần còn thiếu. Seed nghiệp vụ dùng tài khoản `.example`, mã thanh toán giả và email đã mô phỏng gửi. Những bản ghi này dùng để phát triển chức năng, chưa được kết nối với đăng nhập, Stripe hay Mailtrap.

Mở [danh mục](http://localhost:5173/san-pham) để duyệt ảnh hoặc [Astrox 100 ZZ](http://localhost:5173/san-pham/astrox-100) để thử SKU `4U / G5` còn một chiếc và `3U / G5` hết hàng. API danh mục là `GET /api/v1/products`. API chi tiết cung cấp tồn khả dụng bằng tồn thực trừ phần đang giữ và trả bộ đếm lượt xem. Tải lại cùng lượt mở, đổi ảnh hoặc đổi SKU giữ nguyên bộ đếm.

Tab [Thương hiệu trong Admin](http://localhost:5173/admin/thuong-hieu) đọc `GET /api/v1/brands` khi bật API. Cột `thuong_hieu.duong_dan_logo` lưu URL logo. Seed điền logo có sẵn vào các dòng chưa có URL và giữ lại URL đã lưu. Tab kết nối MySQL hiện hỗ trợ xem và tìm kiếm. Ghi dữ liệu từ giao diện cần xác thực Admin ở backend.

Trang chủ đọc `GET /api/v1/home`. Migration `0004_home_banner` tạo `banner`, `banner_slide` và `banner_slide_san_pham`. Seed thêm năm Look vào banner `trang-chu` và bỏ qua khi banner đã có. Giá và ảnh sản phẩm trong Lookbook đọc từ catalog hiện hành. Khi bật API, Admin Banner chỉ lưu nháp trên trình duyệt cho đến khi có API xuất bản được phân quyền.

### Ảnh Cloudinary

Thư mục `badmilux` có các nhóm `products`, `brands`, `campaigns` và `site`. Tên ảnh sản phẩm giữ tên mẫu và số thứ tự ảnh. MySQL lưu URL trong `hinh_anh_san_pham.duong_dan`, `thuong_hieu.duong_dan_logo` và `banner_slide.duong_dan_anh`. React giữ favicon và dùng URL cho ảnh giao diện dung lượng lớn. Trình duyệt tải ảnh công khai từ CDN bằng HTTPS.

Migration `0005_cloudinary_image_urls` đổi các đường dẫn cũ trong MySQL sang CDN. Seed dùng URL CDN khi tạo database mới. Migration `0006_variant_gallery` cho phép nhiều ảnh gắn cùng một biến thể qua `hinh_anh_san_pham.bien_the_id`. Ảnh có `bien_the_id` trống dùng chung cho sản phẩm. API trả ảnh riêng qua `variants[].images` và React ưu tiên bộ ảnh của biến thể đang chọn. Đơn hàng có thể dùng lại ảnh catalog thông qua biến thể đã mua.

Frontend mặc định tại [http://localhost:5173](http://localhost:5173), tài liệu Backend tại [http://localhost:8000/docs](http://localhost:8000/docs). Dữ liệu MySQL nằm trong volume `mysql_data`; thay biến khởi tạo không tự thay đổi tài khoản hay database đã có trong volume. Lệnh `docker compose down` dừng các dịch vụ và giữ lại volume.

## Kiểm thử Backend

Từ thư mục `backend/` sau khi cài các gói:

```powershell
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m alembic history
```

Các kiểm thử health mô phỏng kết nối database. Để kiểm schema thực tế, chạy `alembic upgrade head` trên MySQL và kiểm trạng thái bằng `alembic current`.
