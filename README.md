# Badmilux — Elevate Your Game

Badmilux là dự án website thương mại điện tử chuyên về dụng cụ cầu lông. Tên thương hiệu kết hợp giữa **Badminton** và **Luxury**, với thông điệp “Nâng tầm cuộc chơi”.

## Trạng thái dự án

- **Frontend:** React, TypeScript và Vite; có giao diện cửa hàng, tài khoản khách hàng và trang quản trị. Danh mục, giỏ hàng, đơn hàng và các tương tác hiện sử dụng dữ liệu mẫu trên trình duyệt.
- **Backend:** Khung FastAPI hiện có hai endpoint kiểm tra tình trạng ứng dụng và kết nối cơ sở dữ liệu. Các nghiệp vụ mua hàng và tài khoản chưa được kết nối với giao diện.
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

## Chạy bằng Docker Compose

Cần Docker Desktop và Docker Compose. Từ thư mục gốc, tạo các tệp cấu hình nếu chưa có:

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Chỉnh thông tin database và mật khẩu trong `.env` và `backend/.env` cho khớp nhau. Trong `backend/.env`, đổi host của `DATABASE_URL` từ `localhost` thành `mysql`, là tên dịch vụ trong Compose. `VITE_API_BASE_URL` trong `frontend/.env` là địa chỉ trình duyệt truy cập được, thường dùng `http://localhost:8000/api/v1`.

```powershell
docker compose up --build
```

Frontend mặc định tại [http://localhost:5173](http://localhost:5173), tài liệu Backend tại [http://localhost:8000/docs](http://localhost:8000/docs). Dữ liệu MySQL nằm trong volume `mysql_data`; thay biến khởi tạo không tự thay đổi tài khoản hay database đã có trong volume. Lệnh `docker compose down` dừng các dịch vụ và giữ lại volume.

## Kiểm thử Backend

Từ thư mục `backend/` sau khi cài các gói:

```powershell
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m alembic history
```

Các kiểm thử hiện có mô phỏng kết nối database; chúng không thay thế kiểm thử với MySQL thật. Alembic đã được cấu hình nhưng chưa có migration nghiệp vụ.
