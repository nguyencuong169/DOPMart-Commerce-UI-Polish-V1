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
CORS_ORIGINS=http://localhost:5173,http://localhost:5174
ENABLE_SWAGGER=false
```

Admin và Storefront mặc định gọi `/api` và `/uploads` qua cùng origin. Vite chuyển tiếp các request này sang API cổng 3000. Chỉ cần đặt `VITE_API_BASE_URL` khi frontend phải gọi một API ở origin khác.

## 3. Khởi tạo database

Tất cả file SQL được lưu UTF-8. Script `db:setup` ép `PGCLIENTENCODING=UTF8` cho mọi tiến trình `psql`, tránh Windows tự dùng bảng mã vùng như SJIS/CP932 khi chạy dữ liệu tiếng Việt.

**CẢNH BÁO: Lệnh dưới đây xoá toàn bộ bảng và dữ liệu trong schema `public` của database được chỉ định bởi `DATABASE_URL`. Hãy kiểm tra đúng database và backup trước khi chạy.**

Dừng API trước, rồi chạy từ thư mục gốc:
```powershell
npm ci
npm run db:setup
```

- `apps/api/prisma/ddl.sql`: toàn bộ định nghĩa bảng, cột, khoá, index và constraint.
- `apps/api/prisma/dml.sql`: 7 danh mục chuẩn cùng 3 admin và 3 user demo.

### Tài khoản kiểm thử

`db:setup` tạo lại sáu tài khoản kiểm thử với mật khẩu ngẫu nhiên mới. Danh tính và vai trò được liệt kê trong [`apps/TEST_LOGIN_ACCOUNTS.md`](apps/TEST_LOGIN_ACCOUNTS.md); mật khẩu chỉ được ghi vào file local `TEST_LOGIN_ACCOUNTS.generated.md` ở thư mục gốc, file này đã được Git ignore. Đọc file local sau khi setup và đổi mật khẩu sau lần đăng nhập đầu tiên. Không sao chép mật khẩu vào tài liệu hoặc mã nguồn được commit.

`db:setup` sinh Prisma Client, áp dụng cả ba file SQL trong một giao dịch và kiểm tra database qua Prisma. Khi chỉ cần sinh lại client từ `schema.prisma`, chạy `npm run db:generate`. Lệnh này không reset database.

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
