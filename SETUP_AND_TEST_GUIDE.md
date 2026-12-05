# Hướng dẫn thiết lập Database, API và kiểm thử khi chuyển môi trường

Tài liệu này ghi lại toàn bộ quy trình để một AI (hoặc developer) có thể tự động tái tạo cơ sở dữ liệu, cấu hình API và kiểm thử các endpoint khi di chuyển sang môi trường mới (dev, staging, production).

---

## 1. Điều kiện tiên quyết

Trước khi bắt đầu, đảm bảo môi trường có:

| Công cụ | Phiên bản khuyến nghị | Lệnh kiểm tra |
|---------|----------------------|---------------|
| Node.js | >= 20 | `node --version` |
| npm | >= 10 | `npm --version` |
| PostgreSQL | >= 14 | `psql --version` hoặc dịch vụ PostgreSQL đang chạy |
| Git | - | `git --version` |

Nếu không có PostgreSQL sẵn, có thể khởi tạo instance riêng (xem Bước 2).

---

## 2. Khởi động PostgreSQL (tùy chọn nếu chưa có DB)

Nếu môi trường chưa có PostgreSQL, khởi tạo instance riêng trên cổng 5434 (tránh xung đột với dịch vụ hệ thống trên cổng 5432):

```powershell
# Tạo thư mục dữ liệu
New-Item -ItemType Directory -Path "D:\dopmart-pgdata" -Force

# Khởi tạo cluster (xác thực trust để không cần mật khẩu postgres)
& "C:\Program Files\PostgreSQL\17\bin\initdb.exe" -D "D:\dopmart-pgdata" -U postgres --auth=trust

# Khởi động PostgreSQL trên cổng 5434
& "C:\Program Files\PostgreSQL\17\bin\pg_ctl.exe" -D "D:\dopmart-pgdata" -l "D:\dopmart-pgdata\pg.log" -o "-p 5434" start

# Kiểm tra dịch vụ đã chạy
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -h 127.0.0.1 -p 5434 -U postgres -c "SELECT version();"
```

Tạo user và database cho dự án:

```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -h 127.0.0.1 -p 5434 -U postgres -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'dopmart') THEN CREATE ROLE dopmart LOGIN PASSWORD 'dopmart_local'; END IF; END \$\$;"
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -h 127.0.0.1 -p 5434 -U postgres -c "CREATE DATABASE dopmart OWNER dopmart;"
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -h 127.0.0.1 -p 5434 -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE dopmart TO dopmart;"
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -h 127.0.0.1 -p 5434 -U postgres -c "ALTER ROLE dopmart WITH CREATEDB;"
```

Kiểm tra kết nối với user `dopmart`:

```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" "postgresql://dopmart:dopmart_local@127.0.0.1:5434/dopmart" -c "SELECT current_database(), current_user;"
```

---

## 3. Cấu hình biến môi trường cho API (`apps/api/.env`)

Tạo file `.env` tại `apps/api/.env` (dựa trên `.env.example` nếu có):

```env
DATABASE_URL="postgresql://dopmart:dopmart_local@127.0.0.1:5434/dopmart?schema=public"
PORT=3000

JWT_SECRET=dopmart-local-dev-secret-key-min-32-chars!!!
ADMIN_EMAIL=admin@dopmart.local
ADMIN_PASSWORD=DopmartAdmin123!

CORS_ORIGINS=http://localhost:5173,http://localhost:5174,http://localhost:5175
ENABLE_SWAGGER=false
```

**Lưu ý khi chuyển môi trường:**
- Thay `127.0.0.1:5434` bằng host/cổng PostgreSQL thực tế (ví dụ `db.example.com:5432`).
- Thay `JWT_SECRET` bằng chuỗi ngẫu nhiên an toàn trong production.
- Thêm domain frontend thực tế vào `CORS_ORIGINS`.

---

## 4. Cài đặt dependencies

