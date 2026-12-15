# Thiết lập DOPMart trên Windows

## 1. Yêu cầu

- Node.js 22 và npm. Prototype v43 yêu cầu Node.js 22.18 trở lên.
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
CORS_ORIGINS=http://localhost:5173,http://localhost:5174,http://localhost:5175,http://127.0.0.1:5175
ENABLE_SWAGGER=false
```

Admin và Storefront mặc định gọi `/api` và `/uploads` qua cùng origin. Vite chuyển tiếp các request này sang API cổng 3000. Chỉ cần đặt `VITE_API_BASE_URL` khi frontend phải gọi một API ở origin khác.

Nếu `apps/api/.env` đã có `CORS_ORIGINS`, thêm `http://localhost:5175` và `http://127.0.0.1:5175` vào danh sách hiện có rồi khởi động lại API. Khi production gọi API khác origin, cấu hình danh sách theo đúng tên miền đã triển khai.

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

### Chạy thêm prototype Vue 3 v43

Sau khi cài phụ thuộc ở thư mục gốc, cài phụ thuộc V43 và mở ở `http://localhost:5175`:

```powershell
npm ci --prefix prototypes/storefront-v43
npm run dev:v43
```

Sau khi thiết lập API và cơ sở dữ liệu, có thể chạy cả bốn dịch vụ bằng `npm run dev:all:v43`. Trang chủ v43 mặc định đọc danh mục từ API/database. Vite chuyển tiếp `/api`, `/uploads/products` và `/uploads/categories` sang API cổng `3000`. Giỏ, đăng nhập, checkout COD, voucher, đơn cá nhân và đặt nhóm chạy API qua `/live/` trên chính cổng 5175; không cần bật cổng 5173 để dùng V43. Chỉ dùng `http://localhost:5175/?demo=1` nếu muốn tạo đơn mô phỏng. Rao vặt và gian hàng liên kết vẫn chỉ có trong demo.

Không chạy QA seed trên database phát triển hoặc production.
