# Thiết lập DOP Mart trên Windows

**Máy đã cài xong?** Mở Terminal tại thư mục gốc và chạy `npm run dev` nếu đã biết chắc DB đang dùng. Khi vừa pull hoặc chưa rõ đích, xem [Bắt đầu ở đây](docs/database-workflow.md). Các bước sau chỉ dành cho máy mới.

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

Cài phụ thuộc ở thư mục gốc bằng `npm ci` khi thiết lập lần đầu.

## 2. Cấu hình môi trường

Chỉ tạo `apps/api/.env` theo mẫu dưới đây cho máy demo mới. Nếu có cấu hình sẵn, giữ nguyên và kiểm tra đích.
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

## 3. Chọn DB

- DB có sẵn — kiểm tra bằng `npm run db:status`. Nếu sai server hoặc DB, dừng và kiểm tra cấu hình. Không reset.
- DB demo mới — xem phần **Chỉ cho DB demo** trong [quy trình database](docs/database-workflow.md). Chỉ tiếp tục sau khi xác nhận DB hoạt động.

## 4. Khởi động ứng dụng

Tại thư mục gốc, `npm run dev` mở API, Admin và Storefront. Nếu cần chạy từng phần để chẩn đoán, dùng `npm run dev:api`, `npm run dev:admin` hoặc `npm run dev:storefront` trong các terminal riêng.

### Chạy thêm prototype Vue 3 v43

Sau khi cài phụ thuộc ở thư mục gốc, cài phụ thuộc V43 và mở ở `http://localhost:5175`:

```powershell
npm ci --prefix prototypes/storefront-v43
npm run dev:v43
```

Sau khi thiết lập API và cơ sở dữ liệu, có thể chạy cả bốn dịch vụ bằng `npm run dev:all:v43`. Trang chủ v43 mặc định đọc danh mục từ API/database. Vite chuyển tiếp `/api`, `/uploads/products` và `/uploads/categories` sang API cổng `3000`. Giỏ, đăng nhập, checkout COD, voucher, đơn cá nhân và đặt nhóm gọi cùng `/api` với danh mục; không cần bật cổng 5173 để dùng V43. Admin và báo cáo cũng dùng API này. Lệnh khởi động không tự đồng bộ ảnh hay ghi dữ liệu mẫu. Chỉ dùng `http://localhost:5175/?demo=1` nếu muốn tạo đơn mô phỏng. Rao vặt và gian hàng liên kết vẫn chỉ có trong demo.

Để dùng dữ liệu thật, giữ nguyên `DATABASE_URL` đang được API danh mục sử dụng. Cấu hình ở `apps/api/.env` hoặc biến môi trường trên host API, không đặt chuỗi kết nối vào frontend. Root `npm start` và lệnh start trong workspace đều chạy với thư mục làm việc `apps/api`. Nếu các frontend được triển khai riêng, trỏ cả ba về cùng API danh mục đang chạy.
