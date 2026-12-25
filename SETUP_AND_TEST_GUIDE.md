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
DATABASE_URL="postgresql://dopmart:YOUR_APP_PASSWORD@127.0.0.1:5432/dopmart_demo?schema=public"
PORT=3000
# Dùng thư mục lưu trữ bền vững ngoài repo cho production
PRODUCT_IMAGES_ROOT=./uploads/runtime-products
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

Mỗi lần chạy, lệnh xóa và dựng lại schema `public` của DB demo được nhận diện, chạy đúng `ddl.sql` + `dml.sql` trong một giao dịch và kiểm tra dữ liệu. Mặc định chặn DB `dopmart`, không chép/xóa ảnh trên đĩa, không cần `psql` hay seed riêng. Sau khi thành công, mở **`TEST_LOGIN_ACCOUNTS.generated.md`** ở thư mục gốc để lấy username/password mới cho sáu vai trò nhân viên và ba khách. File không được commit. [Quy trình database và các tình huống test](docs/database-workflow.md).

### Giữ tên `dopmart` nếu DB đó chỉ dùng để test

Giữ user và mật khẩu hiện tại; trỏ `DATABASE_URL` vào `127.0.0.1:5432/dopmart?schema=public` (hoặc cổng PostgreSQL local thực tế). Thêm dòng sau vào **`apps/api/.env`**:

```env
DOPMART_CONFIRM_LOCAL_RESET=dopmart
```

Sau đó dùng cùng lệnh `npm run db:setup`. Việc xác nhận này cho phép **xóa toàn bộ schema public của DB `dopmart` local**, kể cả dữ liệu trước đây không do seed tạo. Tuyệt đối không bật nếu DB có dữ liệu cần giữ. Xóa dòng xác nhận khi không còn dùng DB này để test.

### Nâng cấp DB production đang có dữ liệu

Sao lưu DB và file tài khoản, dừng API (kể cả watcher trên Windows), cấu hình `DATABASE_URL_PRODUCTION` trỏ đúng `dopmart-production`, rồi chạy tại thư mục gốc:

```powershell
npm run db:sync:production
```

Có thể bấm Run tại script `db:sync:production` trong `package.json` gốc bằng VS Code. Không bấm `db:seed:production` nếu chỉ muốn nâng cấp DB đang sử dụng.

Lệnh đồng bộ cột lưu phân bổ món đơn nhóm, các index trong `ddl.sql` và dữ liệu bổ sung được phép trong `dml.production.sql`; tự đảm bảo Prisma Client khớp schema. Không reset, không cần chạy SQL/luồng generate riêng. Giữ nguyên đơn hàng, giỏ hàng, tồn kho, số dư thẻ và mật khẩu hiện tại. Đơn nhóm mới lưu danh sách và giá món tại thời điểm chốt; lịch sử không đối chiếu được sẽ không bị gán giá giả. Nếu deploy bản build, build lại API trước khi khởi động dịch vụ. DB mới dùng cùng DDL và DML khi chạy lệnh bootstrap production thông thường. File `PROD_LOGIN_ACCOUNTS.generated.md` được tạo tại thư mục gốc sau khi thành công và bị bỏ qua bởi Git; mật khẩu cũ chỉ được hiển thị lại nếu báo cáo trước đó khớp hash, nếu không sẽ ghi rõ mật khẩu không thay đổi.

## 4. Khởi động ứng dụng

Mở các terminal riêng:
```powershell
npm run dev:api
npm run dev:admin
npm run dev:storefront
```

Hoặc chạy cả ba:
```powershell
npm run dev
```

### Chạy thêm prototype Vue 3 v43

Sau khi cài phụ thuộc ở thư mục gốc, cài phụ thuộc V43 và mở ở `http://localhost:5175`:

```powershell
npm ci --prefix prototypes/storefront-v43
npm run dev:v43
```

Sau khi thiết lập API và cơ sở dữ liệu, có thể chạy cả bốn dịch vụ bằng `npm run dev:all:v43`. Trang chủ v43 mặc định đọc danh mục từ API/database. Vite chuyển tiếp `/api`, `/uploads/products` và `/uploads/categories` sang API cổng `3000`. Giỏ, đăng nhập, checkout COD, voucher, đơn cá nhân và đặt nhóm gọi cùng `/api` với danh mục; không cần bật cổng 5173 để dùng V43. Admin và báo cáo cũng dùng API này. Lệnh khởi động không tự đồng bộ ảnh hay ghi dữ liệu mẫu. Chỉ dùng `http://localhost:5175/?demo=1` nếu muốn tạo đơn mô phỏng. Rao vặt và gian hàng liên kết vẫn chỉ có trong demo.

Nếu chỉ pull code để dùng DB cửa hàng đang có, không chạy `db:setup`; khởi động lại API và V43. Để dựng lại dữ liệu kiểm thử từ đầu, dùng [quy trình DDL/DML](docs/database-workflow.md). Để dùng dữ liệu thật, giữ nguyên `DATABASE_URL` đang được API danh mục sử dụng. Cấu hình ở `apps/api/.env` hoặc biến môi trường trên host API, không đặt chuỗi kết nối vào frontend. Root `npm start` và lệnh start trong workspace đều chạy với thư mục làm việc `apps/api`. Nếu các frontend được triển khai riêng, trỏ cả ba về cùng API danh mục đang chạy.
