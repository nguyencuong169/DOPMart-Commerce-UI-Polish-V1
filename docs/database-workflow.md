# Khởi tạo database DOP Mart

## Reset demo đầy đủ bằng một lệnh

Dừng API. Trong `apps/api/.env` trỏ `DATABASE_URL` đến PostgreSQL **local**, ví dụ `dopmart_demo`, thuộc quyền sở hữu role đăng nhập. `dopmart` bị chặn mặc định. Khi đã chọn profile bằng `db:local` / `db:prod`, kết nối trong .env được cố định, không bị biến terminal local/production cũ ghi đè. Để chạy QA trên DB fixture được chỉ định riêng, dùng tiến trình có `DOPMART_DB_PROFILE=environment` và DATABASE_URL của DB test. Nếu role có `CREATEDB`, script có thể tự tạo DB chưa tồn tại. Nếu không, tạo DB trống và chỉ định owner một lần ở pgAdmin.

```powershell
npm run db:setup
```

Trên Windows, `db:setup` dùng lại Prisma Client khi phiên bản và schema khớp và có sẵn DLL. Nếu cần tạo lại client và gặp `EPERM` ở `query_engine-windows.dll.node`, dừng cả tiến trình `npm run dev` của API bằng Ctrl+C rồi chạy lại `npm run db:setup`. Lỗi ở bước này xảy ra trước khi reset DB.

DDL đặt múi giờ mặc định của database là UTC để thời điểm ghi từ SQL và Prisma khớp nhau. Báo cáo vẫn tính ngày theo giờ Việt Nam. Sáu SKU bán theo lốc có giá đơn vị cơ sở trong `Product`, giá lốc và quy cách mặc định trong `ProductUnit`. Bộ dữ liệu có cả SKU còn hàng dưới ngưỡng nhập và SKU đã hết hàng.

- Đây là lệnh **xóa trắng dữ liệu trong schema public của DB demo**, không phải lệnh cập nhật DB cửa hàng. Lệnh chỉ chấp nhận DB UTF-8 trên loopback mang tên `dopmart_demo`, `dopmart_test`, `dopmart_qa` (có thể thêm hậu tố), do role hiện tại sở hữu. Nếu DB đã có dữ liệu, lệnh chỉ reset bản demo do setup tạo hoặc bản demo cũ có đúng dấu nhận biết. DB demo không nhận diện được, schema tùy chỉnh, extension ở public, và `NODE_ENV=production` đều bị từ chối. Riêng **DB `dopmart` local đã xác nhận chỉ chứa dữ liệu test**, dùng `DATABASE_URL` trỏ đúng DB này và thêm `DOPMART_CONFIRM_LOCAL_RESET=dopmart` trong `apps/api/.env`. Lệnh sẽ xóa schema public ngay cả khi chưa có dấu nhận diện demo. Các kiểm tra loopback, owner, UTF-8 và production vẫn áp dụng. Gỡ dòng xác nhận để khóa lại.
- Lệnh chạy đúng **`prisma/ddl.sql` → `prisma/dml.sql`** rồi kiểm tra trong một giao dịch. Nếu nạp hoặc đối soát dữ liệu lỗi trước commit, schema và dữ liệu demo cũ được giữ. Prisma kiểm thêm 43 model sau commit; nếu đã báo **DOP Mart demo DB ready** mà bước Prisma lỗi, xử lý lỗi Prisma trước khi reset lại.
- Dữ liệu gồm danh mục, sản phẩm và quy cách/ảnh theo API, tồn mở sổ và mẫu hết hàng, sản phẩm Mới/Khuyến mãi/Bán chạy/Nổi bật, đơn lẻ và đơn combo theo năm trạng thái, combo 2–4 món, giới hạn tổng/khung giờ/thời hạn, voucher phần trăm/tiền cố định, voucher hết lượt/hết hạn/sắp mở/tạm ngừng, danh sách voucher đã lưu, địa chỉ, yêu thích, giỏ nhóm đang mở/đã chốt và lịch sử nhóm đã giao xong. Có giỏ cá nhân theo quy cách, khách mới/thường xuyên/VIP, phiếu nhập nháp/đã xác nhận và nhật ký, năm trạng thái nhóm, hộp thư đã đọc/chưa đọc, bản tin nháp/đã phát hành và tài khoản nhân viên bị khóa. Các phiên đăng nhập do API tạo khi đăng nhập. Không có cờ nhập tay cho Mới, Bán chạy hay Nổi bật:
  - **Mới**: tự tính theo `Product.createdAt`, trong 14 ngày kể từ lúc tạo SKU (seed đặt ngày tạo lùi 3 hoặc 90 ngày).
  - **Bán chạy**: xếp hạng theo số đơn vị vật lý đã giao trong 30 ngày.
  - **Nổi bật**: 5 SKU đứng đầu bảng xếp hạng bán chạy đó.
  - **Khuyến mãi**: có giá gốc (`ProductUnit.oldPrice`) cao hơn giá bán, nhập ở form Sửa sản phẩm trong admin.
- Mở **`TEST_LOGIN_ACCOUNTS.generated.md`** ở thư mục gốc để lấy username/password ngẫu nhiên của 6 vai trò nhân viên và 3 khách sau mỗi lần chạy. Mật khẩu cũ không còn dùng được; file bị Git ignore và không in mật khẩu ra terminal.
- Lệnh luôn dùng bộ seed đã commit. Bản export từ `db:extract:catalog` chỉ phục vụ kiểm tra/đối chiếu; không tự thay bộ demo hoặc chép dữ liệu thật vào test. Ảnh trong thư mục API không bị đổi.