Tại thư mục gốc dự án:

```powershell
cd D:\Template\DOPMart-Commerce-UI-Polish-V1
npm install
```

Lệnh này cài đặt tất cả workspace (`apps/api`, `apps/admin`, `apps/storefront`) và làm sẵn sàng CLI Prisma.

---

## 5. Prisma generate và migration

Tại thư mục `apps/api`:

```powershell
cd apps\api
npx prisma generate
npx prisma migrate dev --name init
```

Kết quả mong đợi:
- Prisma Client được sinh ra trong `node_modules/@prisma/client`.
- Migration `init` được áp dụng, tạo các bảng theo `prisma/schema.prisma`.
- Cơ sở dữ liệu `dopmart` đã có schema sẵn sàng.

Kiểm tra kết nối Prisma:

```powershell
npx prisma db execute --stdin -- <<< "SELECT 1;"
```

---

## 6. Seed dữ liệu mẫu (đầy đủ test case)

Chạy script seed tổng hợp đã bao gồm toàn bộ dữ liệu test:

```powershell
npm run db:seed
```

Seed này tạo:
- **18 sản phẩm** (p1–p18) theo `apps/api/prisma/mockData.ts`
- **7 danh mục** (drinks, snacks, noodles, candy, dry, combo, sale)
- **18 inventory** với các trường hợp test:
  - LOW stock (< 10): 3 sản phẩm (p1=1, p5=4, p7=7)
  - OUT stock (= 0): 2 sản phẩm (p2, p4)
  - NORMAL: 13 sản phẩm còn lại
- **30 đơn hàng** rải 7 ngày (30/11–6/12) với 5 trạng thái: pending, confirmed, shipping, completed, cancelled
- **14 khách hàng** (8 test + 6 demo)
- **7 staff** với 6 vai trò (SUPER_ADMIN, STORE_MANAGER, PRODUCT_MANAGER, WAREHOUSE_STAFF, SALES_STAFF, STAFF)
- **6 promotions** (DEMO10, DEMO20K, DEMOFREE + 3 demo khác)
- **26 stock movements** (từ việc tạo đơn)

Kiểm tra dữ liệu đã nhập:

```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" "postgresql://dopmart:dopmart_local@127.0.0.1:5434/dopmart" -c "SELECT count(*) FROM products;"
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" "postgresql://dopmart:dopmart_local@127.0.0.1:5434/dopmart" -c "SELECT count(*) FROM orders;"
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" "postgresql://dopmart:dopmart_local@127.0.0.1:5434/dopmart" -c "SELECT count(*) FROM customers;"
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" "postgresql://dopmart:dopmart_local@127.0.0.1:5434/dopmart" -c "SELECT count(*) FROM staff;"
```

Nếu cần seed thêm banner và promotion riêng (dành cho trang chủ storefront):

```powershell
npx tsx prisma/seed-home.ts
```

---

## 7. Tài khoản đăng nhập

Seed tổng hợp (Bước 6) đã tạo sẵn **7 staff** với mật khẩu `DemoPass123!`:

| Vai trò | Email | Mật khẩu |
|---------|-------|----------|
| SUPER_ADMIN | super_admin@demo.invalid | DemoPass123! |
| STORE_MANAGER | store_manager@demo.invalid | DemoPass123! |
| PRODUCT_MANAGER | product_manager@demo.invalid | DemoPass123! |
| WAREHOUSE_STAFF | warehouse_staff@demo.invalid | DemoPass123! |
| SALES_STAFF | sales_staff@demo.invalid | DemoPass123! |
| STAFF | staff@demo.invalid | DemoPass123! |

Nếu cần tạo thêm SUPER_ADMIN riêng (đọc `ADMIN_EMAIL`/`ADMIN_PASSWORD` từ `.env`):

```powershell
npm run admin:create
```

