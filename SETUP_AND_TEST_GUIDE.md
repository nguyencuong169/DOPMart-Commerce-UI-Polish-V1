# Thiết lập DOPMart trên Windows

Tài liệu này mô tả quy trình hiện tại. Không dùng quy trình migrate/seed QA để khởi tạo database dùng cho phát triển thông thường.

## 1. Yêu cầu

- Node.js 22 và npm.
- PostgreSQL 16 đang chạy trên Windows, mặc định cổng 5432.
- Git.

Kiểm tra:

```powershell
node --version
npm --version
Get-Service *postgres*
Test-NetConnection localhost -Port 5432
```

## 2. Tạo database

Trong pgAdmin, kết nối database `postgres`, mở Query Tool và chạy một lần:

```sql
CREATE ROLE dopmart WITH LOGIN PASSWORD 'replace-with-a-local-password';
CREATE DATABASE dopmart OWNER dopmart;
```

Nếu role/database đã tồn tại, kiểm tra trước thay vì tạo lại.

## 3. Cấu hình môi trường

Tạo `apps/api/.env`:

```env
DATABASE_URL="postgresql://dopmart:replace-with-a-local-password@localhost:5432/dopmart?schema=public"
PG_ADMIN_USER=postgres
PG_ADMIN_PASSWORD=
PORT=3000
PRODUCT_IMAGES_ROOT=./uploads/products
JWT_SECRET="replace-with-a-random-secret-at-least-32-characters"
ADMIN_EMAIL="admin@dopmart.local"
ADMIN_PASSWORD="replace-with-a-strong-password"
CORS_ORIGINS=http://localhost:5173,http://localhost:5174
ENABLE_SWAGGER=false
```

Tạo `apps/admin/.env.local` và `apps/storefront/.env.local`, cả hai cùng có:

```env
VITE_API_BASE_URL=http://localhost:3000/api
```

Không commit các file môi trường hoặc mật khẩu lên Git.

## 4. Cài dependencies và thiết lập database

Chạy từ thư mục gốc repository:

```powershell
npm ci
npm run db:setup
```

`db:setup` là lệnh duy nhất: tự kết nối PostgreSQL, tạo role và database nếu chưa tồn tại, validate schema, deploy migration đã commit, generate Prisma Client, tạo 7 danh mục chuẩn và tạo các tài khoản khởi tạo còn thiếu (3 nhân viên và 3 khách hàng). Nếu chưa khai báo `PG_ADMIN_PASSWORD`, script sẽ yêu cầu nhập mật khẩu quản trị PostgreSQL. Dữ liệu và mật khẩu role đã tồn tại được giữ nguyên. Mật khẩu mới được ghi vào `TEST_LOGIN_ACCOUNTS.generated.md` ở thư mục gốc. Tài khoản đã tồn tại được giữ nguyên.

Lệnh này không tạo sản phẩm, tồn kho, đơn hàng, khuyến mãi hoặc dữ liệu QA. Không chạy `npm run db:seed` trên database dùng thật; lệnh đó chỉ dành cho database QA disposable có `QA_DISPOSABLE_DB=yes`.

## 5. Chạy ứng dụng

Mở ba terminal tại thư mục gốc:

```powershell
npm run dev:api
npm run dev:admin
npm run dev:storefront
```

Hoặc chạy cả ba bằng một terminal:

```powershell
npm run dev:all
```

- API: http://localhost:3000
- Admin: http://localhost:5174
- Storefront: http://localhost:5173

## 6. Các lệnh npm được hỗ trợ

| Lệnh | Mục đích |
| --- | --- |
| `npm run dev:api` | Chạy API |
| `npm run dev:admin` | Chạy trang quản trị |
| `npm run dev:storefront` | Chạy cửa hàng |
| `npm run dev:all` | Chạy cả ba ứng dụng |
| `npm run db:setup` | Thiết lập database lần đầu hoặc cập nhật an toàn |
| `npm run db:status` | Kiểm tra trạng thái migration |
| `npm run db:validate` | Kiểm tra Prisma schema |
| `npm run db:migrate` | Tạo migration trong môi trường phát triển |
| `npm run db:deploy` | Áp dụng migration đã commit |
| `npm run db:generate` | Generate Prisma Client |
| `npm run db:seed` | Seed dữ liệu QA; chỉ database disposable |
| `npm run check` | Validate, typecheck, test và build toàn workspace |

## 7. Lưu ý an toàn

- Không chạy `db:migrate` trên production.
- Không chạy `db:seed` trên database có dữ liệu thật.
- Nếu Prisma báo P3009, dừng lại và kiểm tra migration lỗi; không reset database hoặc xoá lịch sử migration để né lỗi.
- Build không được tự áp dụng migration.