### Chạy SQL trực tiếp trên DB demo trống

Nếu chỉ cần nạp schema và fixture SQL mà không cần tài khoản đăng nhập demo, dùng `psql` trên **DB demo trống đã chọn**, không dùng trên DB đang vận hành:

```sh
psql -X -v ON_ERROR_STOP=1 --single-transaction -d dopmart_demo -f apps/api/prisma/ddl.sql -f apps/api/prisma/dml.sql
```

Tùy chọn này không tạo mật khẩu hoặc Prisma Client. Nếu cần môi trường demo đầy đủ chỉ dùng `npm run db:setup` như trên.

## Trích bản đối chiếu từ DB chuẩn (chỉ đọc)

Giữ nguyên `DATABASE_URL` và volume ảnh trên máy đang chạy API danh mục. Storefront (5173), Admin (5174) và V43 (5175) đều gọi cùng Nest API (3000). Khởi động bằng `npm run dev:all:v43` không ghi DB hay đồng bộ ảnh. Không chạy `db:setup` trên DB chuẩn.

Chạy trên host có đúng kết nối hiện tại của API (biến môi trường host hoặc `apps/api/.env`):

```sh
npm run db:extract:catalog -w @dopmart/api
```

Cần `pg_dump` cùng major version hoặc mới hơn PostgreSQL server, trong PATH hoặc trỏ `PG_DUMP_PATH` tới executable. Lệnh dùng snapshot PostgreSQL chỉ đọc và xuất hai file trong `apps/api/prisma/catalog-baseline.generated/` (Git ignore):

- `ddl.sql`: schema của các bảng Prisma, không kèm quyền/owner.
- `dml-catalog.sql`: danh mục, sản phẩm, tồn kho, tất cả quy cách, combo/thành phần và voucher. Chỉ lưu đường dẫn ảnh; không chứa file ảnh, user/admin, mật khẩu, token, đơn hàng hay chứng từ kho. Số giữ hàng và suất combo đã sử dụng được đưa về 0 **trong bản xuất**, vì bản demo không mang theo các đơn của cửa hàng. Không thay đổi nguồn.

Xem diff với DDL đã commit và kiểm tra tương thích `schema.prisma` trước khi cập nhật baseline chung. Không commit bản xuất chứa giá vốn/dữ liệu kinh doanh nếu chưa duyệt; không ghi đè các file đã theo dõi bằng một dump chưa kiểm thử. Script từ chối ghi đè thư mục export cũ; lưu riêng bản đó trước khi xuất lại. Để chạy clone trên máy khác, cấp volume ảnh có đúng các path mà DB đã lưu.

## Reset production từ baseline chuẩn bằng một lệnh

Dừng API, đóng cửa sổ Query Tool/kết nối tới production và tạo bản sao độc lập nếu cần lưu trữ lâu dài. Cấu hình `DATABASE_URL_PRODUCTION` trỏ đúng `dopmart-production`; nếu role ứng dụng thiếu quyền CREATEDB/đổi tên DB, dùng `DATABASE_ADMIN_URL` trỏ maintenance database `postgres` cùng host/port.

```powershell
npm run db:seed:production
```

- DB trống/chưa tồn tại: tạo baseline từ `ddl.sql` + `dml.production.sql`. Bộ đã duyệt: 16 SKU, 17 quy cách, 66 đơn vị vật lý và phiếu PN-PROD-OPENING-01. Chạy `npm run db:status` để kiểm tra kết nối thực tế trước khi khởi động lại API.
- DB có dữ liệu và đúng marker production: terminal yêu cầu nhập chính xác `RESET dopmart-production`. DB chuẩn bị phải nạp và đối soát thành công trước khi đổi tên hai DB trong một transaction. DB cũ được giữ nguyên dưới tên backup có timestamp; DB mới mang tên production. Không xóa DB cũ, không ngắt kết nối của người khác. Nếu hủy, nạp thất bại hoặc đổi tên thất bại, DB cũ vẫn dùng được. Nếu cần khôi phục sau khi đã xác nhận thành công, DBA dừng API, giữ DB mới bằng cách đổi tên nó riêng rồi đổi tên backup về `dopmart-production`.
- Lệnh tự tạo mật khẩu seed, lưu file tài khoản mới (file cũ được lưu riêng nếu có), và cố định profile production trong .env của API (đồng bộ .env ở gốc nếu có). Cấu hình chạy API, Prisma và PostgreSQL LISTEN/NOTIFY dùng chung profile; biến terminal cũ cùng server không thể làm API quay lại DB local. Không cần gọi thêm `db:prod`. Chỉ dùng `db:prod`/ `db:local` khi muốn đổi profile mà không reset dữ liệu.
- **Reset là thay toàn bộ dữ liệu hoạt động**, bao gồm tài khoản, đơn hàng, tồn phát sinh, voucher/thẻ trả trước, gian hàng và Rao vặt, theo baseline production đã commit, không phải lệnh nâng cấp DB vận hành.

## Thay đổi schema

Không tạo migration hay script SQL rời. Mọi thay đổi schema nằm trong `apps/api/prisma/ddl.sql`, dữ liệu mẫu trong `apps/api/prisma/dml.sql`, và phải khớp `schema.prisma`. Kiểm tra bằng `npx prisma migrate diff --from-url <DB demo> --to-schema-datamodel prisma/schema.prisma --script` sau `db:setup`; kết quả phải là "empty migration". Không chạy `db:setup` trên DB đang vận hành; việc nâng cấp DB đó do DBA thực hiện từ chênh lệch của `ddl.sql`.