Tài khoản mặc định sau khi chạy:
- Email: `admin@dopmart.local`
- Mật khẩu: `DopmartAdmin123!`
- Vai trò: `SUPER_ADMIN`

---

## 8. Khởi động API server

Tại thư mục `apps/api`:

```powershell
npm run dev
```

API sẽ lắng nghe trên cổng `3000` (theo `PORT` trong `.env`).

Kiểm tra health endpoint:

```powershell
Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/health" -Method GET
```

Phản hồi mong đợi (HTTP 200):
```json
{"status":"ok","database":"connected"}
```

---

## 9. Kiểm thử các endpoint API quan trọng

### 9.1 Public endpoints (không cần auth)

| Endpoint | Phương thức | Mô tả |
|----------|-------------|-------|
| `/api/health` | GET | Kiểm tra sức khỏe API và DB |
| `/api/products` | GET | Danh sách sản phẩm (kèm inventory) |
| `/api/products/:id` | GET | Chi tiết một sản phẩm |
| `/api/categories` | GET | Danh sách danh mục |
| `/api/homepage` | GET | Banner trang chủ |
| `/api/promotions` | GET | Khuyến mãi đang hoạt động |

Ví dụ test:

```powershell
Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/products" -Method GET
Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/categories" -Method GET
Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/homepage" -Method GET
Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/promotions" -Method GET
```

### 9.2 Customer auth & commerce endpoints (cần token)

Đăng nhập khách hàng để lấy token:

```powershell
$login = Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/customer/login" -Method POST -Body '{"email":"test@dopmart.local","password":"TestPass123456"}' -ContentType "application/json"
$token = ($login.Content | ConvertFrom-Json).token
```

Test các endpoint cần bearer token:

```powershell
$headers = @{Authorization="Bearer $token"}

Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/commerce/profile" -Method GET -Headers $headers
Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/commerce/cart" -Method GET -Headers $headers
Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/commerce/orders" -Method GET -Headers $headers
Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/commerce/addresses" -Method GET -Headers $headers
Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/commerce/wishlist" -Method GET -Headers $headers
```

### 9.3 Admin endpoints (cần SUPER_ADMIN token)

Đăng nhập admin:

```powershell
$adminLogin = Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/auth/login" -Method POST -Body '{"email":"admin@dopmart.local","password":"DopmartAdmin123!"}' -ContentType "application/json"
$adminToken = ($adminLogin.Content | ConvertFrom-Json).accessToken
$adminHeaders = @{Authorization="Bearer $adminToken"}
```

Test admin endpoints:

```powershell
Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/admin/products" -Method GET -Headers $adminHeaders
Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/admin/categories" -Method GET -Headers $adminHeaders
Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/auth/session" -Method GET -Headers $adminHeaders
```

**Lưu ý:** Nếu nhận `401 Unauthorized` với token hợp lệ, hãy kiểm tra `JWT_SECRET` trong `.env` có nhất quán giữa dịch vụ auth và middleware admin.

---

## 10. Khởi động Admin site (`apps/admin`)

```powershell
cd apps\admin
npm run dev
```

Admin site chạy mặc định trên cổng `5174`.
Truy cập: `http://localhost:5174`
Đăng nhập bằng tài khoản SUPER_ADMIN từ Bước 7.

---

## 11. Khởi động Storefront (`apps/storefront`)

Tạo file `.env` tại `apps/storefront/.env`:

```env
VITE_API_MODE=remote
VITE_API_BASE_URL=http://localhost:3000/api
```

Khởi động:

```powershell
cd apps\storefront
npm run dev
```

Storefront chạy trên cổng mặc định Vite (thường là `5173`, hoặc tự chọn cổng trống như `5175`).
Truy cập: `http://localhost:5175` (hoặc cổng Vite hiển thị).

Kiểm tra:

```powershell
Invoke-WebRequest -Uri "http://localhost:5175/" -Method GET
```

Phản hồi mong đợi: HTTP 200 với HTML trang chủ.

---

