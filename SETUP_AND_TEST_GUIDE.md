# Thiết lập DOPMart trên Windows

## 1. Yêu cầu

- Node.js 22 và npm. Prototype v43 yêu cầu Node.js 22.18 trở lên.
- PostgreSQL 16 đang chạy trên Windows.
- Có thể tạo DB qua pgAdmin; `db:setup` không cần `psql` trong PATH.

Kiểm tra:
```powershell
node --version
npm --version
Get-Service *postgres*
Test-NetConnection localhost -Port 5432
```

## 2. Cấu hình môi trường

Tạo `apps/api/.env`:
```env
DATABASE_URL="postgresql://dopmart:YOUR_APP_PASSWORD@localhost:5432/dopmart_demo?schema=public"
PORT=3000
PRODUCT_IMAGES_ROOT=./uploads/products
JWT_SECRET="replace-with-a-random-secret-at-least-32-characters"
CORS_ORIGINS=http://localhost:5173,http://localhost:5174,http://localhost:5175,http://127.0.0.1:5175
ENABLE_SWAGGER=false
```

Admin và Storefront mặc định gọi `/api` và `/uploads` qua cùng origin. Vite chuyển tiếp các request này sang API cổng 3000. Chỉ cần đặt `VITE_API_BASE_URL` khi frontend phải gọi một API ở origin khác.

Nếu `apps/api/.env` đã có `CORS_ORIGINS`, thêm `http://localhost:5175` và `http://127.0.0.1:5175` vào danh sách hiện có rồi khởi động lại API. Khi production gọi API khác origin, cấu hình danh sách theo đúng tên miền đã triển khai.

## 3. Khởi tạo database

Tạo trước DB local rỗng tên ví dụ `dopmart_demo`, thuộc role trong `DATABASE_URL`. Ví dụ: `createdb -h localhost -U dopmart dopmart_demo` nếu role có quyền tạo DB; nếu không, dùng công cụ quản trị để tạo DB và đặt đúng owner. Không chuyển cấu hình của API cửa hàng sang DB demo.

```powershell
npm ci
npm ci --prefix prototypes/storefront-v43
npm run db:setup
```

Lệnh chỉ khởi tạo public schema rỗng trên loopback, không xóa dữ liệu cũ và không chép ảnh. Kết quả gồm catalog, sản phẩm/tồn kho/quy cách, combo, voucher và đơn mẫu theo nhiều trạng thái. Không có bước seed riêng sau đó. Terminal và `TEST_LOGIN_ACCOUNTS.generated.md` hiển thị email/mật khẩu vừa tạo cho ba tài khoản admin và ba khách demo. File local được Git ignore. [Danh sách vai trò](apps/TEST_LOGIN_ACCOUNTS.md).

Để dùng catalog được trích từ DB hiện tại, chạy [quy trình xuất chỉ đọc](docs/database-workflow.md) trước khi setup bản demo. Các cổng không đổi: API 3000, Storefront 5173, Admin 5174, V43 5175.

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

Sau khi thiết lập API và cơ sở dữ liệu, có thể chạy cả bốn dịch vụ bằng `npm run dev:all:v43`. Trang chủ v43 mặc định đọc danh mục từ API/database. Vite chuyển tiếp `/api`, `/uploads/products` và `/uploads/categories` sang API cổng `3000`. Giỏ, đăng nhập, checkout COD, voucher, đơn cá nhân và đặt nhóm gọi cùng `/api` với danh mục; không cần bật cổng 5173 để dùng V43. Admin và báo cáo cũng dùng API này. Lệnh khởi động không tự đồng bộ ảnh hay ghi dữ liệu mẫu. Chỉ dùng `http://localhost:5175/?demo=1` nếu muốn tạo đơn mô phỏng. Rao vặt và gian hàng liên kết vẫn chỉ có trong demo.

Nếu chỉ pull code để dùng DB cửa hàng đang có, không chạy `db:setup`; khởi động lại API và V43. Nếu bản cập nhật thực sự cần chỉnh schema, làm theo [lệnh cập nhật đích danh](docs/database-workflow.md), không seed lại. Để dùng dữ liệu thật, giữ nguyên `DATABASE_URL` đang được API danh mục sử dụng. Cấu hình ở `apps/api/.env` hoặc biến môi trường trên host API, không đặt chuỗi kết nối vào frontend. Root `npm start` và lệnh start trong workspace đều chạy với thư mục làm việc `apps/api`. Nếu các frontend được triển khai riêng, trỏ cả ba về cùng API danh mục đang chạy.
