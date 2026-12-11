# Thiết lập DOPMart trên Windows

## 1. Yêu cầu

- Node.js 22 và npm.
- PostgreSQL 16 đang chạy trên Windows.
- PostgreSQL Command Line Tools (`psql`) có trong PATH hoặc nằm trong thư mục cài đặt mặc định.

Kiểm tra:
```powershell
node --version
npm --version
Get-Service *postgres*
Test-NetConnection localhost -Port 5432
psql --version
```

## 2. Cấu hình môi trường

Tạo `apps/api/.env`:
```env
DATABASE_URL="postgresql://dopmart:YOUR_APP_PASSWORD@localhost:5432/dopmart?schema=public"
PG_ADMIN_USER=postgres
PG_ADMIN_PASSWORD=YOUR_POSTGRES_SUPERUSER_PASSWORD
PORT=3000
PRODUCT_IMAGES_ROOT=./uploads/products
JWT_SECRET="replace-with-a-random-secret-at-least-32-characters"
CORS_ORIGINS=http://localhost:5173,http://localhost:5714
ENABLE_SWAGGER=false
```

Tạo `apps/admin/.env.local` và `apps/storefront/.env.local`, cả hai cùng có:
```env
VITE_API_BASE_URL=http://localhost:3000/api
```

## 3. Khởi tạo database

Tất cả file SQL được lưu UTF-8. Script `db:setup` ép `PGCLIENTENCODING=UTF8` cho mọi tiến trình `psql`, tránh Windows tự dùng bảng mã vùng như SJIS/CP932 khi chạy dữ liệu tiếng Việt.

**CẢNH BÁO: Lệnh dưới đây xoá toàn bộ bảng và dữ liệu trong schema `public` của database được chỉ định bởi `DATABASE_URL`. Hãy kiểm tra đúng database và backup trước khi chạy.**

Từ thư mục gốc:
```powershell
npm ci
npm run db:setup
```

Chỉ có hai file SQL dùng để dựng database:
- `apps/api/prisma/ddl.sql`: toàn bộ định nghĩa bảng, cột, khoá, index và constraint.
- `apps/api/prisma/dml.sql`: 7 danh mục chuẩn cùng 3 admin và 3 user demo.

`schema.prisma` chỉ dùng để đồng bộ Prisma Client; không còn chạy `migrate` hoặc chuỗi migration timestamp.

## 4. Khởi động ứng dụng

Mở các terminal riêng:
```powershell
npm run dev:api
npm run dev:admin
npm run dev:storefront
```

Hoặc chạy cả ba:
```powershell
npm run dev:all
```

Không chạy QA seed trên database phát triển hoặc production.