## 12. Checklist khi di chuyển sang môi trường mới

| Bước | Hành động | Xác nhận |
|------|-----------|----------|
| 1 | PostgreSQL đang chạy và có thể kết nối | `psql` kết nối thành công |
| 2 | User `dopmart` có quyền `CREATEDB`, `ALL PRIVILEGES` trên DB `dopmart` | `\du dopmart` |
| 3 | `apps/api/.env` đã tạo với `DATABASE_URL` đúng host/cổng | File tồn tại |
| 4 | `npm install` đã chạy tại root | `node_modules` tồn tại |
| 5 | `npx prisma generate` thành công | `@prisma/client` sinh ra |
| 6 | `npx prisma migrate dev --name init` thành công | Migration áp dụng, bảng đã tạo |
| 7 | `npm run db:seed` thành công (tạo đủ 18 sản phẩm, 30 đơn hàng, 7 staff, 6 promo) | Data count khớp |
| 8 | `npx tsx prisma/seed-home.ts` (nếu cần banner/promo trang chủ) | Banners, promotions có dữ liệu |
| 9 | API server chạy và `/api/health` trả về 200 | `Invoke-WebRequest` thành công |
| 10 | Admin site chạy và truy cập được | `http://localhost:5174` trả về 200 |
| 11 | Storefront chạy và gọi API thành công | `http://localhost:5175` trả về 200 |

---

## 13. Xử lý sự cố thường gặp

### Lỗi kết nối PostgreSQL
```
connect ECONNREFUSED 127.0.0.1:5434
```
- Kiểm tra PostgreSQL service đang chạy: `Get-Service -Name postgresql*`
- Kiểm tra cổng đang lắng nghe: `Test-NetConnection -ComputerName localhost -Port 5434`
- Nếu dùng instance riêng, khởi động lại bằng `pg_ctl ... start`.

### Lỗi Prisma migration
```
ERROR: database "dopmart" already exists
```
- Bỏ qua, database đã tồn tại. Chỉ cần chạy `npx prisma migrate dev` tiếp.

### Lỗi `401 Unauthorized` trên admin API với token đúng
- Kiểm tra `JWT_SECRET` trong `.env` có giá trị nhất quán.
- Kiểm tra admin routes có sử dụng cùng secret để verify token không.

### Lỗi CORS từ storefront gọi API
- Thêm domain storefront vào `CORS_ORIGINS` trong `apps/api/.env`.
- Khởi động lại API server sau khi sửa `.env`.

### Lỗi typecheck storefront
```
npm run typecheck -w @dopmart/storefront
```
- Nếu lỗi type, kiểm tra các import từ `../data/mockData` đã được thay bằng store/API chưa.
- Đảm bảo `CartItem` type có trường `product?: Product` nếu enrichment từ API.

---

## 14. Tóm luồng lệnh nhanh (one-liner cho script tự động)

```powershell
# 1. Cài dependencies
npm install

# 2. Prisma
cd apps\api
npx prisma generate
npx prisma migrate dev --name init

# 3. Seed (tổng hợp: products, inventory scenarios, orders 7 ngày, customers, staff, promotions)
npm run db:seed
# Tùy chọn: seed-home.ts cho banner trang chủ storefront
npx tsx prisma/seed-home.ts

# 4. Khởi động API (background)
Start-Process -FilePath "npm" -ArgumentList "run dev" -WorkingDirectory "D:\Template\DOPMart-Commerce-UI-Polish-V1\apps\api"

# 5. Chờ API sẵn sàng sau đó khởi động Admin & Storefront
cd apps\admin
Start-Process -FilePath "npm" -ArgumentList "run dev"

cd apps\storefront
Start-Process -FilePath "npm" -ArgumentList "run dev"
```

---

**File này nên được lưu tại gốc dự án và cập nhật mỗi khi có thay đổi cấu trúc database, environment variables, hoặc endpoint API mới.**
