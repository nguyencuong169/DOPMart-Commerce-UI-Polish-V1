# Database workflow

## Nâng cấp DB đang dùng bằng một lệnh

Dừng API, sao lưu và xác nhận `DATABASE_URL` trong môi trường hoặc `apps/api/.env` trỏ đúng DB. Từ thư mục gốc:

```sh
npm run db:upgrade
```

Lệnh tạo lại Prisma Client, rồi cập nhật schema trong **một giao dịch**: hạn mức voucher, Ví voucher, quy cách giỏ nhóm, `Order.sourceChannel`, thông báo, tùy chọn nhận tin và chiến dịch. Có thể chạy lại. Nếu một bước SQL lỗi, toàn bộ thay đổi của lượt chạy được rollback. Lệnh dùng schema `public` của DB DOP Mart sẵn có; không tự tạo DB, reset, nạp seed, cập nhật ảnh/tên sản phẩm hay tự phát hành tin. Nguồn của đơn cũ không bị gán lại.

Sau khi lệnh thành công, build/khởi động lại API. Không chạy riêng các lệnh schema `db:update:*` nữa. Các script cũ còn giữ để tương thích, không phải các bước bổ sung. Nếu đang dùng một DB rất cũ chưa có các bảng cơ sở (như `ProductUnit` hay `GroupOrderItem`), lệnh sẽ dừng thay vì tự suy đoán hoặc nạp dữ liệu đè lên DB.

## Trích bản đối chiếu từ DB chuẩn (chỉ đọc)

Giữ nguyên `DATABASE_URL` và volume ảnh trên máy đang chạy API danh mục. Storefront (5173), Admin (5174) và V43 (5175) đều gọi cùng Nest API (3000). Khởi động bằng `npm run dev:all:v43` không ghi DB hay đồng bộ ảnh. Không chạy `db:setup` trên DB chuẩn.

Chạy trên host có đúng kết nối hiện tại của API (biến môi trường host hoặc `apps/api/.env`):

```sh
npm run db:extract:catalog
```

Cần `pg_dump` cùng major version hoặc mới hơn PostgreSQL server, trong PATH hoặc trỏ `PG_DUMP_PATH` tới executable. Lệnh dùng snapshot PostgreSQL chỉ đọc và xuất hai file trong `apps/api/prisma/catalog-baseline.generated/` (Git ignore):

- `ddl.sql`: schema của các bảng Prisma, không kèm quyền/owner.
- `dml-catalog.sql`: danh mục, sản phẩm, tồn kho, tất cả quy cách, combo/thành phần và voucher. Chỉ lưu đường dẫn ảnh; không chứa file ảnh, user/admin, mật khẩu, token, đơn hàng hay chứng từ kho. Số giữ hàng và suất combo đã sử dụng được đưa về 0 **trong bản xuất**, vì bản demo không mang theo các đơn của cửa hàng. Không thay đổi nguồn.

Xem diff với DDL đã commit và kiểm tra tương thích `schema.prisma` trước khi cập nhật baseline chung. Không commit bản xuất chứa giá vốn/dữ liệu kinh doanh nếu chưa duyệt; không ghi đè các file đã theo dõi bằng một dump chưa kiểm thử. Script từ chối ghi đè thư mục export cũ; lưu riêng bản đó trước khi xuất lại. Để chạy clone trên máy khác, cấp volume ảnh có đúng các path mà DB đã lưu.

## Reset demo đầy đủ bằng một lệnh

Dừng API. Trong `apps/api/.env` trỏ `DATABASE_URL` đến PostgreSQL **local**, ví dụ `dopmart_demo`, thuộc quyền sở hữu role đăng nhập. `dopmart` bị chặn mặc định. Biến môi trường `DATABASE_URL` ở terminal có ưu tiên hơn file `.env`. Nếu role có `CREATEDB`, script có thể tự tạo DB chưa tồn tại. Nếu không, tạo DB trống và chỉ định owner một lần ở pgAdmin.

```powershell
npm run db:setup
```

