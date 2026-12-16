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

## 3. Reset DB demo bằng một lệnh

Cài phụ thuộc một lần bằng `npm ci`. Cấu hình **DB local dành riêng cho test** như `dopmart_demo` ở bước 2 và dừng API trước khi reset. Role phải là owner của DB demo. DB sẽ được tự tạo nếu role có `CREATEDB`; nếu không, tạo một lần qua pgAdmin rồi cấp đúng owner.

```powershell
npm run db:setup
```

Mỗi lần chạy, lệnh xóa và dựng lại schema `public` của DB demo được nhận diện, chạy đúng `ddl.sql` + `dml.sql` trong một giao dịch và kiểm tra dữ liệu. Mặc định chặn DB `dopmart`, không chép/xóa ảnh trên đĩa, không cần `psql` hay seed riêng. Sau khi thành công, mở **`TEST_LOGIN_ACCOUNTS.generated.md`** ở thư mục gốc để lấy username/password mới của ba admin và ba khách. File không được commit. [Quy trình database và các tình huống test](docs/database-workflow.md).

### Giữ tên `dopmart` nếu DB đó chỉ dùng để test

Giữ user và mật khẩu hiện tại; trỏ `DATABASE_URL` vào `localhost:5432/dopmart?schema=public` (hoặc cổng PostgreSQL local thực tế). Thêm dòng sau vào **`apps/api/.env`**:

```env
DOPMART_CONFIRM_LOCAL_RESET=dopmart
```

Sau đó dùng cùng lệnh `npm run db:setup`. Việc xác nhận này cho phép **xóa toàn bộ schema public của DB `dopmart` local**, kể cả dữ liệu trước đây không do seed tạo. Tuyệt đối không bật nếu DB có dữ liệu cần giữ. Xóa dòng xác nhận khi không còn dùng DB này để test.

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
