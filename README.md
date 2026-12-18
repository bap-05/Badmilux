# SmashMate

N?n t?ng th??ng m?i ?i?n t? c?u l?ng ? Your Badminton Companion

## Phase 1

Monorepo g?m React/Vite/TypeScript t?i `frontend/`, FastAPI t?i `backend/`, th? m?c `database/` v? `docs/`. Backend t? ch?c theo Router ? Service ? Repository ? Database. Hai API `GET /api/v1/health` v? `GET /api/v1/health/db` tr? tr?ng th?i API v? k?t n?i c? s? d? li?u; l?i database tr? HTTP 503, kh?ng tr? chi ti?t k?t n?i. Swagger t?i http://localhost:8000/docs. Trang ch? g?i API health.

Phase n?y ch?a tri?n khai model, migration nghi?p v?, x?c th?c, CRUD, thanh to?n ho?c chatbot. Alembic ?? ???c c?u h?nh nh?ng ch?a c? revision. ERD l? ??u v?o cho giai ?o?n thi?t k? model ti?p theo; ch?a thay ??i c?u tr?c ERD.

## Y?u c?u

Windows PowerShell, Node.js 22, npm, Python 3.13, MySQL 8 ho?c Docker Desktop c? Compose. D?ng UTF-8/utf8mb4. C?c l?nh d??i ??y ch?y t? th? m?c g?c tr? khi c? `Set-Location`.

## C?u h?nh

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

S?a m?t kh?u trong `.env` v? `backend/.env`; c?c gi? tr? database/user/password ph?i kh?p. Kh?ng ??a c?c file `.env` th?t l?n Git. `DATABASE_URL` d?ng URL SQLAlchemy: m? h?a URL c?c k? t? ??c bi?t trong t?n ng??i d?ng/m?t kh?u. `CORS_ORIGINS` l? m?ng JSON c?c origin ???c ph?p. `VITE_API_BASE_URL` l? ??a ch? m? **tr?nh duy?t** truy c?p ???c, kh?ng ph?i t?n container.

## Ch?y kh?ng d?ng Docker

T?o database v? user MySQL 8 v?i quy?n tr?n database, d?ng `utf8mb4` v? th?ng tin t??ng ?ng `backend/.env`. V? d? ch?y trong MySQL client sau khi thay m?t kh?u:

```sql
CREATE DATABASE smashmate CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'smashmate'@'localhost' IDENTIFIED BY 'replace-with-a-password';
GRANT ALL PRIVILEGES ON smashmate.* TO 'smashmate'@'localhost';
```

Trong hai c?a s? PowerShell ri?ng:

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

```powershell
Set-Location frontend
npm ci
npm run dev
```

M? http://localhost:5173. C?u h?nh m?c ??nh tr? API ??n http://localhost:8000/api/v1. Backend ??c `.env` t? th? m?c `backend`, v? v?y ch?y l?nh t? th? m?c ??. Th? database: `Invoke-RestMethod http://localhost:8000/api/v1/health/db`.

## Ch?y b?ng Docker Compose

Sau khi t?o c?c file c?u h?nh, s?a host trong `backend/.env` t? `localhost` th?nh `mysql` (t?n service Compose). M?t kh?u v? t?n database ph?i kh?p `.env` ? g?c. URL frontend v?n d?ng `localhost` v? request xu?t ph?t t? tr?nh duy?t.

```powershell
docker compose up --build
```

Truy c?p http://localhost:5173 v? http://localhost:8000/docs. D? li?u MySQL ???c l?u trong volume `mysql_data`; thay th?ng tin kh?i t?o trong `.env` kh?ng t? c?p nh?t user/database ?? c? trong volume. `docker compose down` d?ng d?ch v? v? gi? volume.

## Ki?m th?

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m alembic history
Set-Location ..\frontend
npm run build
```

Test backend m? ph?ng database ?? ki?m tra c? th?nh c?ng v? l?i kh?ng l? th?ng tin; n? kh?ng thay th? ki?m th? v?i MySQL th?t. Khi th?m model ? phase sau, import model v?o `backend/alembic/env.py` tr??c khi t?o migration v? ki?m tra migration ???c t?o tr??c khi ?p d?ng.