- Đây là lệnh **xóa trắng dữ liệu trong schema public của DB demo**, không phải lệnh cập nhật DB cửa hàng. Lệnh chỉ chấp nhận DB UTF-8 trên loopback mang tên `dopmart_demo`, `dopmart_test`, `dopmart_qa` (có thể thêm hậu tố), do role hiện tại sở hữu. Nếu DB đã có dữ liệu, lệnh chỉ reset bản demo do setup tạo hoặc bản demo cũ có đúng dấu nhận biết. DB demo không nhận diện được, schema tùy chỉnh, extension ở public, và `NODE_ENV=production` đều bị từ chối. Riêng **DB `dopmart` local đã xác nhận chỉ chứa dữ liệu test**, dùng `DATABASE_URL` trỏ đúng DB này và thêm `DOPMART_CONFIRM_LOCAL_RESET=dopmart` trong `apps/api/.env`. Lệnh sẽ xóa schema public ngay cả khi chưa có dấu nhận diện demo. Các kiểm tra loopback, owner, UTF-8 và production vẫn áp dụng. Gỡ dòng xác nhận để khóa lại.
- Lệnh chạy đúng **`prisma/ddl.sql` → `prisma/dml.sql`** rồi kiểm tra trong một giao dịch. Nếu nạp hoặc đối soát dữ liệu lỗi trước commit, schema và dữ liệu demo cũ được giữ. Prisma kiểm thêm 25 model sau commit; nếu đã báo **DOP Mart demo DB ready** mà bước Prisma lỗi, xử lý lỗi Prisma trước khi reset lại.
- Dữ liệu gồm danh mục, sản phẩm và quy cách/ảnh theo API, tồn mở sổ và mẫu hết hàng, sản phẩm Hot/Mới/Khuyến mãi/Bán chạy tách nhau, đơn lẻ và đơn combo theo năm trạng thái, combo 2–4 món, giới hạn tổng/khung giờ/thời hạn, voucher phần trăm/tiền cố định, voucher hết lượt/hết hạn/sắp mở/tạm ngừng, danh sách voucher đã lưu, địa chỉ, yêu thích, giỏ nhóm đang mở/đã chốt và lịch sử nhóm đã giao xong. Bán chạy dựa trên số đơn vị vật lý đã giao trong 30 ngày, không dựa trên cờ Hot.
- Mở **`TEST_LOGIN_ACCOUNTS.generated.md`** ở thư mục gốc để lấy username/password ngẫu nhiên của 3 admin và 3 khách sau mỗi lần chạy. Mật khẩu cũ không còn dùng được; file bị Git ignore và không in mật khẩu ra terminal.
- Lệnh luôn dùng bộ seed đã commit. Bản export từ `db:extract:catalog` chỉ phục vụ kiểm tra/đối chiếu; không tự thay bộ demo hoặc chép dữ liệu thật vào test. Ảnh trong thư mục API không bị đổi.

### Chạy SQL trực tiếp trên DB demo trống

Nếu chỉ cần nạp schema và fixture SQL mà không cần tài khoản đăng nhập demo, dùng `psql` trên **DB demo trống đã chọn**, không dùng trên DB đang vận hành:

```sh
psql -X -v ON_ERROR_STOP=1 --single-transaction -d dopmart_demo -f apps/api/prisma/ddl.sql -f apps/api/prisma/dml.sql
```

Tùy chọn này không tạo mật khẩu hoặc Prisma Client. Nếu cần môi trường demo đầy đủ chỉ dùng `npm run db:setup` như trên.

### Update catalog names in an existing database

Use the name-only patch only after selecting and confirming the authorized target and backing up its catalog:

```bash
psql -X -v ON_ERROR_STOP=1 -f apps/api/prisma/updates/20261215_short_catalog_names.sql
```

The patch changes up to 29 active products from the tracked catalog. It matches each exact SKU and its known previous name, returns the affected SKUs and old/new names, and is safe to re-run. A customized or archived product is not overwritten. Identical short names on differently sized SKUs are intentional; the SKU and separate unit fields still distinguish them. Prices, inventory, images, packages, combos, and order snapshots are not changed by this patch. Use the canonical seed for fresh setup only; do not use `db:setup` or re-seed inventory just to rename products.

### Sau khi nâng cấp

Ví voucher lưu theo tài khoản; mã cũ chỉ lưu trên trình duyệt không tự gán cho ai. Mã đã lưu không giữ chỗ hoặc tính lượt dùng. Nếu nhóm cũ đang mở/đã khóa, trưởng nhóm cần kiểm lại quy cách và giá trước khi xác nhận báo giá. Tồn kho vẫn tính theo đơn vị cơ sở; không dùng nâng cấp schema để chỉnh lại tồn, giá vốn hoặc đơn lịch sử.

### Đồng bộ ảnh vỉ/lốc (tùy chọn, không cần để nâng cấp schema)

Với database đang chạy, kiểm tra `DATABASE_URL` trỏ đúng đích. Chạy từ thư mục gốc sau khi lấy code và thư mục ảnh API của bản mới:

```powershell
npm run db:update:pack-images
```

Lệnh chỉ đổi đường dẫn cũ đã biết của tối đa bốn dòng quy cách, khi ảnh bìa còn trỏ đúng WebP chuẩn. Không ghi đè ảnh tùy chỉnh, không xóa file cũ, không cập nhật tồn kho hoặc đơn hàng. Chạy lại được; không dùng `db:setup` để cập nhật ảnh. DB mới đã dùng đường dẫn chuẩn từ seed.
